import React, { useState, useEffect } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, BarChart, Bar } from 'recharts';
import { billsApi, membersApi } from '../services/api';

function Dashboard() {
  const [stats, setStats] = useState({
    totalMembers: 0,
    totalBills: 0,
    totalUnpaid: 0,
    latestBill: null,
  });
  const [trendData, setTrendData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [membersRes, billsRes, trendRes, unpaidRes] = await Promise.all([
        membersApi.getAll(),
        billsApi.getAll(),
        billsApi.getTrend(),
        billsApi.getUnpaidSummary(),
      ]);

      const members = membersRes.data.data || [];
      const bills = billsRes.data.data || [];
      const unpaid = unpaidRes.data.data || [];
      const trend = trendRes.data.data || [];

      const totalUnpaid = unpaid.reduce((sum, item) => sum + item.total_unpaid_amount, 0);
      const latestBill = bills.length > 0 ? bills[0] : null;

      setStats({
        totalMembers: members.length,
        totalBills: bills.length,
        totalUnpaid,
        latestBill,
      });

      const chartData = trend.map(item => ({
        name: `${item.month}月${item.year}`,
        用电量: item.total_kwh,
        总金额: item.total_amount,
        人均费用: item.avg_per_member || 0,
      }));

      setTrendData(chartData);
    } catch (error) {
      console.error('加载数据失败:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <div className="card"><p>加载中...</p></div>;
  }

  return (
    <div>
      <h1 style={{ marginBottom: '24px', color: '#1a1a2e' }}>📊 电费分摊仪表盘</h1>

      <div className="grid-3" style={{ marginBottom: '24px' }}>
        <div className="stat-card">
          <p>👥 宿舍成员</p>
          <h3>{stats.totalMembers}</h3>
          <p>当前活跃成员</p>
        </div>
        
        <div className="stat-card">
          <p>📄 账单记录</p>
          <h3>{stats.totalBills}</h3>
          <p>历史账单总数</p>
        </div>
        
        <div className="stat-card" style={{ background: stats.totalUnpaid > 0 ? 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)' : undefined }}>
          <p>⚠️ 待收金额</p>
          <h3>¥{stats.totalUnpaid.toFixed(2)}</h3>
          <p>{stats.totalUnpaid > 0 ? '有成员欠费' : '全部结清'}</p>
        </div>
      </div>

      {stats.latestBill && (
        <div className="card">
          <h2>💡 最新账单</h2>
          <div className="grid-2">
            <div>
              <p><strong>月份：</strong>{stats.latestBill.month}月{stats.latestBill.year}</p>
              <p><strong>用电总量：</strong>{stats.latestBill.total_kwh} 度</p>
              <p><strong>单价：</strong>¥{stats.latestBill.price_per_kwh}/度</p>
            </div>
            <div>
              <p><strong>上期读数：</strong>{stats.latestBill.previous_reading}</p>
              <p><strong>本期读数：</strong>{stats.latestBill.current_reading}</p>
              <p style={{ fontSize: '1.5rem', color: '#667eea', fontWeight: 'bold' }}>
                <strong>总金额：</strong>¥{stats.latestBill.total_amount.toFixed(2)}
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="card">
        <h2>📈 用电趋势</h2>
        <div className="chart-container">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={trendData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis yAxisId="left" />
              <YAxis yAxisId="right" orientation="right" />
              <Tooltip />
              <Legend />
              <Line yAxisId="left" type="monotone" dataKey="用电量" stroke="#667eea" strokeWidth={2} />
              <Line yAxisId="right" type="monotone" dataKey="总金额" stroke="#764ba2" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {trendData.length > 0 && (
        <div className="card">
          <h2>💰 人均费用对比</h2>
          <div className="chart-container">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trendData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar dataKey="人均费用" fill="#667eea" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {trendData.length === 0 && (
        <div className="card">
          <p style={{ textAlign: 'center', color: '#666', padding: '40px' }}>
            暂无账单数据，请先创建账单
          </p>
        </div>
      )}
    </div>
  );
}

export default Dashboard;
