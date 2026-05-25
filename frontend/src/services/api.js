import axios from 'axios';

const API_BASE_URL = '/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
});

export const membersApi = {
  getAll: () => api.get('/members'),
  getById: (id) => api.get(`/members/${id}`),
  create: (data) => api.post('/members', data),
  update: (id, data) => api.put(`/members/${id}`, data),
  delete: (id) => api.delete(`/members/${id}`),
};

export const billsApi = {
  getAll: () => api.get('/bills'),
  getById: (id) => api.get(`/bills/${id}`),
  create: (data) => api.post('/bills', data),
  validateReading: (params) => api.get('/bills/validate-reading', { params }),
  recalculate: (id, data) => api.put(`/bills/${id}/recalculate`, data),
  markPaid: (id, memberId) => api.put(`/bills/${id}/pay`, { member_id: memberId }),
  markAllPaid: (id) => api.put(`/bills/${id}/pay`),
  getUnpaidSummary: () => api.get('/bills/unpaid/summary'),
  sendReminder: (data) => api.post('/bills/unpaid/send-reminder', data),
  getReminderStatus: (memberId) => api.get(`/bills/unpaid/reminder-status/${memberId}`),
  getRules: () => api.get('/bills/rules'),
  updateRules: (data) => api.post('/bills/rules', data),
  getTrend: () => api.get('/bills/statistics/trend'),
};

export const usageApi = {
  getAll: () => api.get('/usage'),
  getByMember: (memberId) => api.get(`/usage/member/${memberId}`),
  create: (data) => api.post('/usage', data),
};

export const appliancesApi = {
  getAll: (params) => api.get('/appliances', { params }),
  getCategories: () => api.get('/appliances/categories'),
  getById: (id) => api.get(`/appliances/${id}`),
  calculateEstimate: (data) => api.post('/appliances/calculate-estimate', data),
  quickAdd: (data) => api.post('/appliances/quick-add', data),
};

export const dormitoriesApi = {
  getAll: () => api.get('/dormitories'),
  getById: (id) => api.get(`/dormitories/${id}`),
  create: (data) => api.post('/dormitories', data),
};

export const meterScanApi = {
  scan: (data) => api.post('/meter-scan/scan', data),
  parse: (data) => api.post('/meter-scan/parse', data),
  getHistory: (params) => api.get('/meter-scan/history', { params }),
  getLastReading: (roomNumber) => api.get(`/meter-scan/last-reading/${roomNumber}`),
};

export const paymentsApi = {
  getAll: (params) => api.get('/payments', { params }),
  getById: (id) => api.get(`/payments/${id}`),
  create: (data) => api.post('/payments', data),
  getMethods: () => api.get('/payments/methods/list'),
  getMonthlySummary: (params) => api.get('/payments/summary/monthly', { params }),
};

export const settlementsApi = {
  getAll: (params) => api.get('/settlements', { params }),
  getById: (id) => api.get(`/settlements/${id}`),
  create: (data) => api.post('/settlements/create', data),
  reconcile: (id, data) => api.put(`/settlements/${id}/reconcile`, data),
  getMonthlyRanking: (params) => api.get('/settlements/ranking/monthly', { params }),
  getRankingHistory: (params) => api.get('/settlements/ranking/history', { params }),
  generateRewards: (data) => api.post('/settlements/rewards/generate', data),
  getRewards: (params) => api.get('/settlements/rewards', { params }),
};

export default api;
