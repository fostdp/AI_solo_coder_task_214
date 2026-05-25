import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { billsApi } from '../services/api';

function Bills() {
  const [bills, setBills] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    loadBills();
  }, []);

  const loadBills = async () => {
    try {
      const res = await billsApi.getAll();
      setBills(res.data.data || []);
    } catch (error) {
      console.error('加载账单失败:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleViewDetail = (id) => {
    navigate(`/bills/${id}`);
  };

  if (loading) {
    return <div className="card"><p>加载中...</p></div>;
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
        <h1 style={{ color: '#1a1a2e' }}>💡 账单管理</h1>
        <button 
          className="btn btn-primary" 
          onClick={() => navigate('/bills/new')}
        >
          ➕ 新建账单
        </button>
      </div>

      <div className="card">
        <h2>历史账单列表</h2>
        {bills.length === 0 ? (
          <p style={{ textAlign: 'center', color: '#666', padding: '40px' }}>
            暂无账单，请点击上方按钮创建
          </p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>月份</th>
                <th>上期读数</th>
                <th>本期读数</th>
                <th>用电量</th>
                <th>单价</th>
                <th>总金额</th>
                <th>成员数</th>
                <th>欠费情况</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {bills.map((bill) => (
                <tr key={bill.id}>
                  <td>
                    <strong>{bill.month}月{bill.year}</strong>
                  </td>
                  <td>{bill.previous_reading}</td>
                  <td>{bill.current_reading}</td>
                  <td>{bill.total_kwh} 度</td>
                  <td>¥{bill.price_per_kwh}/度</td>
                  <td style={{ fontWeight: 'bold', color: '#667eea' }}>
                    ¥{bill.total_amount.toFixed(2)}
                  </td>
                  <td>{bill.member_count} 人</td>
                  <td>
                    {bill.unpaid_count > 0 ? (
                      <span className="badge badge-danger">
                        {bill.unpaid_count} 人未缴
                      </span>
                    ) : (
                      <span className="badge badge-success">全部结清</span>
                    )}
                  </td>
                  <td>
                    <button 
                      className="btn btn-primary"
                      onClick={() => handleViewDetail(bill.id)}
                    >
                      查看详情
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

export default Bills;
