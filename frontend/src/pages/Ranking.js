import React, { useState, useEffect } from 'react';
import { settlementsApi, dormitoriesApi } from '../services/api';

function Ranking() {
  const [ranking, setRanking] = useState([]);
  const [rewards, setRewards] = useState([]);
  const [dormitories, setDormitories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().slice(0, 7));

  const mockRanking = [
    {
      dorm_id: 1,
      room_number: '301',
      dorm_name: '301宿舍',
      total_kwh: 85.5,
      member_count: 4,
      avg_kwh_per_person: 21.38,
      rank: 1,
      is_improved: true,
      compared_to_last_month: -5.2,
    },
    {
      dorm_id: 2,
      room_number: '302',
      dorm_name: '302宿舍',
      total_kwh: 112.3,
      member_count: 3,
      avg_kwh_per_person: 37.43,
      rank: 2,
      is_improved: true,
      compared_to_last_month: -2.1,
    },
    {
      dorm_id: 3,
      room_number: '303',
      dorm_name: '303宿舍',
      total_kwh: 156.8,
      member_count: 4,
      avg_kwh_per_person: 39.20,
      rank: 3,
      is_improved: false,
      compared_to_last_month: 3.5,
    },
    {
      dorm_id: 4,
      room_number: '401',
      dorm_name: '401宿舍',
      total_kwh: 205.6,
      member_count: 4,
      avg_kwh_per_person: 51.40,
      rank: 4,
      is_improved: true,
      compared_to_last_month: -1.8,
    },
    {
      dorm_id: 5,
      room_number: '402',
      dorm_name: '402宿舍',
      total_kwh: 289.5,
      member_count: 4,
      avg_kwh_per_person: 72.38,
      rank: 5,
      is_improved: false,
      compared_to_last_month: 8.6,
    },
  ];

  const rewardRules = [
    { rank: 1, type: 'discount', value: 50, description: '下月电费减免50元', icon: '🥇' },
    { rank: 2, type: 'discount', value: 30, description: '下月电费减免30元', icon: '🥈' },
    { rank: 3, type: 'discount', value: 20, description: '下月电费减免20元', icon: '🥉' },
    { rank: 'top10', type: 'praise', value: 0, description: '通报表扬', icon: '🏅' },
  ];

  useEffect(() => {
    loadData();
  }, [selectedMonth]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [rankingRes, rewardsRes, dormRes] = await Promise.all([
        settlementsApi.getMonthlyRanking({ month: selectedMonth }),
        settlementsApi.getRewards({ month: selectedMonth }),
        dormitoriesApi.getAll(),
      ]);
      setRanking(rankingRes.data?.data?.length ? rankingRes.data.data : mockRanking);
      setRewards(rewardsRes.data?.data || []);
      setDormitories(dormRes.data?.data || []);
    } catch (error) {
      console.error('加载数据失败:', error);
      setRanking(mockRanking);
    } finally {
      setLoading(false);
    }
  };

  const getRankIcon = (rank) => {
    if (rank === 1) return '🥇';
    if (rank === 2) return '🥈';
    if (rank === 3) return '🥉';
    return `#${rank}`;
  };

  const getRankStyle = (rank) => {
    if (rank === 1) return { background: 'linear-gradient(135deg, #ffd700, #ffb347)', color: '#1a1a2e' };
    if (rank === 2) return { background: 'linear-gradient(135deg, #c0c0c0, #e8e8e8)', color: '#1a1a2e' };
    if (rank === 3) return { background: 'linear-gradient(135deg, #cd7f32, #daa06d)', color: 'white' };
    return { background: '#f8f9fa', color: '#1a1a2e' };
  };

  const getRewardBadge = (rank) => {
    if (rank === 1) return <span className="badge badge-success" style={{ fontSize: '12px' }}>减免50元</span>;
    if (rank === 2) return <span className="badge badge-success" style={{ fontSize: '12px' }}>减免30元</span>;
    if (rank === 3) return <span className="badge badge-success" style={{ fontSize: '12px' }}>减免20元</span>;
    if (rank <= 10) return <span className="badge badge-secondary" style={{ fontSize: '12px' }}>通报表扬</span>;
    return null;
  };

  const handleGenerateRewards = async () => {
    try {
      await settlementsApi.generateRewards({ month: selectedMonth });
      loadData();
      alert('奖励生成成功！');
    } catch (error) {
      console.error('生成奖励失败:', error);
    }
  };

  if (loading) {
    return <div className="card"><p>加载中...</p></div>;
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '16px' }}>
        <h1 style={{ color: '#1a1a2e' }}>🏆 宿舍省电排名</h1>
        <div style={{ display: 'flex', gap: '8px' }}>
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            style={{ padding: '8px 12px', borderRadius: '4px', border: '1px solid #ddd' }}
          />
          <button className="btn btn-primary" onClick={handleGenerateRewards}>
            🎁 生成本月奖励
          </button>
        </div>
      </div>

      <div className="grid-3" style={{ marginBottom: '24px' }}>
        <div style={{ padding: '20px', background: 'linear-gradient(135deg, #ffd700, #ffb347)', borderRadius: '8px' }}>
          <div style={{ fontSize: '14px', opacity: 0.9 }}>🥇 第一名</div>
          <div style={{ fontSize: '24px', fontWeight: 'bold', marginTop: '8px' }}>
            {ranking[0]?.dorm_name || '-'}
          </div>
          <div style={{ fontSize: '14px', opacity: 0.9, marginTop: '4px' }}>
            {ranking[0]?.avg_kwh_per_person?.toFixed(2) || 0} 度/人
          </div>
        </div>
        <div style={{ padding: '20px', background: 'linear-gradient(135deg, #c0c0c0, #e8e8e8)', borderRadius: '8px' }}>
          <div style={{ fontSize: '14px', opacity: 0.9 }}>🥈 第二名</div>
          <div style={{ fontSize: '24px', fontWeight: 'bold', marginTop: '8px' }}>
            {ranking[1]?.dorm_name || '-'}
          </div>
          <div style={{ fontSize: '14px', opacity: 0.9, marginTop: '4px' }}>
            {ranking[1]?.avg_kwh_per_person?.toFixed(2) || 0} 度/人
          </div>
        </div>
        <div style={{ padding: '20px', background: 'linear-gradient(135deg, #cd7f32, #daa06d)', borderRadius: '8px', color: 'white' }}>
          <div style={{ fontSize: '14px', opacity: 0.9 }}>🥉 第三名</div>
          <div style={{ fontSize: '24px', fontWeight: 'bold', marginTop: '8px' }}>
            {ranking[2]?.dorm_name || '-'}
          </div>
          <div style={{ fontSize: '14px', opacity: 0.9, marginTop: '4px' }}>
            {ranking[2]?.avg_kwh_per_person?.toFixed(2) || 0} 度/人
          </div>
        </div>
      </div>

      <div className="card">
        <h3>📋 完整排名</h3>
        <table>
          <thead>
            <tr>
              <th>排名</th>
              <th>宿舍</th>
              <th>总用电量</th>
              <th>人数</th>
              <th>人均用电量</th>
              <th>环比变化</th>
              <th>奖励</th>
            </tr>
          </thead>
          <tbody>
            {ranking.map((dorm, index) => (
              <tr key={dorm.dorm_id}>
                <td style={{ fontWeight: 'bold', textAlign: 'center' }}>
                  <span style={{
                    display: 'inline-block',
                    padding: '8px 16px',
                    borderRadius: '50%',
                    fontWeight: 'bold',
                    ...getRankStyle(dorm.rank),
                  }}>
                    {getRankIcon(dorm.rank)}
                  </span>
                </td>
                <td>
                  <strong>{dorm.dorm_name || dorm.room_number}</strong>
                </td>
                <td>{dorm.total_kwh?.toFixed(2)} 度</td>
                <td>{dorm.member_count} 人</td>
                <td style={{ fontWeight: 'bold', color: '#667eea' }}>
                  {dorm.avg_kwh_per_person?.toFixed(2)} 度
                </td>
                <td>
                  {dorm.is_improved ? (
                    <span style={{ color: '#28a745' }}>
                      ↓ {Math.abs(dorm.compared_to_last_month || 0).toFixed(1)}%
                    </span>
                  ) : (
                    <span style={{ color: '#e74c3c' }}>
                      ↑ {Math.abs(dorm.compared_to_last_month || 0).toFixed(1)}%
                    </span>
                  )}
                </td>
                <td>{getRewardBadge(dorm.rank)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card" style={{ marginTop: '24px' }}>
        <h3>🎁 奖励规则</h3>
        <div className="grid-4">
          {rewardRules.map((rule) => (
            <div key={rule.rank} style={{ padding: '16px', background: '#f8f9fa', borderRadius: '8px', textAlign: 'center' }}>
              <div style={{ fontSize: '32px', marginBottom: '8px' }}>{rule.icon}</div>
              <h4 style={{ margin: '8px 0' }}>第{rule.rank === 'top10' ? '4-10' : rule.rank}名</h4>
              <p style={{ fontSize: '14px', color: '#666', marginBottom: '8px' }}>
                {rule.description}
              </p>
              {rule.value > 0 && (
                <span className="badge badge-success">¥{rule.value}</span>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="card" style={{ marginTop: '24px' }}>
        <h3>💡 省电小贴士</h3>
        <div className="grid-2">
          <div style={{ padding: '16px', background: '#e8f5e9', borderRadius: '8px' }}>
            <h4 style={{ marginBottom: '8px', color: '#2e7d32' }}>❄️ 空调节能</h4>
            <ul style={{ fontSize: '14px', color: '#666', lineHeight: '1.8' }}>
              <li>夏季设置26°C，冬季设置20°C</li>
              <li>关闭门窗，减少冷气流失</li>
              <li>定期清洗滤网，提高效率</li>
              <li>使用节能模式，温差不超过8°C</li>
            </ul>
          </div>
          <div style={{ padding: '16px', background: '#e3f2fd', borderRadius: '8px' }}>
            <h4 style={{ marginBottom: '8px', color: '#1565c0' }}>💻 设备管理</h4>
            <ul style={{ fontSize: '14px', color: '#666', lineHeight: '1.8' }}>
              <li>关闭不用的设备，避免待机耗电</li>
              <li>使用LED节能灯具</li>
              <li>合理设置电脑休眠时间</li>
              <li>充电器不用时拔出插座</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Ranking;
