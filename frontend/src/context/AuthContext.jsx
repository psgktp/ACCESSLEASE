import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { configureApiAuth } from '../services/apiClient.js';
import {
  fetchCurrentUser,
  loginUser,
  registerDeveloper,
} from '../services/authService.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [sessionNotice, setSessionNotice] = useState('');
  const tokenRef = useRef(null);
  const authAttempt = useRef(0);

  const clearSession = useCallback((notice = '') => {
    authAttempt.current += 1;
    tokenRef.current = null;
    setToken(null);
    setUser(null);
    setSessionNotice(notice);
  }, []);

  useEffect(() => {
    configureApiAuth({
      getToken: () => tokenRef.current,
      onUnauthorized: (code) => {
        const message =
          code === 'TOKEN_EXPIRED'
            ? 'Your session has expired. Please sign in again.'
            : 'Your session is no longer valid. Please sign in again.';
        clearSession(message);
      },
    });
  }, [clearSession]);

  const login = useCallback(async (credentials) => {
    const attempt = ++authAttempt.current;
    const res = await loginUser(credentials);
    if (attempt !== authAttempt.current) return null;
    tokenRef.current = res.data.token;
    setToken(res.data.token);
    setUser(res.data.user);
    setSessionNotice('');
    return res.data.user;
  }, []);

  const register = useCallback(async (payload) => {
    const attempt = ++authAttempt.current;
    const res = await registerDeveloper(payload);
    if (attempt !== authAttempt.current) return null;
    tokenRef.current = res.data.token;
    setToken(res.data.token);
    setUser(res.data.user);
    setSessionNotice('');
    return res.data.user;
  }, []);

  const refreshProfile = useCallback(async () => {
    const requestToken = tokenRef.current;
    if (!requestToken) return null;
    const res = await fetchCurrentUser();
    if (requestToken !== tokenRef.current) return null;
    setUser(res.data);
    return res.data;
  }, []);

  const logout = useCallback(() => {
    clearSession('');
  }, [clearSession]);

  const clearSessionNotice = useCallback(() => {
    setSessionNotice('');
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: Boolean(token && user),
        sessionNotice,
        clearSessionNotice,
        login,
        register,
        refreshProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
