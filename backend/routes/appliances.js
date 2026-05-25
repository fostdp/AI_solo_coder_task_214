const express = require('express');
const router = express.Router();
const { getDb } = require('../models/database');

router.get('/', (req, res) => {
  try {
    const { category, common_only } = req.query;
    const db = getDb();
    
    let sql = 'SELECT * FROM appliance_library WHERE 1=1';
    const params = [];
    
    if (category) {
      sql += ' AND category = ?';
      params.push(category);
    }
    
    if (common_only === 'true') {
      sql += ' AND is_common = 1';
    }
    
    sql += ' ORDER BY sort_order ASC, name ASC';
    
    const appliances = db.prepare(sql).all(params);
    
    res.json({ success: true, data: appliances });
  } catch (error) {
    console.error('获取电器列表失败:', error);
    res.status(500).json({ success: false, message: '获取电器列表失败' });
  }
});

router.get('/categories', (req, res) => {
  try {
    const db = getDb();
    const categories = db.prepare(`
      SELECT DISTINCT category,
             (SELECT COUNT(*) FROM appliance_library al2 WHERE al2.category = al1.category) as count
      FROM appliance_library al1
      ORDER BY category
    `).all();
    
    res.json({ success: true, data: categories });
  } catch (error) {
    console.error('获取分类失败:', error);
    res.status(500).json({ success: false, message: '获取分类失败' });
  }
});

router.get('/:id', (req, res) => {
  try {
    const db = getDb();
    const appliance = db.prepare(
      'SELECT * FROM appliance_library WHERE id = ?'
    ).get(req.params.id);
    
    if (!appliance) {
      return res.status(404).json({ success: false, message: '电器不存在' });
    }
    
    res.json({ success: true, data: appliance });
  } catch (error) {
    console.error('获取电器详情失败:', error);
    res.status(500).json({ success: false, message: '获取电器详情失败' });
  }
});

router.post('/calculate-estimate', (req, res) => {
  try {
    const { appliances, price_per_kwh = 0.6, days_in_month = 30 } = req.body;
    
    if (!appliances || !Array.isArray(appliances)) {
      return res.status(400).json({ success: false, message: '缺少电器列表' });
    }
    
    const estimates = appliances.map(app => {
      const power = app.power_watts || app.typical_watts || 0;
      const hoursPerDay = app.hours_per_day || 0;
      const days = app.days_used || days_in_month;
      
      const kwhPerDay = (power * hoursPerDay) / 1000;
      const kwhPerMonth = kwhPerDay * days;
      const costPerMonth = kwhPerMonth * price_per_kwh;
      
      return {
        ...app,
        estimated_kwh: kwhPerMonth,
        estimated_cost: costPerMonth,
        kwh_per_day: kwhPerDay
      };
    });
    
    const totalKwh = estimates.reduce((sum, e) => sum + e.estimated_kwh, 0);
    const totalCost = estimates.reduce((sum, e) => sum + e.estimated_cost, 0);
    
    const avgDailyKwh = totalKwh / days_in_month;
    const avgDailyCost = avgDailyKwh * price_per_kwh;
    
    res.json({
      success: true,
      data: {
        estimates,
        summary: {
          total_kwh: totalKwh,
          total_cost: totalCost,
          avg_daily_kwh: avgDailyKwh,
          avg_daily_cost: avgDailyCost,
          price_per_kwh,
          days_in_month
        }
      }
    });
    
  } catch (error) {
    console.error('计算预估电费失败:', error);
    res.status(500).json({ success: false, message: '计算预估电费失败' });
  }
});

router.post('/quick-add', (req, res) => {
  try {
    const { 
      name, 
      category, 
      power_min_watts, 
      power_max_watts, 
      typical_watts,
      description,
      icon
    } = req.body;
    
    if (!name || !category || power_min_watts === undefined) {
      return res.status(400).json({ success: false, message: '缺少必要参数' });
    }
    
    const db = getDb();
    
    const result = db.prepare(`
      INSERT INTO appliance_library 
      (name, category, power_min_watts, power_max_watts, typical_watts, description, icon, is_common)
      VALUES (?, ?, ?, ?, ?, ?, ?, 0)
    `).run([
      name, 
      category, 
      power_min_watts, 
      power_max_watts || power_min_watts, 
      typical_watts || power_min_watts,
      description || null,
      icon || null
    ]);
    
    const newAppliance = db.prepare(
      'SELECT * FROM appliance_library WHERE id = ?'
    ).get(result.lastInsertRowid);
    
    res.status(201).json({ 
      success: true, 
      data: newAppliance, 
      message: '电器添加成功' 
    });
    
  } catch (error) {
    console.error('添加电器失败:', error);
    res.status(500).json({ success: false, message: '添加电器失败' });
  }
});

module.exports = router;
