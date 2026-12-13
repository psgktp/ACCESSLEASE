import { apiRequest, buildQueryString } from './apiClient.js';

export function createAccessRequest(payload, options = {}) {
  return apiRequest('/requests', {
    method: 'POST',
    body: payload,
    ...options,
  });
}

export function listAccessRequests(params = {}, options = {}) {
  return apiRequest(`/requests${buildQueryString(params)}`, options);
}

export function getAccessRequest(requestId, options = {}) {
  return apiRequest(`/requests/${requestId}`, options);
}

export function cancelAccessRequest(requestId, options = {}) {
  return apiRequest(`/requests/${requestId}/cancel`, {
    method: 'PATCH',
    body: {},
    ...options,
  });
}

export function approveAccessRequest(requestId, payload = {}, options = {}) {
  return apiRequest(`/requests/${requestId}/approve`, {
    method: 'POST',
    body: payload,
    ...options,
  });
}

export function rejectAccessRequest(requestId, reviewNote, options = {}) {
  return apiRequest(`/requests/${requestId}/reject`, {
    method: 'POST',
    body: { reviewNote },
    ...options,
  });
}
