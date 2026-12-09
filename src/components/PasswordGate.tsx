import React, { useState } from 'react';
import { KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { ThemeTokens } from '../data/themes';
import { verifyPasscode } from '../utils/crypto';

interface PasswordGateProps {
  ownerName: string;
  passcodeHash: string;
  hint: string;
  isDefaultDemoCode: boolean;
  onUnlock: () => void;
  theme: ThemeTokens;
  darkMode: boolean;
}

export function PasswordGate({
  ownerName,
  passcodeHash,
  hint,
  isDefaultDemoCode,
  onUnlock,
  theme,
  darkMode,
}: PasswordGateProps) {
  const [passcode, setPasscode] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const palette = darkMode ? theme.dark : theme.light;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!passcode.trim()) {
      setError('Enter the access passcode to view this portfolio.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const ok = await verifyPasscode(passcode, passcodeHash);
      if (ok) {
        onUnlock();
      } else {
        setError('Incorrect passcode. Please check your invitation note and try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main
      className={`min-h-screen flex items-center justify-center px-4 py-12 transition-colors duration-200 ${palette.canvas} ${theme.bodyFontClass}`}
    >
      <div
        className={`w-full max-w-md border p-6 sm:p-8 ${palette.surface} ${palette.border} ${theme.radiusClass} ${theme.cardShadowClass}`}
      >
        <div className="mb-6 flex items-center gap-3">
          <div
            className={`flex h-11 w-11 items-center justify-center border ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}
          >
            <Lock className={`h-5 w-5 ${palette.accentText}`} aria-hidden="true" />
          </div>
          <div>
            <p className={`text-xs font-medium ${palette.textSecondary}`}>
              Protected Portfolio
            </p>
            <h1 className={`text-xl font-semibold tracking-tight ${theme.displayFontClass} ${palette.textPrimary}`}>
              {ownerName}
            </h1>
          </div>
        </div>

        <p className={`mb-6 text-sm leading-relaxed ${palette.textSecondary}`}>
          This portfolio link hub is protected by an owner passcode. Enter the code below to unlock links, case studies, and contact details.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="portfolio-gate-passcode"
              className={`mb-1.5 block text-xs font-medium ${palette.textPrimary}`}
            >
              Passcode
            </label>
            <div className="relative">
              <KeyRound
                className={`pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${palette.textSecondary}`}
                aria-hidden="true"
              />
              <input
                id="portfolio-gate-passcode"
                type="password"
                value={passcode}
                onChange={(e) => {
                  setPasscode(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Enter passcode"
                autoComplete="current-password"
                className={`w-full border py-2.5 pl-10 pr-3 text-sm focus:outline-none focus:ring-2 ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
              />
            </div>
            {error && (
              <p role="alert" className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">
                {error}
              </p>
            )}
          </div>

          {hint && (
            <p className={`text-xs ${palette.textSecondary}`}>
              Hint: {hint}
              {isDefaultDemoCode ? ' (Demo code: 2026)' : ''}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className={`inline-flex w-full items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium transition-opacity disabled:opacity-60 ${theme.radiusClass} ${palette.accentBg} ${palette.accentSolidText}`}
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>{submitting ? 'Verifying...' : 'Unlock Portfolio'}</span>
          </button>
        </form>
      </div>
    </main>
  );
}
