# 宿舍电费分摊计算器

一个功能完整的全栈应用，用于管理宿舍电费的自动分摊计算。

## 功能特性

- 👥 **成员管理**：添加、编辑、删除宿舍成员
- 💡 **账单管理**：录入电表读数，自动计算电费
- 🔌 **电器使用记录**：录入各成员电器使用情况
- 📊 **智能分摊**：30%基础公摊 + 70%按使用量分摊
- 📈 **数据可视化**：用电趋势图、人均对比图、分摊比例饼图
- ⚠️ **欠费提醒**：自动生成提醒文案，一键复制
- 📋 **历史查询**：查看所有历史账单和分摊明细

## 技术栈

- **前端**：React 18 + React Router + Recharts + Axios
- **后端**：Node.js + Express
- **数据库**：SQLite (better-sqlite3)
- **样式**：纯CSS（响应式设计）

## 项目结构

```
.
├── backend/                 # 后端API服务
│   ├── models/             # 数据库模型
│   │   └── database.js     # SQLite数据库初始化
│   ├── routes/             # API路由
│   │   ├── bills.js        # 账单管理API
│   │   ├── members.js      # 成员管理API
│   │   └── usage.js        # 电器使用API
│   ├── package.json
│   └── server.js           # Express服务器入口
├── frontend/               # React前端应用
│   ├── public/
│   │   └── index.html
│   ├── src/
│   │   ├── pages/          # 页面组件
│   │   │   ├── Dashboard.js      # 仪表盘
│   │   │   ├── Members.js        # 成员管理
│   │   │   ├── Bills.js          # 账单列表
│   │   │   ├── CreateBill.js     # 新建账单
│   │   │   ├── BillDetail.js     # 账单详情
│   │   │   └── UnpaidReminder.js # 欠费提醒
│   │   ├── services/
│   │   │   └── api.js      # API服务封装
│   │   ├── App.js          # 主应用组件
│   │   ├── index.js        # 入口文件
│   │   └── index.css       # 全局样式
│   └── package.json
└── README.md
```

## 分摊算法说明

系统采用**混合分摊模式**，兼顾公平和实用性：

1. **基础分摊（30%）**：按人数平均分摊，体现公共资源占用
2. **使用分摊（70%）**：根据各成员电器使用预估用电量比例分摊

如果没有录入电器使用记录，则70%部分也按人数平均分摊。

预估用电量计算公式：
```
预估用电量 = 功率(W) × 每天使用小时数 × 使用天数 ÷ 1000
```

## 快速开始

### 1. 安装后端依赖

```bash
cd backend
npm install
```

### 2. 启动后端服务

```bash
cd backend
npm start
```

后端服务将在 http://localhost:5000 启动

### 3. 安装前端依赖

```bash
cd frontend
npm install
```

### 4. 启动前端应用

```bash
cd frontend
npm start
```

前端应用将在 http://localhost:3000 启动

## API接口说明

### 成员管理
- `GET /api/members` - 获取所有成员
- `POST /api/members` - 添加新成员
- `PUT /api/members/:id` - 更新成员信息
- `DELETE /api/members/:id` - 删除成员（软删除）

### 账单管理
- `GET /api/bills` - 获取所有账单
- `GET /api/bills/:id` - 获取账单详情
- `POST /api/bills` - 创建新账单（自动计算分摊）
- `PUT /api/bills/:id/pay` - 标记付款
- `GET /api/bills/unpaid/summary` - 欠费统计
- `GET /api/bills/statistics/trend` - 用电趋势数据

### 电器使用
- `GET /api/usage` - 获取所有使用记录
- `POST /api/usage` - 添加使用记录

## 默认数据

首次启动时，系统会自动创建4个示例成员：张三、李四、王五、赵六。

## 使用流程

1. **添加成员**：在"成员管理"页面添加宿舍所有成员
2. **创建账单**：
   - 填写月份、上期读数、本期读数
   - 可选：录入各成员的电器使用情况
   - 系统自动预览分摊结果
   - 确认后创建账单
3. **查看明细**：在账单详情页查看各成员分摊金额
4. **标记付款**：收到费用后标记为已付款
5. **欠费提醒**：在欠费提醒页面查看和复制提醒文案

## 数据库

数据存储在 `backend/dormitory.db` SQLite文件中，包含以下表：

- `members` - 成员信息
- `electricity_bills` - 电费账单
- `appliance_usage` - 电器使用记录
- `bill_splits` - 分摊明细
