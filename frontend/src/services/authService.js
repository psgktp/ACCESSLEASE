import { apiRequest } from './apiClient.js';

export function loginUser(credentials, options = {}) {
  return apiRequest('/auth/login', {
    method: 'POST',
    body: credentials,
    skipAuth: true,
    skipUnauthorizedHandler: true,
    ...options,
  });
}

export function registerDeveloper(payload, options = {}) {
  return apiRequest('/auth/register', {
    method: 'POST',
    body: payload,
    skipAuth: true,
    skipUnauthorizedHandler: true,
    ...options,
  });
}

export function fetchCurrentUser(options = {}) {
  return apiRequest('/auth/me', options);
}
