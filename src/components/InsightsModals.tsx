import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  MessageSquarePlus,
  QrCode,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import type { ThemeTokens } from '../data/themes';
import type { CreatorInsightsConfig, FeedbackEntry, PortfolioState } from '../types/portfolio';
import { buildShareUrl } from '../utils/domain';

interface ShareHubModalProps {
  open: boolean;
  state: PortfolioState;
  theme: ThemeTokens;
  onOpenShareQrTab: () => void;
  onClose: () => void;
}

export function ShareHubModal({
  open,
  state,
  theme,
  onOpenShareQrTab,
  onClose,
}: ShareHubModalProps) {
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const palette = state.darkMode ? theme.dark : theme.light;
  const shareUrl = buildShareUrl(state.customDomain);
  const qrShareUrl = buildShareUrl(state.customDomain, { includeQrTracking: true });

  async function handleCopy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted environments
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Share your Hub"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full max-w-lg border p-6 shadow-xl ${palette.surface} ${palette.border} ${theme.radiusClass} ${theme.bodyFontClass}`}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className={`inline-flex items-center gap-1.5 text-xs font-medium ${palette.accentText}`}>
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Share Your Hub</span>
            </p>
            <h2 className={`mt-1 text-xl font-semibold ${theme.displayFontClass} ${palette.textPrimary}`}>
              Share Your Bio Hub
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className={`border p-2 transition-colors ${palette.border} ${palette.textSecondary} ${theme.radiusClass}`}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p className={`mt-2 text-xs leading-relaxed ${palette.textSecondary}`}>
          Drop your independent hub link into your YouTube Shorts pinned comments, Instagram bio, and Threads profile so Insights captures every click and source locally on your site.
        </p>

        <div className={`mt-4 border p-3.5 ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}>
          <p className={`text-[11px] font-medium ${palette.textSecondary}`}>
            Primary Share Link
          </p>
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <span className={`truncate font-mono text-xs ${palette.textPrimary}`}>
              {shareUrl}
            </span>
            <button
              type="button"
              onClick={() => void handleCopy(shareUrl)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium shrink-0 ${theme.radiusClass} ${palette.accentBg} ${palette.accentSolidText}`}
            >
              {copiedUrl ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy Link</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className={`mt-3 border p-3.5 ${palette.surface} ${palette.border} ${theme.radiusClass}`}>
          <p className={`text-[11px] font-medium ${palette.textSecondary}`}>
            QR Tracked Campaign URL
          </p>
          <div className="mt-1 flex items-center justify-between gap-2">
            <span className={`truncate font-mono text-xs ${palette.textSecondary}`}>
              {qrShareUrl}
            </span>
            <button
              type="button"
              onClick={() => void handleCopy(qrShareUrl)}
              className={`border px-2.5 py-1 text-xs font-medium shrink-0 ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
            >
              Copy QR Link
            </button>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenShareQrTab();
            }}
            className={`inline-flex items-center gap-2 border px-3.5 py-2 text-xs font-medium ${palette.surface} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
          >
            <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Open QR &amp; Palette Options</span>
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onClose}
            className={`px-4 py-2 text-xs font-medium ${theme.radiusClass} ${palette.accentBg} ${palette.accentSolidText}`}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

interface FeedbackModalProps {
  open: boolean;
  ownerToken: string;
  submissions: FeedbackEntry[];
  theme: ThemeTokens;
  darkMode: boolean;
  onFeedbackSaved: (config: CreatorInsightsConfig) => void;
  onClose: () => void;
}

export function FeedbackModal({
  open,
  ownerToken,
  submissions,
  theme,
  darkMode,
  onFeedbackSaved,
  onClose,
}: FeedbackModalProps) {
  const [category, setCategory] = useState('Insights Idea');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState('');

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const palette = darkMode ? theme.dark : theme.light;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSavedNotice('');

    if (message.trim().length < 4) {
      setError('Please enter at least a few words of feedback.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/owner/feedback', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({ category, message: message.trim() }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        insightsConfig?: CreatorInsightsConfig;
      };

      if (!res.ok) {
        setError(data.error || 'Could not submit feedback right now.');
        return;
      }

      if (data.insightsConfig) {
        onFeedbackSaved(data.insightsConfig);
      }
      setMessage('');
      setSavedNotice('Thanks! Your creator feedback was saved to your workspace.');
    } catch {
      setError('Network error while saving feedback.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Share creator feedback"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full max-w-lg border p-6 shadow-xl ${palette.surface} ${palette.border} ${theme.radiusClass} ${theme.bodyFontClass}`}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className={`inline-flex items-center gap-1.5 text-xs font-medium ${palette.accentText}`}>
              <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Got ideas? We&apos;re listening!</span>
            </p>
            <h2 className={`mt-1 text-xl font-semibold ${theme.displayFontClass} ${palette.textPrimary}`}>
              Share Insights feedback
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close feedback dialog"
            className={`border p-2 transition-colors ${palette.border} ${palette.textSecondary} ${theme.radiusClass}`}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="feedback-category"
              className={`block text-xs font-medium ${palette.textPrimary}`}
            >
              Topic
            </label>
            <select
              id="feedback-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className={`mt-1.5 w-full border px-3 py-2 text-xs ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
            >
              <option value="Insights Idea">Insights Idea</option>
              <option value="Audience & Contacts">Audience &amp; Contacts</option>
              <option value="YouTube Shorts Sync">YouTube Shorts Sync</option>
              <option value="Link Dropper Workflow">Link Dropper Workflow</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="feedback-message"
              className={`block text-xs font-medium ${palette.textPrimary}`}
            >
              What would make Insights better for @Coco_the_birb?
            </label>
            <textarea
              id="feedback-message"
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Tell us what metrics, post breakdowns, or creator automations you'd love next..."
              className={`mt-1.5 w-full border px-3 py-2 text-xs leading-relaxed ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
            />
          </div>

          {error && (
            <p className="text-xs font-medium text-rose-500" role="alert">
              {error}
            </p>
          )}
          {savedNotice && (
            <p className={`inline-flex items-center gap-1.5 text-xs font-medium ${palette.accentText}`}>
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{savedNotice}</span>
            </p>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className={`border px-3.5 py-2 text-xs font-medium ${palette.surface} ${palette.border} ${palette.textSecondary} ${theme.radiusClass}`}
            >
              Close
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`px-4 py-2 text-xs font-medium transition-opacity disabled:opacity-60 ${theme.radiusClass} ${palette.accentBg} ${palette.accentSolidText}`}
            >
              {submitting ? 'Sending...' : 'Submit Feedback'}
            </button>
          </div>
        </form>

        {submissions.length > 0 && (
          <div className={`mt-5 border-t pt-4 ${palette.border}`}>
            <p className={`text-xs font-medium ${palette.textPrimary}`}>
              Recent feedback notes ({submissions.length})
            </p>
            <ul className="mt-2 space-y-2 max-h-32 overflow-y-auto">
              {submissions.slice(0, 3).map((item) => (
                <li
                  key={item.id}
                  className={`border p-2.5 text-xs ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`font-medium ${palette.accentText}`}>
                      {item.category}
                    </span>
                    <span className={`font-mono text-[11px] ${palette.textSecondary}`}>
                      {item.submittedAt.slice(0, 10)}
                    </span>
                  </div>
                  <p className={`mt-1 ${palette.textPrimary}`}>{item.message}</p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
