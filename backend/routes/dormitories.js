const express = require('express');
const router = express.Router();
const { getDb } = require('../models/database');

router.get('/', (req, res) => {
  try {
    const db = getDb();
    const dormitories = db.prepare(`
      SELECT d.*,
             COUNT(m.id) as member_count
      FROM dormitories d
      LEFT JOIN members m ON d.room_number = m.room_number AND m.is_active = 1
      GROUP BY d.id
      ORDER BY d.building, d.floor, d.room_number
    `).all();
    
    res.json({ success: true, data: dormitories });
  } catch (error) {
    console.error('获取宿舍列表失败:', error);
    res.status(500).json({ success: false, message: '获取宿舍列表失败' });
  }
});

router.get('/:id', (req, res) => {
  try {
    const db = getDb();
    const dormitory = db.prepare('SELECT * FROM dormitories WHERE id = ?').get(req.params.id);
    
    if (!dormitory) {
      return res.status(404).json({ success: false, message: '宿舍不存在' });
    }
    
    const members = db.prepare(`
      SELECT * FROM members 
      WHERE room_number = ? AND is_active = 1
      ORDER BY name
    `).all(dormitory.room_number);
    
    res.json({ success: true, data: { ...dormitory, members } });
  } catch (error) {
    console.error('获取宿舍详情失败:', error);
    res.status(500).json({ success: false, message: '获取宿舍详情失败' });
  }
});

router.post('/', (req, res) => {
  try {
    const { room_number, floor, building, capacity } = req.body;
    
    if (!room_number) {
      return res.status(400).json({ success: false, message: '宿舍号不能为空' });
    }
    
    const db = getDb();
    
    const existing = db.prepare(
      'SELECT * FROM dormitories WHERE room_number = ?'
    ).get(room_number);
    
    if (existing) {
      return res.status(400).json({ success: false, message: '该宿舍已存在' });
    }
    
    const result = db.prepare(`
      INSERT INTO dormitories (room_number, floor, building, capacity)
      VALUES (?, ?, ?, ?)
    `).run([room_number, floor || null, building || null, capacity || 4]);
    
    const newDorm = db.prepare(
      'SELECT * FROM dormitories WHERE id = ?'
    ).get(result.lastInsertRowid);
    
    res.status(201).json({ 
      success: true, 
      data: newDorm, 
      message: '宿舍添加成功' 
    });
    
  } catch (error) {
    console.error('添加宿舍失败:', error);
    res.status(500).json({ success: false, message: '添加宿舍失败' });
  }
});

module.exports = router;
