import { apiRequest } from './apiClient.js';

export const PROTECTED_RESOURCE_KEYS = ['system-logs', 'operational-reports', 'app-config'];

/**
 * Perform a quota-consuming READ on a protected resource.
 * Must only be invoked by explicit user action (never on mount or polling).
 */
export function readProtectedResource(resourceKey, leaseId, options = {}) {
  return apiRequest(`/protected/${resourceKey}`, {
    method: 'GET',
    headers: {
      'x-lease-id': leaseId,
    },
    ...options,
  });
}

export function checkProtectedDenial(resourceKey, leaseId, { signal } = {}) {
  if (!PROTECTED_RESOURCE_KEYS.includes(resourceKey)) throw new TypeError('Unsupported protected resource');
  return apiRequest(`/protected/${resourceKey}/denial-check`, {
    headers: { 'x-lease-id': leaseId },
    signal,
  });
}

/**
 * Perform a quota-consuming UPDATE on Application Configuration.
 * Must only be invoked by explicit user action.
 */
export function updateAppConfig(leaseId, { recordKey, payload }, options = {}) {
  return apiRequest('/protected/app-config', {
    method: 'PATCH',
    headers: {
      'x-lease-id': leaseId,
    },
    body: { recordKey, payload },
    ...options,
  });
}
