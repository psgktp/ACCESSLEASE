import { apiRequest } from './apiClient.js';

export function listResources(options = {}) {
  return apiRequest('/resources', options);
}

export function getResource(resourceId, options = {}) {
  return apiRequest(`/resources/${resourceId}`, options);
}

export function createResource(payload, options = {}) {
  return apiRequest('/resources', {
    method: 'POST',
    body: payload,
    ...options,
  });
}

export function updateResource(resourceId, payload, options = {}) {
  return apiRequest(`/resources/${resourceId}`, {
    method: 'PATCH',
    body: payload,
    ...options,
  });
}
