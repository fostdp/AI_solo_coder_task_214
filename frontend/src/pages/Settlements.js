import React, { useState, useEffect } from 'react';
import { settlementsApi, billsApi, paymentsApi } from '../services/api';

function Settlements() {
  const [settlements, setSettlements] = useState([]);
  const [bills, setBills] = useState([]);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newSettlement, setNewSettlement] = useState({
    month: new Date().toISOString().slice(0, 7),
    reconciled_by: '管理员',
    reconciliation_notes: '',
  });

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [settlementsRes, billsRes, paymentsRes] = await Promise.all([
        settlementsApi.getAll(),
        billsApi.getAll(),
        paymentsApi.getAll(),
      ]);
      setSettlements(settlementsRes.data.data || []);
      setBills(billsRes.data.data || []);
      setPayments(paymentsRes.data.data || []);
    } catch (error) {
      console.error('加载数据失败:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateSettlement = async (e) => {
    e.preventDefault();
    try {
      await settlementsApi.create(newSettlement);
      setShowCreateModal(false);
      loadData();
      alert('结算创建成功！');
    } catch (error) {
      console.error('创建失败:', error);
      alert(error.response?.data?.message || '创建失败');
    }
  };

  const handleReconcile = async (id) => {
    try {
      await settlementsApi.reconcile(id, {
        reconciled_by: '管理员',
        reconciliation_notes: '月末对账完成',
      });
      loadData();
      alert('对账完成！');
    } catch (error) {
      console.error('对账失败:', error);
      alert(error.response?.data?.message || '对账失败');
    }
  };

  const getStatusBadge = (status) => {
    const styles = {
      pending: { bg: '#fff3cd', color: '#856404', label: '待结算' },
      completed: { bg: '#d4edda', color: '#155724', label: '已完成' },
      reconciled: { bg: '#cce5ff', color: '#004085', label: '已对账' },
    };
    const style = styles[status] || styles.pending;
    return (
      <span className="badge" style={{ background: style.bg, color: style.color }}>
        {style.label}
      </span>
    );
  };

  const totalBills = bills.reduce((sum, b) => sum + (b.total_amount || 0), 0);
  const totalPayments = payments.reduce((sum, p) => sum + (p.amount || 0), 0);
  const pendingAmount = totalBills - totalPayments;

  if (loading) {
    return <div className="card"><p>加载中...</p></div>;
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
        <h1 style={{ color: '#1a1a2e' }}>📊 月末结算对账</h1>
        <button className="btn btn-primary" onClick={() => setShowCreateModal(true)}>
          ➕ 创建结算
        </button>
      </div>

      <div className="grid-3" style={{ marginBottom: '24px' }}>
        <div style={{ padding: '20px', background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', borderRadius: '8px', color: 'white' }}>
          <div style={{ fontSize: '14px', opacity: 0.9 }}>应收总金额</div>
          <div style={{ fontSize: '28px', fontWeight: 'bold', marginTop: '8px' }}>¥ {totalBills.toFixed(2)}</div>
          <div style={{ fontSize: '12px', opacity: 0.8, marginTop: '4px' }}>{bills.length} 张账单</div>
        </div>
        <div style={{ padding: '20px', background: 'linear-gradient(135deg, #07c160 0%, #06ad56 100%)', borderRadius: '8px', color: 'white' }}>
          <div style={{ fontSize: '14px', opacity: 0.9 }}>已收总金额</div>
          <div style={{ fontSize: '28px', fontWeight: 'bold', marginTop: '8px' }}>¥ {totalPayments.toFixed(2)}</div>
          <div style={{ fontSize: '12px', opacity: 0.8, marginTop: '4px' }}>{payments.length} 笔支付</div>
        </div>
        <div style={{ padding: '20px', background: 'linear-gradient(135deg, #fa8c16 0%, #d46b08 100%)', borderRadius: '8px', color: 'white' }}>
          <div style={{ fontSize: '14px', opacity: 0.9 }}>待收金额</div>
          <div style={{ fontSize: '28px', fontWeight: 'bold', marginTop: '8px' }}>¥ {Math.max(0, pendingAmount).toFixed(2)}</div>
          <div style={{ fontSize: '12px', opacity: 0.8, marginTop: '4px' }}>
            {pendingAmount === 0 ? '✅ 全部结清' : '⏳ 待结清'}
          </div>
        </div>
      </div>

      <div className="card">
        <h3>📋 结算记录</h3>
        {settlements.length === 0 ? (
          <p style={{ textAlign: 'center', color: '#999', padding: '40px' }}>
            暂无结算记录，点击上方按钮创建新结算
          </p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>月份</th>
                <th>应收金额</th>
                <th>已收金额</th>
                <th>待收金额</th>
                <th>状态</th>
                <th>对账人</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {settlements.map((s) => (
                <tr key={s.id}>
                  <td><strong>{s.month}</strong></td>
                  <td>¥ {s.expected_amount?.toFixed(2)}</td>
                  <td style={{ color: '#28a745' }}>¥ {s.collected_amount?.toFixed(2)}</td>
                  <td style={{ color: s.pending_amount > 0 ? '#e74c3c' : '#28a745' }}>
                    ¥ {s.pending_amount?.toFixed(2)}
                  </td>
                  <td>{getStatusBadge(s.status)}</td>
                  <td>{s.reconciled_by || '-'}</td>
                  <td>
                    {s.status !== 'reconciled' && (
                      <button
                        className="btn btn-secondary"
                        onClick={() => handleReconcile(s.id)}
                        style={{ padding: '4px 12px', fontSize: '12px' }}
                      >
                        完成对账
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="card" style={{ marginTop: '24px' }}>
        <h3>💡 对账流程说明</h3>
        <div className="grid-3">
          <div style={{ padding: '16px', background: '#f8f9fa', borderRadius: '8px', textAlign: 'center' }}>
            <div style={{ fontSize: '32px' }}>1️⃣</div>
            <h4 style={{ margin: '8px 0' }}>创建结算</h4>
            <p style={{ fontSize: '14px', color: '#666' }}>系统自动汇总当月账单和支付记录</p>
          </div>
          <div style={{ padding: '16px', background: '#f8f9fa', borderRadius: '8px', textAlign: 'center' }}>
            <div style={{ fontSize: '32px' }}>2️⃣</div>
            <h4 style={{ margin: '8px 0' }}>核对金额</h4>
            <p style={{ fontSize: '14px', color: '#666' }}>对比应收金额和已收金额，确认差额</p>
          </div>
          <div style={{ padding: '16px', background: '#f8f9fa', borderRadius: '8px', textAlign: 'center' }}>
            <div style={{ fontSize: '32px' }}>3️⃣</div>
            <h4 style={{ margin: '8px 0' }}>完成对账</h4>
            <p style={{ fontSize: '14px', color: '#666' }}>记录对账人，结算状态更新为已对账</p>
          </div>
        </div>
      </div>

      {showCreateModal && (
        <div className="modal-overlay" onClick={() => setShowCreateModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>➕ 创建月结算</h3>
            <form onSubmit={handleCreateSettlement}>
              <div className="form-group">
                <label>结算月份</label>
                <input
                  type="month"
                  value={newSettlement.month}
                  onChange={(e) => setNewSettlement({ ...newSettlement, month: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label>对账人</label>
                <input
                  type="text"
                  value={newSettlement.reconciled_by}
                  onChange={(e) => setNewSettlement({ ...newSettlement, reconciled_by: e.target.value })}
                  placeholder="例如：管理员"
                />
              </div>
              <div className="form-group">
                <label>备注</label>
                <input
                  type="text"
                  value={newSettlement.reconciliation_notes}
                  onChange={(e) => setNewSettlement({ ...newSettlement, reconciliation_notes: e.target.value })}
                  placeholder="可选：结算说明"
                />
              </div>
              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setShowCreateModal(false)}>
                  取消
                </button>
                <button type="submit" className="btn btn-primary">
                  创建结算
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default Settlements;
