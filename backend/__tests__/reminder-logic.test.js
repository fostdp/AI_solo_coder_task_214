const initSqlJs = require('sql.js');

let SQL;
let db;

const REMINDER_COOLDOWN_HOURS = 24;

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
    CREATE TABLE reminder_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL,
      bill_id INTEGER,
      reminder_type TEXT NOT NULL DEFAULT 'unpaid',
      sent_at TEXT DEFAULT (datetime('now')),
      message TEXT
    )
  `);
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

function addReminder(memberId, billId = null, customTime = null) {
  const stmt = customTime 
    ? prepare(`INSERT INTO reminder_logs (member_id, bill_id, sent_at) VALUES (?, ?, ?)`)
    : prepare(`INSERT INTO reminder_logs (member_id, bill_id) VALUES (?, ?)`);
  
  const result = customTime 
    ? stmt.run([memberId, billId, customTime])
    : stmt.run([memberId, billId]);
  return result.lastInsertRowid;
}

function getLastReminder(memberId) {
  return prepare(`
    SELECT * FROM reminder_logs 
    WHERE member_id = ? 
    ORDER BY sent_at DESC 
    LIMIT 1
  `).get([memberId]);
}

function canSendReminder(memberId, cooldownHours = REMINDER_COOLDOWN_HOURS) {
  const lastReminder = getLastReminder(memberId);
  
  if (!lastReminder) {
    return { canSend: true, remainingHours: 0 };
  }
  
  const lastSent = new Date(lastReminder.sent_at);
  const now = new Date();
  const hoursDiff = (now - lastSent) / (1000 * 60 * 60);
  
  if (hoursDiff >= cooldownHours) {
    return { canSend: true, remainingHours: 0 };
  }
  
  return { 
    canSend: false, 
    remainingHours: Math.ceil(cooldownHours - hoursDiff),
    lastSent: lastReminder.sent_at
  };
}

describe('提醒逻辑测试', () => {
  
  describe('提醒去重测试', () => {
    
    test('首次发送应该成功记录', () => {
      const memberId = addMember('张三', '301');
      
      const result = canSendReminder(memberId);
      expect(result.canSend).toBe(true);
      
      const logId = addReminder(memberId);
      const log = prepare('SELECT * FROM reminder_logs WHERE id = ?').get([logId]);
      
      expect(log).toBeDefined();
      expect(log.member_id).toBe(memberId);
      expect(log.sent_at).toBeDefined();
    });
    
    test('应该查询最后一条提醒记录', () => {
      const memberId = addMember('张三', '301');
      
      addReminder(memberId, null, '2026-05-08 10:00:00');
      addReminder(memberId, null, '2026-05-09 10:00:00');
      addReminder(memberId, null, '2026-05-10 10:00:00');
      
      const lastReminder = getLastReminder(memberId);
      
      expect(lastReminder).toBeDefined();
      expect(lastReminder.sent_at).toBe('2026-05-10 10:00:00');
    });
    
    test('不同成员的提醒应该独立记录', () => {
      const member1Id = addMember('张三', '301');
      const member2Id = addMember('李四', '301');
      
      addReminder(member1Id, null, '2026-05-10 08:00:00');
      addReminder(member2Id, null, '2026-05-10 09:00:00');
      
      const last1 = getLastReminder(member1Id);
      const last2 = getLastReminder(member2Id);
      
      expect(last1.sent_at).toBe('2026-05-10 08:00:00');
      expect(last2.sent_at).toBe('2026-05-10 09:00:00');
    });
  });
  
  describe('频率限制测试', () => {
    
    test('24小时内不允许重复发送', () => {
      const memberId = addMember('张三', '301');
      
      const now = new Date();
      const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000);
      const timeStr = twoHoursAgo.toISOString().replace('T', ' ').slice(0, 19);
      
      addReminder(memberId, null, timeStr);
      
      const result = canSendReminder(memberId);
      
      expect(result.canSend).toBe(false);
      expect(result.remainingHours).toBeGreaterThan(0);
      expect(result.remainingHours).toBeLessThanOrEqual(24);
    });
    
    test('超过24小时后允许重新发送', () => {
      const memberId = addMember('张三', '301');
      
      const now = new Date();
      const twentyFiveHoursAgo = new Date(now.getTime() - 25 * 60 * 60 * 1000);
      const timeStr = twentyFiveHoursAgo.toISOString().replace('T', ' ').slice(0, 19);
      
      addReminder(memberId, null, timeStr);
      
      const result = canSendReminder(memberId);
      
      expect(result.canSend).toBe(true);
      expect(result.remainingHours).toBe(0);
    });
    
    test('刚好24小时后允许重新发送', () => {
      const memberId = addMember('张三', '301');
      
      const now = new Date();
      const exactly24HoursAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      const timeStr = exactly24HoursAgo.toISOString().replace('T', ' ').slice(0, 19);
      
      addReminder(memberId, null, timeStr);
      
      const result = canSendReminder(memberId);
      
      expect(result.canSend).toBe(true);
      expect(result.remainingHours).toBe(0);
    });
    
    test('应该正确计算剩余冷却时间', () => {
      const memberId = addMember('张三', '301');
      
      const now = new Date();
      const tenHoursAgo = new Date(now.getTime() - 10 * 60 * 60 * 1000);
      const timeStr = tenHoursAgo.toISOString().replace('T', ' ').slice(0, 19);
      
      addReminder(memberId, null, timeStr);
      
      const result = canSendReminder(memberId);
      
      expect(result.canSend).toBe(false);
      expect(result.remainingHours).toBe(14);
    });
    
    test('新成员没有发送记录应该允许发送', () => {
      const memberId = addMember('新成员', '301');
      
      const result = canSendReminder(memberId);
      
      expect(result.canSend).toBe(true);
      expect(result.remainingHours).toBe(0);
    });
  });
  
  describe('强制发送测试', () => {
    
    test('强制发送应该绕过冷却限制', () => {
      const memberId = addMember('张三', '301');
      
      const now = new Date();
      const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000);
      const timeStr = twoHoursAgo.toISOString().replace('T', ' ').slice(0, 19);
      
      addReminder(memberId, null, timeStr);
      
      const normalResult = canSendReminder(memberId);
      expect(normalResult.canSend).toBe(false);
      
      const forceLogId = addReminder(memberId);
      const forceLog = prepare('SELECT * FROM reminder_logs WHERE id = ?').get([forceLogId]);
      
      expect(forceLog).toBeDefined();
      expect(forceLog.member_id).toBe(memberId);
    });
    
    test('强制发送应该记录新的发送时间', () => {
      const memberId = addMember('张三', '301');
      
      addReminder(memberId, null, '2026-05-08 10:00:00');
      
      const forceLogId = addReminder(memberId, null, '2026-05-10 14:00:00');
      const lastReminder = getLastReminder(memberId);
      
      expect(lastReminder.id).toBe(forceLogId);
      expect(lastReminder.sent_at).toBe('2026-05-10 14:00:00');
    });
  });
  
  describe('提醒记录查询测试', () => {
    
    test('应该查询指定成员的所有提醒记录', () => {
      const memberId = addMember('张三', '301');
      
      addReminder(memberId, null, '2026-05-08 10:00:00');
      addReminder(memberId, null, '2026-05-09 10:00:00');
      addReminder(memberId, null, '2026-05-10 10:00:00');
      
      const logs = prepare('SELECT * FROM reminder_logs WHERE member_id = ? ORDER BY sent_at').all([memberId]);
      
      expect(logs.length).toBe(3);
      expect(logs[0].sent_at).toBe('2026-05-08 10:00:00');
      expect(logs[2].sent_at).toBe('2026-05-10 10:00:00');
    });
    
    test('应该支持关联账单ID', () => {
      const memberId = addMember('张三', '301');
      const billId = 1;
      
      addReminder(memberId, billId);
      
      const log = getLastReminder(memberId);
      
      expect(log.bill_id).toBe(billId);
    });
    
    test('应该记录发送时间', () => {
      const memberId = addMember('张三', '301');
      
      const logId = addReminder(memberId);
      const log = prepare('SELECT * FROM reminder_logs WHERE id = ?').get([logId]);
      
      expect(log.sent_at).toBeDefined();
      expect(log.sent_at).not.toBeNull();
    });
  });
  
  describe('自定义冷却时间测试', () => {
    
    test('应该支持自定义冷却时间（12小时）', () => {
      const memberId = addMember('张三', '301');
      
      const now = new Date();
      const tenHoursAgo = new Date(now.getTime() - 10 * 60 * 60 * 1000);
      const timeStr = tenHoursAgo.toISOString().replace('T', ' ').slice(0, 19);
      
      addReminder(memberId, null, timeStr);
      
      const result24 = canSendReminder(memberId, 24);
      const result12 = canSendReminder(memberId, 12);
      
      expect(result24.canSend).toBe(false);
      expect(result12.canSend).toBe(true);
    });
    
    test('应该支持自定义冷却时间（48小时）', () => {
      const memberId = addMember('张三', '301');
      
      const now = new Date();
      const thirtyHoursAgo = new Date(now.getTime() - 30 * 60 * 60 * 1000);
      const timeStr = thirtyHoursAgo.toISOString().replace('T', ' ').slice(0, 19);
      
      addReminder(memberId, null, timeStr);
      
      const result24 = canSendReminder(memberId, 24);
      const result48 = canSendReminder(memberId, 48);
      
      expect(result24.canSend).toBe(true);
      expect(result48.canSend).toBe(false);
    });
  });
  
  describe('多成员并发测试', () => {
    
    test('多个成员的提醒状态应该独立', () => {
      const member1Id = addMember('张三', '301');
      const member2Id = addMember('李四', '301');
      const member3Id = addMember('王五', '301');
      
      const now = new Date();
      const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000);
      const timeStr = twoHoursAgo.toISOString().replace('T', ' ').slice(0, 19);
      
      addReminder(member1Id, null, timeStr);
      addReminder(member2Id, null, timeStr);
      
      const result1 = canSendReminder(member1Id);
      const result2 = canSendReminder(member2Id);
      const result3 = canSendReminder(member3Id);
      
      expect(result1.canSend).toBe(false);
      expect(result2.canSend).toBe(false);
      expect(result3.canSend).toBe(true);
    });
    
    test('应该统计所有成员的提醒状态', () => {
      const member1Id = addMember('张三', '301');
      const member2Id = addMember('李四', '301');
      
      const now = new Date();
      const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000);
      const timeStr = twoHoursAgo.toISOString().replace('T', ' ').slice(0, 19);
      
      addReminder(member1Id, null, timeStr);
      
      const members = prepare('SELECT * FROM members').all();
      const statusMap = {};
      
      for (const member of members) {
        statusMap[member.name] = canSendReminder(member.id);
      }
      
      expect(statusMap['张三'].canSend).toBe(false);
      expect(statusMap['李四'].canSend).toBe(true);
    });
  });
});

module.exports = {
  addMember,
  addReminder,
  getLastReminder,
  canSendReminder,
  prepare
};
