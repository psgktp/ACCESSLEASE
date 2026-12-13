import { apiRequest, buildQueryString } from './apiClient.js';

export function listAuditLogs(params = {}, options = {}) {
  return apiRequest(`/audit-logs${buildQueryString(params)}`, options);
}
