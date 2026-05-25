const express = require('express');
const router = express.Router();
const { getDb } = require('../models/database');

router.get('/', (req, res) => {
  try {
    const db = getDb();
    const usage = db.prepare(`
      SELECT au.*, 
             m.name as member_name,
             m.room_number,
             eb.month,
             eb.year
      FROM appliance_usage au
      JOIN members m ON au.member_id = m.id
      LEFT JOIN electricity_bills eb ON au.bill_id = eb.id
      ORDER BY au.created_at DESC
    `).all();
    
    res.json({ success: true, data: usage });
  } catch (error) {
    console.error('获取电器使用记录失败:', error);
    res.status(500).json({ success: false, message: '获取电器使用记录失败' });
  }
});

router.get('/member/:memberId', (req, res) => {
  try {
    const db = getDb();
    const usage = db.prepare(`
      SELECT au.*, eb.month, eb.year
      FROM appliance_usage au
      LEFT JOIN electricity_bills eb ON au.bill_id = eb.id
      WHERE au.member_id = ?
      ORDER BY au.created_at DESC
    `).all(req.params.memberId);
    
    res.json({ success: true, data: usage });
  } catch (error) {
    console.error('获取成员电器使用记录失败:', error);
    res.status(500).json({ success: false, message: '获取成员电器使用记录失败' });
  }
});

router.post('/', (req, res) => {
  try {
    const { member_id, appliance_name, power_watts, hours_per_day, days_used } = req.body;
    
    if (!member_id || !appliance_name || power_watts === undefined) {
      return res.status(400).json({ success: false, message: '缺少必要参数' });
    }
    
    const estimated_kwh = (power_watts * (hours_per_day || 0) * (days_used || 30)) / 1000;
    
    const db = getDb();
    const result = db.prepare(`
      INSERT INTO appliance_usage 
      (member_id, appliance_name, power_watts, hours_per_day, days_used, estimated_kwh)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(member_id, appliance_name, power_watts, hours_per_day || 0, days_used || 30, estimated_kwh);
    
    const newUsage = db.prepare('SELECT * FROM appliance_usage WHERE id = ?').get(result.lastInsertRowid);
    
    res.status(201).json({ 
      success: true, 
      data: newUsage, 
      message: '电器使用记录添加成功' 
    });
    
  } catch (error) {
    console.error('添加电器使用记录失败:', error);
    res.status(500).json({ success: false, message: '添加电器使用记录失败' });
  }
});

module.exports = router;
