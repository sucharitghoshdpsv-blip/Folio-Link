import React, { useEffect, useState } from 'react';
import { KeyRound, Lock, ShieldCheck, X } from 'lucide-react';
import { ThemeTokens } from '../data/themes';
import { OwnerSessionStatus } from '../types/portfolio';

interface OwnerAuthModalProps {
  open: boolean;
  sessionStatus: OwnerSessionStatus;
  onClose: () => void;
  onAuthenticated: (token: string) => void;
  theme: ThemeTokens;
  darkMode: boolean;
}

export function OwnerAuthModal({
  open,
  sessionStatus,
  onClose,
  onAuthenticated,
  theme,
  darkMode,
}: OwnerAuthModalProps) {
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) {
      setPasscode('');
      setConfirmPasscode('');
      setError('');
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const palette = darkMode ? theme.dark : theme.light;
  const isFirstRunClaim = !sessionStatus.claimed && !sessionStatus.envConfigured;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = passcode.trim();
    if (trimmed.length < 4) {
      setError('Enter a password of at least 4 characters.');
      return;
    }

    if (isFirstRunClaim && trimmed !== confirmPasscode.trim()) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const endpoint = isFirstRunClaim ? '/api/owner/claim' : '/api/owner/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: trimmed }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setError(data.error || 'Authentication failed.');
        return;
      }
      onAuthenticated(data.token);
      onClose();
    } catch {
      setError('Could not reach the server. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="owner-auth-title"
    >
      <div
        className={`relative w-full max-w-md ${theme.cardBorderWidthClass} p-6 sm:p-7 ${palette.surface} ${palette.border} ${theme.radiusClass} ${theme.cardShadowClass}`}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close owner login"
          className={`absolute right-4 top-4 flex h-9 w-9 items-center justify-center border ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="flex items-center gap-3 pr-10">
          <div
            className={`flex h-10 w-10 items-center justify-center border ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}
          >
            <Lock className={`h-4 w-4 ${palette.accentText}`} aria-hidden="true" />
          </div>
          <div>
            <p className={`text-xs font-medium ${palette.textSecondary}`}>
              Private Creator Access
            </p>
            <h2
              id="owner-auth-title"
              className={`text-lg font-semibold tracking-tight ${theme.displayFontClass} ${palette.textPrimary}`}
            >
              {isFirstRunClaim ? 'Claim Owner Studio' : 'Owner Sign In'}
            </h2>
          </div>
        </div>

        <p className={`mt-4 text-xs leading-relaxed ${palette.textSecondary}`}>
          {isFirstRunClaim
            ? 'Set your private owner password to lock Analytics, Insights, and the Link Dropper editor so only you can view or edit them.'
            : 'Sign in with your owner password to unlock private insights, analytics, and the Link Dropper editor.'}
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="owner-auth-password"
              className={`mb-1.5 block text-xs font-medium ${palette.textPrimary}`}
            >
              {isFirstRunClaim ? 'Create Owner Password' : 'Owner Password'}
            </label>
            <div className="relative">
              <KeyRound
                className={`pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${palette.textSecondary}`}
                aria-hidden="true"
              />
              <input
                id="owner-auth-password"
                type="password"
                value={passcode}
                onChange={(e) => {
                  setPasscode(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Minimum 4 characters"
                autoComplete={isFirstRunClaim ? 'new-password' : 'current-password'}
                className={`w-full border py-2.5 pl-10 pr-3 text-sm focus:outline-none focus:ring-2 ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
              />
            </div>
          </div>

          {isFirstRunClaim && (
            <div>
              <label
                htmlFor="owner-auth-confirm"
                className={`mb-1.5 block text-xs font-medium ${palette.textPrimary}`}
              >
                Confirm Owner Password
              </label>
              <input
                id="owner-auth-confirm"
                type="password"
                value={confirmPasscode}
                onChange={(e) => {
                  setConfirmPasscode(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Re-enter password"
                autoComplete="new-password"
                className={`w-full border px-3 py-2.5 text-sm focus:outline-none focus:ring-2 ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
              />
            </div>
          )}

          {error && (
            <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className={`border px-4 py-2 text-xs font-medium ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium disabled:opacity-60 ${theme.radiusClass} ${palette.accentBg} ${palette.accentSolidText}`}
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {loading
                  ? 'Verifying...'
                  : isFirstRunClaim
                    ? 'Claim & Unlock'
                    : 'Unlock Studio'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
