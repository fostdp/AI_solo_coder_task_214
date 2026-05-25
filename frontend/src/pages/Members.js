import React, { useState, useEffect } from 'react';
import { membersApi } from '../services/api';

function Members() {
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingMember, setEditingMember] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    room_number: '',
  });

  useEffect(() => {
    loadMembers();
  }, []);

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

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    try {
      if (editingMember) {
        await membersApi.update(editingMember.id, formData);
      } else {
        await membersApi.create(formData);
      }
      setShowModal(false);
      setEditingMember(null);
      setFormData({ name: '', room_number: '' });
      loadMembers();
    } catch (error) {
      console.error('保存成员失败:', error);
      alert(error.response?.data?.message || '保存失败');
    }
  };

  const handleEdit = (member) => {
    setEditingMember(member);
    setFormData({
      name: member.name,
      room_number: member.room_number || '',
    });
    setShowModal(true);
  };

  const handleDelete = async (member) => {
    if (window.confirm(`确定要删除成员 "${member.name}" 吗？`)) {
      try {
        await membersApi.delete(member.id);
        loadMembers();
      } catch (error) {
        console.error('删除成员失败:', error);
        alert('删除失败');
      }
    }
  };

  const handleAddNew = () => {
    setEditingMember(null);
    setFormData({ name: '', room_number: '' });
    setShowModal(true);
  };

  if (loading) {
    return <div className="card"><p>加载中...</p></div>;
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
        <h1 style={{ color: '#1a1a2e' }}>👥 成员管理</h1>
        <button className="btn btn-primary" onClick={handleAddNew}>
          ➕ 添加成员
        </button>
      </div>

      <div className="card">
        <h2>宿舍成员列表</h2>
        {members.length === 0 ? (
          <p style={{ textAlign: 'center', color: '#666', padding: '40px' }}>
            暂无成员，请点击上方按钮添加
          </p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>姓名</th>
                <th>宿舍号</th>
                <th>加入时间</th>
                <th>欠费金额</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {members.map((member) => (
                <tr key={member.id}>
                  <td>{member.id}</td>
                  <td><strong>{member.name}</strong></td>
                  <td>{member.room_number || '-'}</td>
                  <td>{new Date(member.join_date).toLocaleDateString()}</td>
                  <td>
                    {member.unpaid_amount > 0 ? (
                      <span className="badge badge-danger">
                        ¥{member.unpaid_amount.toFixed(2)}
                      </span>
                    ) : (
                      <span className="badge badge-success">无欠费</span>
                    )}
                  </td>
                  <td>
                    <button 
                      className="btn btn-secondary" 
                      onClick={() => handleEdit(member)}
                    >
                      编辑
                    </button>
                    <button 
                      className="btn btn-danger" 
                      onClick={() => handleDelete(member)}
                    >
                      删除
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>{editingMember ? '编辑成员' : '添加成员'}</h3>
            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label>姓名 *</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  required
                  placeholder="请输入成员姓名"
                />
              </div>
              <div className="form-group">
                <label>宿舍号</label>
                <input
                  type="text"
                  value={formData.room_number}
                  onChange={(e) => setFormData({ ...formData, room_number: e.target.value })}
                  placeholder="例如：301"
                />
              </div>
              <div className="modal-actions">
                <button 
                  type="button" 
                  className="btn btn-secondary"
                  onClick={() => setShowModal(false)}
                >
                  取消
                </button>
                <button type="submit" className="btn btn-primary">
                  {editingMember ? '保存修改' : '添加'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default Members;
