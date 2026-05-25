import React, { useState, useEffect } from 'react';
import { billsApi } from '../services/api';

function UnpaidReminder() {
  const [unpaidList, setUnpaidList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reminderStatus, setReminderStatus] = useState({});
  const [sending, setSending] = useState({});

  useEffect(() => {
    loadUnpaidSummary();
  }, []);

  const loadUnpaidSummary = async () => {
    try {
      const res = await billsApi.getUnpaidSummary();
      const list = res.data.data || [];
      setUnpaidList(list);
      
      const statusMap = {};
      for (const item of list) {
        try {
          const statusRes = await billsApi.getReminderStatus(item.member_id);
          statusMap[item.member_id] = statusRes.data.data;
        } catch (e) {
          console.error(`获取${item.member_name}提醒状态失败:`, e);
        }
      }
      setReminderStatus(statusMap);
    } catch (error) {
      console.error('加载欠费信息失败:', error);
    } finally {
      setLoading(false);
    }
  };

  const generateReminderText = (item) => {
    const months = item.unpaid_months ? item.unpaid_months.split(',').join('、') : '';
    return `【电费提醒】${item.member_name}同学，你有${item.unpaid_bills_count}笔电费未结清，` +
           `涉及月份：${months}，总计欠费 ¥${item.total_unpaid_amount.toFixed(2)}。` +
           `请尽快缴纳，谢谢配合！`;
  };

  const copyReminder = async (item, text) => {
    navigator.clipboard.writeText(text).then(async () => {
      try {
        setSending(prev => ({ ...prev, [item.member_id]: true }));
        const res = await billsApi.sendReminder({
          member_id: item.member_id,
          message: text,
        });
        
        if (res.data.success) {
          alert(`提醒文案已复制！\n\n(${item.member_name}的提醒发送记录已记录，24小时内不再重复提醒)`);
          loadUnpaidSummary();
        } else {
          alert('提醒文案已复制到剪贴板！');
        }
      } catch (error) {
        if (error.response?.data?.code === 'RATE_LIMITED') {
          const remaining = error.response.data.data?.remaining_hours || 24;
          alert(`⚠️ 提醒发送过于频繁\n\n${item.member_name}在${remaining}小时内已发送过提醒，\n请稍后再试或选择其他方式通知。\n\n文案已复制到剪贴板。`);
          navigator.clipboard.writeText(text);
        } else {
          alert('提醒文案已复制到剪贴板！');
        }
      } finally {
        setSending(prev => ({ ...prev, [item.member_id]: false }));
      }
    }).catch(() => {
      alert('复制失败，请手动复制');
    });
  };

  const forceSend = async (item, text) => {
    const confirmed = window.confirm(
      `确定要强制发送提醒给${item.member_name}吗？\n\n这将绕过24小时冷却限制。`
    );
    if (!confirmed) return;

    try {
      setSending(prev => ({ ...prev, [item.member_id]: true }));
      await billsApi.sendReminder({
        member_id: item.member_id,
        message: text,
        force: true,
      });
      alert(`已强制记录${item.member_name}的提醒发送！`);
      loadUnpaidSummary();
    } catch (error) {
      alert('发送失败：' + (error.response?.data?.message || '未知错误'));
    } finally {
      setSending(prev => ({ ...prev, [item.member_id]: false }));
    }
  };

  if (loading) {
    return <div className="card"><p>加载中...</p></div>;
  }

  const totalUnpaid = unpaidList.reduce((sum, item) => sum + item.total_unpaid_amount, 0);

  const getReminderBadge = (memberId) => {
    const status = reminderStatus[memberId];
    if (!status) return null;
    
    if (status.can_send) {
      return <span className="badge badge-success">可发送提醒</span>;
    } else {
      return (
        <span className="badge badge-warning">
          ⏱️ 冷却中 ({status.remaining_hours}小时后可重发)
        </span>
      );
    }
  };

  return (
    <div>
      <h1 style={{ marginBottom: '24px', color: '#1a1a2e' }}>⚠️ 欠费提醒</h1>

      <div className="card" style={{ marginBottom: '24px', background: '#e7f5ff' }}>
        <h4 style={{ marginBottom: '8px' }}>💡 提醒规则说明</h4>
        <p style={{ margin: 0, color: '#495057' }}>
          为避免打扰成员，每位成员 <strong>每24小时内只能自动记录一次提醒发送</strong>。
          如需再次发送，可使用"强制发送"按钮。
        </p>
      </div>

      {unpaidList.length === 0 ? (
        <div className="card">
          <div style={{ textAlign: 'center', padding: '40px' }}>
            <h2 style={{ color: '#28a745', marginBottom: '16px' }}>🎉 太棒了！</h2>
            <p style={{ color: '#666', fontSize: '1.1rem' }}>
              所有成员的电费都已结清，没有欠费记录。
            </p>
          </div>
        </div>
      ) : (
        <>
          <div className="alert alert-warning">
            <strong>⚠️ 注意：</strong>共有 {unpaidList.length} 位成员存在欠费，
            总计待收金额 <strong>¥{totalUnpaid.toFixed(2)}</strong>
          </div>

          {unpaidList.map((item) => {
            const reminderText = generateReminderText(item);
            const status = reminderStatus[item.member_id];
            const canSend = status?.can_send ?? true;
            const isSending = sending[item.member_id];

            return (
              <div 
                key={item.member_id} 
                className="card" 
                style={{ 
                  borderLeft: canSend ? '4px solid #f5576c' : '4px solid #ffc107',
                  opacity: canSend ? 1 : 0.85
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
                  <div>
                    <h3 style={{ marginBottom: '8px' }}>
                      👤 {item.member_name}
                      {item.room_number && <span style={{ fontSize: '0.9rem', color: '#666', marginLeft: '8px' }}>
                        ({item.room_number}宿舍)
                      </span>}
                    </h3>
                    <p style={{ color: '#666' }}>
                      欠费账单数：<strong>{item.unpaid_bills_count}</strong> 笔
                      &nbsp;&nbsp;|&nbsp;&nbsp;
                      {getReminderBadge(item.member_id)}
                    </p>
                    {status?.last_reminder && (
                      <p style={{ color: '#999', fontSize: '0.85rem', marginTop: '4px' }}>
                        上次提醒：{new Date(status.last_reminder.sent_at).toLocaleString()}
                      </p>
                    )}
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <p style={{ fontSize: '0.9rem', color: '#666' }}>欠费总额</p>
                    <p style={{ fontSize: '1.8rem', color: '#f5576c', fontWeight: 'bold' }}>
                      ¥{item.total_unpaid_amount.toFixed(2)}
                    </p>
                  </div>
                </div>

                <div style={{ background: '#fff3cd', padding: '16px', borderRadius: '8px', marginBottom: '16px' }}>
                  <h4 style={{ marginBottom: '8px', color: '#856404' }}>📋 提醒文案</h4>
                  <p style={{ color: '#856404', lineHeight: '1.6', margin: 0 }}>
                    {reminderText}
                  </p>
                </div>

                <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                  <button 
                    className={`btn ${canSend ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => copyReminder(item, reminderText)}
                    disabled={isSending}
                  >
                    {isSending ? '发送中...' : '📋 复制并记录提醒'}
                  </button>
                  {!canSend && (
                    <button 
                      className="btn btn-danger"
                      onClick={() => forceSend(item, reminderText)}
                      disabled={isSending}
                    >
                      ⚡ 强制发送
                    </button>
                  )}
                </div>

                {!canSend && status && (
                  <div style={{ 
                    marginTop: '12px', 
                    padding: '8px 12px', 
                    background: '#fff3cd', 
                    borderRadius: '4px',
                    fontSize: '0.9rem',
                    color: '#856404'
                  }}>
                    ⏱️ 冷却时间：还需等待 <strong>{status.remaining_hours}</strong> 小时才能再次自动记录提醒
                  </div>
                )}
              </div>
            );
          })}

          <div className="card">
            <h2>📊 欠费统计</h2>
            <table>
              <thead>
                <tr>
                  <th>成员</th>
                  <th>宿舍</th>
                  <th>欠费笔数</th>
                  <th>欠费月份</th>
                  <th>提醒状态</th>
                  <th>欠费金额</th>
                </tr>
              </thead>
              <tbody>
                {unpaidList.map((item) => {
                  const status = reminderStatus[item.member_id];
                  return (
                    <tr key={item.member_id}>
                      <td><strong>{item.member_name}</strong></td>
                      <td>{item.room_number || '-'}</td>
                      <td>{item.unpaid_bills_count} 笔</td>
                      <td>{item.unpaid_months || '-'}</td>
                      <td>
                        {status?.can_send !== false ? (
                          <span className="badge badge-success">可发送</span>
                        ) : (
                          <span className="badge badge-warning">
                            冷却中 ({status.remaining_hours}h)
                          </span>
                        )}
                      </td>
                      <td style={{ fontWeight: 'bold', color: '#f5576c' }}>
                        ¥{item.total_unpaid_amount.toFixed(2)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr style={{ background: '#f8f9fa', fontWeight: 'bold' }}>
                  <td colSpan="5" style={{ textAlign: 'right' }}>合计：</td>
                  <td style={{ color: '#f5576c' }}>¥{totalUnpaid.toFixed(2)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

export default UnpaidReminder;
