const express = require('express');
const router = express.Router();
const { getDb } = require('../models/database');

function parseMeterQR(rawData) {
  if (!rawData) return null;
  
  const parsed = {
    raw: rawData,
    reading: null,
    room_number: null,
    meter_id: null,
    date: null,
  };
  
  if (typeof rawData === 'number') {
    parsed.reading = rawData;
    return parsed;
  }
  
  const strData = String(rawData).trim();
  
  const numMatch = strData.match(/[\d]+(\.\d+)?/);
  if (numMatch) {
    parsed.reading = parseFloat(numMatch[0]);
  }
  
  const roomMatch = strData.match(/(\d{3,4})/);
  if (roomMatch) {
    parsed.room_number = roomMatch[1];
  }
  
  const dateMatch = strData.match(/(\d{4}[-/]\d{1,2}[-/]\d{1,2})/);
  if (dateMatch) {
    parsed.date = dateMatch[1];
  }
  
  return parsed;
}

router.post('/scan', (req, res) => {
  try {
    const { 
      qr_code, 
      raw_data, 
      room_number, 
      reading_value,
      scanned_by 
    } = req.body;
    
    const rawInput = qr_code || raw_data;
    
    if (!rawInput && reading_value === undefined) {
      return res.status(400).json({ success: false, message: '缺少扫码数据或读数' });
    }
    
    const parsed = parseMeterQR(rawInput);
    const finalReading = reading_value !== undefined ? parseFloat(reading_value) : parsed?.reading;
    
    if (finalReading === null || finalReading === undefined || isNaN(finalReading)) {
      return res.status(400).json({ success: false, message: '无法解析电表读数' });
    }
    
    const db = getDb();
    const finalRoom = room_number || parsed?.room_number;
    
    let dormitory_id = null;
    if (finalRoom) {
      const dorm = db.prepare(
        'SELECT * FROM dormitories WHERE room_number = ?'
      ).get(finalRoom);
      if (dorm) dormitory_id = dorm.id;
    }
    
    const result = db.prepare(`
      INSERT INTO meter_scan_logs 
      (dormitory_id, room_number, qr_code, reading_value, scanned_by, status, raw_data)
      VALUES (?, ?, ?, ?, ?, 'success', ?)
    `).run([
      dormitory_id,
      finalRoom || null,
      qr_code || null,
      finalReading,
      scanned_by || null,
      rawInput || null
    ]);
    
    const scanLog = db.prepare(
      'SELECT * FROM meter_scan_logs WHERE id = ?'
    ).get(result.lastInsertRowid);
    
    res.status(201).json({ 
      success: true, 
      data: {
        ...scanLog,
        parsed: parsed
      },
      message: '扫码记录已保存'
    });
    
  } catch (error) {
    console.error('保存扫码记录失败:', error);
    res.status(500).json({ success: false, message: '保存扫码记录失败' });
  }
});

router.post('/parse', (req, res) => {
  try {
    const { qr_code, raw_data } = req.body;
    const rawInput = qr_code || raw_data;
    
    if (!rawInput) {
      return res.status(400).json({ success: false, message: '缺少扫码数据' });
    }
    
    const parsed = parseMeterQR(rawInput);
    
    if (parsed.reading === null) {
      return res.status(400).json({ 
        success: false, 
        message: '无法解析电表读数，请手动输入',
        parsed
      });
    }
    
    res.json({ 
      success: true, 
      data: parsed,
      message: '解析成功'
    });
    
  } catch (error) {
    console.error('解析二维码失败:', error);
    res.status(500).json({ success: false, message: '解析二维码失败' });
  }
});

router.get('/history', (req, res) => {
  try {
    const { room_number, limit = 50 } = req.query;
    const db = getDb();
    
    let sql = `
      SELECT msl.*,
             m.name as scanned_by_name,
             d.building, d.floor
      FROM meter_scan_logs msl
      LEFT JOIN members m ON msl.scanned_by = m.id
      LEFT JOIN dormitories d ON msl.dormitory_id = d.id
      WHERE 1=1
    `;
    const params = [];
    
    if (room_number) {
      sql += ' AND msl.room_number = ?';
      params.push(room_number);
    }
    
    sql += ' ORDER BY msl.scan_time DESC LIMIT ?';
    params.push(parseInt(limit));
    
    const logs = db.prepare(sql).all(params);
    
    res.json({ success: true, data: logs });
  } catch (error) {
    console.error('获取扫码历史失败:', error);
    res.status(500).json({ success: false, message: '获取扫码历史失败' });
  }
});

router.get('/last-reading/:roomNumber', (req, res) => {
  try {
    const db = getDb();
    const lastReading = db.prepare(`
      SELECT reading_value, scan_time
      FROM meter_scan_logs
      WHERE room_number = ? OR dormitory_id = (SELECT id FROM dormitories WHERE room_number = ? LIMIT 1)
      ORDER BY scan_time DESC
      LIMIT 1
    `).get([req.params.roomNumber, req.params.roomNumber]);
    
    res.json({ 
      success: true, 
      data: lastReading || { reading_value: null, scan_time: null }
    });
  } catch (error) {
    console.error('获取上次读数失败:', error);
    res.status(500).json({ success: false, message: '获取上次读数失败' });
  }
});

module.exports = router;
