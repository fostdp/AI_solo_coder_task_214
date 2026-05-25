const express = require('express');
const router = express.Router();
const { getDb } = require('../models/database');

const REMINDER_COOLDOWN_HOURS = 24;
const MAX_DEVIATION_RATIO = 2.0;
const MIN_REASONABLE_KWH = 10;

function getActiveSplitRule(db) {
  const rule = db.prepare(
    'SELECT * FROM split_rules WHERE is_active = 1 ORDER BY id DESC LIMIT 1'
  ).get();
  return rule || { base_ratio: 0.3, usage_ratio: 0.7 };
}

function detectPossibleReversal(prev, curr, historicalAvg) {
  const warnings = [];
  const usage = curr - prev;
  
  if (usage <= 0) {
    return { error: '当前读数必须大于上期读数', code: 'NEGATIVE_USAGE' };
  }
  
  if (historicalAvg > 0) {
    const deviation = Math.abs(usage - historicalAvg) / historicalAvg;
    if (deviation > MAX_DEVIATION_RATIO) {
      warnings.push({
        type: 'LARGE_DEVIATION',
        message: `本月用电量(${usage.toFixed(1)}度)与历史均值(${historicalAvg.toFixed(1)}度)偏差超过${(MAX_DEVIATION_RATIO * 100).toFixed(0)}%，请确认读数是否正确`,
        detail: { current: usage, average: historicalAvg, deviation: deviation }
      });
    }
  }
  
  const prevStr = String(Math.floor(prev));
  const currStr = String(Math.floor(curr));
  
  if (prevStr.length === currStr.length && prevStr.length >= 3) {
    const reversedPrev = prevStr.split('').reverse().join('');
    if (reversedPrev === currStr.slice(0, reversedPrev.length)) {
      warnings.push({
        type: 'DIGIT_REVERSAL',
        message: `检测到可能的数字颠倒：上期${prev}，本期${curr}，请确认是否输入顺序错误`,
        detail: { previous: prev, current: curr }
      });
    }
    
    if (Math.abs(parseInt(prevStr) - parseInt(currStr.split('').reverse().join(''))) < 50) {
      warnings.push({
        type: 'POSSIBLE_REVERSAL',
        message: `读数${curr}可能是${prev}的数字颠倒，请仔细核对`,
        detail: { previous: prev, current: curr }
      });
    }
  }
  
  const digitsPrev = prevStr.split('').map(Number);
  const digitsCurr = currStr.split('').map(Number);
  let samePositionCount = 0;
  const minLen = Math.min(digitsPrev.length, digitsCurr.length);
  for (let i = 0; i < minLen; i++) {
    if (digitsPrev[digitsPrev.length - 1 - i] === digitsCurr[digitsCurr.length - 1 - i]) {
      samePositionCount++;
    }
  }
  
  if (usage < MIN_REASONABLE_KWH && historicalAvg > MIN_REASONABLE_KWH * 2) {
    warnings.push({
      type: 'UNUSUALLY_LOW',
      message: `本月用电量(${usage.toFixed(1)}度)异常偏低，历史均值为${historicalAvg.toFixed(1)}度`,
      detail: { current: usage, average: historicalAvg }
    });
  }
  
  return { warnings, usage };
}

function getHistoricalAverage(db, excludeMonth, excludeYear) {
  let query = 'SELECT AVG(total_kwh) as avg_kwh FROM electricity_bills WHERE 1=1';
  const params = [];
  
  if (excludeMonth && excludeYear) {
    query += ' AND NOT (month = ? AND year = ?)';
    params.push(excludeMonth, excludeYear);
  }
  
  const result = db.prepare(query).get(params);
  return result?.avg_kwh || 0;
}

router.get('/', (req, res) => {
  try {
    const db = getDb();
    const bills = db.prepare(`
      SELECT eb.*,
             COUNT(DISTINCT bs.id) as member_count,
             SUM(CASE WHEN bs.paid = 0 THEN 1 ELSE 0 END) as unpaid_count
      FROM electricity_bills eb
      LEFT JOIN bill_splits bs ON eb.id = bs.bill_id
      GROUP BY eb.id
      ORDER BY eb.year DESC, eb.month DESC
    `).all();
    
    res.json({ success: true, data: bills });
  } catch (error) {
    console.error('获取账单列表失败:', error);
    res.status(500).json({ success: false, message: '获取账单列表失败' });
  }
});

router.get('/validate-reading', (req, res) => {
  try {
    const { previous_reading, current_reading, month, year } = req.query;
    
    if (!previous_reading || !current_reading) {
      return res.status(400).json({ success: false, message: '缺少读数参数' });
    }
    
    const prev = parseFloat(previous_reading);
    const curr = parseFloat(current_reading);
    
    if (isNaN(prev) || isNaN(curr)) {
      return res.status(400).json({ success: false, message: '读数必须是数字' });
    }
    
    const db = getDb();
    const historicalAvg = getHistoricalAverage(db, month, year);
    
    const result = detectPossibleReversal(prev, curr, historicalAvg);
    
    res.json({ 
      success: true, 
      data: {
        ...result,
        historical_average: historicalAvg,
        is_valid: !result.error
      }
    });
    
  } catch (error) {
    console.error('校验读数失败:', error);
    res.status(500).json({ success: false, message: '校验读数失败' });
  }
});

router.get('/:id', (req, res) => {
  try {
    const db = getDb();
    const bill = db.prepare('SELECT * FROM electricity_bills WHERE id = ?').get(req.params.id);
    
    if (!bill) {
      return res.status(404).json({ success: false, message: '账单不存在' });
    }
    
    const splits = db.prepare(`
      SELECT bs.*, m.name as member_name, m.room_number
      FROM bill_splits bs
      JOIN members m ON bs.member_id = m.id
      WHERE bs.bill_id = ?
      ORDER BY bs.id
    `).all(req.params.id);
    
    const usage = db.prepare(`
      SELECT au.*, m.name as member_name
      FROM appliance_usage au
      JOIN members m ON au.member_id = m.id
      WHERE au.bill_id = ?
      ORDER BY au.id
    `).all(req.params.id);
    
    res.json({ 
      success: true, 
      data: { 
        ...bill, 
        splits, 
        usage 
      } 
    });
  } catch (error) {
    console.error('获取账单详情失败:', error);
    res.status(500).json({ success: false, message: '获取账单详情失败' });
  }
});

router.post('/', (req, res) => {
  try {
    const { 
      month, 
      year, 
      previous_reading, 
      current_reading, 
      price_per_kwh = 0.6,
      usage_records = [],
      force_create = false
    } = req.body;
    
    if (!month || !year || previous_reading === undefined || current_reading === undefined) {
      return res.status(400).json({ success: false, message: '缺少必要参数' });
    }
    
    const prev = parseFloat(previous_reading);
    const curr = parseFloat(current_reading);
    
    const db = getDb();
    
    const existingBill = db.prepare(
      'SELECT * FROM electricity_bills WHERE month = ? AND year = ?'
    ).get(month, year);
    
    if (existingBill) {
      return res.status(400).json({ success: false, message: '该月份账单已存在' });
    }
    
    const historicalAvg = getHistoricalAverage(db, month, year);
    const validation = detectPossibleReversal(prev, curr, historicalAvg);
    
    if (validation.error) {
      return res.status(400).json({ 
        success: false, 
        message: validation.error,
        code: validation.code,
        warnings: validation.warnings || []
      });
    }
    
    if (validation.warnings && validation.warnings.length > 0 && !force_create) {
      return res.status(400).json({ 
        success: false, 
        message: '读数存在异常，请确认后使用force_create=true强制创建',
        code: 'READING_WARNINGS',
        warnings: validation.warnings,
        data: {
          historical_average: historicalAvg,
          current_usage: validation.usage
        }
      });
    }
    
    const total_kwh = curr - prev;
    const total_amount = total_kwh * price_per_kwh;
    const rule = getActiveSplitRule(db);
    
    const insertBill = db.prepare(`
      INSERT INTO electricity_bills 
      (month, year, previous_reading, current_reading, total_kwh, price_per_kwh, total_amount)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    
    const billResult = insertBill.run(
      month, year, prev, curr, 
      total_kwh, price_per_kwh, total_amount
    );
    
    const billId = billResult.lastInsertRowid;
    
    const activeMembers = db.prepare(
      'SELECT * FROM members WHERE is_active = 1'
    ).all();
    
    const memberUsageMap = {};
    let totalEstimatedKwh = 0;
    
    for (const usage of usage_records) {
      const estimated_kwh = (usage.power_watts * usage.hours_per_day * usage.days_used) / 1000;
      usage.estimated_kwh = estimated_kwh;
      usage.bill_id = billId;
      
      if (!memberUsageMap[usage.member_id]) {
        memberUsageMap[usage.member_id] = 0;
      }
      memberUsageMap[usage.member_id] += estimated_kwh;
      totalEstimatedKwh += estimated_kwh;
      
      db.prepare(`
        INSERT INTO appliance_usage 
        (member_id, bill_id, appliance_name, power_watts, hours_per_day, days_used, estimated_kwh)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        usage.member_id, billId, usage.appliance_name,
        usage.power_watts, usage.hours_per_day, usage.days_used, estimated_kwh
      );
    }
    
    const baseShare = total_amount * rule.base_ratio;
    const usageShare = total_amount * rule.usage_ratio;
    const basePerMember = activeMembers.length > 0 ? baseShare / activeMembers.length : 0;
    
    for (const member of activeMembers) {
      const memberEstimated = memberUsageMap[member.id] || 0;
      const usageRatio = totalEstimatedKwh > 0 ? memberEstimated / totalEstimatedKwh : (1 / activeMembers.length);
      
      const usageAmount = usageShare * usageRatio;
      const totalAmount = basePerMember + usageAmount;
      
      db.prepare(`
        INSERT INTO bill_splits 
        (bill_id, member_id, base_amount, usage_amount, total_amount)
        VALUES (?, ?, ?, ?, ?)
      `).run(billId, member.id, basePerMember, usageAmount, totalAmount);
    }
    
    const newBill = db.prepare('SELECT * FROM electricity_bills WHERE id = ?').get(billId);
    const splits = db.prepare(`
      SELECT bs.*, m.name as member_name
      FROM bill_splits bs
      JOIN members m ON bs.member_id = m.id
      WHERE bs.bill_id = ?
    `).all(billId);
    
    res.status(201).json({ 
      success: true, 
      data: { ...newBill, splits },
      message: '账单创建成功',
      warnings: validation.warnings || []
    });
    
  } catch (error) {
    console.error('创建账单失败:', error);
    res.status(500).json({ success: false, message: '创建账单失败' });
  }
});

router.put('/:id/recalculate', (req, res) => {
  try {
    const { rule_id, force = false } = req.body;
    const db = getDb();
    
    const bill = db.prepare('SELECT * FROM electricity_bills WHERE id = ?').get(req.params.id);
    if (!bill) {
      return res.status(404).json({ success: false, message: '账单不存在' });
    }
    
    const hasPaid = db.prepare(
      'SELECT COUNT(*) as count FROM bill_splits WHERE bill_id = ? AND paid = 1'
    ).get(req.params.id);
    
    if (hasPaid.count > 0 && !force) {
      return res.status(400).json({ 
        success: false, 
        message: '该账单已有成员付款，重新计算可能影响已付款记录。使用force=true强制重新计算',
        code: 'HAS_PAID_RECORDS'
      });
    }
    
    let rule;
    if (rule_id) {
      rule = db.prepare('SELECT * FROM split_rules WHERE id = ?').get(rule_id);
      if (!rule) {
        return res.status(404).json({ success: false, message: '分摊规则不存在' });
      }
    } else {
      rule = getActiveSplitRule(db);
    }
    
    const usageRecords = db.prepare(
      'SELECT * FROM appliance_usage WHERE bill_id = ?'
    ).all(req.params.id);
    
    const memberUsageMap = {};
    let totalEstimatedKwh = 0;
    
    for (const usage of usageRecords) {
      if (!memberUsageMap[usage.member_id]) {
        memberUsageMap[usage.member_id] = 0;
      }
      memberUsageMap[usage.member_id] += usage.estimated_kwh;
      totalEstimatedKwh += usage.estimated_kwh;
    }
    
    const activeMembers = db.prepare(
      'SELECT * FROM members WHERE is_active = 1'
    ).all();
    
    const baseShare = bill.total_amount * rule.base_ratio;
    const usageShare = bill.total_amount * rule.usage_ratio;
    const basePerMember = activeMembers.length > 0 ? baseShare / activeMembers.length : 0;
    
    db.prepare('DELETE FROM bill_splits WHERE bill_id = ?').run(req.params.id);
    
    for (const member of activeMembers) {
      const memberEstimated = memberUsageMap[member.id] || 0;
      const usageRatio = totalEstimatedKwh > 0 ? memberEstimated / totalEstimatedKwh : (1 / activeMembers.length);
      
      const usageAmount = usageShare * usageRatio;
      const totalAmount = basePerMember + usageAmount;
      
      db.prepare(`
        INSERT INTO bill_splits 
        (bill_id, member_id, base_amount, usage_amount, total_amount, recalculated_at)
        VALUES (?, ?, ?, ?, ?, datetime('now'))
      `).run(req.params.id, member.id, basePerMember, usageAmount, totalAmount);
    }
    
    const newSplits = db.prepare(`
      SELECT bs.*, m.name as member_name
      FROM bill_splits bs
      JOIN members m ON bs.member_id = m.id
      WHERE bs.bill_id = ?
    `).all(req.params.id);
    
    res.json({ 
      success: true, 
      message: '账单已重新计算',
      data: {
        bill_id: bill.id,
        rule_applied: rule,
        splits: newSplits
      }
    });
    
  } catch (error) {
    console.error('重新计算失败:', error);
    res.status(500).json({ success: false, message: '重新计算失败' });
  }
});

router.put('/:id/pay', (req, res) => {
  try {
    const { member_id } = req.body;
    const db = getDb();
    
    const bill = db.prepare('SELECT * FROM electricity_bills WHERE id = ?').get(req.params.id);
    if (!bill) {
      return res.status(404).json({ success: false, message: '账单不存在' });
    }
    
    const updateQuery = member_id 
      ? 'UPDATE bill_splits SET paid = 1, paid_at = datetime("now") WHERE bill_id = ? AND member_id = ?'
      : 'UPDATE bill_splits SET paid = 1, paid_at = datetime("now") WHERE bill_id = ?';
    
    const result = member_id 
      ? db.prepare(updateQuery).run(req.params.id, member_id)
      : db.prepare(updateQuery).run(req.params.id);
    
    res.json({ 
      success: true, 
      message: member_id ? '成员付款已标记' : '所有成员付款已标记',
      updated: result.changes
    });
    
  } catch (error) {
    console.error('标记付款失败:', error);
    res.status(500).json({ success: false, message: '标记付款失败' });
  }
});

router.get('/unpaid/summary', (req, res) => {
  try {
    const db = getDb();
    const unpaid = db.prepare(`
      SELECT 
        m.id as member_id,
        m.name as member_name,
        m.room_number,
        COUNT(bs.id) as unpaid_bills_count,
        SUM(bs.total_amount) as total_unpaid_amount,
        GROUP_CONCAT(eb.month || '月' || eb.year) as unpaid_months,
        GROUP_CONCAT(eb.id) as unpaid_bill_ids
      FROM bill_splits bs
      JOIN members m ON bs.member_id = m.id
      JOIN electricity_bills eb ON bs.bill_id = eb.id
      WHERE bs.paid = 0 AND m.is_active = 1
      GROUP BY m.id
      ORDER BY total_unpaid_amount DESC
    `).all();
    
    res.json({ success: true, data: unpaid });
  } catch (error) {
    console.error('获取欠费统计失败:', error);
    res.status(500).json({ success: false, message: '获取欠费统计失败' });
  }
});

router.post('/unpaid/send-reminder', (req, res) => {
  try {
    const { member_id, bill_id, message, force = false } = req.body;
    const db = getDb();
    
    if (!member_id) {
      return res.status(400).json({ success: false, message: '缺少成员ID' });
    }
    
    const member = db.prepare('SELECT * FROM members WHERE id = ?').get(member_id);
    if (!member) {
      return res.status(404).json({ success: false, message: '成员不存在' });
    }
    
    if (!force) {
      const lastReminder = db.prepare(`
        SELECT * FROM reminder_logs 
        WHERE member_id = ? 
        ORDER BY sent_at DESC 
        LIMIT 1
      `).get(member_id);
      
      if (lastReminder) {
        const lastSent = new Date(lastReminder.sent_at);
        const now = new Date();
        const hoursDiff = (now - lastSent) / (1000 * 60 * 60);
        
        if (hoursDiff < REMINDER_COOLDOWN_HOURS) {
          const remainingHours = Math.ceil(REMINDER_COOLDOWN_HOURS - hoursDiff);
          return res.status(429).json({ 
            success: false, 
            message: `提醒发送过于频繁，请在${remainingHours}小时后再试`,
            code: 'RATE_LIMITED',
            data: {
              last_sent: lastReminder.sent_at,
              cooldown_hours: REMINDER_COOLDOWN_HOURS,
              remaining_hours: remainingHours
            }
          });
        }
      }
    }
    
    const insertLog = db.prepare(`
      INSERT INTO reminder_logs (member_id, bill_id, reminder_type, message)
      VALUES (?, ?, 'unpaid', ?)
    `);
    
    const result = insertLog.run(member_id, bill_id || null, message || null);
    
    res.json({ 
      success: true, 
      message: '提醒已记录',
      data: {
        log_id: result.lastInsertRowid,
        member_name: member.name,
        cooldown_hours: REMINDER_COOLDOWN_HOURS
      }
    });
    
  } catch (error) {
    console.error('记录提醒失败:', error);
    res.status(500).json({ success: false, message: '记录提醒失败' });
  }
});

router.get('/unpaid/reminder-status/:memberId', (req, res) => {
  try {
    const db = getDb();
    const lastReminder = db.prepare(`
      SELECT * FROM reminder_logs 
      WHERE member_id = ? 
      ORDER BY sent_at DESC 
      LIMIT 1
    `).get(req.params.memberId);
    
    let canSend = true;
    let remainingHours = 0;
    
    if (lastReminder) {
      const lastSent = new Date(lastReminder.sent_at);
      const now = new Date();
      const hoursDiff = (now - lastSent) / (1000 * 60 * 60);
      
      if (hoursDiff < REMINDER_COOLDOWN_HOURS) {
        canSend = false;
        remainingHours = Math.ceil(REMINDER_COOLDOWN_HOURS - hoursDiff);
      }
    }
    
    res.json({ 
      success: true, 
      data: {
        can_send: canSend,
        cooldown_hours: REMINDER_COOLDOWN_HOURS,
        remaining_hours: remainingHours,
        last_reminder: lastReminder
      }
    });
    
  } catch (error) {
    console.error('获取提醒状态失败:', error);
    res.status(500).json({ success: false, message: '获取提醒状态失败' });
  }
});

router.get('/rules', (req, res) => {
  try {
    const db = getDb();
    const rules = db.prepare(
      'SELECT * FROM split_rules ORDER BY id DESC'
    ).all();
    
    res.json({ success: true, data: rules });
  } catch (error) {
    console.error('获取分摊规则失败:', error);
    res.status(500).json({ success: false, message: '获取分摊规则失败' });
  }
});

router.post('/rules', (req, res) => {
  try {
    const { base_ratio, usage_ratio, changed_by } = req.body;
    
    if (base_ratio === undefined || usage_ratio === undefined) {
      return res.status(400).json({ success: false, message: '缺少比例参数' });
    }
    
    if (Math.abs(base_ratio + usage_ratio - 1.0) > 0.001) {
      return res.status(400).json({ success: false, message: '两个比例之和必须等于1' });
    }
    
    const db = getDb();
    
    db.prepare('UPDATE split_rules SET is_active = 0 WHERE is_active = 1').run();
    
    const result = db.prepare(`
      INSERT INTO split_rules (base_ratio, usage_ratio, is_active, changed_by)
      VALUES (?, ?, 1, ?)
    `).run(base_ratio, usage_ratio, changed_by || null);
    
    res.status(201).json({ 
      success: true, 
      message: '分摊规则已更新',
      data: {
        id: result.lastInsertRowid,
        base_ratio,
        usage_ratio
      }
    });
    
  } catch (error) {
    console.error('更新分摊规则失败:', error);
    res.status(500).json({ success: false, message: '更新分摊规则失败' });
  }
});

router.get('/statistics/trend', (req, res) => {
  try {
    const db = getDb();
    const stats = db.prepare(`
      SELECT 
        eb.year,
        eb.month,
        eb.total_kwh,
        eb.total_amount,
        AVG(bs.total_amount) as avg_per_member
      FROM electricity_bills eb
      LEFT JOIN bill_splits bs ON eb.id = bs.bill_id
      GROUP BY eb.id
      ORDER BY eb.year, eb.month
    `).all();
    
    res.json({ success: true, data: stats });
  } catch (error) {
    console.error('获取用电趋势失败:', error);
    res.status(500).json({ success: false, message: '获取用电趋势失败' });
  }
});

module.exports = router;
