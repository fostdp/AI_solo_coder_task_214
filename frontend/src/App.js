import React from 'react';
import { Routes, Route, NavLink } from 'react-router-dom';
import Dashboard from './pages/Dashboard';
import Members from './pages/Members';
import Bills from './pages/Bills';
import BillDetail from './pages/BillDetail';
import CreateBill from './pages/CreateBill';
import UnpaidReminder from './pages/UnpaidReminder';
import Appliances from './pages/Appliances';
import Estimate from './pages/Estimate';
import Payments from './pages/Payments';
import Settlements from './pages/Settlements';
import Ranking from './pages/Ranking';

function App() {
  return (
    <div className="App">
      <nav>
        <ul>
          <li>
            <NavLink to="/" end>
              📊 仪表盘
            </NavLink>
          </li>
          <li>
            <NavLink to="/members">
              👥 成员管理
            </NavLink>
          </li>
          <li>
            <NavLink to="/bills">
              💡 账单管理
            </NavLink>
          </li>
          <li>
            <NavLink to="/bills/new">
              ➕ 新建账单
            </NavLink>
          </li>
          <li>
            <NavLink to="/unpaid">
              ⚠️ 欠费提醒
            </NavLink>
          </li>
          <li>
            <NavLink to="/appliances">
              🔌 电器库
            </NavLink>
          </li>
          <li>
            <NavLink to="/estimate">
              💰 预估
            </NavLink>
          </li>
          <li>
            <NavLink to="/payments">
              💳 支付
            </NavLink>
          </li>
          <li>
            <NavLink to="/settlements">
              📊 结算
            </NavLink>
          </li>
          <li>
            <NavLink to="/ranking">
              🏆 排名
            </NavLink>
          </li>
        </ul>
      </nav>

      <div className="container">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/members" element={<Members />} />
          <Route path="/bills" element={<Bills />} />
          <Route path="/bills/new" element={<CreateBill />} />
          <Route path="/bills/:id" element={<BillDetail />} />
          <Route path="/unpaid" element={<UnpaidReminder />} />
          <Route path="/appliances" element={<Appliances />} />
          <Route path="/estimate" element={<Estimate />} />
          <Route path="/payments" element={<Payments />} />
          <Route path="/settlements" element={<Settlements />} />
          <Route path="/ranking" element={<Ranking />} />
        </Routes>
      </div>
    </div>
  );
}

export default App;
