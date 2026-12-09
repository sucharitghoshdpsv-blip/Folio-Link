import React, { useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Copy,
  Lock,
  Mail,
  Moon,
  QrCode,
  RefreshCw,
  Sun,
  Unlock,
} from 'lucide-react';
import { motion } from 'motion/react';
import { PORTFOLIO_THEMES, ThemeTokens } from '../data/themes';
import {
  DeviceViewport,
  LinkCategory,
  PortfolioLink,
  PortfolioState,
  SocialAccount,
  ThemeId,
} from '../types/portfolio';
import { resolveSocialFollowerDisplay } from '../utils/socialSync';
import { SocialPlatformIcon } from './SocialIcons';

interface PortfolioViewProps {
  state: PortfolioState;
  theme: ThemeTokens;
  isOwner: boolean;
  unlockedLinkIds: string[];
  forcedViewport?: DeviceViewport;
  onSelectTheme: (theme: ThemeId) => void;
  onToggleDarkMode: () => void;
  onOpenLink: (link: PortfolioLink) => void;
  onSocialClick: (social: SocialAccount) => void;
  onOpenQrView: () => void;
  onSubscribeEmail?: (email: string) => Promise<{ ok: boolean; message: string }>;
  onRefreshYoutube?: () => Promise<{ ok: boolean; message: string }>;
}

const CATEGORY_FILTERS: Array<{ id: 'all' | 'video' | 'social' | 'other'; label: string }> = [
  { id: 'all', label: 'All Links' },
  { id: 'video', label: 'Videos & Shorts' },
  { id: 'social', label: 'Socials' },
  { id: 'other', label: 'Collabs & More' },
];

function matchesCategoryFilter(
  category: LinkCategory,
  filter: 'all' | 'video' | 'social' | 'other',
): boolean {
  if (filter === 'all') return true;
  if (filter === 'video') return category === 'video';
  if (filter === 'social') return category === 'social';
  return category !== 'video' && category !== 'social';
}

export function PortfolioView({
  state,
  theme,
  isOwner,
  unlockedLinkIds,
  forcedViewport,
  onSelectTheme,
  onToggleDarkMode,
  onOpenLink,
  onSocialClick,
  onOpenQrView,
  onSubscribeEmail,
  onRefreshYoutube,
}: PortfolioViewProps) {
  const [filter, setFilter] = useState<'all' | 'video' | 'social' | 'other'>('all');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [subscriberEmail, setSubscriberEmail] = useState('');
  const [subState, setSubState] = useState<{
    status: 'idle' | 'submitting' | 'done' | 'error';
    message: string;
  }>({ status: 'idle', message: '' });
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [refreshingShorts, setRefreshingShorts] = useState(false);
  const [refreshStatus, setRefreshStatus] = useState<string>('');

  const palette = state.darkMode ? theme.dark : theme.light;
  const visibleLinks = state.links.filter((link) => {
    if (!link.visible) return false;
    return matchesCategoryFilter(link.category, filter);
  });

  const featuredLinks = visibleLinks.filter((l) => l.featured);
  const directoryLinks = visibleLinks.filter((l) => !l.featured);
  const enabledSocials = state.socials.filter((s) => s.enabled);
  const socialMetrics = state.publicSocialStats?.length
    ? state.publicSocialStats
    : state.insightsConfig?.liveSocialMetrics?.platforms;

  const isForcedMobile = forcedViewport === DeviceViewport.Mobile;
  const isForcedSplit =
    forcedViewport === DeviceViewport.Foldable ||
    forcedViewport === DeviceViewport.Tablet ||
    forcedViewport === DeviceViewport.Laptop;

  const mainGridClass = isForcedMobile
    ? 'grid grid-cols-1 gap-8'
    : isForcedSplit
      ? 'grid grid-cols-12 gap-8 items-start'
      : 'foldable-split-grid grid grid-cols-1 gap-8 sm:grid-cols-12 sm:gap-7 lg:gap-12 items-start';

  const leftColClass = isForcedMobile
    ? 'col-span-1'
    : forcedViewport === DeviceViewport.Foldable || isForcedSplit
      ? 'col-span-5'
      : 'sm:col-span-5 lg:col-span-5 lg:sticky lg:top-24';

  const rightColClass = isForcedMobile
    ? 'col-span-1'
    : forcedViewport === DeviceViewport.Foldable || isForcedSplit
      ? 'col-span-7'
      : 'sm:col-span-7 lg:col-span-7';

  const featuredSecondaryGridClass = isForcedMobile
    ? 'grid grid-cols-1 gap-4'
    : 'grid grid-cols-1 sm:grid-cols-2 gap-4';

  async function handleSubscribeSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!subscriberEmail.trim() || !onSubscribeEmail) return;
    setSubState({ status: 'submitting', message: '' });
    const res = await onSubscribeEmail(subscriberEmail.trim());
    if (res.ok) {
      setSubscriberEmail('');
      setSubState({ status: 'done', message: res.message });
    } else {
      setSubState({ status: 'error', message: res.message });
    }
  }

  function handleCopyEmail() {
    if (!state.profile.contactEmail) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(state.profile.contactEmail);
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 1600);
    }
  }

  async function handleRefreshShortsClick() {
    if (!onRefreshYoutube || refreshingShorts) return;
    setRefreshingShorts(true);
    setRefreshStatus('');
    try {
      const res = await onRefreshYoutube();
      setRefreshStatus(res.message);
    } finally {
      setRefreshingShorts(false);
    }
  }

  return (
    <div className={`mx-auto w-full max-w-[1160px] px-4 py-6 sm:px-6 sm:py-10 ${theme.bodyFontClass}`}>
      {/* Compact Workspace Bar: Owner-only Theme Swatches + Light/Dark Switch + QR Pass */}
      {!forcedViewport && (
        <div
          className={`mb-8 flex flex-col gap-3 border-b pb-4 ${
            isOwner
              ? 'sm:flex-row sm:items-center sm:justify-between'
              : 'sm:flex-row sm:items-center sm:justify-end'
          } ${palette.border}`}
        >
          {isOwner && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
              <span className={`mr-1 text-xs font-medium shrink-0 ${palette.textSecondary}`}>
                Theme
              </span>
              {(Object.values(PORTFOLIO_THEMES) as ThemeTokens[]).map((item) => {
                const active = state.theme === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectTheme(item.id)}
                    aria-pressed={active}
                    className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors duration-150 ${theme.radiusClass} ${
                      active
                        ? `${palette.accentBg} ${palette.accentSolidText}`
                        : `border ${palette.surface} ${palette.border} ${palette.textSecondary} hover:opacity-85`
                    }`}
                  >
                    {item.name.split(' ')[0]}
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex items-center justify-end gap-3">
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onToggleDarkMode}
                aria-label={state.darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
                className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${palette.surface} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
              >
                {state.darkMode ? (
                  <>
                    <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Light</span>
                  </>
                ) : (
                  <>
                    <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Dark</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={onOpenQrView}
                className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${palette.surface} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
              >
                <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                <span>QR Pass</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Responsive Grid: Mobile, Foldable dual-pane, Tablet, and Laptop */}
      <div className={mainGridClass}>
        {/* Left Column: Coco Identity, Handle, Bio, Subscribe, Verified Socials, Contact */}
        <aside className={leftColClass}>
          <div
            className={`${theme.cardBorderWidthClass} p-6 sm:p-7 transition-colors duration-200 ${palette.surface} ${palette.border} ${theme.radiusClass} ${theme.cardShadowClass}`}
          >
            <div className="flex items-center gap-5">
              <div
                className={`h-20 w-20 sm:h-24 sm:w-24 shrink-0 overflow-hidden border ${palette.surfaceSubtle} ${palette.border} rounded-full`}
              >
                {!failedImages['avatar'] && state.profile.avatarUrl ? (
                  <img
                    src={state.profile.avatarUrl}
                    alt={`${state.profile.name} portrait`}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedImages((prev) => ({ ...prev, avatar: true }))
                    }
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div
                    className={`flex h-full w-full items-center justify-center text-lg font-semibold ${theme.displayFontClass} ${palette.textPrimary}`}
                  >
                    {state.profile.name
                      .split(' ')
                      .map((n) => n[0])
                      .join('')
                      .slice(0, 2)}
                  </div>
                )}
              </div>

              <div className="min-w-0">
                <h1
                  className={`text-2xl sm:text-3xl font-semibold tracking-tight text-balance ${theme.displayFontClass} ${palette.textPrimary}`}
                >
                  {state.profile.name}
                </h1>
                <p className={`mt-0.5 font-mono text-xs ${palette.accentText}`}>
                  {state.profile.handle}
                </p>
                <p className={`mt-1 text-xs font-medium ${palette.textSecondary}`}>
                  {state.profile.role}
                </p>
              </div>
            </div>

            {/* Zero-pill clean unboxed metadata */}
            <div
              className={`mt-5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs ${palette.textSecondary}`}
            >
              <span>{state.profile.availability}</span>
              <span aria-hidden="true">·</span>
              <span>{state.profile.location}</span>
            </div>

            <p
              className={`mt-3 max-w-[65ch] text-sm leading-relaxed ${palette.textSecondary}`}
            >
              {state.profile.bio}
            </p>

            {/* Primary CTA */}
            <div className="mt-6">
              <a
                href={state.profile.primaryCtaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium transition-transform duration-150 active:scale-[0.99] ${theme.radiusClass} ${palette.accentBg} ${palette.accentSolidText}`}
              >
                <span>{state.profile.primaryCtaLabel}</span>
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>

            {/* Newsletter / Flock Subscribe (inspired by link.me/coco_the_birb) */}
            {onSubscribeEmail && (
              <form
                onSubmit={handleSubscribeSubmit}
                className={`mt-5 border-t pt-5 ${palette.border}`}
              >
                <label
                  htmlFor="flock-subscribe-email"
                  className={`mb-2 block text-xs font-medium ${palette.textSecondary}`}
                >
                  Flock Updates
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="flock-subscribe-email"
                    type="email"
                    value={subscriberEmail}
                    onChange={(e) => setSubscriberEmail(e.target.value)}
                    placeholder="Your@email.com"
                    className={`min-w-0 flex-1 border px-3 py-2 text-xs focus:outline-none focus:ring-2 ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                  />
                  <button
                    type="submit"
                    disabled={subState.status === 'submitting' || !subscriberEmail.trim()}
                    className={`px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 disabled:opacity-50 ${theme.radiusClass} ${palette.accentBg} ${palette.accentSolidText}`}
                  >
                    {subState.status === 'submitting' ? 'Saving...' : 'Subscribe'}
                  </button>
                </div>
                {subState.message && (
                  <p
                    role="status"
                    className={`mt-2 text-xs ${
                      subState.status === 'error'
                        ? 'text-rose-600 dark:text-rose-400'
                        : palette.accentText
                    }`}
                  >
                    {subState.message}
                  </p>
                )}
              </form>
            )}

            {/* Social Media Integration Strip */}
            {enabledSocials.length > 0 && (
              <div className={`mt-6 border-t pt-5 ${palette.border}`}>
                <p className={`mb-3 text-xs font-medium ${palette.textSecondary}`}>
                  Social Channels
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {enabledSocials.map((social) => {
                    const followerDisplay = resolveSocialFollowerDisplay(
                      social,
                      socialMetrics,
                    );
                    return (
                      <a
                        key={social.id}
                        href={social.url}
                        target={social.url.startsWith('mailto:') ? undefined : '_blank'}
                        rel={
                          social.url.startsWith('mailto:')
                            ? undefined
                            : 'noopener noreferrer'
                        }
                        title={followerDisplay?.title}
                        onClick={() => onSocialClick(social)}
                        className={`group flex min-h-[56px] items-start gap-2.5 border px-3 py-2.5 text-xs transition-[transform,border-color,box-shadow,background-color] duration-200 hover:-translate-y-0.5 ${palette.surfaceSubtle} ${palette.border} ${palette.linkHoverClass} ${palette.textPrimary} ${theme.radiusClass}`}
                      >
                        <SocialPlatformIcon
                          platform={social.platform}
                          className={`mt-0.5 h-4 w-4 shrink-0 ${palette.accentText}`}
                        />
                        <div className="min-w-0 flex-1">
                          <span className="block truncate font-medium">
                            {social.label}
                          </span>
                          <span className={`block truncate text-[11px] ${palette.textSecondary}`}>
                            {social.handle}
                          </span>
                          {followerDisplay && (
                            <span
                              aria-label={followerDisplay.ariaLabel}
                              className={`mt-1 block truncate text-[11px] font-medium tabular-nums ${
                                followerDisplay.isLive
                                  ? palette.accentText
                                  : palette.textSecondary
                              }`}
                            >
                              {followerDisplay.text}
                            </span>
                          )}
                        </div>
                      </a>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Contact Email Box */}
            {state.profile.contactEmail && (
              <div className={`mt-5 border-t pt-5 ${palette.border}`}>
                <p className={`mb-2 text-xs font-medium ${palette.textSecondary}`}>
                  Direct Contact
                </p>
                <div
                  className={`flex items-center justify-between gap-2 border px-3 py-2 text-xs ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}
                >
                  <a
                    href={`mailto:${state.profile.contactEmail}`}
                    className={`flex min-w-0 items-center gap-2 hover:underline ${palette.textPrimary}`}
                  >
                    <Mail className={`h-3.5 w-3.5 shrink-0 ${palette.accentText}`} aria-hidden="true" />
                    <span className="truncate font-mono">{state.profile.contactEmail}</span>
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyEmail}
                    aria-label="Copy contact email"
                    className={`flex h-7 w-7 shrink-0 items-center justify-center border ${palette.surface} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                  >
                    {copiedEmail ? (
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* Right Column: Category Filters, Featured Videos, Curated Links */}
        <section className={`${rightColClass} space-y-6`} aria-label="Creator links">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Filter links by category"
              className={`inline-flex flex-wrap items-center gap-1 border p-1 ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}
            >
              {CATEGORY_FILTERS.map((cat) => {
                const isSelected = filter === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setFilter(cat.id)}
                    className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors duration-150 ${theme.radiusClass} ${
                      isSelected
                        ? `${palette.surface} ${palette.textPrimary}`
                        : `${palette.textSecondary} hover:opacity-80`
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2.5">
              {onRefreshYoutube && (
                <button
                  type="button"
                  onClick={handleRefreshShortsClick}
                  disabled={refreshingShorts}
                  aria-busy={refreshingShorts}
                  className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 disabled:opacity-60 ${palette.surface} ${palette.border} ${palette.linkHoverClass} ${palette.textPrimary} ${theme.radiusClass}`}
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${palette.accentText} ${refreshingShorts ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{refreshingShorts ? 'Syncing...' : 'Refresh Shorts'}</span>
                </button>
              )}
              <span className={`text-xs tabular-nums ${palette.textSecondary}`}>
                {visibleLinks.length} {visibleLinks.length === 1 ? 'link' : 'links'}
              </span>
            </div>
          </div>

          {refreshStatus && (
            <p role="status" className={`text-xs font-medium ${palette.accentText}`}>
              {refreshStatus}
            </p>
          )}

          {visibleLinks.length === 0 ? (
            <div
              className={`${theme.cardBorderWidthClass} p-8 text-center ${palette.surface} ${palette.border} ${theme.radiusClass}`}
            >
              <p className={`text-sm font-medium ${palette.textPrimary}`}>
                No links match this category yet.
              </p>
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={`mt-4 inline-flex items-center px-4 py-2 text-xs font-medium ${theme.radiusClass} ${palette.accentBg} ${palette.accentSolidText}`}
              >
                Show All Links
              </button>
            </div>
          ) : (
            <>
              {/* Featured Visual Showcase Cards */}
              {featuredLinks.length > 0 && (
                <div className="space-y-4">
                  {featuredLinks.slice(0, 1).map((lead) => (
                    <motion.button
                      key={lead.id}
                      type="button"
                      whileHover={{ y: -5, scale: 1.006 }}
                      whileTap={{ scale: 0.994 }}
                      transition={{ type: 'spring', stiffness: 360, damping: 26 }}
                      onClick={() => onOpenLink(lead)}
                      className={`group block w-full overflow-hidden ${theme.cardBorderWidthClass} text-left transition-[border-color,box-shadow,background-color] duration-200 ${palette.surface} ${palette.border} ${palette.linkHoverClass} ${theme.radiusClass} ${theme.cardShadowClass}`}
                    >
                      <div className="aspect-[16/9] w-full overflow-hidden">
                        {!failedImages[lead.id] && lead.thumbnail ? (
                          <img
                            src={lead.thumbnail}
                            alt={lead.title}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedImages((prev) => ({ ...prev, [lead.id]: true }))
                            }
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                          />
                        ) : (
                          <div
                            className={`flex h-full w-full items-center justify-center p-6 ${palette.surfaceSubtle}`}
                          >
                            <span
                              className={`text-lg font-medium ${theme.displayFontClass} ${palette.textPrimary}`}
                            >
                              {lead.title}
                            </span>
                          </div>
                        )}
                      </div>
                      <div className="p-5 sm:p-6">
                        <div
                          className={`flex flex-wrap items-center gap-2 text-xs ${palette.textSecondary}`}
                        >
                          <span>{lead.metricLabel || 'Featured'}</span>
                          {lead.year && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">{lead.year}</span>
                            </>
                          )}
                          {isOwner && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">
                                {lead.clicks.toLocaleString()} clicks
                              </span>
                            </>
                          )}
                        </div>
                        <div className="mt-2 flex items-start justify-between gap-4">
                          <div>
                            <h2
                              className={`text-lg sm:text-xl font-semibold tracking-tight ${theme.displayFontClass} ${palette.textPrimary}`}
                            >
                              {lead.title}
                            </h2>
                            <p className={`mt-1 text-sm ${palette.textSecondary}`}>
                              {lead.subtitle}
                            </p>
                          </div>
                          <span
                            className={`mt-1 flex h-9 w-9 shrink-0 items-center justify-center border transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                          >
                            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                          </span>
                        </div>
                      </div>
                    </motion.button>
                  ))}

                  {featuredLinks.length > 1 && (
                    <div className={featuredSecondaryGridClass}>
                      {featuredLinks.slice(1).map((item) => (
                        <motion.button
                          key={item.id}
                          type="button"
                          whileHover={{ y: -5, scale: 1.008 }}
                          whileTap={{ scale: 0.992 }}
                          transition={{ type: 'spring', stiffness: 360, damping: 26 }}
                          onClick={() => onOpenLink(item)}
                          className={`group flex flex-col overflow-hidden ${theme.cardBorderWidthClass} text-left transition-[border-color,box-shadow,background-color] duration-200 ${palette.surface} ${palette.border} ${palette.linkHoverClass} ${theme.radiusClass} ${theme.cardShadowClass}`}
                        >
                          <div className="aspect-[4/3] w-full overflow-hidden">
                            {!failedImages[item.id] && item.thumbnail ? (
                              <img
                                src={item.thumbnail}
                                alt={item.title}
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setFailedImages((prev) => ({
                                    ...prev,
                                    [item.id]: true,
                                  }))
                                }
                                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                              />
                            ) : (
                              <div
                                className={`flex h-full w-full items-center justify-center p-4 ${palette.surfaceSubtle}`}
                              >
                                <span className={`text-sm font-medium ${palette.textPrimary}`}>
                                  {item.title}
                                </span>
                              </div>
                            )}
                          </div>
                          <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
                            <div>
                              <p className={`text-xs ${palette.textSecondary}`}>
                                {item.metricLabel || item.category}
                                {item.year ? ` · ${item.year}` : ''}
                              </p>
                              <h3
                                className={`mt-1.5 text-base font-semibold tracking-tight ${theme.displayFontClass} ${palette.textPrimary}`}
                              >
                                {item.title}
                              </h3>
                              <p className={`mt-1 text-xs leading-relaxed ${palette.textSecondary}`}>
                                {item.subtitle}
                              </p>
                            </div>
                            <div
                              className={`mt-4 flex items-center justify-between text-xs font-medium ${palette.accentText}`}
                            >
                              <span>Open Link</span>
                              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </div>
                          </div>
                        </motion.button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Curated Link Stack */}
              {directoryLinks.length > 0 && (
                <div className="space-y-3">
                  {directoryLinks.map((item) => {
                    const isUnlocked = unlockedLinkIds.includes(item.id);
                    return (
                      <motion.button
                        key={item.id}
                        type="button"
                        whileHover={{ y: -4, x: 2 }}
                        whileTap={{ scale: 0.995 }}
                        transition={{ type: 'spring', stiffness: 380, damping: 26 }}
                        onClick={() => onOpenLink(item)}
                        className={`group flex min-h-[68px] w-full items-center justify-between gap-4 ${theme.cardBorderWidthClass} px-5 py-4 text-left transition-[border-color,box-shadow,background-color] duration-200 ${palette.surface} ${palette.border} ${palette.linkHoverClass} ${theme.radiusClass} ${theme.cardShadowClass}`}
                      >
                        <div className="flex min-w-0 items-center gap-3.5">
                          {item.thumbnail && !failedImages[item.id] && (
                            <div
                              className={`hidden sm:block h-14 w-24 shrink-0 overflow-hidden border ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}
                            >
                              <img
                                src={item.thumbnail}
                                alt=""
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setFailedImages((prev) => ({
                                    ...prev,
                                    [item.id]: true,
                                  }))
                                }
                                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                              />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div
                              className={`flex flex-wrap items-center gap-2 text-xs ${palette.textSecondary}`}
                            >
                              <span>{item.metricLabel || item.category}</span>
                              {item.year && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="tabular-nums">{item.year}</span>
                                </>
                              )}
                              {isOwner && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="tabular-nums">
                                    {item.clicks.toLocaleString()} clicks
                                  </span>
                                </>
                              )}
                            </div>
                            <h3
                              className={`mt-1 text-base font-semibold tracking-tight ${palette.textPrimary}`}
                            >
                              {item.title}
                            </h3>
                            <p className={`mt-0.5 truncate text-xs ${palette.textSecondary}`}>
                              {item.subtitle}
                            </p>
                          </div>
                        </div>

                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center border transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}
                        >
                          {item.isProtected ? (
                            isUnlocked ? (
                              <Unlock
                                className={`h-4 w-4 ${palette.accentText}`}
                                aria-label="Unlocked private link"
                              />
                            ) : (
                              <Lock
                                className={`h-4 w-4 ${palette.accentText}`}
                                aria-label="Password protected link"
                              />
                            )
                          ) : (
                            <ArrowUpRight
                              className={`h-4 w-4 ${palette.textPrimary}`}
                              aria-hidden="true"
                            />
                          )}
                        </div>
                      </motion.button>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
