import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { membersApi, billsApi } from '../services/api';

function CreateBill() {
  const navigate = useNavigate();
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [billData, setBillData] = useState({
    month: String(new Date().getMonth() + 1),
    year: new Date().getFullYear(),
    previous_reading: '',
    current_reading: '',
    price_per_kwh: 0.6,
  });
  const [usageRecords, setUsageRecords] = useState([]);
  const [newUsage, setNewUsage] = useState({
    member_id: '',
    appliance_name: '',
    power_watts: '',
    hours_per_day: '',
    days_used: 30,
  });
  const [preview, setPreview] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [validationResult, setValidationResult] = useState(null);
  const [validationLoading, setValidationLoading] = useState(false);
  const [warningsConfirmed, setWarningsConfirmed] = useState(false);

  const months = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];
  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 5 }, (_, i) => currentYear - 2 + i);

  useEffect(() => {
    loadMembers();
  }, []);

  const validateReading = useCallback(async () => {
    if (!billData.previous_reading || !billData.current_reading) {
      setValidationResult(null);
      return;
    }

    setValidationLoading(true);
    try {
      const res = await billsApi.validateReading({
        previous_reading: billData.previous_reading,
        current_reading: billData.current_reading,
        month: billData.month,
        year: billData.year,
      });
      setValidationResult(res.data.data);
      setWarningsConfirmed(false);
    } catch (error) {
      console.error('校验失败:', error);
    } finally {
      setValidationLoading(false);
    }
  }, [billData.previous_reading, billData.current_reading, billData.month, billData.year]);

  useEffect(() => {
    const timer = setTimeout(() => {
      validateReading();
    }, 300);
    return () => clearTimeout(timer);
  }, [validateReading]);

  useEffect(() => {
    calculatePreview();
  }, [billData, usageRecords, members]);

  const loadMembers = async () => {
    try {
      const res = await membersApi.getAll();
      setMembers(res.data.data || []);
    } catch (error) {
      console.error('加载成员失败:', error);
    } finally {
      setLoading(false);
    }
  };

  const calculatePreview = () => {
    if (!billData.previous_reading || !billData.current_reading || members.length === 0) {
      setPreview(null);
      return;
    }

    const prev = parseFloat(billData.previous_reading);
    const curr = parseFloat(billData.current_reading);
    const price = parseFloat(billData.price_per_kwh) || 0.6;

    if (curr <= prev) {
      setPreview(null);
      return;
    }

    const totalKwh = curr - prev;
    const totalAmount = totalKwh * price;

    const memberUsageMap = {};
    let totalEstimatedKwh = 0;

    for (const usage of usageRecords) {
      const estimatedKwh = (usage.power_watts * usage.hours_per_day * usage.days_used) / 1000;
      if (!memberUsageMap[usage.member_id]) {
        memberUsageMap[usage.member_id] = 0;
      }
      memberUsageMap[usage.member_id] += estimatedKwh;
      totalEstimatedKwh += estimatedKwh;
    }

    const baseShare = totalAmount * 0.3;
    const usageShare = totalAmount * 0.7;
    const basePerMember = baseShare / members.length;

    const splits = members.map(member => {
      const memberEstimated = memberUsageMap[member.id] || 0;
      const usageRatio = totalEstimatedKwh > 0 
        ? memberEstimated / totalEstimatedKwh 
        : (1 / members.length);
      
      const usageAmount = usageShare * usageRatio;
      const totalMemberAmount = basePerMember + usageAmount;

      return {
        member_id: member.id,
        member_name: member.name,
        base_amount: basePerMember,
        usage_amount: usageAmount,
        total_amount: totalMemberAmount,
        estimated_kwh: memberEstimated,
      };
    });

    setPreview({
      total_kwh: totalKwh,
      total_amount: totalAmount,
      base_share: baseShare,
      usage_share: usageShare,
      total_estimated_kwh: totalEstimatedKwh,
      splits,
    });
  };

  const handleAddUsage = () => {
    if (!newUsage.member_id || !newUsage.appliance_name || !newUsage.power_watts) {
      alert('请填写完整的电器使用信息');
      return;
    }

    const record = {
      ...newUsage,
      power_watts: parseFloat(newUsage.power_watts),
      hours_per_day: parseFloat(newUsage.hours_per_day) || 0,
      days_used: parseInt(newUsage.days_used) || 30,
      id: Date.now(),
    };

    setUsageRecords([...usageRecords, record]);
    setNewUsage({
      member_id: '',
      appliance_name: '',
      power_watts: '',
      hours_per_day: '',
      days_used: 30,
    });
  };

  const handleRemoveUsage = (id) => {
    setUsageRecords(usageRecords.filter(u => u.id !== id));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!preview) {
      alert('请先填写电表读数以生成预览');
      return;
    }

    if (validationResult && validationResult.warnings && validationResult.warnings.length > 0 && !warningsConfirmed) {
      const warningMessages = validationResult.warnings.map((w, i) => `${i + 1}. ${w.message}`).join('\n');
      const confirmed = window.confirm(
        `检测到以下异常：\n\n${warningMessages}\n\n是否确认创建账单？`
      );
      if (!confirmed) return;
    }

    if (window.confirm('确认创建此账单？创建后不可修改。')) {
      setSubmitting(true);
      try {
        const res = await billsApi.create({
          ...billData,
          month: String(billData.month),
          year: parseInt(billData.year),
          previous_reading: parseFloat(billData.previous_reading),
          current_reading: parseFloat(billData.current_reading),
          price_per_kwh: parseFloat(billData.price_per_kwh),
          usage_records: usageRecords.map(u => ({
            member_id: u.member_id,
            appliance_name: u.appliance_name,
            power_watts: u.power_watts,
            hours_per_day: u.hours_per_day,
            days_used: u.days_used,
          })),
          force_create: warningsConfirmed,
        });

        alert('账单创建成功！');
        navigate(`/bills/${res.data.data.id}`);
      } catch (error) {
        console.error('创建账单失败:', error);
        
        if (error.response?.data?.code === 'READING_WARNINGS') {
          const warnings = error.response.data.warnings || [];
          const warningMessages = warnings.map((w, i) => `${i + 1}. ${w.message}`).join('\n');
          const confirmed = window.confirm(
            `检测到以下异常：\n\n${warningMessages}\n\n是否强制创建账单？`
          );
          if (confirmed) {
            setWarningsConfirmed(true);
            try {
              const res = await billsApi.create({
                ...billData,
                month: String(billData.month),
                year: parseInt(billData.year),
                previous_reading: parseFloat(billData.previous_reading),
                current_reading: parseFloat(billData.current_reading),
                price_per_kwh: parseFloat(billData.price_per_kwh),
                usage_records: usageRecords.map(u => ({
                  member_id: u.member_id,
                  appliance_name: u.appliance_name,
                  power_watts: u.power_watts,
                  hours_per_day: u.hours_per_day,
                  days_used: u.days_used,
                })),
                force_create: true,
              });
              alert('账单创建成功！');
              navigate(`/bills/${res.data.data.id}`);
            } catch (err2) {
              alert(err2.response?.data?.message || '创建账单失败');
            }
          }
        } else {
          alert(error.response?.data?.message || '创建账单失败');
        }
      } finally {
        setSubmitting(false);
      }
    }
  };

  const getWarningIcon = (type) => {
    switch (type) {
      case 'LARGE_DEVIATION': return '📈';
      case 'DIGIT_REVERSAL': return '🔄';
      case 'POSSIBLE_REVERSAL': return '⚠️';
      case 'UNUSUALLY_LOW': return '📉';
      default: return '⚠️';
    }
  };

  if (loading) {
    return <div className="card"><p>加载中...</p></div>;
  }

  if (members.length === 0) {
    return (
      <div className="card">
        <p>请先在"成员管理"中添加宿舍成员，然后再创建账单。</p>
        <button 
          className="btn btn-primary" 
          style={{ marginTop: '16px' }}
          onClick={() => navigate('/members')}
        >
          前往成员管理
        </button>
      </div>
    );
  }

  return (
    <div>
      <h1 style={{ marginBottom: '24px', color: '#1a1a2e' }}>➕ 创建新账单</h1>

      <form onSubmit={handleSubmit}>
        <div className="card">
          <h2>📋 基本信息</h2>
          
          {validationResult && validationResult.warnings && validationResult.warnings.length > 0 && (
            <div className="alert alert-warning" style={{ marginBottom: '16px' }}>
              <strong>⚠️ 读数异常警告：</strong>
              <ul style={{ marginTop: '8px', paddingLeft: '20px' }}>
                {validationResult.warnings.map((warning, idx) => (
                  <li key={idx} style={{ marginBottom: '4px' }}>
                    {getWarningIcon(warning.type)} {warning.message}
                  </li>
                ))}
              </ul>
              {validationResult.historical_average > 0 && (
                <p style={{ marginTop: '8px', fontSize: '0.9rem' }}>
                  <em>历史均值：{validationResult.historical_average.toFixed(1)} 度</em>
                </p>
              )}
            </div>
          )}

          {validationResult && validationResult.error && (
            <div style={{ background: '#f8d7da', padding: '12px', borderRadius: '8px', marginBottom: '16px', color: '#721c24' }}>
              <strong>❌ 错误：</strong> {validationResult.error}
            </div>
          )}

          <div className="grid-2">
            <div className="form-group">
              <label>月份 *</label>
              <select 
                value={billData.month}
                onChange={(e) => setBillData({ ...billData, month: e.target.value })}
                required
              >
                {months.map(m => (
                  <option key={m} value={m}>{m}月</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>年份 *</label>
              <select 
                value={billData.year}
                onChange={(e) => setBillData({ ...billData, year: e.target.value })}
                required
              >
                {years.map(y => (
                  <option key={y} value={y}>{y}年</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>上期电表读数 *</label>
              <input
                type="number"
                step="0.01"
                value={billData.previous_reading}
                onChange={(e) => setBillData({ ...billData, previous_reading: e.target.value })}
                placeholder="例如：1000"
                required
              />
            </div>
            <div className="form-group">
              <label>本期电表读数 *</label>
              <input
                type="number"
                step="0.01"
                value={billData.current_reading}
                onChange={(e) => setBillData({ ...billData, current_reading: e.target.value })}
                placeholder="例如：1200"
                required
              />
              {validationLoading && (
                <span style={{ fontSize: '0.8rem', color: '#666' }}>正在校验读数...</span>
              )}
            </div>
            <div className="form-group">
              <label>电费单价 (元/度)</label>
              <input
                type="number"
                step="0.01"
                value={billData.price_per_kwh}
                onChange={(e) => setBillData({ ...billData, price_per_kwh: e.target.value })}
                placeholder="默认0.6元/度"
              />
            </div>
          </div>
        </div>

        <div className="card">
          <h2>🔌 电器使用记录 (可选，用于精确分摊)</h2>
          <p style={{ color: '#666', marginBottom: '16px' }}>
            录入各成员的电器使用情况，系统将根据预估用电量进行70%的费用分摊，
            剩余30%按人数平均分摊。
          </p>

          <div style={{ background: '#f8f9fa', padding: '16px', borderRadius: '8px', marginBottom: '16px' }}>
            <h4 style={{ marginBottom: '12px' }}>添加使用记录</h4>
            <div className="grid-3">
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>成员</label>
                <select
                  value={newUsage.member_id}
                  onChange={(e) => setNewUsage({ ...newUsage, member_id: e.target.value })}
                >
                  <option value="">选择成员</option>
                  {members.map(m => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>电器名称</label>
                <input
                  type="text"
                  value={newUsage.appliance_name}
                  onChange={(e) => setNewUsage({ ...newUsage, appliance_name: e.target.value })}
                  placeholder="例如：笔记本电脑"
                />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>功率 (W)</label>
                <input
                  type="number"
                  value={newUsage.power_watts}
                  onChange={(e) => setNewUsage({ ...newUsage, power_watts: e.target.value })}
                  placeholder="例如：65"
                />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>每天使用 (小时)</label>
                <input
                  type="number"
                  step="0.5"
                  value={newUsage.hours_per_day}
                  onChange={(e) => setNewUsage({ ...newUsage, hours_per_day: e.target.value })}
                  placeholder="例如：4"
                />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>使用天数</label>
                <input
                  type="number"
                  value={newUsage.days_used}
                  onChange={(e) => setNewUsage({ ...newUsage, days_used: e.target.value })}
                  placeholder="默认30天"
                />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>&nbsp;</label>
                <button 
                  type="button" 
                  className="btn btn-secondary" 
                  style={{ width: '100%' }}
                  onClick={handleAddUsage}
                >
                  ➕ 添加记录
                </button>
              </div>
            </div>
          </div>

          {usageRecords.length > 0 && (
            <table>
              <thead>
                <tr>
                  <th>成员</th>
                  <th>电器</th>
                  <th>功率</th>
                  <th>每天使用</th>
                  <th>天数</th>
                  <th>预估用电量</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {usageRecords.map((usage) => {
                  const member = members.find(m => m.id == usage.member_id);
                  const estKwh = (usage.power_watts * usage.hours_per_day * usage.days_used) / 1000;
                  return (
                    <tr key={usage.id}>
                      <td>{member?.name}</td>
                      <td>{usage.appliance_name}</td>
                      <td>{usage.power_watts}W</td>
                      <td>{usage.hours_per_day}h</td>
                      <td>{usage.days_used}天</td>
                      <td style={{ color: '#667eea' }}>{estKwh.toFixed(2)}度</td>
                      <td>
                        <button 
                          type="button"
                          className="btn btn-danger"
                          onClick={() => handleRemoveUsage(usage.id)}
                        >
                          删除
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {preview && (
          <div className="card">
            <h2>📊 费用分摊预览</h2>
            <div className="grid-2" style={{ marginBottom: '24px' }}>
              <div>
                <p><strong>总用电量：</strong>{preview.total_kwh.toFixed(2)} 度</p>
                <p><strong>总金额：</strong>¥{preview.total_amount.toFixed(2)}</p>
              </div>
              <div>
                <p><strong>基础分摊(30%)：</strong>¥{preview.base_share.toFixed(2)}</p>
                <p><strong>使用分摊(70%)：</strong>¥{preview.usage_share.toFixed(2)}</p>
                {preview.total_estimated_kwh > 0 && (
                  <p><strong>录入预估总电量：</strong>{preview.total_estimated_kwh.toFixed(2)} 度</p>
                )}
              </div>
            </div>

            <h4 style={{ marginBottom: '12px' }}>各成员分摊明细：</h4>
            <table>
              <thead>
                <tr>
                  <th>成员</th>
                  <th>基础费用</th>
                  <th>使用费用</th>
                  <th>分摊总计</th>
                </tr>
              </thead>
              <tbody>
                {preview.splits.map((split) => (
                  <tr key={split.member_id}>
                    <td><strong>{split.member_name}</strong></td>
                    <td>¥{split.base_amount.toFixed(2)}</td>
                    <td>¥{split.usage_amount.toFixed(2)}</td>
                    <td style={{ fontWeight: 'bold', color: '#667eea' }}>
                      ¥{split.total_amount.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '24px' }}>
          <button 
            type="button" 
            className="btn btn-secondary"
            onClick={() => navigate('/bills')}
          >
            取消
          </button>
          <button 
            type="submit" 
            className="btn btn-primary"
            disabled={submitting || !preview || (validationResult && validationResult.error)}
          >
            {submitting ? '创建中...' : '✅ 确认创建账单'}
          </button>
        </div>
      </form>
    </div>
  );
}

export default CreateBill;
