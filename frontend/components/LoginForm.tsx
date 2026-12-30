'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, Eye, EyeOff, Loader2 } from 'lucide-react';
import { getCurrentUser, loginWithEmailPassword } from '@/lib/api';
import { FAST_EASE } from './MotionPrimitives';

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const submittingRef = useRef(false);

  useEffect(() => {
    let active = true;
    getCurrentUser()
      .then((user) => {
        if (!active) return;
        if (user) {
          router.replace('/');
        } else {
          setCheckingSession(false);
        }
      })
      .catch(() => {
        if (active) setCheckingSession(false);
      });
    return () => {
      active = false;
    };
  }, [router]);

  const handleSubmit = useCallback(
    async (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (submittingRef.current) return;

      setError(null);
      const trimmedEmail = email.trim();
      if (!trimmedEmail || !password) {
        setError('Please enter both your email address and password.');
        return;
      }

      submittingRef.current = true;
      setSubmitting(true);

      try {
        await loginWithEmailPassword(trimmedEmail, password);
        router.replace('/');
        router.refresh();
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to sign in. Please try again.'
        );
        submittingRef.current = false;
        setSubmitting(false);
      }
    },
    [email, password, router]
  );

  if (checkingSession) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-white lg:bg-[#f6f8f7]">
        <Loader2
          className="h-6 w-6 animate-spin text-brand-700"
          aria-label="Checking session"
        />
      </div>
    );
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-white px-4 py-10 lg:bg-[#f6f8f7]">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: FAST_EASE }}
        className="w-full max-w-[400px] rounded-2xl border border-gray-200/90 bg-white p-6 shadow-sheet sm:p-8"
      >
        <div className="flex flex-col items-center text-center">
          <div className="h-14 w-14 overflow-hidden rounded-2xl border border-gray-200 bg-[#222222] shadow-sm">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.jpg"
              alt="Halt & Charge"
              className="h-full w-full scale-[1.08] object-cover object-center"
            />
          </div>
          <h1 className="mt-4 text-xl font-bold tracking-[-0.02em] text-gray-900">
            Halt &amp; Charge
          </h1>
          <p className="mt-0.5 text-xs font-semibold text-brand-700">
            Site Visit Tracker
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-7 space-y-4">
          {/* Email Address */}
          <div className="space-y-1.5">
            <label htmlFor="email" className="field-label">
              Email Address
            </label>
            <input
              id="email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="Enter email address"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setError(null);
              }}
              disabled={submitting}
              required
              className="field-input"
            />
          </div>

          {/* Password + Show / Hide Password button */}
          <div className="space-y-1.5">
            <label htmlFor="password" className="field-label">
              Password
            </label>
            <div className="relative">
              <input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Enter password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError(null);
                }}
                disabled={submitting}
                required
                className="field-input pr-12"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                disabled={submitting}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-700/30 disabled:opacity-50"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <AnimatePresence initial={false}>
            {error && (
              <motion.div
                key={error}
                role="alert"
                initial={{ opacity: 0, y: -3 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -3 }}
                transition={{ duration: 0.16 }}
                className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
                  aria-hidden="true"
                />
                <span>{error}</span>
              </motion.div>
            )}
          </AnimatePresence>

          <button
            type="submit"
            disabled={submitting}
            className="mt-2 inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-brand-700 px-5 py-3 text-[15px] font-semibold text-white shadow-card transition-colors duration-150 hover:bg-brand-800 active:bg-brand-900 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Signing In...</span>
              </>
            ) : (
              <span>Sign In</span>
            )}
          </button>
        </form>
      </motion.div>
    </main>
  );
}
