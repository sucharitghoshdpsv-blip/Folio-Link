import { useEffect, useState } from 'react';
import {
  CalendarClock,
  Check,
  Copy,
  DollarSign,
  ExternalLink,
  Mail,
  Megaphone,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import type { ThemeTokens } from '../data/themes';
import type {
  PortfolioState,
  WeeklyDigestDraft,
  WeeklyDigestHistoryEntry,
  WeeklyDigestSchedule,
  WorkspaceTab,
} from '../types/portfolio';
import { WorkspaceTab as Tabs } from '../types/portfolio';
import {
  fetchCloudOwnerDigest,
  isVerifiedOwnerGoogleUser,
  syncOwnerDigestToCloud,
} from '../utils/cloudSync';
import { buildShareUrl } from '../utils/domain';
import {
  DEFAULT_WEEKLY_DIGEST_SCHEDULE,
  WEEKDAY_OPTIONS,
} from '../utils/galleryAndDigest';
import { sanitizeHrefUrl } from '../utils/linkExtractor';

interface EarnPanelProps {
  state: PortfolioState;
  theme: ThemeTokens;
  onNavigateTab: (tab: WorkspaceTab) => void;
}

export function EarnPanel({ state, theme, onNavigateTab }: EarnPanelProps) {
  const palette = state.darkMode ? theme.dark : theme.light;
  const collabLinks = state.links.filter(
    (l) => l.category === 'contact' || l.category === 'work',
  );

  return (
    <div className="space-y-6">
      <div className={`border p-6 ${palette.surface} ${palette.border} ${theme.radiusClass}`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className={`inline-flex items-center gap-1.5 text-xs font-medium ${palette.accentText}`}>
              <DollarSign className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Creator Monetization &amp; Brand Deals</span>
            </p>
            <h2 className={`mt-1 text-xl font-semibold ${theme.displayFontClass} ${palette.textPrimary}`}>
              Earn with {state.profile.name}
            </h2>
            <p className={`mt-1 max-w-2xl text-xs leading-relaxed ${palette.textSecondary}`}>
              Manage sponsored Shorts links, affiliate showcases, and your brand collaboration media kit directly connected to {state.profile.contactEmail}.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab(Tabs.Customize)}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium ${theme.radiusClass} ${palette.accentBg} ${palette.accentSolidText}`}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add Sponsor / Shop Link</span>
          </button>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className={`border p-4 ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}>
            <p className={`text-xs font-medium ${palette.textSecondary}`}>Collab Inbox</p>
            <p className={`mt-1.5 truncate font-mono text-sm font-semibold ${palette.textPrimary}`}>
              {state.profile.contactEmail}
            </p>
            <p className={`mt-1 text-[11px] ${palette.textSecondary}`}>
              Primary sponsor &amp; shoutout contact
            </p>
          </div>

          <div className={`border p-4 ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}>
            <p className={`text-xs font-medium ${palette.textSecondary}`}>Active Earn Links</p>
            <p className={`mt-1.5 font-mono text-2xl font-semibold ${palette.textPrimary}`}>
              {collabLinks.length}
            </p>
            <p className={`mt-1 text-[11px] ${palette.textSecondary}`}>
              Sponsorship, merch, and inquiry cards
            </p>
          </div>

          <div className={`border p-4 ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}>
            <p className={`text-xs font-medium ${palette.textSecondary}`}>Total Collab Clicks</p>
            <p className={`mt-1.5 font-mono text-2xl font-semibold ${palette.accentText}`}>
              {collabLinks.reduce((sum, l) => sum + l.clicks, 0).toLocaleString()}
            </p>
            <p className={`mt-1 text-[11px] ${palette.textSecondary}`}>
              Direct conversions from your hub
            </p>
          </div>
        </div>
      </div>

      <div className={`border p-5 ${palette.surface} ${palette.border} ${theme.radiusClass}`}>
        <h3 className={`text-sm font-semibold ${palette.textPrimary}`}>
          Live Sponsorship &amp; Merch Links
        </h3>
        {collabLinks.length === 0 ? (
          <p className={`mt-3 text-xs ${palette.textSecondary}`}>
            No sponsor or collab links added yet. Use Link Dropper in More / Customize to paste your shop or partnership link.
          </p>
        ) : (
          <div className={`mt-3 divide-y ${palette.border}`}>
            {collabLinks.map((item) => (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                <div>
                  <p className={`font-medium ${palette.textPrimary}`}>{item.title}</p>
                  <p className={palette.textSecondary}>{item.subtitle}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className={`font-mono tabular-nums ${palette.textSecondary}`}>
                    {item.clicks.toLocaleString()} clicks
                  </span>
                  <a
                    href={sanitizeHrefUrl(item.url) ?? '#'}
                    target="_blank"
                    rel="noreferrer"
                    className={`inline-flex items-center gap-1 font-medium hover:underline ${palette.accentText}`}
                  >
                    <span>Preview</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

interface MessagingPanelProps {
  state: PortfolioState;
  theme: ThemeTokens;
  ownerToken: string;
  onOpenContactsInsights: () => void;
}

interface DigestApiPayload {
  schedule: WeeklyDigestSchedule;
  currentDraft: WeeklyDigestDraft | null;
  history: WeeklyDigestHistoryEntry[];
  subscriberCount: number;
  emailDeliveryConfigured: boolean;
  emailDeliveryProvider?: 'gmail' | 'resend' | 'none';
  geminiConfigured: boolean;
  nextScheduledRunAt: string | null;
}

export function MessagingPanel({
  state,
  theme,
  ownerToken,
  onOpenContactsInsights,
}: MessagingPanelProps) {
  const palette = state.darkMode ? theme.dark : theme.light;
  const channelUrlDisplay = buildShareUrl(state.customDomain).replace(/^https?:\/\//, '');

  const [schedule, setSchedule] = useState<WeeklyDigestSchedule>(DEFAULT_WEEKLY_DIGEST_SCHEDULE);
  const [draft, setDraft] = useState<WeeklyDigestDraft>({
    subject: 'Happy week from Coco & Mico — how are you doing?',
    previewText: 'Checking in on the Flock + this week’s newest cockatiel uploads',
    wellbeingParagraph:
      'Hey Flock! Just fluttering by to check in on you — hope you have had a calm week, stayed hydrated, and found a moment to rest and smile.',
    videoUpdateParagraph: `We have fresh cockatiel moments waiting on @Coco_the_birb! Drop by ${channelUrlDisplay} to catch our latest video and Shorts.`,
    closingParagraph: 'Wishing you a gentle week ahead,\nCoco & Mico',
    highlightedVideoTitles: [],
    generatedAt: '',
    generatedBy: 'manual',
  });
  const [history, setHistory] = useState<WeeklyDigestHistoryEntry[]>([]);
  const [nextRunAt, setNextRunAt] = useState<string | null>(null);
  const [emailConfigured, setEmailConfigured] = useState(false);
  const [emailProvider, setEmailProvider] = useState<'gmail' | 'resend' | 'none'>('none');
  const [geminiConfigured, setGeminiConfigured] = useState(true);
  const [loadingDigest, setLoadingDigest] = useState(true);

  const [savingSchedule, setSavingSchedule] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [sending, setSending] = useState(false);
  const [confirmSendAll, setConfirmSendAll] = useState(false);
  const [testEmail, setTestEmail] = useState(state.profile.contactEmail || '');
  const [copiedDraft, setCopiedDraft] = useState(false);
  const [copiedBcc, setCopiedBcc] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const [savingDraftCloud, setSavingDraftCloud] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadDigest() {
      try {
        const [serverRes, cloudRes] = await Promise.allSettled([
          ownerToken
            ? fetch('/api/owner/digest', {
                headers: { Authorization: `Bearer ${ownerToken}` },
              })
            : Promise.resolve(null),
          fetchCloudOwnerDigest(),
        ]);
        if (!active) return;

        let nextSchedule = schedule;
        let nextDraft: WeeklyDigestDraft | null = null;
        let nextHistory: WeeklyDigestHistoryEntry[] = [];

        if (
          serverRes.status === 'fulfilled' &&
          serverRes.value &&
          serverRes.value.ok
        ) {
          const data = (await serverRes.value.json()) as DigestApiPayload;
          if (!active) return;
          nextSchedule = data.schedule;
          nextHistory = data.history ?? [];
          setNextRunAt(data.nextScheduledRunAt);
          setEmailConfigured(Boolean(data.emailDeliveryConfigured));
          setEmailProvider(data.emailDeliveryProvider ?? 'none');
          setGeminiConfigured(Boolean(data.geminiConfigured));
          if (data.currentDraft) {
            nextDraft = data.currentDraft;
          }
        }

        if (cloudRes.status === 'fulfilled' && cloudRes.value) {
          const cloudDigest = cloudRes.value;
          nextSchedule = {
            ...nextSchedule,
            ...cloudDigest.schedule,
          };
          if (cloudDigest.currentDraft) {
            nextDraft = cloudDigest.currentDraft;
          }
          if (cloudDigest.history.length > 0 && nextHistory.length === 0) {
            nextHistory = cloudDigest.history;
          } else if (cloudDigest.history.length > nextHistory.length) {
            nextHistory = cloudDigest.history;
          }
        }

        setSchedule(nextSchedule);
        setHistory(nextHistory);
        if (nextDraft) {
          setDraft(nextDraft);
        }
      } catch {
        // Keep defaults
      } finally {
        if (active) setLoadingDigest(false);
      }
    }
    void loadDigest();
    return () => {
      active = false;
    };
  }, [ownerToken]);

  async function pushDigestCloudUpdate(
    nextSchedule: WeeklyDigestSchedule,
    nextDraft: WeeklyDigestDraft | null,
    nextHistory: WeeklyDigestHistoryEntry[],
  ) {
    if (!isVerifiedOwnerGoogleUser(auth.currentUser)) return;
    await syncOwnerDigestToCloud({
      schedule: nextSchedule,
      currentDraft: nextDraft,
      history: nextHistory,
    }).catch(() => {});
  }

  async function handleSaveSchedule() {
    setSavingSchedule(true);
    setStatusBanner(null);
    try {
      let savedSchedule = schedule;
      if (ownerToken) {
        const res = await fetch('/api/owner/digest/schedule', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${ownerToken}`,
          },
          body: JSON.stringify(schedule),
        });
        const data = (await res.json()) as {
          error?: string;
          schedule?: WeeklyDigestSchedule;
          nextScheduledRunAt?: string | null;
        };
        if (!res.ok) {
          setStatusBanner({ type: 'err', text: data.error || 'Could not save schedule.' });
          return;
        }
        if (data.schedule) {
          savedSchedule = data.schedule;
          setSchedule(data.schedule);
        }
        setNextRunAt(data.nextScheduledRunAt ?? null);
      }
      await pushDigestCloudUpdate(savedSchedule, draft, history);
      setStatusBanner({ type: 'ok', text: 'Weekly Flock email schedule saved & synced.' });
    } catch {
      setStatusBanner({ type: 'err', text: 'Network error saving schedule.' });
    } finally {
      setSavingSchedule(false);
    }
  }

  async function handleSaveDraftToCloud() {
    setSavingDraftCloud(true);
    setStatusBanner(null);
    try {
      const updatedDraft: WeeklyDigestDraft = {
        ...draft,
        generatedAt: draft.generatedAt || new Date().toISOString(),
      };
      setDraft(updatedDraft);
      await pushDigestCloudUpdate(schedule, updatedDraft, history);
      setStatusBanner({ type: 'ok', text: 'Weekly digest draft synced across devices.' });
    } catch {
      setStatusBanner({ type: 'err', text: 'Could not sync digest draft to cloud.' });
    } finally {
      setSavingDraftCloud(false);
    }
  }

  async function handleGenerateAiDraft() {
    setGenerating(true);
    setStatusBanner(null);
    try {
      await fetch('/api/owner/digest/schedule', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify(schedule),
      });
      const res = await fetch('/api/owner/digest/generate', {
        method: 'POST',
        headers: { Authorization: `Bearer ${ownerToken}` },
      });
      const data = (await res.json()) as {
        error?: string;
        currentDraft?: WeeklyDigestDraft;
      };
      if (!res.ok || !data.currentDraft) {
        setStatusBanner({
          type: 'err',
          text: data.error || 'Unable to generate AI email draft right now.',
        });
        return;
      }
      setDraft(data.currentDraft);
      await pushDigestCloudUpdate(schedule, data.currentDraft, history);
      setStatusBanner({
        type: 'ok',
        text: 'Fresh AI weekly check-in draft created & synced.',
      });
    } catch {
      setStatusBanner({ type: 'err', text: 'Network error generating draft.' });
    } finally {
      setGenerating(false);
    }
  }

  async function handleSendDigest(mode: 'test' | 'all') {
    setSending(true);
    setStatusBanner(null);
    setConfirmSendAll(false);
    try {
      const res = await fetch('/api/owner/digest/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({
          draft,
          ...(mode === 'test' ? { testEmail: testEmail.trim() } : {}),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        sentCount?: number;
        failedCount?: number;
        history?: WeeklyDigestHistoryEntry[];
        schedule?: WeeklyDigestSchedule;
      };
      if (!res.ok) {
        setStatusBanner({
          type: 'err',
          text: data.error || 'Could not send email right now.',
        });
        return;
      }
      const nextHist = data.history ?? history;
      const nextSched = data.schedule ?? schedule;
      if (data.history) setHistory(data.history);
      if (data.schedule) setSchedule(data.schedule);
      await pushDigestCloudUpdate(nextSched, draft, nextHist);
      setStatusBanner({
        type: 'ok',
        text:
          mode === 'test'
            ? `Test email sent to ${testEmail.trim()}.`
            : `Weekly Flock email sent to ${data.sentCount ?? 0} subscriber${
                (data.sentCount ?? 0) === 1 ? '' : 's'
              }.`,
      });
    } catch {
      setStatusBanner({ type: 'err', text: 'Network error sending email.' });
    } finally {
      setSending(false);
    }
  }

  const fullDraftText = [
    draft.wellbeingParagraph,
    '',
    draft.videoUpdateParagraph,
    '',
    draft.closingParagraph,
  ].join('\n');

  const subscriberEmails = state.analytics.subscribers.map((s) => s.email);
  const gmailComposeUrl = `https://mail.google.com/mail/?view=cm&fs=1&bcc=${encodeURIComponent(
    subscriberEmails.join(','),
  )}&su=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(fullDraftText)}`;

  async function handleCopyBroadcast() {
    try {
      await navigator.clipboard.writeText(`${draft.subject}\n\n${fullDraftText}`);
      setCopiedDraft(true);
      window.setTimeout(() => setCopiedDraft(false), 1800);
    } catch {
      // Ignore clipboard error
    }
  }

  async function handleCopyBccEmails() {
    if (subscriberEmails.length === 0) return;
    try {
      await navigator.clipboard.writeText(subscriberEmails.join(', '));
      setCopiedBcc(true);
      window.setTimeout(() => setCopiedBcc(false), 1800);
    } catch {
      // Ignore clipboard error
    }
  }

  const nextRunLabel = nextRunAt
    ? new Date(nextRunAt).toLocaleString([], {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZoneName: 'short',
      })
    : 'Paused';

  return (
    <div className="space-y-6">
      {/* Delivery Setup Status Banner */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-xs ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}
      >
        <div className="space-y-0.5">
          <p className={`font-medium ${palette.textPrimary}`}>
            {emailConfigured
              ? emailProvider === 'gmail'
                ? 'Automatic weekly sending is active via Gmail'
                : 'Automatic weekly sending is active via Resend'
              : 'Send in 1 click with Open in Gmail — or add GMAIL_USER & GMAIL_APP_PASSWORD in Settings > Secrets for automatic weekly sending (no domain needed)'}
          </p>
          <p className={palette.textSecondary}>
            {geminiConfigured
              ? 'AI weekly drafts pull Coco’s newest YouTube videos & Shorts with a warm well-being check-in.'
              : 'Add GEMINI_API_KEY in Settings > Secrets to generate AI weekly check-ins.'}
          </p>
        </div>
        <span className={`font-mono tabular-nums ${palette.accentText}`}>
          {state.analytics.subscribers.length} subscribers
        </span>
      </div>

      {statusBanner && (
        <div
          role="status"
          className={`border px-4 py-2.5 text-xs font-medium ${theme.radiusClass} ${
            statusBanner.type === 'err'
              ? 'border-rose-500/40 bg-rose-500/10 text-rose-400'
              : `${palette.surfaceSubtle} ${palette.border} ${palette.accentText}`
          }`}
        >
          {statusBanner.text}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: AI Weekly Digest Editor */}
        <div className={`lg:col-span-7 border p-6 ${palette.surface} ${palette.border} ${theme.radiusClass}`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className={`inline-flex items-center gap-1.5 text-xs font-medium ${palette.accentText}`}>
                <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
                <span>AI Weekly Flock Check-In</span>
              </p>
              <h2 className={`mt-1 text-xl font-semibold ${theme.displayFontClass} ${palette.textPrimary}`}>
                Weekly Well-Being &amp; Video Update
              </h2>
            </div>

            <button
              type="button"
              onClick={() => void handleGenerateAiDraft()}
              disabled={generating}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium whitespace-nowrap disabled:opacity-60 ${theme.radiusClass} ${palette.accentBg} ${palette.accentSolidText}`}
            >
              {generating ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{generating ? 'Writing Draft...' : 'Generate AI Draft'}</span>
            </button>
          </div>

          <div className="mt-5 space-y-3.5">
            <div>
              <label htmlFor="digest-subject" className={`block text-xs font-medium ${palette.textPrimary}`}>
                Email Subject
              </label>
              <input
                id="digest-subject"
                type="text"
                value={draft.subject}
                onChange={(e) => setDraft((prev) => ({ ...prev, subject: e.target.value }))}
                className={`mt-1 w-full border px-3 py-2 text-xs ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
              />
            </div>

            <div>
              <label htmlFor="digest-wellbeing" className={`block text-xs font-medium ${palette.textPrimary}`}>
                Well-Being Check-In
              </label>
              <textarea
                id="digest-wellbeing"
                rows={3}
                value={draft.wellbeingParagraph}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, wellbeingParagraph: e.target.value }))
                }
                className={`mt-1 w-full border px-3 py-2 text-xs leading-relaxed ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
              />
            </div>

            <div>
              <label htmlFor="digest-videos" className={`block text-xs font-medium ${palette.textPrimary}`}>
                Latest Video Updates
              </label>
              <textarea
                id="digest-videos"
                rows={3}
                value={draft.videoUpdateParagraph}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, videoUpdateParagraph: e.target.value }))
                }
                className={`mt-1 w-full border px-3 py-2 text-xs leading-relaxed ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
              />
            </div>

            <div>
              <label htmlFor="digest-closing" className={`block text-xs font-medium ${palette.textPrimary}`}>
                Sign-Off
              </label>
              <textarea
                id="digest-closing"
                rows={2}
                value={draft.closingParagraph}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, closingParagraph: e.target.value }))
                }
                className={`mt-1 w-full border px-3 py-2 text-xs leading-relaxed ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2">
              <a
                href={gmailComposeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center gap-1.5 border px-3.5 py-2 text-xs font-medium whitespace-nowrap ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
              >
                <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Open in Gmail</span>
                <ExternalLink className="h-3 w-3 opacity-75" aria-hidden="true" />
              </a>

              <button
                type="button"
                disabled={savingDraftCloud}
                onClick={() => void handleSaveDraftToCloud()}
                className={`inline-flex items-center gap-1.5 border px-3.5 py-2 text-xs font-medium whitespace-nowrap disabled:opacity-50 ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{savingDraftCloud ? 'Syncing...' : 'Save Draft'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleCopyBroadcast()}
                className={`inline-flex items-center gap-1.5 border px-3.5 py-2 text-xs font-medium whitespace-nowrap ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
              >
                {copiedDraft ? (
                  <>
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copied Draft</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy Email Text</span>
                  </>
                )}
              </button>

              {subscriberEmails.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleCopyBccEmails()}
                  className={`inline-flex items-center gap-1.5 border px-3.5 py-2 text-xs font-medium ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                >
                  {copiedBcc ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copied BCC</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy BCC Emails</span>
                    </>
                  )}
                </button>
              )}

              {confirmSendAll ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => void handleSendDigest('all')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-emerald-600 text-white ${theme.radiusClass}`}
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      Confirm Send ({state.analytics.subscribers.length})
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmSendAll(false)}
                    className={`border px-3 py-2 text-xs ${palette.surface} ${palette.border} ${palette.textSecondary} ${theme.radiusClass}`}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={sending || !emailConfigured || state.analytics.subscribers.length === 0}
                  onClick={() => setConfirmSendAll(true)}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium disabled:opacity-50 ${theme.radiusClass} ${palette.accentBg} ${palette.accentSolidText}`}
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Send to Flock ({state.analytics.subscribers.length})</span>
                </button>
              )}
            </div>

            {emailConfigured && (
              <div className={`mt-3 flex flex-wrap items-center gap-2 border-t pt-3 ${palette.border}`}>
                <input
                  type="email"
                  value={testEmail}
                  onChange={(e) => setTestEmail(e.target.value)}
                  placeholder="Test recipient email"
                  className={`min-w-0 flex-1 border px-3 py-1.5 text-xs ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                />
                <button
                  type="button"
                  disabled={sending || !testEmail.trim()}
                  onClick={() => void handleSendDigest('test')}
                  className={`border px-3 py-1.5 text-xs font-medium whitespace-nowrap disabled:opacity-50 ${palette.surface} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                >
                  Send Test
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right: Schedule Controls + History */}
        <div className="lg:col-span-5 space-y-6">
          <div className={`border p-6 ${palette.surface} ${palette.border} ${theme.radiusClass}`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarClock className={`h-4 w-4 ${palette.accentText}`} aria-hidden="true" />
                <h3 className={`text-sm font-semibold ${palette.textPrimary}`}>
                  Weekly Schedule
                </h3>
              </div>
              <span className={`text-[11px] ${palette.textSecondary}`}>
                {loadingDigest ? 'Loading…' : nextRunLabel}
              </span>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <label className="flex items-center justify-between gap-3">
                <span className={palette.textPrimary}>Enable weekly AI digest</span>
                <input
                  type="checkbox"
                  checked={schedule.enabled}
                  onChange={(e) =>
                    setSchedule((prev) => ({ ...prev, enabled: e.target.checked }))
                  }
                  className="h-4 w-4 accent-emerald-600"
                />
              </label>

              <label className="flex items-center justify-between gap-3">
                <span className={palette.textPrimary}>Auto-send without manual review</span>
                <input
                  type="checkbox"
                  checked={schedule.autoSend}
                  onChange={(e) =>
                    setSchedule((prev) => ({ ...prev, autoSend: e.target.checked }))
                  }
                  className="h-4 w-4 accent-emerald-600"
                />
              </label>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label htmlFor="digest-day" className={`block font-medium ${palette.textSecondary}`}>
                    Day (UTC)
                  </label>
                  <select
                    id="digest-day"
                    value={schedule.dayOfWeek}
                    onChange={(e) =>
                      setSchedule((prev) => ({
                        ...prev,
                        dayOfWeek: Number(e.target.value),
                      }))
                    }
                    className={`mt-1 w-full border px-2.5 py-1.5 ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                  >
                    {WEEKDAY_OPTIONS.map((d) => (
                      <option key={d.value} value={d.value}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="digest-hour" className={`block font-medium ${palette.textSecondary}`}>
                    Hour (UTC)
                  </label>
                  <select
                    id="digest-hour"
                    value={schedule.hourUtc}
                    onChange={(e) =>
                      setSchedule((prev) => ({
                        ...prev,
                        hourUtc: Number(e.target.value),
                      }))
                    }
                    className={`mt-1 w-full border px-2.5 py-1.5 ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                  >
                    {Array.from({ length: 24 }, (_, hour) => (
                      <option key={hour} value={hour}>
                        {String(hour).padStart(2, '0')}:00
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="digest-note" className={`block font-medium ${palette.textSecondary}`}>
                  Personal Note for the AI (optional)
                </label>
                <textarea
                  id="digest-note"
                  rows={2}
                  value={schedule.customNote}
                  onChange={(e) =>
                    setSchedule((prev) => ({ ...prev, customNote: e.target.value }))
                  }
                  placeholder="e.g., Mention Mico's new bell toy or wish everyone a cozy weekend"
                  className={`mt-1 w-full border px-3 py-1.5 ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                />
              </div>

              <button
                type="button"
                disabled={savingSchedule}
                onClick={() => void handleSaveSchedule()}
                className={`w-full border py-2 text-xs font-medium disabled:opacity-60 ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
              >
                {savingSchedule ? 'Saving Schedule...' : 'Save Weekly Schedule'}
              </button>
            </div>
          </div>

          <div className={`border p-6 ${palette.surface} ${palette.border} ${theme.radiusClass}`}>
            <div className="flex items-center justify-between">
              <h3 className={`text-sm font-semibold ${palette.textPrimary}`}>
                Recent Digest History
              </h3>
              <button
                type="button"
                onClick={onOpenContactsInsights}
                className={`text-[11px] font-medium hover:underline ${palette.accentText}`}
              >
                View Contacts
              </button>
            </div>
            {history.length === 0 ? (
              <p className={`mt-3 text-xs ${palette.textSecondary}`}>
                No weekly sends logged yet. Generate a draft or wait for the next scheduled run.
              </p>
            ) : (
              <div className={`mt-3 divide-y text-xs ${palette.border}`}>
                {history.slice(0, 5).map((item) => (
                  <div key={item.id} className="py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`truncate font-medium ${palette.textPrimary}`}>
                        {item.subject}
                      </span>
                      <span className={`shrink-0 text-[10px] uppercase tracking-wide ${palette.accentText}`}>
                        {item.status.replace('_', ' ')}
                      </span>
                    </div>
                    <p className={`mt-0.5 text-[11px] ${palette.textSecondary}`}>
                      {item.createdAt.slice(0, 10)} · {item.trigger} · {item.recipientCount} recipients
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Subscribed Contacts List */}
      <div className={`border p-6 ${palette.surface} ${palette.border} ${theme.radiusClass}`}>
        <div className="flex items-center justify-between">
          <h3 className={`text-sm font-semibold ${palette.textPrimary}`}>
            Subscribed Flock Contacts ({state.analytics.subscribers.length})
          </h3>
          <span className={`text-[11px] ${palette.textSecondary}`}>
            Each email includes a signed one-click unsubscribe link
          </span>
        </div>
        {state.analytics.subscribers.length === 0 ? (
          <p className={`mt-4 text-xs ${palette.textSecondary}`}>
            No Flock subscribers yet. Fans can sign up right from your Bio Hub sidebar.
          </p>
        ) : (
          <div className={`mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 text-xs`}>
            {state.analytics.subscribers.map((sub) => (
              <div
                key={sub.id}
                className={`flex items-center justify-between gap-2 border px-3 py-2 ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}
              >
                <span className={`inline-flex items-center gap-2 truncate font-mono ${palette.textPrimary}`}>
                  <Mail className={`h-3.5 w-3.5 shrink-0 ${palette.accentText}`} aria-hidden="true" />
                  <span className="truncate">{sub.email}</span>
                </span>
                <span className={`shrink-0 tabular-nums ${palette.textSecondary}`}>
                  {sub.subscribedAt.slice(0, 10)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
