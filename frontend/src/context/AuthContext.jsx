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

  const clearSession = useCallback((notice = '') => {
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
    const res = await loginUser(credentials);
    tokenRef.current = res.data.token;
    setToken(res.data.token);
    setUser(res.data.user);
    setSessionNotice('');
    return res.data.user;
  }, []);

  const register = useCallback(async (payload) => {
    const res = await registerDeveloper(payload);
    tokenRef.current = res.data.token;
    setToken(res.data.token);
    setUser(res.data.user);
    setSessionNotice('');
    return res.data.user;
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!tokenRef.current) return null;
    const res = await fetchCurrentUser();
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
