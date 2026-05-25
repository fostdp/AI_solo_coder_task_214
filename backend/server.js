const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const path = require('path');
const db = require('./models/database');

const membersRouter = require('./routes/members');
const billsRouter = require('./routes/bills');
const usageRouter = require('./routes/usage');
const appliancesRouter = require('./routes/appliances');
const dormitoriesRouter = require('./routes/dormitories');
const meterScanRouter = require('./routes/meter-scan');
const paymentsRouter = require('./routes/payments');
const settlementsRouter = require('./routes/settlements');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());
app.use(morgan('dev'));

app.use('/api/members', membersRouter);
app.use('/api/bills', billsRouter);
app.use('/api/usage', usageRouter);
app.use('/api/appliances', appliancesRouter);
app.use('/api/dormitories', dormitoriesRouter);
app.use('/api/meter-scan', meterScanRouter);
app.use('/api/payments', paymentsRouter);
app.use('/api/settlements', settlementsRouter);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: '宿舍电费分摊计算器服务运行中' });
});

async function startServer() {
  try {
    await db.init();
    
    app.listen(PORT, () => {
      console.log(`服务器运行在 http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('启动服务器失败:', error);
    process.exit(1);
  }
}

startServer();
