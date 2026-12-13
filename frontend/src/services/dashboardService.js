import { apiRequest } from './apiClient.js';

export function fetchDashboardStats(options = {}) {
  return apiRequest('/dashboard/stats', options);
}
