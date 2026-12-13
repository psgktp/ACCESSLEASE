const API_BASE_URL = import.meta.env?.VITE_API_BASE_URL || '/api/v1';

let tokenProvider = () => null;
let unauthorizedHandler = null;

/**
 * Register in-memory token getter and 401 handler from AuthContext.
 * Keeps JWT strictly in React memory (never localStorage).
 */
export function configureApiAuth({ getToken, onUnauthorized }) {
  tokenProvider = getToken || (() => null);
  unauthorizedHandler = onUnauthorized || null;
}

export class ApiError extends Error {
  constructor({ status, code, message, details = null, payload = null }) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.payload = payload;
  }
}

export function buildQueryString(params = {}) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, String(value));
    }
  }
  const str = search.toString();
  return str ? `?${str}` : '';
}

/**
 * Lightweight Fetch API wrapper for AccessLease backend requests.
 * Never retries automatically.
 */
export async function apiRequest(path, options = {}) {
  const {
    method = 'GET',
    body,
    headers = {},
    signal,
    skipAuth = false,
    skipUnauthorizedHandler = false,
  } = options;

  const requestHeaders = { ...headers };
  if (body !== undefined && !requestHeaders['Content-Type']) {
    requestHeaders['Content-Type'] = 'application/json';
  }

  const requestToken = skipAuth ? null : tokenProvider();
  if (requestToken) requestHeaders.Authorization = `Bearer ${requestToken}`;

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: requestHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (err) {
    if (err.name === 'AbortError') {
      throw err;
    }
    throw new ApiError({
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Unable to reach the AccessLease backend server. Verify it is running.',
    });
  }

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    const code = payload?.error?.code || `HTTP_${response.status}`;
    const message = payload?.error?.message || `Request failed with status ${response.status}`;
    const details = payload?.error?.details || null;

    if (response.status === 401 && requestToken && requestToken === tokenProvider() &&
        !signal?.aborted && !skipUnauthorizedHandler && unauthorizedHandler) {
      unauthorizedHandler(code, message);
    }

    throw new ApiError({
      status: response.status,
      code,
      message,
      details,
      payload,
    });
  }

  return payload;
}
