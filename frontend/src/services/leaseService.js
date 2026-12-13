import { apiRequest, buildQueryString } from './apiClient.js';

export function listLeases(params = {}, options = {}) {
  return apiRequest(`/leases${buildQueryString(params)}`, options);
}

export function getLease(leaseId, options = {}) {
  return apiRequest(`/leases/${leaseId}`, options);
}

export function revokeLease(leaseId, reason, options = {}) {
  return apiRequest(`/leases/${leaseId}/revoke`, {
    method: 'POST',
    body: { reason },
    ...options,
  });
}
