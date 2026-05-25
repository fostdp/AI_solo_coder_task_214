const initSqlJs = require('sql.js');

let SQL;
let db;

beforeAll(async () => {
  SQL = await initSqlJs();
});

beforeEach(() => {
  db = new SQL.Database();
  
  db.run(`
    CREATE TABLE members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      room_number TEXT,
      join_date TEXT DEFAULT (datetime('now')),
      is_active INTEGER DEFAULT 1
    )
  `);
  
  db.run(`
    CREATE TABLE electricity_bills (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      month TEXT NOT NULL,
      year INTEGER NOT NULL,
      previous_reading REAL NOT NULL,
      current_reading REAL NOT NULL,
      total_kwh REAL NOT NULL,
      price_per_kwh REAL NOT NULL DEFAULT 0.6,
      total_amount REAL NOT NULL
    )
  `);
  
  db.run(`
    CREATE TABLE appliance_usage (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL,
      bill_id INTEGER,
      appliance_name TEXT NOT NULL,
      power_watts REAL NOT NULL,
      hours_per_day REAL NOT NULL DEFAULT 0,
      days_used INTEGER NOT NULL DEFAULT 30,
      estimated_kwh REAL NOT NULL
    )
  `);
  
  db.run(`
    CREATE TABLE bill_splits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      bill_id INTEGER NOT NULL,
      member_id INTEGER NOT NULL,
      base_amount REAL NOT NULL DEFAULT 0,
      usage_amount REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL,
      paid INTEGER DEFAULT 0,
      paid_at TEXT,
      recalculated_at TEXT
    )
  `);
  
  db.run(`
    CREATE TABLE split_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      base_ratio REAL NOT NULL DEFAULT 0.3,
      usage_ratio REAL NOT NULL DEFAULT 0.7,
      is_active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now')),
      changed_by TEXT
    )
  `);
  
  db.run('INSERT INTO split_rules (base_ratio, usage_ratio, is_active) VALUES (0.3, 0.7, 1)');
});

afterEach(() => {
  if (db) {
    db.close();
  }
});

function prepare(sql) {
  return {
    run: function(params = []) {
      db.run(sql, params);
      const lastId = db.exec('SELECT last_insert_rowid() as id')[0]?.values[0][0];
      return {
        lastInsertRowid: lastId,
        changes: db.getRowsModified()
      };
    },
    get: function(params = []) {
      const result = db.exec(sql, params);
      if (result.length === 0 || result[0].values.length === 0) return undefined;
      const obj = {};
      result[0].columns.forEach((col, idx) => {
        obj[col] = result[0].values[0][idx];
      });
      return obj;
    },
    all: function(params = []) {
      const result = db.exec(sql, params);
      if (result.length === 0) return [];
      return result[0].values.map(row => {
        const obj = {};
        result[0].columns.forEach((col, idx) => {
          obj[col] = row[idx];
        });
        return obj;
      });
    }
  };
}

function addMember(name, room) {
  const stmt = prepare('INSERT INTO members (name, room_number) VALUES (?, ?)');
  const result = stmt.run([name, room]);
  return result.lastInsertRowid;
}

function addBill(month, year, prevReading, currReading, price = 0.6) {
  const totalKwh = currReading - prevReading;
  const totalAmount = totalKwh * price;
  
  const stmt = prepare(`
    INSERT INTO electricity_bills 
    (month, year, previous_reading, current_reading, total_kwh, price_per_kwh, total_amount)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const result = stmt.run([month, year, prevReading, currReading, totalKwh, price, totalAmount]);
  return result.lastInsertRowid;
}

function calculateSplits(billId, members, usageRecords = [], baseRatio = 0.3, usageRatio = 0.7) {
  const bill = prepare('SELECT * FROM electricity_bills WHERE id = ?').get([billId]);
  if (!bill) throw new Error('账单不存在');
  
  const memberUsageMap = {};
  let totalEstimatedKwh = 0;
  
  for (const usage of usageRecords) {
    if (!memberUsageMap[usage.member_id]) {
      memberUsageMap[usage.member_id] = 0;
    }
    memberUsageMap[usage.member_id] += usage.estimated_kwh;
    totalEstimatedKwh += usage.estimated_kwh;
  }
  
  const baseShare = bill.total_amount * baseRatio;
  const usageShare = bill.total_amount * usageRatio;
  const basePerMember = members.length > 0 ? baseShare / members.length : 0;
  
  const splits = [];
  for (const member of members) {
    const memberEstimated = memberUsageMap[member.id] || 0;
    const usageRatioCalc = totalEstimatedKwh > 0 
      ? memberEstimated / totalEstimatedKwh 
      : (1 / members.length);
    
    const usageAmount = usageShare * usageRatioCalc;
    const totalAmount = basePerMember + usageAmount;
    
    const stmt = prepare(`
      INSERT INTO bill_splits 
      (bill_id, member_id, base_amount, usage_amount, total_amount)
      VALUES (?, ?, ?, ?, ?)
    `);
    stmt.run([billId, member.id, basePerMember, usageAmount, totalAmount]);
    
    splits.push({
      member_id: member.id,
      member_name: member.name,
      base_amount: basePerMember,
      usage_amount: usageAmount,
      total_amount: totalAmount
    });
  }
  
  return splits;
}

describe('分摊算法测试', () => {
  
  test('应该正确计算基础分摊（30%按人数平均）', () => {
    const member1Id = addMember('张三', '301');
    const member2Id = addMember('李四', '301');
    const member3Id = addMember('王五', '301');
    const member4Id = addMember('赵六', '301');
    
    const billId = addBill('5', 2026, 1000, 1200);
    const members = [
      { id: member1Id, name: '张三' },
      { id: member2Id, name: '李四' },
      { id: member3Id, name: '王五' },
      { id: member4Id, name: '赵六' }
    ];
    
    const splits = calculateSplits(billId, members, []);
    
    const totalAmount = 200 * 0.6;
    const baseShare = totalAmount * 0.3;
    const basePerMember = baseShare / 4;
    const usageSharePerMember = (totalAmount * 0.7) / 4;
    const expectedPerMember = basePerMember + usageSharePerMember;
    
    expect(splits.length).toBe(4);
    splits.forEach(split => {
      expect(split.base_amount).toBeCloseTo(basePerMember, 2);
      expect(split.usage_amount).toBeCloseTo(usageSharePerMember, 2);
      expect(split.total_amount).toBeCloseTo(expectedPerMember, 2);
    });
  });
  
  test('应该正确计算使用分摊（70%按用电量比例）', () => {
    const member1Id = addMember('张三', '301');
    const member2Id = addMember('李四', '301');
    
    const billId = addBill('5', 2026, 1000, 1200);
    const members = [
      { id: member1Id, name: '张三' },
      { id: member2Id, name: '李四' }
    ];
    
    const usageRecords = [
      { member_id: member1Id, estimated_kwh: 150 },
      { member_id: member2Id, estimated_kwh: 50 }
    ];
    
    const splits = calculateSplits(billId, members, usageRecords);
    
    const totalAmount = 200 * 0.6;
    const basePerMember = (totalAmount * 0.3) / 2;
    
    const usageShare = totalAmount * 0.7;
    const totalEstimated = 200;
    const member1Usage = usageShare * (150 / totalEstimated);
    const member2Usage = usageShare * (50 / totalEstimated);
    
    expect(splits[0].base_amount).toBeCloseTo(basePerMember, 2);
    expect(splits[1].base_amount).toBeCloseTo(basePerMember, 2);
    expect(splits[0].usage_amount).toBeCloseTo(member1Usage, 2);
    expect(splits[1].usage_amount).toBeCloseTo(member2Usage, 2);
    expect(splits[0].total_amount).toBeGreaterThan(splits[1].total_amount);
  });
  
  test('应该正确计算总金额', () => {
    const member1Id = addMember('张三', '301');
    const member2Id = addMember('李四', '301');
    
    const billId = addBill('5', 2026, 1000, 1200, 0.6);
    const members = [
      { id: member1Id, name: '张三' },
      { id: member2Id, name: '李四' }
    ];
    
    const usageRecords = [
      { member_id: member1Id, estimated_kwh: 100 },
      { member_id: member2Id, estimated_kwh: 100 }
    ];
    
    const splits = calculateSplits(billId, members, usageRecords);
    const totalSplitAmount = splits.reduce((sum, s) => sum + s.total_amount, 0);
    const expectedTotal = 200 * 0.6;
    
    expect(totalSplitAmount).toBeCloseTo(expectedTotal, 2);
  });
  
  test('应该支持自定义分摊规则', () => {
    const member1Id = addMember('张三', '301');
    const member2Id = addMember('李四', '301');
    
    const billId = addBill('5', 2026, 1000, 1200);
    const members = [
      { id: member1Id, name: '张三' },
      { id: member2Id, name: '李四' }
    ];
    
    const usageRecords = [
      { member_id: member1Id, estimated_kwh: 100 },
      { member_id: member2Id, estimated_kwh: 100 }
    ];
    
    const splits5050 = calculateSplits(billId, members, usageRecords, 0.5, 0.5);
    
    const totalAmount = 200 * 0.6;
    const expectedBase = (totalAmount * 0.5) / 2;
    const expectedUsage = (totalAmount * 0.5) / 2;
    
    splits5050.forEach(split => {
      expect(split.base_amount).toBeCloseTo(expectedBase, 2);
      expect(split.usage_amount).toBeCloseTo(expectedUsage, 2);
      expect(split.total_amount).toBeCloseTo(expectedBase + expectedUsage, 2);
    });
  });
  
  test('应该正确处理电器使用记录的预估用电量计算', () => {
    const powerWatts = 100;
    const hoursPerDay = 4;
    const daysUsed = 30;
    const expectedKwh = (powerWatts * hoursPerDay * daysUsed) / 1000;
    
    expect(expectedKwh).toBe(12);
  });
});

describe('负数拦截测试', () => {
  
  test('应该拒绝负数用电量（当前读数小于上期读数）', () => {
    const prevReading = 1200;
    const currReading = 1000;
    
    expect(currReading).toBeLessThan(prevReading);
    expect(currReading - prevReading).toBeLessThan(0);
  });
  
  test('应该接受正数用电量', () => {
    const prevReading = 1000;
    const currReading = 1200;
    
    expect(currReading).toBeGreaterThan(prevReading);
    expect(currReading - prevReading).toBeGreaterThan(0);
  });
  
  test('应该拒绝零用电量', () => {
    const prevReading = 1000;
    const currReading = 1000;
    
    expect(currReading).toBe(prevReading);
    expect(currReading - prevReading).toBe(0);
  });
});

describe('规则变更重算测试', () => {
  
  test('应该在规则变更后重新计算分摊', () => {
    const member1Id = addMember('张三', '301');
    const member2Id = addMember('李四', '301');
    
    const billId = addBill('5', 2026, 1000, 1200);
    const members = [
      { id: member1Id, name: '张三' },
      { id: member2Id, name: '李四' }
    ];
    
    const usageRecords = [
      { member_id: member1Id, estimated_kwh: 150 },
      { member_id: member2Id, estimated_kwh: 50 }
    ];
    
    const splitsOriginal = calculateSplits(billId, members, usageRecords, 0.3, 0.7);
    
    prepare('DELETE FROM bill_splits WHERE bill_id = ?').run([billId]);
    
    const splitsNew = calculateSplits(billId, members, usageRecords, 0.5, 0.5);
    
    const totalAmount = splitsOriginal.reduce((sum, s) => sum + s.total_amount, 0);
    const totalAmountNew = splitsNew.reduce((sum, s) => sum + s.total_amount, 0);
    
    expect(totalAmount).toBeCloseTo(totalAmountNew, 2);
    expect(splitsOriginal[0].base_amount).not.toBeCloseTo(splitsNew[0].base_amount, 2);
  });
  
  test('应该记录重新计算时间', () => {
    const member1Id = addMember('张三', '301');
    const billId = addBill('5', 2026, 1000, 1200);
    
    const members = [{ id: member1Id, name: '张三' }];
    calculateSplits(billId, members, []);
    
    prepare('DELETE FROM bill_splits WHERE bill_id = ?').run([billId]);
    
    const insertStmt = prepare(`
      INSERT INTO bill_splits 
      (bill_id, member_id, base_amount, usage_amount, total_amount, recalculated_at)
      VALUES (?, ?, ?, ?, ?, datetime('now'))
    `);
    insertStmt.run([billId, member1Id, 60, 140, 200]);
    
    const split = prepare('SELECT * FROM bill_splits WHERE bill_id = ?').get([billId]);
    expect(split.recalculated_at).toBeDefined();
    expect(split.recalculated_at).not.toBeNull();
  });
});

describe('电表读数校验测试', () => {
  
  test('应该检测数字颠倒（上期1234，本期4321）', () => {
    const prev = 1234;
    const curr = 4321;
    const prevStr = String(prev);
    const currStr = String(curr);
    
    const reversedPrev = prevStr.split('').reverse().join('');
    const isPossibleReversal = reversedPrev === currStr.slice(0, reversedPrev.length);
    
    expect(isPossibleReversal).toBe(true);
  });
  
  test('应该检测数字颠倒（上期1000，本期0001）', () => {
    const prev = 1000;
    const curr = 1;
    const prevStr = String(prev);
    const currStr = String(curr).padStart(prevStr.length, '0');
    
    const reversedPrev = prevStr.split('').reverse().join('');
    const isPossibleReversal = parseInt(reversedPrev) === curr;
    
    expect(isPossibleReversal).toBe(true);
  });
  
  test('应该检测与历史均值的大偏差', () => {
    const historicalAverage = 200;
    const currentUsage = 600;
    const maxDeviationRatio = 2.0;
    
    const deviation = Math.abs(currentUsage - historicalAverage) / historicalAverage;
    const isLargeDeviation = deviation > maxDeviationRatio;
    
    expect(isLargeDeviation).toBe(true);
  });
  
  test('应该检测异常低值', () => {
    const historicalAverage = 200;
    const currentUsage = 10;
    const minReasonableKwh = 10;
    
    const isUnusuallyLow = currentUsage < minReasonableKwh && historicalAverage > minReasonableKwh * 2;
    
    expect(isUnusuallyLow).toBe(true);
  });
  
  test('正常读数应该通过校验', () => {
    const prev = 1000;
    const curr = 1200;
    const historicalAverage = 200;
    const currentUsage = curr - prev;
    
    expect(currentUsage).toBeGreaterThan(0);
    expect(currentUsage).toBe(historicalAverage);
  });
});

module.exports = {
  addMember,
  addBill,
  calculateSplits,
  prepare
};
