import React, { useState, useEffect } from 'react';
import { appliancesApi } from '../services/api';

function Appliances() {
  const [appliances, setAppliances] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState('');
  const [commonOnly, setCommonOnly] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newAppliance, setNewAppliance] = useState({
    name: '',
    category: '',
    power_min_watts: '',
    power_max_watts: '',
    typical_watts: '',
    description: '',
  });

  useEffect(() => {
    loadData();
  }, [selectedCategory, commonOnly]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [appliancesRes, categoriesRes] = await Promise.all([
        appliancesApi.getAll({
          category: selectedCategory || undefined,
          common_only: commonOnly,
        }),
        appliancesApi.getCategories(),
      ]);
      setAppliances(appliancesRes.data.data || []);
      setCategories(categoriesRes.data.data || []);
    } catch (error) {
      console.error('加载数据失败:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleAddAppliance = async (e) => {
    e.preventDefault();
    try {
      await appliancesApi.quickAdd(newAppliance);
      setShowAddModal(false);
      setNewAppliance({
        name: '',
        category: '',
        power_min_watts: '',
        power_max_watts: '',
        typical_watts: '',
        description: '',
      });
      loadData();
      alert('电器添加成功！');
    } catch (error) {
      console.error('添加失败:', error);
      alert(error.response?.data?.message || '添加失败');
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

  if (loading) {
    return <div className="card"><p>加载中...</p></div>;
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
        <h1 style={{ color: '#1a1a2e' }}>🔌 电器功率库</h1>
        <button className="btn btn-primary" onClick={() => setShowAddModal(true)}>
          ➕ 添加电器
        </button>
      </div>

      <div className="card">
        <div style={{ display: 'flex', gap: '16px', marginBottom: '16px', flexWrap: 'wrap' }}>
          <div style={{ minWidth: '150px' }}>
            <label style={{ marginRight: '8px' }}>分类：</label>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              style={{ padding: '8px', borderRadius: '4px', border: '1px solid #ddd' }}
            >
              <option value="">全部分类</option>
              {categories.map(cat => (
                <option key={cat.category} value={cat.category}>
                  {getCategoryIcon(cat.category)} {cat.category} ({cat.count})
                </option>
              ))}
            </select>
          </div>
          <label>
            <input
              type="checkbox"
              checked={commonOnly}
              onChange={(e) => setCommonOnly(e.target.checked)}
              style={{ marginRight: '4px' }}
            />
            仅显示常用电器
          </label>
        </div>

        {appliances.length === 0 ? (
          <p style={{ textAlign: 'center', color: '#666', padding: '40px' }}>
            暂无电器数据
          </p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>图标</th>
                <th>名称</th>
                <th>分类</th>
                <th>功率范围</th>
                <th>典型功率</th>
                <th>描述</th>
                <th>常用</th>
              </tr>
            </thead>
            <tbody>
              {appliances.map((app) => (
                <tr key={app.id}>
                  <td>{app.icon || getCategoryIcon(app.category)}</td>
                  <td><strong>{app.name}</strong></td>
                  <td>{app.category}</td>
                  <td>
                    {app.power_min_watts} - {app.power_max_watts || app.power_min_watts}W
                  </td>
                  <td style={{ fontWeight: 'bold', color: '#667eea' }}>
                    {app.typical_watts}W
                  </td>
                  <td style={{ maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {app.description || '-'}
                  </td>
                  <td>
                    {app.is_common ? (
                      <span className="badge badge-success">是</span>
                    ) : (
                      <span className="badge badge-secondary">否</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="card">
        <h3>📚 快速参考</h3>
        <p style={{ color: '#666', marginBottom: '16px' }}>
          计算预估用电量公式：<code>功率(W) × 每天使用小时数 × 使用天数 ÷ 1000 = 用电量(度)</code>
        </p>
        <div className="grid-3">
          <div style={{ padding: '16px', background: '#f8f9fa', borderRadius: '8px' }}>
            <h4 style={{ marginBottom: '8px' }}>💻 电子设备</h4>
            <ul style={{ listStyle: 'none', padding: 0 }}>
              <li>笔记本：60-80W</li>
              <li>台式机：200-400W</li>
              <li>路由器：10-20W</li>
            </ul>
          </div>
          <div style={{ padding: '16px', background: '#f8f9fa', borderRadius: '8px' }}>
            <h4 style={{ marginBottom: '8px' }}>❄️ 制冷制热</h4>
            <ul style={{ listStyle: 'none', padding: 0 }}>
              <li>1匹空调：800-1200W</li>
              <li>电风扇：30-50W</li>
              <li>电暖器：1000-2000W</li>
            </ul>
          </div>
          <div style={{ padding: '16px', background: '#f8f9fa', borderRadius: '8px' }}>
            <h4 style={{ marginBottom: '8px' }}>💡 照明</h4>
            <ul style={{ listStyle: 'none', padding: 0 }}>
              <li>LED台灯：5-10W</li>
              <li>吸顶灯：20-40W</li>
              <li>小夜灯：1-3W</li>
            </ul>
          </div>
        </div>
      </div>

      {showAddModal && (
        <div className="modal-overlay" onClick={() => setShowAddModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>➕ 添加新电器</h3>
            <form onSubmit={handleAddAppliance}>
              <div className="form-group">
                <label>电器名称 *</label>
                <input
                  type="text"
                  value={newAppliance.name}
                  onChange={(e) => setNewAppliance({ ...newAppliance, name: e.target.value })}
                  required
                  placeholder="例如：游戏笔记本"
                />
              </div>
              <div className="form-group">
                <label>分类 *</label>
                <select
                  value={newAppliance.category}
                  onChange={(e) => setNewAppliance({ ...newAppliance, category: e.target.value })}
                  required
                >
                  <option value="">请选择分类</option>
                  {categories.map(cat => (
                    <option key={cat.category} value={cat.category}>
                      {cat.category}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid-2">
                <div className="form-group">
                  <label>最低功率(W) *</label>
                  <input
                    type="number"
                    value={newAppliance.power_min_watts}
                    onChange={(e) => setNewAppliance({ ...newAppliance, power_min_watts: e.target.value })}
                    required
                    placeholder="例如：50"
                  />
                </div>
                <div className="form-group">
                  <label>最高功率(W)</label>
                  <input
                    type="number"
                    value={newAppliance.power_max_watts}
                    onChange={(e) => setNewAppliance({ ...newAppliance, power_max_watts: e.target.value })}
                    placeholder="例如：100"
                  />
                </div>
              </div>
              <div className="form-group">
                <label>典型功率(W)</label>
                <input
                  type="number"
                  value={newAppliance.typical_watts}
                  onChange={(e) => setNewAppliance({ ...newAppliance, typical_watts: e.target.value })}
                  placeholder="默认使用最低功率"
                />
              </div>
              <div className="form-group">
                <label>描述</label>
                <input
                  type="text"
                  value={newAppliance.description}
                  onChange={(e) => setNewAppliance({ ...newAppliance, description: e.target.value })}
                  placeholder="可选：描述该电器"
                />
              </div>
              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setShowAddModal(false)}>
                  取消
                </button>
                <button type="submit" className="btn btn-primary">
                  添加电器
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default Appliances;
