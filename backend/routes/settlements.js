const express = require('express');
const router = express.Router();
const { getDb } = require('../models/database');

const REWARD_CONFIG = {
  1: { type: 'discount', value: 50, description: '下月电费减免50元' },
  2: { type: 'discount', value: 30, description: '下月电费减免30元' },
  3: { type: 'discount', value: 20, description: '下月电费减免20元' },
  top10: { type: 'praise', value: 0, description: '通报表扬' }
};

router.get('/', (req, res) => {
  try {
    const { status, year, month } = req.query;
    const db = getDb();
    
    let sql = `
      SELECT sr.*,
             eb.month, eb.year,
             eb.total_kwh,
             eb.total_amount as bill_total
      FROM settlement_records sr
      JOIN electricity_bills eb ON sr.bill_id = eb.id
      WHERE 1=1
    `;
    const params = [];
    
    if (status) {
      sql += ' AND sr.status = ?';
      params.push(status);
    }
    
    if (year) {
      sql += ' AND eb.year = ?';
      params.push(parseInt(year));
    }
    
    if (month) {
      sql += ' AND eb.month = ?';
      params.push(month);
    }
    
    sql += ' ORDER BY eb.year DESC, eb.month DESC, sr.id DESC';
    
    const settlements = db.prepare(sql).all(params);
    
    res.json({ success: true, data: settlements });
  } catch (error) {
    console.error('获取结算记录失败:', error);
    res.status(500).json({ success: false, message: '获取结算记录失败' });
  }
});

router.get('/:id', (req, res) => {
  try {
    const db = getDb();
    const settlement = db.prepare(`
      SELECT sr.*,
             eb.month, eb.year,
             eb.total_kwh,
             eb.total_amount as bill_total
      FROM settlement_records sr
      JOIN electricity_bills eb ON sr.bill_id = eb.id
      WHERE sr.id = ?
    `).get(req.params.id);
    
    if (!settlement) {
      return res.status(404).json({ success: false, message: '结算记录不存在' });
    }
    
    const splits = db.prepare(`
      SELECT bs.*, m.name as member_name, m.room_number
      FROM bill_splits bs
      JOIN members m ON bs.member_id = m.id
      WHERE bs.bill_id = ?
    `).all(settlement.bill_id);
    
    const payments = db.prepare(`
      SELECT pr.*, m.name as member_name
      FROM payment_records pr
      JOIN members m ON pr.member_id = m.id
      WHERE pr.bill_id = ?
    `).all(settlement.bill_id);
    
    res.json({ 
      success: true, 
      data: { ...settlement, splits, payments }
    });
  } catch (error) {
    console.error('获取结算详情失败:', error);
    res.status(500).json({ success: false, message: '获取结算详情失败' });
  }
});

router.post('/create', (req, res) => {
  try {
    const { bill_id, dormitory_id, room_number } = req.body;
    
    if (!bill_id) {
      return res.status(400).json({ success: false, message: '缺少账单ID' });
    }
    
    const db = getDb();
    
    const bill = db.prepare('SELECT * FROM electricity_bills WHERE id = ?').get(bill_id);
    if (!bill) {
      return res.status(404).json({ success: false, message: '账单不存在' });
    }
    
    const existing = db.prepare(
      'SELECT * FROM settlement_records WHERE bill_id = ?'
    ).get(bill_id);
    
    if (existing) {
      return res.status(400).json({ success: false, message: '该账单已创建结算记录' });
    }
    
    const splits = db.prepare(
      'SELECT * FROM bill_splits WHERE bill_id = ?'
    ).all(bill_id);
    
    const paidSplits = splits.filter(s => s.paid);
    const collectedAmount = paidSplits.reduce((sum, s) => sum + s.total_amount, 0);
    const remainingAmount = bill.total_amount - collectedAmount;
    const status = Math.abs(remainingAmount) < 0.01 ? 'completed' : 'pending';
    
    const result = db.prepare(`
      INSERT INTO settlement_records 
      (bill_id, dormitory_id, room_number, settlement_type, total_usage_kwh, total_amount, 
       collected_amount, remaining_amount, status)
      VALUES (?, ?, ?, 'monthly', ?, ?, ?, ?, ?)
    `).run([
      bill_id,
      dormitory_id || null,
      room_number || null,
      bill.total_kwh,
      bill.total_amount,
      collectedAmount,
      remainingAmount,
      status
    ]);
    
    const newSettlement = db.prepare(`
      SELECT sr.*, eb.month, eb.year
      FROM settlement_records sr
      JOIN electricity_bills eb ON sr.bill_id = eb.id
      WHERE sr.id = ?
    `).get(result.lastInsertRowid);
    
    res.status(201).json({ 
      success: true, 
      data: newSettlement,
      message: status === 'completed' ? '结算已完成，款项全部收齐' : '结算已创建，部分款项待收'
    });
    
  } catch (error) {
    console.error('创建结算失败:', error);
    res.status(500).json({ success: false, message: '创建结算失败' });
  }
});

router.put('/:id/reconcile', (req, res) => {
  try {
    const { reconciled_by, notes } = req.body;
    const db = getDb();
    
    const settlement = db.prepare('SELECT * FROM settlement_records WHERE id = ?').get(req.params.id);
    if (!settlement) {
      return res.status(404).json({ success: false, message: '结算记录不存在' });
    }
    
    db.prepare(`
      UPDATE settlement_records 
      SET status = 'reconciled',
          reconciled_at = datetime('now'),
          reconciled_by = ?,
          notes = ?
      WHERE id = ?
    `).run([reconciled_by || null, notes || null, req.params.id]);
    
    const updated = db.prepare(`
      SELECT sr.*, eb.month, eb.year
      FROM settlement_records sr
      JOIN electricity_bills eb ON sr.bill_id = eb.id
      WHERE sr.id = ?
    `).get(req.params.id);
    
    res.json({ 
      success: true, 
      data: updated,
      message: '对账完成'
    });
    
  } catch (error) {
    console.error('对账失败:', error);
    res.status(500).json({ success: false, message: '对账失败' });
  }
});

router.get('/ranking/monthly', (req, res) => {
  try {
    const { year, month, limit = 10 } = req.query;
    const db = getDb();
    
    const queryYear = year ? parseInt(year) : new Date().getFullYear();
    const queryMonth = month || String(new Date().getMonth() + 1);
    
    const rankings = db.prepare(`
      SELECT 
        eb.id as bill_id,
        eb.year,
        eb.month,
        sr.dormitory_id,
        sr.room_number,
        eb.total_kwh as usage_kwh,
        d.capacity as member_count,
        CASE WHEN d.capacity > 0 THEN eb.total_kwh / d.capacity ELSE eb.total_kwh END as avg_usage_per_person
      FROM electricity_bills eb
      LEFT JOIN settlement_records sr ON eb.id = sr.bill_id
      LEFT JOIN dormitories d ON sr.dormitory_id = d.id OR sr.room_number = d.room_number
      WHERE eb.year = ? AND eb.month = ?
      ORDER BY avg_usage_per_person ASC, usage_kwh ASC
      LIMIT ?
    `).all([queryYear, queryMonth, parseInt(limit)]);
    
    let allBills = [];
    if (rankings.length === 0) {
      allBills = db.prepare(`
        SELECT 
          eb.id as bill_id,
          eb.year,
          eb.month,
          eb.total_kwh as usage_kwh
        FROM electricity_bills eb
        ORDER BY eb.year DESC, eb.month DESC
        LIMIT 12
      `).all();
    }
    
    res.json({ 
      success: true, 
      data: {
        rankings: rankings.map((r, idx) => ({
          ...r,
          rank: idx + 1,
          reward: idx < 3 ? REWARD_CONFIG[idx + 1] : (idx < 10 ? REWARD_CONFIG.top10 : null)
        })),
        year: queryYear,
        month: queryMonth,
        available_bills: allBills
      }
    });
    
  } catch (error) {
    console.error('获取排名失败:', error);
    res.status(500).json({ success: false, message: '获取排名失败' });
  }
});

router.get('/ranking/history', (req, res) => {
  try {
    const { dormitory_id, room_number, limit = 6 } = req.query;
    const db = getDb();
    
    let sql = `
      SELECT 
        eb.year,
        eb.month,
        eb.total_kwh as usage_kwh,
        sr.room_number
      FROM electricity_bills eb
      LEFT JOIN settlement_records sr ON eb.id = sr.bill_id
      WHERE 1=1
    `;
    const params = [];
    
    if (dormitory_id) {
      sql += ' AND sr.dormitory_id = ?';
      params.push(dormitory_id);
    }
    
    if (room_number) {
      sql += ' AND sr.room_number = ?';
      params.push(room_number);
    }
    
    sql += ' ORDER BY eb.year DESC, eb.month DESC LIMIT ?';
    params.push(parseInt(limit));
    
    const history = db.prepare(sql).all(params);
    
    res.json({ success: true, data: history });
  } catch (error) {
    console.error('获取历史数据失败:', error);
    res.status(500).json({ success: false, message: '获取历史数据失败' });
  }
});

router.post('/rewards/generate', (req, res) => {
  try {
    const { year, month, generated_by } = req.body;
    const db = getDb();
    
    const queryYear = year ? parseInt(year) : new Date().getFullYear();
    const queryMonth = month || String(new Date().getMonth() + 1);
    
    const existingRewards = db.prepare(`
      SELECT * FROM rank_rewards WHERE year = ? AND month = ?
    `).all([queryYear, queryMonth]);
    
    if (existingRewards.length > 0) {
      return res.status(400).json({ 
        success: false, 
        message: '该月奖励已生成',
        data: existingRewards
      });
    }
    
    const rankings = db.prepare(`
      SELECT 
        sr.dormitory_id,
        sr.room_number,
        eb.total_kwh as usage_kwh,
        d.capacity as member_count,
        CASE WHEN d.capacity > 0 THEN eb.total_kwh / d.capacity ELSE eb.total_kwh END as avg_usage_per_person
      FROM electricity_bills eb
      LEFT JOIN settlement_records sr ON eb.id = sr.bill_id
      LEFT JOIN dormitories d ON sr.dormitory_id = d.id OR sr.room_number = d.room_number
      WHERE eb.year = ? AND eb.month = ?
      ORDER BY avg_usage_per_person ASC
    `).all([queryYear, queryMonth]);
    
    if (rankings.length === 0) {
      return res.status(404).json({ success: false, message: '没有找到该月的数据' });
    }
    
    const avgUsage = rankings.reduce((sum, r) => sum + r.avg_usage_per_person, 0) / rankings.length;
    
    const rewards = rankings.map((r, idx) => {
      const rank = idx + 1;
      const savingsKwh = avgUsage - r.avg_usage_per_person;
      const savingsAmount = savingsKwh * 0.6;
      
      let reward = null;
      if (rank <= 3) {
        reward = REWARD_CONFIG[rank];
      } else if (rank <= 10 && savingsKwh > 0) {
        reward = REWARD_CONFIG.top10;
      }
      
      return {
        dormitory_id: r.dormitory_id,
        room_number: r.room_number,
        year: queryYear,
        month: parseInt(queryMonth),
        rank,
        usage_kwh: r.usage_kwh,
        avg_usage_per_person: r.avg_usage_per_person,
        savings_kwh: savingsKwh > 0 ? savingsKwh : 0,
        savings_amount: savingsAmount > 0 ? savingsAmount : 0,
        reward_type: reward?.type || null,
        reward_value: reward?.value || 0,
        reward_description: reward?.description || null
      };
    });
    
    const stmt = db.prepare(`
      INSERT INTO rank_rewards 
      (dormitory_id, room_number, year, month, rank, usage_kwh, avg_usage_per_person,
       savings_kwh, savings_amount, reward_type, reward_value, reward_description)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    
    for (const r of rewards) {
      stmt.run([
        r.dormitory_id, r.room_number, r.year, r.month, r.rank, r.usage_kwh,
        r.avg_usage_per_person, r.savings_kwh, r.savings_amount,
        r.reward_type, r.reward_value, r.reward_description
      ]);
    }
    
    res.json({ 
      success: true, 
      data: rewards,
      message: `已生成${rewards.length}个宿舍的奖励记录`
    });
    
  } catch (error) {
    console.error('生成奖励失败:', error);
    res.status(500).json({ success: false, message: '生成奖励失败' });
  }
});

router.get('/rewards', (req, res) => {
  try {
    const { year, month, room_number } = req.query;
    const db = getDb();
    
    let sql = `
      SELECT rr.*,
             d.building, d.floor, d.capacity
      FROM rank_rewards rr
      LEFT JOIN dormitories d ON rr.dormitory_id = d.id OR rr.room_number = d.room_number
      WHERE 1=1
    `;
    const params = [];
    
    if (year) {
      sql += ' AND rr.year = ?';
      params.push(parseInt(year));
    }
    
    if (month) {
      sql += ' AND rr.month = ?';
      params.push(parseInt(month));
    }
    
    if (room_number) {
      sql += ' AND rr.room_number = ?';
      params.push(room_number);
    }
    
    sql += ' ORDER BY rr.year DESC, rr.month DESC, rr.rank ASC';
    
    const rewards = db.prepare(sql).all(params);
    
    res.json({ success: true, data: rewards });
  } catch (error) {
    console.error('获取奖励记录失败:', error);
    res.status(500).json({ success: false, message: '获取奖励记录失败' });
  }
});

module.exports = router;
