const express = require('express');
const router = express.Router();
const { getDb } = require('../models/database');

router.get('/', (req, res) => {
  try {
    const db = getDb();
    const members = db.prepare(`
      SELECT m.*, 
             COALESCE(SUM(CASE WHEN bs.paid = 0 THEN bs.total_amount ELSE 0 END), 0) as unpaid_amount
      FROM members m
      LEFT JOIN bill_splits bs ON m.id = bs.member_id
      WHERE m.is_active = 1
      GROUP BY m.id
      ORDER BY m.id
    `).all();
    
    res.json({ success: true, data: members });
  } catch (error) {
    console.error('获取成员失败:', error);
    res.status(500).json({ success: false, message: '获取成员失败' });
  }
});

router.get('/:id', (req, res) => {
  try {
    const db = getDb();
    const member = db.prepare('SELECT * FROM members WHERE id = ?').get(req.params.id);
    
    if (!member) {
      return res.status(404).json({ success: false, message: '成员不存在' });
    }
    
    res.json({ success: true, data: member });
  } catch (error) {
    console.error('获取成员详情失败:', error);
    res.status(500).json({ success: false, message: '获取成员详情失败' });
  }
});

router.post('/', (req, res) => {
  try {
    const { name, room_number } = req.body;
    
    if (!name) {
      return res.status(400).json({ success: false, message: '成员姓名不能为空' });
    }
    
    const db = getDb();
    const result = db.prepare(
      'INSERT INTO members (name, room_number) VALUES (?, ?)'
    ).run(name, room_number || null);
    
    const newMember = db.prepare('SELECT * FROM members WHERE id = ?').get(result.lastInsertRowid);
    
    res.status(201).json({ success: true, data: newMember, message: '成员添加成功' });
  } catch (error) {
    console.error('添加成员失败:', error);
    res.status(500).json({ success: false, message: '添加成员失败' });
  }
});

router.put('/:id', (req, res) => {
  try {
    const { name, room_number, is_active } = req.body;
    const db = getDb();
    
    const member = db.prepare('SELECT * FROM members WHERE id = ?').get(req.params.id);
    if (!member) {
      return res.status(404).json({ success: false, message: '成员不存在' });
    }
    
    db.prepare(
      'UPDATE members SET name = ?, room_number = ?, is_active = ? WHERE id = ?'
    ).run(
      name || member.name,
      room_number !== undefined ? room_number : member.room_number,
      is_active !== undefined ? is_active : member.is_active,
      req.params.id
    );
    
    const updatedMember = db.prepare('SELECT * FROM members WHERE id = ?').get(req.params.id);
    
    res.json({ success: true, data: updatedMember, message: '成员更新成功' });
  } catch (error) {
    console.error('更新成员失败:', error);
    res.status(500).json({ success: false, message: '更新成员失败' });
  }
});

router.delete('/:id', (req, res) => {
  try {
    const db = getDb();
    
    const member = db.prepare('SELECT * FROM members WHERE id = ?').get(req.params.id);
    if (!member) {
      return res.status(404).json({ success: false, message: '成员不存在' });
    }
    
    db.prepare('UPDATE members SET is_active = 0 WHERE id = ?').run(req.params.id);
    
    res.json({ success: true, message: '成员已删除' });
  } catch (error) {
    console.error('删除成员失败:', error);
    res.status(500).json({ success: false, message: '删除成员失败' });
  }
});

module.exports = router;
