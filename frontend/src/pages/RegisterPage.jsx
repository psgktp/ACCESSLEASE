import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, UserPlus, Moon, Sun, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { BrandLogo } from '../components/BrandLogo.jsx';
import { FormField } from '../components/FormField.jsx';

export function RegisterPage() {
  const { register } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    if (trimmedName.length < 2) {
      setError('Name must be at least 2 characters.');
      return;
    }
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (new TextEncoder().encode(password).length > 72) {
      setError('Password must fit within 72 UTF-8 bytes.');
      return;
    }

    setSubmitting(true);
    try {
      if (!await register({ name: trimmedName, email: trimmedEmail, password })) return;
      navigate('/developer/overview', { replace: true });
    } catch (err) {
      setError(err.message || 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-app px-4 py-10 text-primary">
      <div className="fixed right-4 top-4">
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
            Create a developer account to request temporary, audited access to protected resources.
          </p>
        </div>

        <div className="rounded-2xl border border-subtle bg-card p-6 shadow-xl sm:p-7">
          <div className="mb-5">
            <h1 className="text-lg font-bold text-primary">Developer Registration</h1>
            <p className="mt-1 text-xs text-secondary">
              Public registration assigns the <span className="font-semibold text-primary">DEVELOPER</span> role automatically on the server.
            </p>
          </div>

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
            <FormField id="reg-name" label="Full Name" required>
              <input
                id="reg-name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Aarav Nair"
                className="w-full rounded-lg border border-subtle bg-elevated px-3 py-2 text-sm text-primary placeholder:text-secondary/60 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              />
            </FormField>

            <FormField id="reg-email" label="Email Address" required>
              <input
                id="reg-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="aarav@accesslease.local"
                className="w-full rounded-lg border border-subtle bg-elevated px-3 py-2 text-sm text-primary placeholder:text-secondary/60 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              />
            </FormField>

            <FormField
              id="reg-password"
              label="Password"
              required
              hint="Minimum 8 characters (maximum 72 UTF-8 bytes)."
            >
              <div className="relative">
                <input
                  id="reg-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create a strong password"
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
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              {submitting ? 'Creating account...' : 'Create Developer Account'}
            </button>
          </form>

          <div className="mt-5 border-t border-subtle pt-4 text-center text-xs text-secondary">
            Already have an account?{' '}
            <Link to="/login" className="font-semibold text-blue-500 hover:underline">
              Sign in
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
