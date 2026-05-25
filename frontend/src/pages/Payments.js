import React, { useState, useEffect } from 'react';
import { paymentsApi, billsApi } from '../services/api';

function Payments() {
  const [payments, setPayments] = useState([]);
  const [bills, setBills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newPayment, setNewPayment] = useState({
    bill_id: '',
    payment_method: 'wechat',
    amount: '',
    payer_name: '',
    reference_number: '',
    notes: '',
  });

  const paymentMethods = [
    { id: 'wechat', name: '微信支付', icon: '💚' },
    { id: 'alipay', name: '支付宝', icon: '💙' },
    { id: 'cash', name: '现金', icon: '💵' },
    { id: 'bank_transfer', name: '银行转账', icon: '🏦' },
    { id: 'other', name: '其他', icon: '📝' },
  ];

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [paymentsRes, billsRes] = await Promise.all([
        paymentsApi.getAll(),
        billsApi.getAll(),
      ]);
      setPayments(paymentsRes.data.data || []);
      setBills(billsRes.data.data || []);
    } catch (error) {
      console.error('加载数据失败:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleAddPayment = async (e) => {
    e.preventDefault();
    try {
      await paymentsApi.create(newPayment);
      setShowAddModal(false);
      setNewPayment({
        bill_id: '',
        payment_method: 'wechat',
        amount: '',
        payer_name: '',
        reference_number: '',
        notes: '',
      });
      loadData();
      alert('支付记录添加成功！');
    } catch (error) {
      console.error('添加失败:', error);
      alert(error.response?.data?.message || '添加失败');
    }
  };

  const getMethodInfo = (method) => {
    return paymentMethods.find(m => m.id === method) || { id: method, name: method, icon: '💳' };
  };

  const totalAmount = payments.reduce((sum, p) => sum + (p.amount || 0), 0);
  const wechatAmount = payments.filter(p => p.payment_method === 'wechat').reduce((sum, p) => sum + (p.amount || 0), 0);
  const alipayAmount = payments.filter(p => p.payment_method === 'alipay').reduce((sum, p) => sum + (p.amount || 0), 0);
  const cashAmount = payments.filter(p => p.payment_method === 'cash').reduce((sum, p) => sum + (p.amount || 0), 0);

  if (loading) {
    return <div className="card"><p>加载中...</p></div>;
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
        <h1 style={{ color: '#1a1a2e' }}>💳 支付记录</h1>
        <button className="btn btn-primary" onClick={() => setShowAddModal(true)}>
          ➕ 记录支付
        </button>
      </div>

      <div className="grid-4" style={{ marginBottom: '24px' }}>
        <div style={{ padding: '16px', background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', borderRadius: '8px', color: 'white' }}>
          <div style={{ fontSize: '12px', opacity: 0.9 }}>总支付金额</div>
          <div style={{ fontSize: '24px', fontWeight: 'bold', marginTop: '4px' }}>¥ {totalAmount.toFixed(2)}</div>
        </div>
        <div style={{ padding: '16px', background: 'linear-gradient(135deg, #07c160 0%, #06ad56 100%)', borderRadius: '8px', color: 'white' }}>
          <div style={{ fontSize: '12px', opacity: 0.9 }}>微信支付</div>
          <div style={{ fontSize: '24px', fontWeight: 'bold', marginTop: '4px' }}>💚 ¥ {wechatAmount.toFixed(2)}</div>
        </div>
        <div style={{ padding: '16px', background: 'linear-gradient(135deg, #1677ff 0%, #0958d9 100%)', borderRadius: '8px', color: 'white' }}>
          <div style={{ fontSize: '12px', opacity: 0.9 }}>支付宝</div>
          <div style={{ fontSize: '24px', fontWeight: 'bold', marginTop: '4px' }}>💙 ¥ {alipayAmount.toFixed(2)}</div>
        </div>
        <div style={{ padding: '16px', background: 'linear-gradient(135deg, #fa8c16 0%, #d46b08 100%)', borderRadius: '8px', color: 'white' }}>
          <div style={{ fontSize: '12px', opacity: 0.9 }}>现金</div>
          <div style={{ fontSize: '24px', fontWeight: 'bold', marginTop: '4px' }}>💵 ¥ {cashAmount.toFixed(2)}</div>
        </div>
      </div>

      <div className="card">
        <h3>📋 支付记录列表</h3>
        {payments.length === 0 ? (
          <p style={{ textAlign: 'center', color: '#999', padding: '40px' }}>
            暂无支付记录
          </p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>日期</th>
                <th>付款人</th>
                <th>账单</th>
                <th>支付方式</th>
                <th>金额</th>
                <th>流水号</th>
                <th>备注</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => {
                const method = getMethodInfo(p.payment_method);
                const bill = bills.find(b => b.id === p.bill_id);
                return (
                  <tr key={p.id}>
                    <td>{new Date(p.payment_date).toLocaleDateString('zh-CN')}</td>
                    <td><strong>{p.payer_name || '-'}</strong></td>
                    <td>{bill ? `${bill.month}月账单` : p.bill_id || '-'}</td>
                    <td>
                      <span className="badge badge-success">
                        {method.icon} {method.name}
                      </span>
                    </td>
                    <td style={{ color: '#28a745', fontWeight: 'bold' }}>¥ {p.amount?.toFixed(2)}</td>
                    <td style={{ fontFamily: 'monospace', fontSize: '12px' }}>{p.reference_number || '-'}</td>
                    <td>{p.notes || '-'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {showAddModal && (
        <div className="modal-overlay" onClick={() => setShowAddModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>➕ 记录支付</h3>
            <form onSubmit={handleAddPayment}>
              <div className="form-group">
                <label>关联账单</label>
                <select
                  value={newPayment.bill_id}
                  onChange={(e) => setNewPayment({ ...newPayment, bill_id: e.target.value })}
                  required
                >
                  <option value="">请选择账单</option>
                  {bills.map(b => (
                    <option key={b.id} value={b.id}>
                      {b.month}月账单 - ¥{b.total_amount}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>支付方式</label>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
                  {paymentMethods.map(method => (
                    <button
                      key={method.id}
                      type="button"
                      onClick={() => setNewPayment({ ...newPayment, payment_method: method.id })}
                      style={{
                        padding: '8px 16px',
                        border: newPayment.payment_method === method.id ? '2px solid #667eea' : '1px solid #ddd',
                        borderRadius: '4px',
                        background: newPayment.payment_method === method.id ? '#f0f0ff' : 'white',
                        cursor: 'pointer',
                      }}
                    >
                      {method.icon} {method.name}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid-2">
                <div className="form-group">
                  <label>金额 (元) *</label>
                  <input
                    type="number"
                    step="0.01"
                    value={newPayment.amount}
                    onChange={(e) => setNewPayment({ ...newPayment, amount: e.target.value })}
                    required
                    placeholder="0.00"
                  />
                </div>
                <div className="form-group">
                  <label>付款人</label>
                  <input
                    type="text"
                    value={newPayment.payer_name}
                    onChange={(e) => setNewPayment({ ...newPayment, payer_name: e.target.value })}
                    placeholder="张三"
                  />
                </div>
              </div>
              <div className="form-group">
                <label>流水号/交易号</label>
                <input
                  type="text"
                  value={newPayment.reference_number}
                  onChange={(e) => setNewPayment({ ...newPayment, reference_number: e.target.value })}
                  placeholder="可选：交易订单号"
                />
              </div>
              <div className="form-group">
                <label>备注</label>
                <input
                  type="text"
                  value={newPayment.notes}
                  onChange={(e) => setNewPayment({ ...newPayment, notes: e.target.value })}
                  placeholder="可选：备注说明"
                />
              </div>
              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setShowAddModal(false)}>
                  取消
                </button>
                <button type="submit" className="btn btn-primary">
                  确认记录
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default Payments;
