import { apiRequest, buildQueryString } from './apiClient.js';

export function listUsers(params = {}, options = {}) {
  return apiRequest(`/users${buildQueryString(params)}`, options);
}

export function getUser(userId, options = {}) {
  return apiRequest(`/users/${userId}`, options);
}

export function updateUserStatus(userId, isActive, options = {}) {
  return apiRequest(`/users/${userId}/status`, {
    method: 'PATCH',
    body: { isActive },
    ...options,
  });
}
