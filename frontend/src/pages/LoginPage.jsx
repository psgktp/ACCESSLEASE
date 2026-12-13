import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, Moon, Sun, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { BrandLogo } from '../components/BrandLogo.jsx';
import { FormField } from '../components/FormField.jsx';

export function LoginPage() {
  const { login, sessionNotice, clearSessionNotice } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    clearSessionNotice();

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Please enter both your email address and password.');
      return;
    }

    setSubmitting(true);
    try {
      const user = await login({ email: trimmedEmail, password });
      if (!user) return;
      const target = user.role === 'ADMIN' ? '/admin/overview' : '/developer/overview';
      navigate(target, { replace: true });
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-app px-4 py-10 text-primary">
      <div className="fixed right-4 top-4 flex items-center gap-2">
        <Link
          to="/status"
          className="rounded-lg border border-subtle bg-card px-3 py-1.5 text-xs font-medium text-secondary hover:bg-elevated hover:text-primary"
        >
          System Status
        </Link>
        <button
          type="button"
          onClick={toggleTheme}
          className="rounded-lg border border-subtle bg-card p-2 text-secondary hover:bg-elevated hover:text-primary focus:outline-none focus:ring-2 focus:ring-blue-500"
          aria-label="Toggle theme"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>

      <div className="mx-auto w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <BrandLogo />
          <p className="mt-3 max-w-sm text-sm text-secondary">
            Time- and usage-bound privileged access management and atomic lease enforcement.
          </p>
        </div>

        <div className="rounded-2xl border border-subtle bg-card p-6 shadow-xl sm:p-7">
          <div className="mb-5">
            <h1 className="text-lg font-bold text-primary">Sign in to AccessLease</h1>
            <p className="mt-1 text-xs text-secondary">
              Authenticate with your administrator or developer account.
            </p>
          </div>

          {sessionNotice && (
            <div
              role="status"
              className="mb-4 flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-600 dark:text-amber-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{sessionNotice}</span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2.5 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <FormField id="login-email" label="Email Address" required>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@accesslease.local"
                className="w-full rounded-lg border border-subtle bg-elevated px-3 py-2 text-sm text-primary placeholder:text-secondary/60 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              />
            </FormField>

            <FormField id="login-password" label="Password" required>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-lg border border-subtle bg-elevated py-2 pl-3 pr-10 text-sm text-primary placeholder:text-secondary/60 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-secondary hover:text-primary focus:outline-none focus:ring-2 focus:ring-blue-500"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </FormField>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              {submitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <div className="mt-5 border-t border-subtle pt-4 text-center text-xs text-secondary">
            Need a developer account?{' '}
            <Link to="/register" className="font-semibold text-blue-500 hover:underline">
              Register as Developer
            </Link>
          </div>
        </div>

        <p className="mt-4 text-center text-[11px] text-secondary">
          Session tokens are held strictly in application memory and clear on browser refresh.
        </p>
      </div>
    </div>
  );
}
