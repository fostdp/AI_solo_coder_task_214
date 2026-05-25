import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from 'recharts';
import { billsApi } from '../services/api';

const COLORS = ['#667eea', '#764ba2', '#f093fb', '#f5576c', '#4facfe', '#00f2fe'];

function BillDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [bill, setBill] = useState(null);
  const [loading, setLoading] = useState(true);
  const [rules, setRules] = useState([]);
  const [activeRule, setActiveRule] = useState(null);
  const [showRuleModal, setShowRuleModal] = useState(false);
  const [recalculating, setRecalculating] = useState(false);

  useEffect(() => {
    loadBillDetail();
    loadRules();
  }, [id]);

  const loadBillDetail = async () => {
    try {
      const res = await billsApi.getById(id);
      setBill(res.data.data);
    } catch (error) {
      console.error('加载账单详情失败:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadRules = async () => {
    try {
      const res = await billsApi.getRules();
      const rulesData = res.data.data || [];
      setRules(rulesData);
      setActiveRule(rulesData.find(r => r.is_active) || rulesData[0] || null);
    } catch (error) {
      console.error('加载规则失败:', error);
    }
  };

  const handleMarkPaid = async (memberId) => {
    try {
      await billsApi.markPaid(id, memberId);
      loadBillDetail();
    } catch (error) {
      console.error('标记付款失败:', error);
      alert('标记失败');
    }
  };

  const handleMarkAllPaid = async () => {
    if (window.confirm('确定要将所有成员标记为已付款吗？')) {
      try {
        await billsApi.markAllPaid(id);
        loadBillDetail();
      } catch (error) {
        console.error('标记全部付款失败:', error);
        alert('标记失败');
      }
    }
  };

  const handleRecalculate = async (force = false) => {
    const hasPaid = bill.splits.some(s => s.paid);
    
    if (hasPaid && !force) {
      const confirmed = window.confirm(
        '该账单已有成员付款，重新计算可能影响已付款记录。是否继续？'
      );
      if (!confirmed) return;
    } else if (!window.confirm('确定要重新计算此账单的分摊吗？')) {
      return;
    }

    setRecalculating(true);
    try {
      await billsApi.recalculate(id, { force });
      alert('账单已重新计算！');
      loadBillDetail();
      setShowRuleModal(false);
    } catch (error) {
      console.error('重新计算失败:', error);
      
      if (error.response?.data?.code === 'HAS_PAID_RECORDS') {
        const confirmed = window.confirm(
          error.response.data.message + '\n\n是否强制重新计算？'
        );
        if (confirmed) {
          handleRecalculate(true);
        }
      } else {
        alert(error.response?.data?.message || '重新计算失败');
      }
    } finally {
      setRecalculating(false);
    }
  };

  if (loading) {
    return <div className="card"><p>加载中...</p></div>;
  }

  if (!bill) {
    return <div className="card"><p>账单不存在</p></div>;
  }

  const pieData = bill.splits.map(split => ({
    name: split.member_name,
    value: split.total_amount,
  }));

  const hasRecalculated = bill.splits.some(s => s.recalculated_at);

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
        <div>
          <h1 style={{ color: '#1a1a2e', marginBottom: '8px' }}>
            📄 {bill.month}月{bill.year} 账单详情
          </h1>
          {hasRecalculated && (
            <span className="badge badge-warning">已重新计算</span>
          )}
        </div>
        <div>
          <button 
            className="btn btn-secondary" 
            style={{ marginRight: '8px' }}
            onClick={() => navigate('/bills')}
          >
            ← 返回列表
          </button>
          <button 
            className="btn btn-secondary" 
            style={{ marginRight: '8px' }}
            onClick={() => setShowRuleModal(true)}
          >
            🔄 重新计算
          </button>
          {bill.splits.some(s => !s.paid) && (
            <button 
              className="btn btn-success"
              onClick={handleMarkAllPaid}
            >
              ✅ 全部标记已付款
            </button>
          )}
        </div>
      </div>

      {activeRule && (
        <div className="card" style={{ marginBottom: '24px', padding: '16px', background: '#f8f9fa' }}>
        <h4 style={{ marginBottom: '8px' }}>📋 当前分摊规则</h4>
        <p>
          基础分摊: <strong>{(activeRule.base_ratio * 100}%</strong> | 
          使用分摊: <strong>{(activeRule.usage_ratio * 100)}%</strong>
          {activeRule.changed_by && (
            <span style={{ marginLeft: '16px', color: '#666' }}>
              (由 {activeRule.changed_by} 更新)
            </span>
          )}
        </p>
      </div>
      )}

      <div className="card">
        <h2>💡 账单基本信息</h2>
        <div className="grid-2">
          <div>
            <p><strong>月份：</strong>{bill.month}月{bill.year}</p>
            <p><strong>上期读数：</strong>{bill.previous_reading}</p>
            <p><strong>本期读数：</strong>{bill.current_reading}</p>
          </div>
          <div>
            <p><strong>用电总量：</strong>{bill.total_kwh} 度</p>
            <p><strong>电费单价：</strong>¥{bill.price_per_kwh}/度</p>
            <p style={{ fontSize: '1.5rem', color: '#667eea', fontWeight: 'bold' }}>
              <strong>总金额：</strong>¥{bill.total_amount.toFixed(2)}
            </p>
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h2>💰 分摊明细</h2>
          <table>
            <thead>
              <tr>
                <th>成员</th>
                <th>基础费用({(activeRule?.base_ratio * 100 || 30)}%)</th>
                <th>使用费用({(activeRule?.usage_ratio * 100 || 70)}%)</th>
                <th>应付金额</th>
                <th>状态</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {bill.splits.map((split) => (
                <tr key={split.id}>
                  <td><strong>{split.member_name}</strong></td>
                  <td>¥{split.base_amount.toFixed(2)}</td>
                  <td>¥{split.usage_amount.toFixed(2)}</td>
                  <td style={{ fontWeight: 'bold', color: '#667eea' }}>
                    ¥{split.total_amount.toFixed(2)}
                  </td>
                  <td>
                    {split.paid ? (
                      <span className="badge badge-success">已付款</span>
                    ) : (
                      <span className="badge badge-danger">未付款</span>
                    )}
                  </td>
                  <td>
                    {!split.paid && (
                      <button 
                        className="btn btn-success"
                        onClick={() => handleMarkPaid(split.member_id)}
                      >
                        标记已付
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="card">
          <h2>📊 分摊比例</h2>
          <div className="chart-container">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                  outerRadius={80}
                  fill="#8884d8"
                  dataKey="value"
                >
                  {pieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(value) => `¥${value.toFixed(2)}`} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {bill.usage && bill.usage.length > 0 && (
        <div className="card">
          <h2>🔌 电器使用记录</h2>
          <table>
            <thead>
              <tr>
                <th>成员</th>
                <th>电器名称</th>
                <th>功率(W)</th>
                <th>每天使用(小时)</th>
                <th>使用天数</th>
                <th>预估用电量</th>
              </tr>
            </thead>
            <tbody>
              {bill.usage.map((usage) => (
                <tr key={usage.id}>
                  <td><strong>{usage.member_name}</strong></td>
                  <td>{usage.appliance_name}</td>
                  <td>{usage.power_watts}W</td>
                  <td>{usage.hours_per_day}h</td>
                  <td>{usage.days_used}天</td>
                  <td style={{ color: '#667eea' }}>
                    {usage.estimated_kwh.toFixed(2)} 度
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showRuleModal && (
        <div className="modal-overlay" onClick={() => setShowRuleModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>🔄 重新计算分摊</h3>
            
            <div style={{ marginBottom: '16px' }}>
              <h4 style={{ marginBottom: '8px' }}>当前生效的分摊规则：</h4>
              {activeRule && (
                <div style={{ padding: '12px', background: '#f8f9fa', borderRadius: '8px' }}>
                  <p>
                    基础分摊: <strong>{(activeRule.base_ratio * 100}%</strong> &nbsp;|&nbsp;
                    使用分摊: <strong>{(activeRule.usage_ratio * 100}%</strong>
                  </p>
                </div>
              )}
            </div>

            {rules.length > 1 && (
              <div style={{ marginBottom: '16px' }}>
                <h4 style={{ marginBottom: '8px' }}>历史规则：</h4>
                <div style={{ maxHeight: '150px', overflowY: 'auto' }}>
                  {rules.map(rule => (
                    <div 
                      key={rule.id}
                      style={{ 
                        padding: '8px 12px, marginBottom: '4px', 
                        background: rule.is_active ? '#e7f5ff' : '#f8f9fa',
                        borderRadius: '4px',
                        border: rule.is_active ? '1px solid #667eea' : 'none'
                      }}
                    >
                      规则 #{rule.id}: 基础{(rule.base_ratio * 100}% / 使用{(rule.usage_ratio * 100)}%
                      {rule.is_active && <span style={{ marginLeft: '8px', color: '#667eea' }}>(当前)</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div style={{ background: '#fff3cd', padding: '12px', borderRadius: '8px', marginBottom: '16px' }}>
              <p style={{ color: '#856404', margin: 0 }}>
                ⚠️ 重新计算将删除当前分摊记录，根据当前生效的规则重新计算。
              </p>
            </div>

            <div className="modal-actions">
              <button 
                type="button" 
                className="btn btn-secondary"
                onClick={() => setShowRuleModal(false)}
              >
                取消
              </button>
              <button 
                className="btn btn-primary"
                onClick={() => handleRecalculate(false)}
                disabled={recalculating}
              >
                {recalculating ? '计算中...' : '确认重新计算'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default BillDetail;
