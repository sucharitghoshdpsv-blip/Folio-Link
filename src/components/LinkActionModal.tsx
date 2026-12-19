import React, { useEffect, useState } from 'react';
import { ArrowUpRight, Lock, Unlock, X } from 'lucide-react';
import { ThemeTokens } from '../data/themes';
import { PortfolioLink } from '../types/portfolio';
import { verifyPasscode } from '../utils/crypto';
import { sanitizeHrefUrl, sanitizeSafeAssetUrl } from '../utils/linkExtractor';

interface LinkActionModalProps {
  link: PortfolioLink | null;
  isOwner: boolean;
  passcodeHash: string;
  hint: string;
  isDefaultDemoCode: boolean;
  alreadyUnlocked: boolean;
  onClose: () => void;
  onUnlockLink: (linkId: string) => void;
  theme: ThemeTokens;
  darkMode: boolean;
}

export function LinkActionModal({
  link,
  isOwner,
  passcodeHash,
  hint,
  isDefaultDemoCode,
  alreadyUnlocked,
  onClose,
  onUnlockLink,
  theme,
  darkMode,
}: LinkActionModalProps) {
  const [passcode, setPasscode] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    setPasscode('');
    setError('');
  }, [link?.id]);

  useEffect(() => {
    if (!link) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [link, onClose]);

  if (!link) return null;

  const palette = darkMode ? theme.dark : theme.light;
  const needsUnlock = Boolean(link.isProtected && !alreadyUnlocked);
  const safeHref = sanitizeHrefUrl(link.url);
  const safeThumbnail = link.thumbnail ? sanitizeSafeAssetUrl(link.thumbnail) : null;

  async function handleUnlockSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!passcode.trim()) {
      setError('Enter the passcode to reveal this private link.');
      return;
    }
    setChecking(true);
    setError('');
    try {
      const valid = await verifyPasscode(passcode, passcodeHash);
      if (valid) {
        onUnlockLink(link!.id);
      } else {
        setError('Passcode did not match. Try again.');
      }
    } finally {
      setChecking(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="link-modal-title"
    >
      <div
        className={`relative w-full max-w-lg ${theme.cardBorderWidthClass} p-6 sm:p-7 ${palette.surface} ${palette.border} ${theme.radiusClass} ${theme.cardShadowClass}`}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className={`absolute right-4 top-4 flex h-9 w-9 items-center justify-center border transition-colors ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="pr-10">
          <p className={`text-xs font-medium ${palette.textSecondary}`}>
            {link.category.replace('-', ' ')} {link.year ? `· ${link.year}` : ''}
          </p>
          <h2
            id="link-modal-title"
            className={`mt-1 text-xl font-semibold tracking-tight ${theme.displayFontClass} ${palette.textPrimary}`}
          >
            {link.title}
          </h2>
          <p className={`mt-2 text-sm leading-relaxed ${palette.textSecondary}`}>
            {link.subtitle}
          </p>
        </div>

        {safeThumbnail && !needsUnlock && (
          <div className={`mt-5 overflow-hidden border ${palette.border} ${theme.radiusClass}`}>
            <img
              src={safeThumbnail}
              alt={link.title}
              referrerPolicy="no-referrer"
              className="h-48 w-full object-cover"
            />
          </div>
        )}

        {needsUnlock ? (
          <form onSubmit={handleUnlockSubmit} className="mt-6 space-y-4">
            <div className={`border p-4 ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}>
              <div className="flex items-center gap-2 text-xs font-medium">
                <Lock className={`h-4 w-4 ${palette.accentText}`} aria-hidden="true" />
                <span className={palette.textPrimary}>Private Link Access</span>
              </div>
              <p className={`mt-1 text-xs ${palette.textSecondary}`}>
                Enter the access passcode to reveal the destination URL.
                {hint ? ` Hint: ${hint}.` : ''}
                {isDefaultDemoCode ? ' (Demo passcode: 2026)' : ''}
              </p>
            </div>

            <div>
              <label
                htmlFor="protected-link-passcode"
                className={`mb-1.5 block text-xs font-medium ${palette.textPrimary}`}
              >
                Access Passcode
              </label>
              <input
                id="protected-link-passcode"
                type="password"
                value={passcode}
                onChange={(e) => {
                  setPasscode(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Enter passcode"
                className={`w-full border px-3 py-2.5 text-sm focus:outline-none focus:ring-2 ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
              />
              {error && (
                <p role="alert" className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">
                  {error}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className={`border px-4 py-2 text-xs font-medium ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={checking}
                className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium ${theme.radiusClass} ${palette.accentBg} ${palette.accentSolidText}`}
              >
                <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{checking ? 'Checking...' : 'Unlock Link'}</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-6 space-y-4">
            <div className={`border px-3.5 py-2.5 text-xs ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}>
              <span className={`block font-medium ${palette.textSecondary}`}>Destination URL</span>
              <span className={`mt-0.5 block truncate font-mono ${palette.textPrimary}`}>{link.url}</span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              {isOwner ? (
                <span className={`text-xs tabular-nums ${palette.textSecondary}`}>
                  {link.clicks.toLocaleString()} recorded visits
                </span>
              ) : (
                <span className={`text-xs ${palette.textSecondary}`}>
                  Verified link
                </span>
              )}
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className={`border px-4 py-2 text-xs font-medium ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                >
                  Close
                </button>
                {safeHref ? (
                  <a
                    href={safeHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium ${theme.radiusClass} ${palette.accentBg} ${palette.accentSolidText}`}
                  >
                    <span>Visit Destination</span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                ) : (
                  <span className="text-xs font-medium text-rose-600 dark:text-rose-400">
                    Unsafe URL blocked
                  </span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
