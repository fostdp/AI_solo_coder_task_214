import React, { useState, useEffect } from 'react';
import { appliancesApi } from '../services/api';

function Estimate() {
  const [appliances, setAppliances] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedAppliances, setSelectedAppliances] = useState([]);
  const [result, setResult] = useState(null);
  const [pricePerKwh, setPricePerKwh] = useState(0.55);
  const [days, setDays] = useState(30);

  useEffect(() => {
    loadAppliances();
  }, []);

  const loadAppliances = async () => {
    try {
      const res = await appliancesApi.getAll({ common_only: true });
      setAppliances(res.data.data || []);
    } catch (error) {
      console.error('加载电器失败:', error);
    } finally {
      setLoading(false);
    }
  };

  const addAppliance = (appliance) => {
    const existing = selectedAppliances.find(a => a.appliance_id === appliance.id);
    if (existing) return;
    setSelectedAppliances([
      ...selectedAppliances,
      {
        appliance_id: appliance.id,
        name: appliance.name,
        typical_watts: appliance.typical_watts,
        daily_hours: 2,
        quantity: 1,
      },
    ]);
  };

  const updateAppliance = (index, field, value) => {
    const updated = [...selectedAppliances];
    updated[index][field] = field === 'quantity' ? parseInt(value) || 1 : parseFloat(value) || 0;
    setSelectedAppliances(updated);
  };

  const removeAppliance = (index) => {
    const updated = selectedAppliances.filter((_, i) => i !== index);
    setSelectedAppliances(updated);
  };

  const calculateEstimate = async () => {
    if (selectedAppliances.length === 0) {
      alert('请先添加电器');
      return;
    }
    try {
      const res = await appliancesApi.calculateEstimate({
        price_per_kwh: pricePerKwh,
        days: days,
        appliances: selectedAppliances,
      });
      setResult(res.data.data);
    } catch (error) {
      console.error('计算失败:', error);
      alert(error.response?.data?.message || '计算失败');
    }
  };

  const getCategoryIcon = (category) => {
    const icons = {
      '电子设备': '💻',
      '制冷制热': '❄️',
      '厨房电器': '🍳',
      '照明': '💡',
      '个人护理': '💇',
      '洗衣设备': '🧺',
      '网络设备': '📡',
      '娱乐设备': '🎮',
      '生活电器': '🏠',
    };
    return icons[category] || '🔌';
  };

  const groupedAppliances = appliances.reduce((acc, app) => {
    if (!acc[app.category]) acc[app.category] = [];
    acc[app.category].push(app);
    return acc;
  }, {});

  return (
    <div>
      <h1 style={{ color: '#1a1a2e', marginBottom: '24px' }}>💰 预计电费计算</h1>

      <div className="grid-2">
        <div className="card">
          <h3>📋 选择电器</h3>
          {loading ? (
            <p>加载中...</p>
          ) : (
            <div style={{ maxHeight: '500px', overflowY: 'auto' }}>
              {Object.entries(groupedAppliances).map(([category, apps]) => (
                <div key={category} style={{ marginBottom: '16px' }}>
                  <h4 style={{ color: '#667eea', marginBottom: '8px' }}>
                    {getCategoryIcon(category)} {category}
                  </h4>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {apps.map(app => {
                      const added = selectedAppliances.find(a => a.appliance_id === app.id);
                      return (
                        <button
                          key={app.id}
                          onClick={() => !added && addAppliance(app)}
                          disabled={!!added}
                          style={{
                            padding: '8px 12px',
                            border: added ? '1px solid #ddd' : '1px solid #667eea',
                            borderRadius: '4px',
                            background: added ? '#f5f5f5' : 'white',
                            color: added ? '#999' : '#667eea',
                            cursor: added ? 'not-allowed' : 'pointer',
                            fontSize: '14px',
                          }}
                        >
                          {app.icon || getCategoryIcon(category)} {app.name}
                          <span style={{ marginLeft: '4px', fontSize: '12px', opacity: 0.7 }}>
                            ({app.typical_watts}W)
                          </span>
                          {added && <span style={{ marginLeft: '4px' }}>✓</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          <div className="card">
            <h3>⚙️ 设置参数</h3>
            <div className="grid-2">
              <div className="form-group">
                <label>电费单价 (元/度)</label>
                <input
                  type="number"
                  step="0.01"
                  value={pricePerKwh}
                  onChange={(e) => setPricePerKwh(parseFloat(e.target.value) || 0)}
                />
              </div>
              <div className="form-group">
                <label>使用天数</label>
                <input
                  type="number"
                  value={days}
                  onChange={(e) => setDays(parseInt(e.target.value) || 30)}
                />
              </div>
            </div>
          </div>

          <div className="card">
            <h3>🧮 已选电器</h3>
            {selectedAppliances.length === 0 ? (
              <p style={{ textAlign: 'center', color: '#999', padding: '20px' }}>
                请从左侧选择电器添加
              </p>
            ) : (
              <div style={{ marginBottom: '16px' }}>
                <table>
                  <thead>
                    <tr>
                      <th>电器</th>
                      <th>功率</th>
                      <th>数量</th>
                      <th>日使用小时</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedAppliances.map((app, index) => (
                      <tr key={index}>
                        <td><strong>{app.name}</strong></td>
                        <td>{app.typical_watts}W</td>
                        <td>
                          <input
                            type="number"
                            min="1"
                            value={app.quantity}
                            onChange={(e) => updateAppliance(index, 'quantity', e.target.value)}
                            style={{ width: '60px', padding: '4px' }}
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            min="0"
                            max="24"
                            step="0.5"
                            value={app.daily_hours}
                            onChange={(e) => updateAppliance(index, 'daily_hours', e.target.value)}
                            style={{ width: '70px', padding: '4px' }}
                          />
                        </td>
                        <td>
                          <button
                            onClick={() => removeAppliance(index)}
                            style={{ color: '#e74c3c', border: 'none', background: 'none', cursor: 'pointer' }}
                          >
                            ✕
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <button
              className="btn btn-primary"
              onClick={calculateEstimate}
              disabled={selectedAppliances.length === 0}
              style={{ width: '100%' }}
            >
              🔢 计算预计电费
            </button>
          </div>
        </div>
      </div>

      {result && (
        <div className="card" style={{ marginTop: '24px' }}>
          <h3>📊 计算结果</h3>
          <div className="grid-3" style={{ marginBottom: '24px' }}>
            <div style={{ padding: '20px', background: '#f8f9fa', borderRadius: '8px', textAlign: 'center' }}>
              <div style={{ fontSize: '32px', fontWeight: 'bold', color: '#667eea' }}>
                {result.total_kwh?.toFixed(2) || 0}
              </div>
              <div style={{ color: '#666', marginTop: '4px' }}>总用电量 (度)</div>
            </div>
            <div style={{ padding: '20px', background: '#f8f9fa', borderRadius: '8px', textAlign: 'center' }}>
              <div style={{ fontSize: '32px', fontWeight: 'bold', color: '#28a745' }}>
                ¥ {result.total_cost?.toFixed(2) || 0}
              </div>
              <div style={{ color: '#666', marginTop: '4px' }}>预计总电费</div>
            </div>
            <div style={{ padding: '20px', background: '#f8f9fa', borderRadius: '8px', textAlign: 'center' }}>
              <div style={{ fontSize: '24px', fontWeight: 'bold', color: '#17a2b8' }}>
                ¥ {(result.total_cost / 30)?.toFixed(2) || 0}
              </div>
              <div style={{ color: '#666', marginTop: '4px' }}>日均电费</div>
            </div>
          </div>

          <h4>📋 电器明细</h4>
          <table>
            <thead>
              <tr>
                <th>电器</th>
                <th>功率</th>
                <th>数量</th>
                <th>日时长</th>
                <th>日用电量</th>
                <th>周期用电量</th>
                <th>预计电费</th>
              </tr>
            </thead>
            <tbody>
              {result.breakdown?.map((item, index) => (
                <tr key={index}>
                  <td><strong>{item.name}</strong></td>
                  <td>{item.typical_watts}W</td>
                  <td>{item.quantity}</td>
                  <td>{item.daily_hours}h</td>
                  <td>{item.daily_kwh?.toFixed(3)} 度</td>
                  <td>{item.period_kwh?.toFixed(2)} 度</td>
                  <td style={{ color: '#28a745', fontWeight: 'bold' }}>¥ {item.cost?.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div style={{ marginTop: '20px', padding: '16px', background: '#fff3cd', borderRadius: '8px' }}>
            <strong>💡 省电建议：</strong>
            <ul style={{ marginTop: '8px' }}>
              <li>减少大功率电器使用时间（空调、电暖器等）</li>
              <li>不用时关闭电器，避免待机耗电</li>
              <li>优先使用LED节能灯具</li>
              <li>合理设置空调温度（夏季26°C，冬季20°C）</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}

export default Estimate;
