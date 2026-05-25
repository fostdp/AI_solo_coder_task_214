const express = require('express');
const router = express.Router();
const { getDb } = require('../models/database');

const PAYMENT_METHODS = ['cash', 'wechat', 'alipay', 'bank_transfer', 'other'];

router.get('/', (req, res) => {
  try {
    const { bill_id, member_id, status } = req.query;
    const db = getDb();
    
    let sql = `
      SELECT pr.*,
             m.name as member_name,
             m.room_number,
             eb.month, eb.year,
             eb.total_amount as bill_total
      FROM payment_records pr
      JOIN members m ON pr.member_id = m.id
      JOIN electricity_bills eb ON pr.bill_id = eb.id
      WHERE 1=1
    `;
    const params = [];
    
    if (bill_id) {
      sql += ' AND pr.bill_id = ?';
      params.push(bill_id);
    }
    
    if (member_id) {
      sql += ' AND pr.member_id = ?';
      params.push(member_id);
    }
    
    if (status) {
      sql += ' AND pr.status = ?';
      params.push(status);
    }
    
    sql += ' ORDER BY pr.paid_at DESC';
    
    const payments = db.prepare(sql).all(params);
    
    res.json({ success: true, data: payments });
  } catch (error) {
    console.error('获取支付记录失败:', error);
    res.status(500).json({ success: false, message: '获取支付记录失败' });
  }
});

router.get('/:id', (req, res) => {
  try {
    const db = getDb();
    const payment = db.prepare(`
      SELECT pr.*,
             m.name as member_name,
             m.room_number,
             eb.month, eb.year
      FROM payment_records pr
      JOIN members m ON pr.member_id = m.id
      JOIN electricity_bills eb ON pr.bill_id = eb.id
      WHERE pr.id = ?
    `).get(req.params.id);
    
    if (!payment) {
      return res.status(404).json({ success: false, message: '支付记录不存在' });
    }
    
    res.json({ success: true, data: payment });
  } catch (error) {
    console.error('获取支付详情失败:', error);
    res.status(500).json({ success: false, message: '获取支付详情失败' });
  }
});

router.post('/', (req, res) => {
  try {
    const {
      bill_split_id,
      member_id,
      bill_id,
      amount,
      payment_method = 'cash',
      transaction_id,
      payer_name,
      notes
    } = req.body;
    
    if (!member_id || !bill_id || amount === undefined) {
      return res.status(400).json({ success: false, message: '缺少必要参数' });
    }
    
    if (!PAYMENT_METHODS.includes(payment_method)) {
      return res.status(400).json({ 
        success: false, 
        message: `支付方式无效，支持: ${PAYMENT_METHODS.join(', ')}` 
      });
    }
    
    const db = getDb();
    
    const billSplit = db.prepare(
      'SELECT * FROM bill_splits WHERE id = ? OR (bill_id = ? AND member_id = ?)'
    ).get([bill_split_id, bill_id, member_id]);
    
    if (!billSplit) {
      return res.status(404).json({ success: false, message: '分摊记录不存在' });
    }
    
    if (billSplit.paid) {
      return res.status(400).json({ success: false, message: '该成员已付款' });
    }
    
    if (Math.abs(parseFloat(amount) - billSplit.total_amount) > 0.01) {
      return res.status(400).json({ 
        success: false, 
        message: `支付金额与应付款不符，应付: ¥${billSplit.total_amount.toFixed(2)}` 
      });
    }
    
    const result = db.prepare(`
      INSERT INTO payment_records 
      (bill_split_id, member_id, bill_id, amount, payment_method, transaction_id, payer_name, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run([
      billSplit.id,
      member_id,
      bill_id,
      parseFloat(amount),
      payment_method,
      transaction_id || null,
      payer_name || null,
      notes || null
    ]);
    
    db.prepare(`
      UPDATE bill_splits 
      SET paid = 1, paid_at = datetime('now')
      WHERE id = ?
    `).run([billSplit.id]);
    
    const newPayment = db.prepare(`
      SELECT pr.*,
             m.name as member_name,
             eb.month, eb.year
      FROM payment_records pr
      JOIN members m ON pr.member_id = m.id
      JOIN electricity_bills eb ON pr.bill_id = eb.id
      WHERE pr.id = ?
    `).get(result.lastInsertRowid);
    
    res.status(201).json({ 
      success: true, 
      data: newPayment,
      message: '支付记录已保存'
    });
    
  } catch (error) {
    console.error('创建支付记录失败:', error);
    res.status(500).json({ success: false, message: '创建支付记录失败' });
  }
});

router.get('/methods/list', (req, res) => {
  res.json({
    success: true,
    data: PAYMENT_METHODS.map(method => ({
      code: method,
      name: {
        'cash': '现金',
        'wechat': '微信支付',
        'alipay': '支付宝',
        'bank_transfer': '银行转账',
        'other': '其他'
      }[method]
    }))
  });
});

router.get('/summary/monthly', (req, res) => {
  try {
    const { year, month } = req.query;
    const db = getDb();
    
    let sql = `
      SELECT 
        eb.year, eb.month,
        COUNT(DISTINCT pr.id) as payment_count,
        SUM(pr.amount) as total_collected,
        pr.payment_method,
        COUNT(DISTINCT pr.member_id) as member_count
      FROM payment_records pr
      JOIN electricity_bills eb ON pr.bill_id = eb.id
      WHERE 1=1
    `;
    const params = [];
    
    if (year) {
      sql += ' AND eb.year = ?';
      params.push(parseInt(year));
    }
    
    if (month) {
      sql += ' AND eb.month = ?';
      params.push(month);
    }
    
    sql += `
      GROUP BY eb.year, eb.month, pr.payment_method
      ORDER BY eb.year DESC, eb.month DESC
    `;
    
    const summary = db.prepare(sql).all(params);
    
    res.json({ success: true, data: summary });
  } catch (error) {
    console.error('获取支付汇总失败:', error);
    res.status(500).json({ success: false, message: '获取支付汇总失败' });
  }
});

module.exports = router;
