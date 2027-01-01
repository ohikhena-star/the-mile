import React, { useState } from 'react';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { MileMark } from './MileLogo';
import { api } from '@/lib/api';
import { signedIn, useApp } from '@/lib/store';

type AuthMode = 'login' | 'register' | 'forgot';

export function AuthGate() {
  const needsSetup = useApp((s) => s.needsSetup);
  const [mode, setMode] = useState<AuthMode>(needsSetup ? 'register' : 'login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [resetStep, setResetStep] = useState<'request' | 'verify'>('request');
  const [resetCode, setResetCode] = useState('');
  const [sentCodeHint, setSentCodeHint] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  function switchMode(next: AuthMode) {
    setMode(next);
    setErr('');
    setPassword('');
    setConfirmPassword('');
    setResetStep('request');
    setResetCode('');
    setSentCodeHint('');
  }

  async function submitAuth(e: React.FormEvent) {
    e.preventDefault();
    setErr('');

    if (mode === 'register') {
      if (!name.trim()) {
        setErr('Please enter your name.');
        return;
      }
      if (!email.trim()) {
        setErr('Please enter your email address.');
        return;
      }
      if (password.length < 8) {
        setErr('Password must be at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setErr('Passwords do not match.');
        return;
      }
      setBusy(true);
      try {
        const res = await api.register({ name: name.trim(), email: email.trim(), password });
        await signedIn(res.user);
      } catch (e) {
        setErr((e as Error).message || 'Unable to create account.');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (mode === 'login') {
      if (!email.trim()) {
        setErr('Please enter your email address.');
        return;
      }
      if (!password) {
        setErr('Please enter your password.');
        return;
      }
      setBusy(true);
      try {
        const res = await api.login({ email: email.trim(), password });
        await signedIn(res.user);
      } catch (e) {
        setErr((e as Error).message || 'Unable to sign in.');
      } finally {
        setBusy(false);
      }
      return;
    }

    // Forgot password flow
    if (resetStep === 'request') {
      if (!email.trim()) {
        setErr('Please enter your account email.');
        return;
      }
      setBusy(true);
      try {
        const res = await api.forgotPassword({ email: email.trim() });
        setSentCodeHint(res.resetCode ?? '');
        setResetStep('verify');
      } catch (e) {
        setErr((e as Error).message || 'Could not start password reset.');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!resetCode.trim()) {
      setErr('Please enter the 6-digit reset code.');
      return;
    }
    if (password.length < 8) {
      setErr('New password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setErr('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await api.resetPassword({ email: email.trim(), code: resetCode.trim(), password });
      await signedIn(res.user);
    } catch (e) {
      setErr((e as Error).message || 'Invalid or expired reset code.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center p-4">
      <div className="w-full max-w-md card p-6 sm:p-7 space-y-5">
        <div className="flex items-center gap-2.5">
          <MileMark className="w-9 h-9 rounded-2xl" />
          <div>
            <p className="text-sm font-semibold text-ink">the mile</p>
            <p className="text-[11px] text-sub">2027 Personal Life &amp; Goals OS</p>
          </div>
        </div>

        <div>
          <h1 className="text-lg font-semibold text-ink">
            {mode === 'login'
              ? 'Welcome back'
              : mode === 'register'
                ? 'Create your account'
                : resetStep === 'request'
                  ? 'Reset your password'
                  : 'Enter reset code'}
          </h1>
          <p className="text-xs text-sub mt-1">
            {mode === 'login'
              ? 'Sign in to access your goals, tasks, habits, notes, and analytics.'
              : mode === 'register'
                ? 'Start planning, executing, and reflecting on your 2027 goals.'
                : resetStep === 'request'
                  ? 'Enter your email address to generate a one-time reset code.'
                  : 'Enter the 6-digit code and choose a new password.'}
          </p>
        </div>

        <form onSubmit={submitAuth} className="space-y-3.5">
          {mode === 'register' && (
            <div>
              <label className="label">Your name</label>
              <input
                className="field"
                required
                disabled={busy}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Alex"
                autoFocus
              />
            </div>
          )}

          <div>
            <label className="label">Email</label>
            <input
              type="email"
              className="field"
              required
              disabled={busy || (mode === 'forgot' && resetStep === 'verify')}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@domain.com"
              autoFocus={mode !== 'register'}
            />
          </div>

          {mode === 'forgot' && resetStep === 'verify' && (
            <>
              {sentCodeHint ? (
                <div className="rounded-xl bg-muted/70 border border-line px-3 py-2 text-xs text-ink">
                  SMTP is not configured locally. Your one-time reset code:{' '}
                  <span className="font-mono font-bold tracking-wider">{sentCodeHint}</span>
                </div>
              ) : (
                <div className="rounded-xl bg-muted/70 border border-line px-3 py-2 text-xs text-ink">
                  We sent a 6-digit reset code to <span className="font-medium">{email}</span>. Check your inbox (and spam folder).
                </div>
              )}
              <div>
                <label className="label">6-digit reset code</label>
                <input
                  className="field font-mono tracking-widest"
                  required
                  disabled={busy}
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value)}
                  placeholder="123456"
                  autoFocus
                />
              </div>
            </>
          )}

          {(mode !== 'forgot' || resetStep === 'verify') && (
            <div>
              <div className="flex items-center justify-between">
                <label className="label">{mode === 'forgot' ? 'New password (8+ chars)' : 'Password'}</label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => switchMode('forgot')}
                    className="text-[11px] font-medium text-sub hover:text-ink transition mb-1"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  type={showPw ? 'text' : 'password'}
                  className="field pr-10"
                  required
                  minLength={mode === 'login' ? 1 : 8}
                  disabled={busy}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((s) => !s)}
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-sub hover:text-ink transition"
                >
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          {(mode === 'register' || (mode === 'forgot' && resetStep === 'verify')) && (
            <div>
              <label className="label">Confirm password</label>
              <div className="relative">
                <input
                  type={showConfirmPw ? 'text' : 'password'}
                  className="field pr-10"
                  required
                  minLength={8}
                  disabled={busy}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPw((s) => !s)}
                  aria-label={showConfirmPw ? 'Hide confirm password' : 'Show confirm password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-sub hover:text-ink transition"
                >
                  {showConfirmPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          {err && (
            <p className="text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl px-3 py-2">
              {err}
            </p>
          )}

          <button type="submit" disabled={busy} className="btn-primary w-full mt-2">
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            {busy
              ? 'Please wait…'
              : mode === 'login'
                ? 'Sign in'
                : mode === 'register'
                  ? 'Create account'
                  : resetStep === 'request'
                    ? 'Send reset code'
                    : 'Reset password'}
          </button>
        </form>

        <div className="pt-2 border-t border-line/60 text-center text-xs text-sub space-y-2">
          <div>
            {mode === 'login' ? (
              <>
                Don&apos;t have an account?{' '}
                <button type="button" onClick={() => switchMode('register')} className="font-semibold text-ink hover:underline">
                  Sign up
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button type="button" onClick={() => switchMode('login')} className="font-semibold text-ink hover:underline">
                  Sign in
                </button>
              </>
            )}
          </div>
          <p className="text-[11px] text-faint leading-relaxed">
            Public Beta · Your email, goals, tasks, and notes are stored privately for your account and can be exported or deleted anytime in Settings.
          </p>
        </div>
      </div>
    </div>
  );
}
