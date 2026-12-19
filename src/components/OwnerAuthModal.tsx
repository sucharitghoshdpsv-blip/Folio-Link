import React, { useEffect, useState } from 'react';
import { signInWithPopup, signOut, type User } from 'firebase/auth';
import { Cloud, KeyRound, Lock, LogOut, ShieldCheck, X } from 'lucide-react';
import { ThemeTokens } from '../data/themes';
import { auth, googleProvider, OWNER_ADMIN_EMAIL } from '../lib/firebase';
import { OwnerSessionStatus } from '../types/portfolio';
import { isVerifiedOwnerGoogleUser } from '../utils/cloudSync';

interface OwnerAuthModalProps {
  open: boolean;
  sessionStatus: OwnerSessionStatus;
  cloudUser: User | null;
  onClose: () => void;
  onAuthenticated: (token: string) => void;
  onGoogleAuthenticated?: (user: User) => void;
  onGoogleSignedOut?: () => void;
  theme: ThemeTokens;
  darkMode: boolean;
}

export function OwnerAuthModal({
  open,
  sessionStatus,
  cloudUser,
  onClose,
  onAuthenticated,
  onGoogleAuthenticated,
  onGoogleSignedOut,
  theme,
  darkMode,
}: OwnerAuthModalProps) {
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [error, setError] = useState('');
  const [googleError, setGoogleError] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  useEffect(() => {
    if (!open) {
      setPasscode('');
      setConfirmPasscode('');
      setError('');
      setGoogleError('');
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
  const isGoogleOwner = isVerifiedOwnerGoogleUser(cloudUser);

  async function handleGoogleSignIn() {
    if (googleLoading) return;
    setGoogleLoading(true);
    setGoogleError('');
    try {
      const result = await signInWithPopup(auth, googleProvider);
      if (isVerifiedOwnerGoogleUser(result.user)) {
        onGoogleAuthenticated?.(result.user);
        onClose();
      } else {
        setGoogleError(
          `Signed in as ${result.user.email || 'another account'}. Cloud editing requires ${OWNER_ADMIN_EMAIL}.`,
        );
      }
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setGoogleError('Google sign-in popup was closed before completing.');
      } else if (code === 'auth/popup-blocked') {
        setGoogleError('Popup was blocked by the browser. Allow popups and try again.');
      } else {
        setGoogleError('Could not complete Google sign-in. Check Firebase Auth Google provider settings.');
      }
    } finally {
      setGoogleLoading(false);
    }
  }

  async function handleGoogleSignOut() {
    if (googleLoading) return;
    setGoogleLoading(true);
    setGoogleError('');
    try {
      await signOut(auth);
      onGoogleSignedOut?.();
    } catch {
      setGoogleError('Could not sign out of Google right now.');
    } finally {
      setGoogleLoading(false);
    }
  }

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

        {/* Google Cloud Sync section */}
        <div
          className={`mt-4 border p-3.5 ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Cloud className={`h-3.5 w-3.5 shrink-0 ${palette.accentText}`} aria-hidden="true" />
                <p className={`text-xs font-semibold ${palette.textPrimary}`}>
                  Cloud Database Sync
                </p>
              </div>
              <p className={`mt-1 text-[11px] leading-relaxed ${palette.textSecondary}`}>
                {isGoogleOwner
                  ? `Connected as ${cloudUser?.email}. Links, gallery photos, themes, and subscribers save to Cloud Firestore.`
                  : 'Sign in with Google to save links, photos, subscribers, and analytics across redeploys.'}
              </p>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            {cloudUser ? (
              <>
                <span
                  className={`truncate font-mono text-[11px] ${
                    isGoogleOwner ? palette.accentText : palette.textSecondary
                  }`}
                >
                  {cloudUser.email}
                </span>
                <button
                  type="button"
                  onClick={handleGoogleSignOut}
                  disabled={googleLoading}
                  className={`ml-auto inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium disabled:opacity-60 ${palette.surface} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{googleLoading ? 'Signing out...' : 'Sign out Google'}</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={googleLoading}
                className={`inline-flex w-full items-center justify-center gap-2 border px-3.5 py-2 text-xs font-medium disabled:opacity-60 ${palette.surface} ${palette.border} ${palette.textPrimary} hover:opacity-90 ${theme.radiusClass}`}
              >
                <Cloud className={`h-3.5 w-3.5 ${palette.accentText}`} aria-hidden="true" />
                <span>{googleLoading ? 'Connecting Google...' : 'Sign in with Google'}</span>
              </button>
            )}
          </div>

          {googleError && (
            <p role="alert" className="mt-2 text-[11px] font-medium text-rose-600 dark:text-rose-400">
              {googleError}
            </p>
          )}
        </div>

        <p className={`mt-4 text-xs leading-relaxed ${palette.textSecondary}`}>
          {isFirstRunClaim
            ? 'Or set your local studio password to unlock Analytics, Insights, and server tools.'
            : 'Or enter your studio password to unlock local server tools and Insights.'}
        </p>

        <form onSubmit={handleSubmit} className="mt-3.5 space-y-4">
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
