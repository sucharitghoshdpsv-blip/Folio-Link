import React, { useEffect, useState } from 'react';
import { ArrowUpRight, Lock, Play, Unlock, X } from 'lucide-react';
import { ThemeTokens } from '../data/themes';
import { PortfolioLink } from '../types/portfolio';
import { verifyPasscode } from '../utils/crypto';
import { sanitizeHrefUrl, sanitizeSafeAssetUrl } from '../utils/linkExtractor';
import { parseYoutubeEmbedInfo } from '../utils/youtubeEmbed';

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
  const youtubeEmbed = !needsUnlock ? parseYoutubeEmbedInfo(link.url) : null;

  const modalMaxWidthClass = youtubeEmbed
    ? youtubeEmbed.isShort
      ? 'max-w-md'
      : 'max-w-3xl'
    : 'max-w-lg';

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
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/65 p-3 sm:p-5 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="link-modal-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative my-auto w-full ${modalMaxWidthClass} max-h-[92svh] overflow-y-auto ${theme.cardBorderWidthClass} p-5 sm:p-6 ${palette.surface} ${palette.border} ${theme.radiusClass} ${theme.cardShadowClass}`}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className={`absolute right-4 top-4 flex h-10 w-10 items-center justify-center border transition-colors hover:opacity-80 ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="pr-12">
          <div className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium ${palette.textSecondary}`}>
            {youtubeEmbed ? (
              <span className={`inline-flex items-center gap-1 ${palette.accentText}`}>
                <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                <span>{youtubeEmbed.isShort ? 'YouTube Short' : 'YouTube Video'}</span>
              </span>
            ) : (
              <span>{link.category.replace('-', ' ')}</span>
            )}
            {link.year && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{link.year}</span>
              </>
            )}
          </div>
          <h2
            id="link-modal-title"
            className={`mt-1.5 text-lg sm:text-xl font-semibold tracking-tight ${theme.displayFontClass} ${palette.textPrimary}`}
          >
            {link.title}
          </h2>
          <p className={`mt-1.5 text-sm leading-relaxed ${palette.textSecondary}`}>
            {link.subtitle}
          </p>
        </div>

        {/* Inline YouTube Video / Shorts Player */}
        {youtubeEmbed && (
          <div className="mt-5 flex justify-center">
            <div
              data-testid="inline-youtube-player"
              className={`overflow-hidden border bg-black ${palette.border} ${theme.radiusClass} ${
                youtubeEmbed.isShort
                  ? 'aspect-[9/16] w-full max-w-[300px] sm:max-w-[320px] max-h-[60svh]'
                  : 'aspect-video w-full'
              }`}
            >
              <iframe
                src={youtubeEmbed.embedUrl}
                title={link.title}
                className="h-full w-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
            </div>
          </div>
        )}

        {/* Non-video thumbnail preview */}
        {!youtubeEmbed && safeThumbnail && !needsUnlock && (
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
                className={`min-h-[40px] border px-4 py-2 text-xs font-medium ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={checking}
                className={`inline-flex min-h-[40px] items-center gap-2 px-4 py-2 text-xs font-medium ${theme.radiusClass} ${palette.accentBg} ${palette.accentSolidText}`}
              >
                <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{checking ? 'Checking...' : 'Unlock Link'}</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-5 space-y-4">
            {!youtubeEmbed && (
              <div className={`border px-3.5 py-2.5 text-xs ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}>
                <span className={`block font-medium ${palette.textSecondary}`}>Destination URL</span>
                <span className={`mt-0.5 block truncate font-mono ${palette.textPrimary}`}>{link.url}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              {isOwner ? (
                <span className={`text-xs tabular-nums ${palette.textSecondary}`}>
                  {link.clicks.toLocaleString()} recorded visits
                </span>
              ) : (
                <span className={`text-xs ${palette.textSecondary}`}>
                  {youtubeEmbed ? 'Playing inline · Open YouTube if blocked' : 'Verified link'}
                </span>
              )}
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className={`min-h-[40px] border px-4 py-2 text-xs font-medium transition-colors hover:opacity-80 ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                >
                  Close
                </button>
                {safeHref ? (
                  <a
                    href={youtubeEmbed ? youtubeEmbed.watchUrl : safeHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex min-h-[40px] items-center gap-1.5 px-4 py-2 text-xs font-medium whitespace-nowrap ${theme.radiusClass} ${palette.accentBg} ${palette.accentSolidText}`}
                  >
                    <span>{youtubeEmbed ? 'Watch on YouTube' : 'Visit Destination'}</span>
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
