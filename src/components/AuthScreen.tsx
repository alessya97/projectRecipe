import React, { useState } from 'react';
import { ArrowRight, ChefHat, Loader2 } from 'lucide-react';
import { motion } from 'motion/react';
import { api, ApiError, type UserDto } from '../api/client';

interface AuthScreenProps {
  onAuthenticated: (user: UserDto) => void;
}

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [withSampleData, setWithSampleData] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setFieldErrors({});
    try {
      const { user } =
        mode === 'login'
          ? await api.auth.login(email, password)
          : await api.auth.register({
              email,
              password,
              displayName: displayName.trim() || undefined,
              withSampleData,
            });
      onAuthenticated(user);
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(err.fieldErrors);
        setError(err.code === 'VALIDATION_ERROR' ? null : err.message);
      } else {
        setError('Errore inatteso. Riprova.');
      }
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    'w-full h-11 px-4 rounded-xl border border-neutral-200 bg-white text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-neutral-900/10 focus:border-neutral-400 transition';

  return (
    <div className="min-h-screen bg-[#F4F4F2] flex items-center justify-center px-4 py-10">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-sm"
      >
        <div className="flex items-center gap-3 mb-8">
          <div className="w-11 h-11 rounded-xl bg-neutral-900 text-white flex items-center justify-center">
            <ChefHat className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-base font-bold text-neutral-900 leading-tight">Mensa</p>
            <p className="text-xs text-neutral-500">Ricettario & Meal Prep</p>
          </div>
        </div>

        <p className="text-[11px] font-semibold tracking-[0.12em] uppercase text-neutral-500">
          {mode === 'login' ? 'Bentornato' : 'Inizia ora'}
        </p>
        <h1 className="font-display text-3xl font-bold tracking-tight text-neutral-900 mt-1">
          {mode === 'login' ? 'Accedi al tuo ricettario' : 'Crea il tuo ricettario'}
        </h1>

        <form
          onSubmit={submit}
          noValidate
          className="mt-6 bg-white rounded-3xl border border-neutral-200/70 shadow-[0_14px_38px_rgba(15,23,42,0.06)] p-5 sm:p-6 space-y-4"
        >
          {mode === 'register' && (
            <div className="space-y-1.5">
              <label htmlFor="auth-name" className="text-xs font-semibold text-neutral-700">
                Nome <span className="font-normal text-neutral-400">(facoltativo)</span>
              </label>
              <input
                id="auth-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                autoComplete="name"
                className={inputClass}
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="auth-email" className="text-xs font-semibold text-neutral-700">
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
              aria-invalid={Boolean(fieldErrors.email)}
              className={inputClass}
            />
            {fieldErrors.email && <p className="text-[11px] text-rose-600">{fieldErrors.email}</p>}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="auth-password" className="text-xs font-semibold text-neutral-700">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              required
              aria-invalid={Boolean(fieldErrors.password)}
              className={inputClass}
            />
            {fieldErrors.password ? (
              <p className="text-[11px] text-rose-600">{fieldErrors.password}</p>
            ) : (
              mode === 'register' && (
                <p className="text-[11px] text-neutral-500">Almeno 8 caratteri, con lettere e numeri.</p>
              )
            )}
          </div>

          {mode === 'register' && (
            <label className="flex items-start gap-2.5 text-xs text-neutral-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={withSampleData}
                onChange={(e) => setWithSampleData(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-neutral-300 accent-neutral-900"
              />
              <span>Parti con 6 ricette di esempio e un piano settimanale già impostato</span>
            </label>
          )}

          {error && (
            <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !email || !password}
            className="w-full h-11 rounded-full bg-neutral-900 hover:bg-neutral-800 disabled:opacity-40 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <>
                <span>{mode === 'login' ? 'Accedi' : 'Crea account'}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </>
            )}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-neutral-600">
          {mode === 'login' ? 'Non hai un account?' : 'Hai già un account?'}{' '}
          <button
            type="button"
            onClick={() => {
              setMode(mode === 'login' ? 'register' : 'login');
              setError(null);
              setFieldErrors({});
            }}
            className="font-semibold text-neutral-900 hover:underline"
          >
            {mode === 'login' ? 'Registrati' : 'Accedi'}
          </button>
        </p>
      </motion.div>
    </div>
  );
}
