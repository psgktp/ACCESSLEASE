import { apiRequest } from './apiClient.js';

export function fetchHealthStatus(options = {}) {
  return apiRequest('/health', { skipAuth: true, skipUnauthorizedHandler: true, ...options });
}
