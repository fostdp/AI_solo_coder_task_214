const initSqlJs = require('sql.js');
const path = require('path');
const fs = require('fs');

let db = null;
let SQL = null;
let dbPath = null;

async function init() {
  SQL = await initSqlJs();
  dbPath = path.join(__dirname, '..', 'dormitory.db');
  
  if (fs.existsSync(dbPath)) {
    const fileBuffer = fs.readFileSync(dbPath);
    db = new SQL.Database(fileBuffer);
    console.log('数据库已加载');
  } else {
    db = new SQL.Database();
    console.log('新数据库已创建');
  }
  
  createTables();
  insertSeedData();
  saveDatabase();
  
  console.log('数据库初始化完成');
}

function saveDatabase() {
  if (db && dbPath) {
    const data = db.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(dbPath, buffer);
  }
}

function createTables() {
  db.run(`
    CREATE TABLE IF NOT EXISTS members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      room_number TEXT,
      join_date TEXT DEFAULT (datetime('now')),
      is_active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS electricity_bills (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      month TEXT NOT NULL,
      year INTEGER NOT NULL,
      previous_reading REAL NOT NULL,
      current_reading REAL NOT NULL,
      total_kwh REAL NOT NULL,
      price_per_kwh REAL NOT NULL DEFAULT 0.6,
      total_amount REAL NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      UNIQUE(month, year)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS appliance_usage (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL,
      bill_id INTEGER,
      appliance_name TEXT NOT NULL,
      power_watts REAL NOT NULL,
      hours_per_day REAL NOT NULL DEFAULT 0,
      days_used INTEGER NOT NULL DEFAULT 30,
      estimated_kwh REAL NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (member_id) REFERENCES members(id),
      FOREIGN KEY (bill_id) REFERENCES electricity_bills(id)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS bill_splits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      bill_id INTEGER NOT NULL,
      member_id INTEGER NOT NULL,
      base_amount REAL NOT NULL DEFAULT 0,
      usage_amount REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL,
      paid INTEGER DEFAULT 0,
      paid_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      recalculated_at TEXT,
      FOREIGN KEY (bill_id) REFERENCES electricity_bills(id),
      FOREIGN KEY (member_id) REFERENCES members(id)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS reminder_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL,
      bill_id INTEGER,
      reminder_type TEXT NOT NULL DEFAULT 'unpaid',
      sent_at TEXT DEFAULT (datetime('now')),
      message TEXT,
      FOREIGN KEY (member_id) REFERENCES members(id),
      FOREIGN KEY (bill_id) REFERENCES electricity_bills(id)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS split_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      base_ratio REAL NOT NULL DEFAULT 0.3,
      usage_ratio REAL NOT NULL DEFAULT 0.7,
      is_active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now')),
      changed_by TEXT
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS system_config (
      key TEXT PRIMARY KEY,
      value TEXT,
      updated_at TEXT DEFAULT (datetime('now'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS dormitories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_number TEXT NOT NULL UNIQUE,
      floor INTEGER,
      building TEXT,
      capacity INTEGER DEFAULT 4,
      created_at TEXT DEFAULT (datetime('now'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS appliance_library (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      power_min_watts REAL NOT NULL,
      power_max_watts REAL,
      typical_watts REAL,
      description TEXT,
      icon TEXT,
      is_common INTEGER DEFAULT 1,
      sort_order INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS meter_scan_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      dormitory_id INTEGER,
      room_number TEXT,
      qr_code TEXT,
      reading_value REAL,
      scan_time TEXT DEFAULT (datetime('now')),
      scanned_by INTEGER,
      status TEXT DEFAULT 'success',
      raw_data TEXT,
      FOREIGN KEY (dormitory_id) REFERENCES dormitories(id),
      FOREIGN KEY (scanned_by) REFERENCES members(id)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS payment_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      bill_split_id INTEGER NOT NULL,
      member_id INTEGER NOT NULL,
      bill_id INTEGER NOT NULL,
      amount REAL NOT NULL,
      payment_method TEXT DEFAULT 'cash',
      transaction_id TEXT,
      payer_name TEXT,
      paid_at TEXT DEFAULT (datetime('now')),
      status TEXT DEFAULT 'completed',
      notes TEXT,
      FOREIGN KEY (bill_split_id) REFERENCES bill_splits(id),
      FOREIGN KEY (member_id) REFERENCES members(id),
      FOREIGN KEY (bill_id) REFERENCES electricity_bills(id)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS settlement_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      bill_id INTEGER NOT NULL,
      dormitory_id INTEGER,
      room_number TEXT,
      settlement_type TEXT NOT NULL DEFAULT 'monthly',
      total_usage_kwh REAL NOT NULL,
      total_amount REAL NOT NULL,
      collected_amount REAL DEFAULT 0,
      remaining_amount REAL NOT NULL,
      status TEXT DEFAULT 'pending',
      settlement_date TEXT DEFAULT (datetime('now')),
      reconciled_at TEXT,
      reconciled_by INTEGER,
      notes TEXT,
      FOREIGN KEY (bill_id) REFERENCES electricity_bills(id),
      FOREIGN KEY (dormitory_id) REFERENCES dormitories(id)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS rank_rewards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      dormitory_id INTEGER,
      room_number TEXT,
      year INTEGER NOT NULL,
      month INTEGER NOT NULL,
      rank INTEGER NOT NULL,
      usage_kwh REAL NOT NULL,
      avg_usage_per_person REAL,
      savings_kwh REAL,
      savings_amount REAL,
      reward_type TEXT,
      reward_value REAL,
      reward_description TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (dormitory_id) REFERENCES dormitories(id)
    )
  `);

  const rulesCount = db.exec('SELECT COUNT(*) as count FROM split_rules')[0]?.values[0][0] || 0;
  if (rulesCount === 0) {
    db.run('INSERT INTO split_rules (base_ratio, usage_ratio, is_active) VALUES (0.3, 0.7, 1)');
  }

  const applianceCount = db.exec('SELECT COUNT(*) as count FROM appliance_library')[0]?.values[0][0] || 0;
  if (applianceCount === 0) {
    const appliances = [
      ['笔记本电脑', '电子设备', 30, 100, 65, '常用笔记本电脑', '💻', 1, 1],
      ['台式电脑', '电子设备', 200, 500, 350, '台式机+显示器', '🖥️', 1, 2],
      ['手机充电器', '电子设备', 5, 18, 10, '手机充电', '📱', 1, 3],
      ['充电宝', '电子设备', 10, 30, 18, '充电宝充电', '🔋', 1, 4],
      ['平板/Pad', '电子设备', 10, 40, 25, '平板电脑', '📟', 0, 5],
      ['空调', '制冷制热', 800, 2500, 1200, '1匹空调制冷', '❄️', 1, 6],
      ['电风扇', '制冷制热', 30, 80, 50, '落地扇/台扇', '🌀', 1, 7],
      ['电暖器', '制冷制热', 800, 2000, 1500, '电暖器/油汀', '🔥', 1, 8],
      ['电热毯', '制冷制热', 50, 150, 100, '单人电热毯', '🛏️', 0, 9],
      ['电热水壶', '厨房电器', 1000, 1800, 1500, '1.5-2L电热水壶', '🫖', 1, 10],
      ['电饭煲', '厨房电器', 300, 1000, 700, '3-5人电饭煲', '🍚', 0, 11],
      ['电磁炉', '厨房电器', 1000, 2200, 2000, '大功率电磁炉', '🍳', 0, 12],
      ['微波炉', '厨房电器', 700, 1200, 1000, '家用微波炉', '🥘', 0, 13],
      ['电冰箱', '厨房电器', 100, 300, 150, '小型冰箱', '🧊', 0, 14],
      ['LED台灯', '照明', 5, 15, 10, '护眼LED台灯', '💡', 1, 15],
      ['吸顶灯', '照明', 20, 60, 40, '房间主照明', '💫', 0, 16],
      ['小夜灯', '照明', 1, 5, 3, '床头小夜灯', '🌟', 0, 17],
      ['电吹风', '个人护理', 800, 1800, 1200, '冷热风电吹风', '💨', 1, 18],
      ['电动剃须刀', '个人护理', 2, 10, 5, '充电式剃须刀', '🪒', 0, 19],
      ['电动牙刷', '个人护理', 2, 8, 5, '充电式电动牙刷', '🪥', 0, 20],
      ['电卷发棒', '个人护理', 25, 80, 50, '卷发器/直发器', '💇', 0, 21],
      ['洗衣机', '洗衣设备', 200, 500, 400, '小型洗衣机', '🧺', 0, 22],
      ['烘干机', '洗衣设备', 500, 1500, 1000, '小型烘干机', '👕', 0, 23],
      ['路由器', '网络设备', 5, 20, 10, 'WiFi路由器', '📡', 1, 24],
      ['光猫', '网络设备', 5, 15, 10, '光纤调制解调器', '📶', 0, 25],
      ['游戏主机', '娱乐设备', 50, 200, 150, 'PS/Xbox/Switch', '🎮', 0, 26],
      ['投影仪', '娱乐设备', 100, 300, 200, '家用投影仪', '📽️', 0, 27],
      ['音箱', '娱乐设备', 5, 30, 20, '蓝牙音箱', '🔊', 0, 28],
      ['加湿器', '生活电器', 20, 50, 35, '小型加湿器', '💧', 0, 29],
      ['除湿机', '生活电器', 200, 500, 350, '小型除湿机', '🌵', 0, 30],
      ['空气净化器', '生活电器', 30, 80, 50, '小型空气净化器', '🍃', 0, 31],
      ['电热杯', '生活电器', 300, 500, 400, '小型加热杯', '☕', 0, 32],
      ['煮蛋器', '生活电器', 200, 400, 350, '蒸蛋器', '🥚', 0, 33],
      ['酸奶机', '生活电器', 15, 30, 20, '家用酸奶机', '🥛', 0, 34],
      ['面包机', '生活电器', 400, 800, 600, '全自动面包机', '🍞', 0, 35]
    ];

    const stmt = db.prepare(`
      INSERT INTO appliance_library 
      (name, category, power_min_watts, power_max_watts, typical_watts, description, icon, is_common, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const app of appliances) {
      stmt.run(app);
    }

    console.log('已插入初始电器功率库数据');
  }

  const dormitoryCount = db.exec('SELECT COUNT(*) as count FROM dormitories')[0]?.values[0][0] || 0;
  if (dormitoryCount === 0) {
    db.run("INSERT INTO dormitories (room_number, floor, building, capacity) VALUES ('301', 3, 'A栋', 4)");
    db.run("INSERT INTO dormitories (room_number, floor, building, capacity) VALUES ('302', 3, 'A栋', 4)");
    db.run("INSERT INTO dormitories (room_number, floor, building, capacity) VALUES ('303', 3, 'A栋', 4)");
    db.run("INSERT INTO dormitories (room_number, floor, building, capacity) VALUES ('201', 2, 'A栋', 4)");
    db.run("INSERT INTO dormitories (room_number, floor, building, capacity) VALUES ('202', 2, 'A栋', 4)");
    console.log('已插入初始宿舍数据');
  }
  
  saveDatabase();
}

function insertSeedData() {
  const result = db.exec('SELECT COUNT(*) as count FROM members');
  const memberCount = result.length > 0 ? result[0].values[0][0] : 0;
  
  if (memberCount === 0) {
    const members = [
      ['张三', '301'],
      ['李四', '301'],
      ['王五', '301'],
      ['赵六', '301']
    ];
    
    const stmt = db.prepare('INSERT INTO members (name, room_number) VALUES (?, ?)');
    for (const [name, room] of members) {
      stmt.run([name, room]);
    }
    stmt.free();
    
    saveDatabase();
    console.log('已插入初始成员数据');
  }
}

function prepare(sql) {
  return {
    run: function(params = []) {
      const result = db.run(sql, params);
      saveDatabase();
      return {
        lastInsertRowid: db.exec('SELECT last_insert_rowid() as id')[0].values[0][0],
        changes: db.getRowsModified()
      };
    },
    get: function(params = []) {
      const result = db.exec(sql, params);
      if (result.length === 0 || result[0].values.length === 0) return undefined;
      return rowToObject(result[0]);
    },
    all: function(params = []) {
      const result = db.exec(sql, params);
      if (result.length === 0) return [];
      return result[0].values.map((row, idx) => {
        const obj = {};
        result[0].columns.forEach((col, colIdx) => {
          obj[col] = row[colIdx];
        });
        return obj;
      });
    }
  };
}

function rowToObject(resultSet) {
  if (!resultSet || resultSet.values.length === 0) return undefined;
  const obj = {};
  resultSet.columns.forEach((col, idx) => {
    obj[col] = resultSet.values[0][idx];
  });
  return obj;
}

function exec(sql) {
  const statements = sql.split(';').filter(s => s.trim());
  for (const stmt of statements) {
    db.run(stmt);
  }
  saveDatabase();
}

function getDb() {
  return {
    prepare,
    exec,
    _native: db
  };
}

module.exports = {
  init,
  getDb
};
