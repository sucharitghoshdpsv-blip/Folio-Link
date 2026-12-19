import { useState } from 'react';
import {
  Check,
  Copy,
  DollarSign,
  ExternalLink,
  Mail,
  Megaphone,
  Plus,
  Send,
  Sparkles,
} from 'lucide-react';
import type { ThemeTokens } from '../data/themes';
import type { PortfolioState, WorkspaceTab } from '../types/portfolio';
import { WorkspaceTab as Tabs } from '../types/portfolio';
import { buildShareUrl } from '../utils/domain';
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
  onOpenContactsInsights: () => void;
}

export function MessagingPanel({
  state,
  theme,
  onOpenContactsInsights,
}: MessagingPanelProps) {
  const palette = state.darkMode ? theme.dark : theme.light;
  const channelUrlDisplay = buildShareUrl(state.customDomain).replace(/^https?:\/\//, '');
  const [subject, setSubject] = useState("New weekly Coco & Mico Short just dropped!");
  const [body, setBody] = useState(
    `Hey Flock! Catch this week's new cockatiel video and behind-the-scenes clips at ${channelUrlDisplay}.`,
  );
  const [copiedDraft, setCopiedDraft] = useState(false);

  async function handleCopyBroadcast() {
    try {
      await navigator.clipboard.writeText(`${subject}\n\n${body}`);
      setCopiedDraft(true);
      window.setTimeout(() => setCopiedDraft(false), 1800);
    } catch {
      // Ignore clipboard error
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className={`lg:col-span-7 border p-6 ${palette.surface} ${palette.border} ${theme.radiusClass}`}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className={`inline-flex items-center gap-1.5 text-xs font-medium ${palette.accentText}`}>
              <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Flock Audience Messaging</span>
            </p>
            <h2 className={`mt-1 text-xl font-semibold ${theme.displayFontClass} ${palette.textPrimary}`}>
              Draft a Flock Broadcast
            </h2>
          </div>
          <span className={`font-mono text-xs tabular-nums ${palette.textSecondary}`}>
            {state.analytics.subscribers.length} contacts
          </span>
        </div>

        <div className="mt-4 space-y-3">
          <div>
            <label htmlFor="broadcast-subject" className={`block text-xs font-medium ${palette.textPrimary}`}>
              Announcement Subject
            </label>
            <input
              id="broadcast-subject"
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className={`mt-1 w-full border px-3 py-2 text-xs ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
            />
          </div>
          <div>
            <label htmlFor="broadcast-body" className={`block text-xs font-medium ${palette.textPrimary}`}>
              Message Copy
            </label>
            <textarea
              id="broadcast-body"
              rows={4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className={`mt-1 w-full border px-3 py-2 text-xs leading-relaxed ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => void handleCopyBroadcast()}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium ${theme.radiusClass} ${palette.accentBg} ${palette.accentSolidText}`}
            >
              {copiedDraft ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Broadcast Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy Broadcast Draft</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onOpenContactsInsights}
              className={`inline-flex items-center gap-1.5 border px-3.5 py-2 text-xs font-medium ${palette.surface} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>View Contact Insights</span>
            </button>
          </div>
        </div>
      </div>

      <div className={`lg:col-span-5 border p-6 ${palette.surface} ${palette.border} ${theme.radiusClass}`}>
        <div className="flex items-center justify-between">
          <h3 className={`text-sm font-semibold ${palette.textPrimary}`}>
            Subscribed Contacts
          </h3>
          <Sparkles className={`h-4 w-4 ${palette.accentText}`} aria-hidden="true" />
        </div>
        {state.analytics.subscribers.length === 0 ? (
          <p className={`mt-4 text-xs ${palette.textSecondary}`}>
            No new contacts during this time.
          </p>
        ) : (
          <div className={`mt-4 divide-y text-xs ${palette.border}`}>
            {state.analytics.subscribers.map((sub) => (
              <div key={sub.id} className="flex items-center justify-between gap-2 py-2.5">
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
