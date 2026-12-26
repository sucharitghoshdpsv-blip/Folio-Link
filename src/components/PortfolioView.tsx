import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Copy,
  Download,
  ExternalLink,
  Link2,
  Lock,
  Mail,
  Play,
  QrCode,
  RefreshCw,
  Search,
  Unlock,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import QRCode from 'qrcode';
import { ProfileCard } from '@/components/ui/profile-card';
import { NewsletterBanner } from '@/components/ui/newsletter-banner';
import { CocoScrollHero } from './CocoScrollHero';
import { CocoMicoGallery } from './CocoMicoGallery';
import { SantaHatAccent } from './ChristmasAtmosphere';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { ThemeTokens } from '../data/themes';
import {
  resolveFlockBannerConfig,
  subscribeWithStatusAdapter,
} from '../utils/flockBanner';
import {
  DeviceViewport,
  LinkCategory,
  PortfolioLink,
  PortfolioState,
  SocialAccount,
  ThemeId,
} from '../types/portfolio';
import { buildShareUrl } from '../utils/domain';
import { sanitizeHrefUrl, sanitizeSafeAssetUrl } from '../utils/linkExtractor';
import { isCollabKitLink } from '../utils/collabKit';
import {
  buildSocialHoverProfileData,
  supportsSocialHoverPopup,
} from '../utils/socialHover';
import { resolveSocialFollowerDisplay } from '../utils/socialSync';
import { mergeFresherSocialPlatforms } from '../utils/cloudMerge';
import { parseYoutubeEmbedInfo } from '../utils/youtubeEmbed';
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
  onSubscribeEmail?: (email: string) => Promise<{ ok: boolean; message: string }>;
  onRefreshYoutube?: () => Promise<{ ok: boolean; message: string }>;
  onOpenCollabKit?: () => void;
  onReactGalleryPhoto?: (photoId: string, action: 'like' | 'unlike') => Promise<void>;
  onOpenManageGallery?: () => void;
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
  onSelectTheme: _onSelectTheme,
  onToggleDarkMode: _onToggleDarkMode,
  onOpenLink,
  onSocialClick,
  onSubscribeEmail,
  onRefreshYoutube,
  onOpenCollabKit,
  onReactGalleryPhoto,
  onOpenManageGallery,
}: PortfolioViewProps) {
  const [filter, setFilter] = useState<'all' | 'video' | 'social' | 'other'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebouncedValue(searchQuery, 250);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [copiedWebsiteLink, setCopiedWebsiteLink] = useState(false);
  const [qrPngUrl, setQrPngUrl] = useState('');
  const [qrSvgText, setQrSvgText] = useState('');
  const [qrHoverOpen, setQrHoverOpen] = useState(false);
  const [qrHoverVertical, setQrHoverVertical] = useState<'above' | 'below'>('above');
  const [refreshingShorts, setRefreshingShorts] = useState(false);
  const [refreshStatus, setRefreshStatus] = useState<string>('');
  const [hoveredSocialId, setHoveredSocialId] = useState<string | null>(null);
  const [hoverPlacement, setHoverPlacement] = useState<{
    vertical: 'above' | 'below';
    align: 'left' | 'center' | 'right';
  }>({ vertical: 'below', align: 'center' });
  const hoverCloseTimerRef = useRef<number | null>(null);
  const qrHoverCloseTimerRef = useRef<number | null>(null);
  const bioHubRef = useRef<HTMLDivElement>(null);
  const shouldReduceMotion = useReducedMotion();

  const palette = state.darkMode ? theme.dark : theme.light;
  const siteShareUrl = buildShareUrl(state.customDomain);
  const siteHostDisplay = siteShareUrl.replace(/^https?:\/\//, '');
  const qrStyle = state.qrColorStyle === 'classic' ? 'classic' : 'theme';
  const qrFgColor = qrStyle === 'theme' ? palette.qrForeground : '#0F172A';
  const qrBgColor = qrStyle === 'theme' ? palette.qrBackground : '#FFFFFF';

  useEffect(() => {
    let active = true;
    async function generateQr() {
      try {
        const [dataUrl, svgString] = await Promise.all([
          QRCode.toDataURL(siteShareUrl, {
            width: 512,
            margin: 2,
            color: { dark: qrFgColor, light: qrBgColor },
          }),
          QRCode.toString(siteShareUrl, {
            type: 'svg',
            margin: 2,
            color: { dark: qrFgColor, light: qrBgColor },
          }),
        ]);
        if (active) {
          setQrPngUrl(dataUrl);
          setQrSvgText(svgString);
        }
      } catch {
        if (active) {
          setQrPngUrl('');
          setQrSvgText('');
        }
      }
    }
    void generateQr();
    return () => {
      active = false;
    };
  }, [siteShareUrl, qrFgColor, qrBgColor]);
  const normalizedSearch = debouncedSearch.trim().toLowerCase();
  const visibleLinks = state.links.filter((link) => {
    if (!link.visible) return false;
    if (!matchesCategoryFilter(link.category, filter)) return false;
    if (!normalizedSearch) return true;
    const haystack = [
      link.title,
      link.subtitle,
      link.category,
      link.metricLabel,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalizedSearch);
  });

  const featuredLinks = visibleLinks.filter((l) => l.featured);
  const directoryLinks = visibleLinks.filter((l) => !l.featured);
  const enabledSocials = state.socials.filter((s) => s.enabled);
  const socialMetrics = mergeFresherSocialPlatforms(
    state.publicSocialStats,
    state.insightsConfig?.liveSocialMetrics?.platforms,
  );

  const isForcedMobile = forcedViewport === DeviceViewport.Mobile;

  const leftColClass = 'col-span-1 w-full';
  const rightColClass = 'col-span-1 w-full';

  const featuredSecondaryGridClass = isForcedMobile
    ? 'grid grid-cols-1 gap-4'
    : 'grid grid-cols-1 sm:grid-cols-2 gap-4';

  const flockBannerConfig = resolveFlockBannerConfig(
    theme.id,
    theme.radiusClass,
    state.darkMode,
  );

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

  function clearHoverCloseTimer() {
    if (hoverCloseTimerRef.current !== null) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
  }

  function openSocialHover(socialId: string, anchorEl: HTMLElement | null) {
    if (isForcedMobile) return;
    clearHoverCloseTimer();
    if (anchorEl && typeof window !== 'undefined') {
      const rect = anchorEl.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      const vertical: 'above' | 'below' =
        spaceBelow >= 395 || spaceBelow >= spaceAbove ? 'below' : 'above';
      let align: 'left' | 'center' | 'right' = 'center';
      if (rect.left < 160) {
        align = 'left';
      } else if (window.innerWidth - rect.right < 160) {
        align = 'right';
      }
      setHoverPlacement({ vertical, align });
    }
    setHoveredSocialId(socialId);
  }

  function scheduleCloseSocialHover() {
    clearHoverCloseTimer();
    hoverCloseTimerRef.current = window.setTimeout(() => {
      setHoveredSocialId(null);
    }, 120);
  }

  function clearQrHoverTimer() {
    if (qrHoverCloseTimerRef.current !== null) {
      window.clearTimeout(qrHoverCloseTimerRef.current);
      qrHoverCloseTimerRef.current = null;
    }
  }

  function openQrHover(anchorEl: HTMLElement | null) {
    if (isForcedMobile) return;
    clearQrHoverTimer();
    if (anchorEl && typeof window !== 'undefined') {
      const rect = anchorEl.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      setQrHoverVertical(spaceAbove >= 260 || spaceAbove >= spaceBelow ? 'above' : 'below');
    }
    setQrHoverOpen(true);
  }

  function scheduleCloseQrHover() {
    clearQrHoverTimer();
    qrHoverCloseTimerRef.current = window.setTimeout(() => {
      setQrHoverOpen(false);
    }, 120);
  }

  async function handleCopyWebsiteLink() {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(siteShareUrl);
      } else {
        throw new Error('Clipboard API unavailable');
      }
    } catch {
      if (typeof document !== 'undefined') {
        const el = document.createElement('textarea');
        el.value = siteShareUrl;
        el.setAttribute('readonly', '');
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        try {
          document.execCommand('copy');
        } catch {
          // Ignore fallback errors in restricted environments
        }
        document.body.removeChild(el);
      }
    }
    setCopiedWebsiteLink(true);
    setTimeout(() => setCopiedWebsiteLink(false), 1800);
  }

  function handleDownloadQrPng() {
    if (!qrPngUrl) return;
    const a = document.createElement('a');
    a.href = qrPngUrl;
    a.download = `${state.profile.name.toLowerCase().replace(/\s+/g, '-')}-qr.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  function handleDownloadQrSvg() {
    if (!qrSvgText) return;
    const blob = new Blob([qrSvgText], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${state.profile.name.toLowerCase().replace(/\s+/g, '-')}-qr.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  const featuredOgThumb =
    sanitizeSafeAssetUrl(
      state.links.find((l) => l.featured && l.thumbnail)?.thumbnail ?? '',
    ) || '/src/assets/images/coco_banner_happy_1796801797278.jpg';

  const showHeroIntro = !forcedViewport;

  return (
    <>
      {showHeroIntro && (
        <CocoScrollHero
          profile={state.profile}
          theme={theme}
          darkMode={state.darkMode}
          onScrollToHub={() =>
            bioHubRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
          }
        />
      )}

      <motion.div
        ref={bioHubRef}
        id="bio-hub-main"
        initial={
          showHeroIntro && !shouldReduceMotion ? { opacity: 0, y: 36 } : false
        }
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.06 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        className={`w-full space-y-6 sm:space-y-8 px-4 py-5 sm:px-6 sm:py-10 ${theme.bodyFontClass}`}
      >
        {/* Top Hero Card: Coco Identity, Handle, Bio, CTA, Verified Socials, Subscribe & Contact */}
        <aside className={leftColClass}>
          <div
            className={`${theme.cardBorderWidthClass} p-5 ${isForcedMobile ? '' : 'sm:p-8 lg:p-10'} transition-colors duration-200 ${palette.surface} ${palette.border} ${theme.radiusClass} ${theme.cardShadowClass}`}
          >
            <div className="flex flex-col items-center text-center gap-4">
              <div className="relative shrink-0 group coco-avatar-float cursor-pointer">
                {/* Glow behind avatar */}
                <div
                  className="absolute -inset-2.5 rounded-full opacity-60 transition-all duration-300 group-hover:opacity-95 group-hover:scale-105 dark:opacity-80"
                  style={{
                    backgroundColor: theme.accentHex,
                    filter: 'blur(22px)',
                  }}
                  aria-hidden="true"
                />
                <div
                  className={`coco-avatar-frame relative ${isForcedMobile ? 'h-28 w-28' : 'h-32 w-32 sm:h-40 sm:w-40'} overflow-hidden border-2 ${palette.surfaceSubtle} ${palette.border} rounded-full`}
                >
                  {!failedImages['avatar'] && sanitizeSafeAssetUrl(state.profile.avatarUrl) ? (
                    <img
                      src={sanitizeSafeAssetUrl(state.profile.avatarUrl)!}
                      alt={`${state.profile.name} portrait`}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, avatar: true }))
                      }
                      className="coco-avatar-img h-full w-full object-cover"
                    />
                  ) : (
                    <div
                      className={`flex h-full w-full items-center justify-center text-2xl font-semibold ${theme.displayFontClass} ${palette.textPrimary}`}
                    >
                      {state.profile.name
                        .split(' ')
                        .map((n) => n[0])
                        .join('')
                        .slice(0, 2)}
                    </div>
                  )}
                </div>
                {theme.id === ThemeId.Christmas && (
                  <SantaHatAccent className="absolute -top-7 left-3 z-20 h-11 w-14 -rotate-12 sm:-top-8 sm:left-4 sm:h-12 sm:w-16" />
                )}
              </div>

              <div className="min-w-0">
                <h1
                  style={{ fontSize: 28, lineHeight: '41px' }}
                  className={`font-semibold tracking-tight text-balance ${theme.displayFontClass} ${palette.textPrimary}`}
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
              className={`mt-4 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs ${palette.textSecondary}`}
            >
              <span>{state.profile.availability}</span>
              <span aria-hidden="true">·</span>
              <span>{state.profile.location}</span>
            </div>

            <p
              className={`mt-3 max-w-[65ch] text-sm leading-relaxed text-center mx-auto ${palette.textSecondary}`}
            >
              {state.profile.bio}
            </p>

            {/* Primary CTA */}
            <div className="mt-6 flex justify-center">
              <a
                href={sanitizeHrefUrl(state.profile.primaryCtaUrl) ?? '#'}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex min-h-[44px] ${isForcedMobile ? 'w-full' : 'w-full sm:w-auto sm:min-w-[260px]'} items-center justify-center gap-2 px-6 py-2.5 text-sm font-medium transition-transform duration-150 active:scale-[0.99] ${theme.radiusClass} ${palette.accentBg} ${palette.accentSolidText}`}
              >
                <span>{state.profile.primaryCtaLabel}</span>
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>

            {/* Social Media Integration Strip */}
            {enabledSocials.length > 0 && (
              <div className={`mt-7 border-t pt-6 ${palette.border}`}>
                <p className={`mb-3 text-xs font-medium ${isForcedMobile ? '' : 'sm:text-center'} ${palette.textSecondary}`}>
                  Social Channels
                </p>
                <div className={isForcedMobile ? 'grid grid-cols-2 gap-2' : 'grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5'}>
                  {enabledSocials.map((social) => {
                    const followerDisplay = resolveSocialFollowerDisplay(
                      social,
                      socialMetrics,
                    );
                    const hasHoverPopup =
                      !isForcedMobile && supportsSocialHoverPopup(social.platform);
                    const isHovered = hasHoverPopup && hoveredSocialId === social.id;
                    const hoverCardData = hasHoverPopup
                      ? buildSocialHoverProfileData(
                          social,
                          state.profile,
                          socialMetrics,
                          false,
                        )
                      : null;

                    const verticalPosClass =
                      hoverPlacement.vertical === 'above'
                        ? 'bottom-full pb-2.5'
                        : 'top-full pt-2.5';
                    const alignPosClass =
                      hoverPlacement.align === 'left'
                        ? 'left-0'
                        : hoverPlacement.align === 'right'
                          ? 'right-0'
                          : 'left-1/2 -translate-x-1/2';

                    return (
                      <div
                        key={social.id}
                        className={`relative ${
                          enabledSocials.length % 2 === 1 ? 'last:col-span-2 sm:last:col-span-1' : ''
                        } ${isHovered ? 'z-40' : 'z-10 hover:z-30'}`}
                        onMouseEnter={(e) => {
                          if (hasHoverPopup) {
                            openSocialHover(social.id, e.currentTarget);
                          }
                        }}
                        onMouseLeave={() => {
                          if (hasHoverPopup) {
                            scheduleCloseSocialHover();
                          }
                        }}
                        onFocus={(e) => {
                          if (hasHoverPopup) {
                            openSocialHover(social.id, e.currentTarget);
                          }
                        }}
                        onBlur={(e) => {
                          if (
                            hasHoverPopup &&
                            !e.currentTarget.contains(e.relatedTarget as Node | null)
                          ) {
                            setHoveredSocialId((prev) =>
                              prev === social.id ? null : prev,
                            );
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape' && isHovered) {
                            setHoveredSocialId(null);
                          }
                        }}
                      >
                        <a
                          href={sanitizeHrefUrl(social.url) ?? '#'}
                          target={social.url.startsWith('mailto:') ? undefined : '_blank'}
                          rel={
                            social.url.startsWith('mailto:')
                              ? undefined
                              : 'noopener noreferrer'
                          }
                          title={hasHoverPopup ? undefined : followerDisplay?.title}
                          onClick={() => onSocialClick(social)}
                          className={`group social-profile-badge flex min-h-[56px] items-start gap-2.5 border px-3 py-2.5 text-left text-xs ${palette.surfaceSubtle} ${palette.border} ${palette.linkHoverClass} ${palette.textPrimary} ${theme.radiusClass}`}
                        >
                          <SocialPlatformIcon
                            platform={social.platform}
                            className={`mt-0.5 h-4 w-4 shrink-0 transition-[transform,filter] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-110 group-hover:drop-shadow-[0_0_8px_rgba(var(--lg-accent-rgb),0.55)] ${palette.accentText}`}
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

                        <AnimatePresence>
                          {isHovered && hoverCardData && (
                            <motion.div
                              role="dialog"
                              aria-label={`${social.label} profile preview`}
                              initial={{
                                opacity: 0,
                                y: hoverPlacement.vertical === 'above' ? 8 : -8,
                                scale: 0.96,
                              }}
                              animate={{ opacity: 1, y: 0, scale: 1 }}
                              exit={{
                                opacity: 0,
                                y: hoverPlacement.vertical === 'above' ? 8 : -8,
                                scale: 0.96,
                              }}
                              transition={{ duration: 0.16, ease: 'easeOut' }}
                              onMouseEnter={clearHoverCloseTimer}
                              onMouseLeave={scheduleCloseSocialHover}
                              className={`hidden sm:block absolute z-50 ${verticalPosClass} ${alignPosClass}`}
                            >
                              <div className="relative">
                                <a
                                  href={sanitizeHrefUrl(social.url) ?? '#'}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label={`Open ${social.label} (${social.handle})`}
                                  onClick={() => onSocialClick(social)}
                                  className="absolute top-4 right-4 z-20 inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-black/55 text-white backdrop-blur-md transition-transform hover:scale-105"
                                >
                                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                                </a>
                                <ProfileCard
                                  name={hoverCardData.name}
                                  description={hoverCardData.description}
                                  image={hoverCardData.image}
                                  imagePositionClass={hoverCardData.imagePositionClass}
                                  isVerified={hoverCardData.isVerified}
                                  followers={hoverCardData.followers}
                                  followersDisplay={hoverCardData.followersDisplay}
                                  followersLabel={hoverCardData.followersLabel}
                                  secondaryDisplay={hoverCardData.secondaryDisplay}
                                  secondaryLabel={hoverCardData.secondaryLabel}
                                  ctaLabel={hoverCardData.ctaLabel}
                                  ctaHref={hoverCardData.ctaUrl}
                                  followingLabel={hoverCardData.followingLabel}
                                  isFollowing={false}
                                  platformBadge={
                                    <>
                                      <SocialPlatformIcon
                                        platform={social.platform}
                                        className="h-3.5 w-3.5 text-white"
                                      />
                                      <span>{social.label}</span>
                                    </>
                                  }
                                  onFollow={() => {
                                    onSocialClick(social);
                                  }}
                                />
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Direct Contact */}
            {state.profile.contactEmail && (
              <div className={`mt-6 border-t pt-5 ${palette.border}`}>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className={`text-xs font-medium ${palette.textSecondary}`}>
                    Direct Contact
                  </p>
                  {onOpenCollabKit && (
                    <button
                      type="button"
                      onClick={onOpenCollabKit}
                      className={`text-xs font-medium hover:underline ${palette.accentText}`}
                    >
                      Collab Kit
                    </button>
                  )}
                </div>
                <div
                  className={`flex items-center justify-between gap-2 border px-3 py-2 text-xs ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}
                >
                  <a
                    href={sanitizeHrefUrl(`mailto:${state.profile.contactEmail}`) ?? '#'}
                    className={`flex min-w-0 items-center gap-2 hover:underline ${palette.textPrimary}`}
                  >
                    <Mail className={`h-3.5 w-3.5 shrink-0 ${palette.accentText}`} aria-hidden="true" />
                    <span className="truncate font-mono">{state.profile.contactEmail}</span>
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyEmail}
                    aria-label="Copy contact email"
                    className={`flex h-9 w-9 sm:h-7 sm:w-7 shrink-0 items-center justify-center border ${palette.surface} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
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

        {/* Creator Links, Featured Videos & Shorts */}
        <section
          className={`${rightColClass} space-y-6`}
          aria-label="Creator links"
        >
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
                    className={`min-h-[38px] px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors duration-150 ${theme.radiusClass} ${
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

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[180px] sm:flex-none sm:w-52">
                <Search
                  className={`pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 ${palette.textSecondary}`}
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search links & videos..."
                  aria-label="Search links and videos"
                  className={`min-h-[38px] w-full border py-1.5 pl-8 pr-7 text-xs outline-none transition-colors focus:ring-2 ${palette.surface} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className={`absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 transition-opacity hover:opacity-80 ${palette.textSecondary}`}
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
              {onRefreshYoutube && (
                <button
                  type="button"
                  onClick={handleRefreshShortsClick}
                  disabled={refreshingShorts}
                  aria-busy={refreshingShorts}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 disabled:opacity-60 ${palette.surface} ${palette.border} ${palette.linkHoverClass} ${palette.textPrimary} ${theme.radiusClass}`}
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
                {normalizedSearch
                  ? `No links matched "${debouncedSearch.trim()}".`
                  : 'No links match this category yet.'}
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {normalizedSearch && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className={`inline-flex items-center border px-4 py-2 text-xs font-medium ${theme.radiusClass} ${palette.surface} ${palette.border} ${palette.textPrimary}`}
                  >
                    Clear Search
                  </button>
                )}
                {filter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setFilter('all')}
                    className={`inline-flex items-center px-4 py-2 text-xs font-medium ${theme.radiusClass} ${palette.accentBg} ${palette.accentSolidText}`}
                  >
                    Show All Links
                  </button>
                )}
              </div>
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
                      <div className={isForcedMobile ? 'flex flex-col' : 'grid grid-cols-1 md:grid-cols-12'}>
                        <div className={`relative aspect-[16/9] w-full overflow-hidden ${isForcedMobile ? '' : 'md:col-span-7'}`}>
                          {!failedImages[lead.id] && lead.thumbnail && sanitizeSafeAssetUrl(lead.thumbnail) ? (
                            <>
                              <img
                                src={sanitizeSafeAssetUrl(lead.thumbnail)!}
                                alt={lead.title}
                                loading="lazy"
                                decoding="async"
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setFailedImages((prev) => ({ ...prev, [lead.id]: true }))
                                }
                                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                              />
                              {parseYoutubeEmbedInfo(lead.url) && (
                                <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/20 transition-colors duration-200 group-hover:bg-black/30">
                                  <span className="flex h-12 w-12 items-center justify-center rounded-full border border-white/40 bg-black/60 text-white backdrop-blur-sm transition-transform duration-200 group-hover:scale-110">
                                    <Play className="h-5 w-5 translate-x-0.5 fill-current" aria-hidden="true" />
                                  </span>
                                </div>
                              )}
                            </>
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
                        <div className={`flex flex-col justify-between p-5 sm:p-6 ${isForcedMobile ? '' : 'md:col-span-5 lg:p-7'}`}>
                          <div>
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
                                    {(lead.clicks ?? 0).toLocaleString()} clicks
                                  </span>
                                </>
                              )}
                            </div>
                            <h2
                              className={`mt-2.5 text-lg sm:text-xl font-semibold tracking-tight ${theme.displayFontClass} ${palette.textPrimary}`}
                            >
                              {lead.title}
                            </h2>
                            <p className={`mt-2 text-sm leading-relaxed ${palette.textSecondary}`}>
                              {lead.subtitle}
                            </p>
                          </div>
                          <div className="mt-5 flex items-center justify-between gap-4">
                            <span className={`text-xs font-medium ${palette.accentText}`}>
                              Watch Featured Video
                            </span>
                            <span
                              className={`flex h-9 w-9 shrink-0 items-center justify-center border transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                            >
                              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                            </span>
                          </div>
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
                          <div className="relative aspect-[4/3] w-full overflow-hidden">
                            {!failedImages[item.id] && item.thumbnail && sanitizeSafeAssetUrl(item.thumbnail) ? (
                              <>
                                <img
                                  src={sanitizeSafeAssetUrl(item.thumbnail)!}
                                  alt={item.title}
                                  loading="lazy"
                                  decoding="async"
                                  referrerPolicy="no-referrer"
                                  onError={() =>
                                    setFailedImages((prev) => ({
                                      ...prev,
                                      [item.id]: true,
                                    }))
                                  }
                                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                                />
                                {parseYoutubeEmbedInfo(item.url) && (
                                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/15 transition-colors duration-200 group-hover:bg-black/30">
                                    <span className="flex h-11 w-11 items-center justify-center rounded-full border border-white/40 bg-black/60 text-white backdrop-blur-sm transition-transform duration-200 group-hover:scale-110">
                                      <Play className="h-4 w-4 translate-x-0.5 fill-current" aria-hidden="true" />
                                    </span>
                                  </div>
                                )}
                              </>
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
                              <span>{parseYoutubeEmbedInfo(item.url) ? 'Play Short' : 'Open Link'}</span>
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
                <div className={isForcedMobile ? 'space-y-3' : 'grid grid-cols-1 gap-3.5 md:grid-cols-2'}>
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
                          {item.thumbnail && !failedImages[item.id] && sanitizeSafeAssetUrl(item.thumbnail) && (
                            <div
                              className={`relative hidden sm:block h-14 w-24 shrink-0 overflow-hidden border ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}
                            >
                              <img
                                src={sanitizeSafeAssetUrl(item.thumbnail)!}
                                alt=""
                                loading="lazy"
                                decoding="async"
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setFailedImages((prev) => ({
                                    ...prev,
                                    [item.id]: true,
                                  }))
                                }
                                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                              />
                              {parseYoutubeEmbedInfo(item.url) && (
                                <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/25 text-white">
                                  <Play className="h-4 w-4 translate-x-0.5 fill-current" aria-hidden="true" />
                                </span>
                              )}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div
                              className={`flex flex-wrap items-center gap-2 text-xs ${palette.textSecondary}`}
                            >
                              <span>
                                {isCollabKitLink(item)
                                  ? 'Media Kit & Inquiry Form'
                                  : item.metricLabel || item.category}
                              </span>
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
                                    {(item.clicks ?? 0).toLocaleString()} clicks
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

        {/* Flock Updates Interactive Newsletter Banner */}
        {onSubscribeEmail && (
          <div className="col-span-1 -mx-4 sm:mx-0 w-auto sm:w-full py-1">
            <NewsletterBanner
              {...flockBannerConfig}
              interactiveForm
              allowReset
              className={
                isForcedMobile
                  ? '!min-h-[388px] !max-w-none !rounded-none !px-5 !pt-11 !pb-16'
                  : '!max-w-none rounded-none sm:rounded-3xl'
              }
              onSubscribe={(email) => subscribeWithStatusAdapter(onSubscribeEmail, email)}
            />
          </div>
        )}

        {/* Interactive Coco & Mico Photo Gallery */}
        {onReactGalleryPhoto && (
          <CocoMicoGallery
            photos={state.galleryPhotos ?? []}
            theme={theme}
            darkMode={state.darkMode}
            isOwner={isOwner}
            forcedMobile={isForcedMobile}
            onReactPhoto={onReactGalleryPhoto}
            onOpenManageGallery={onOpenManageGallery}
          />
        )}

        {/* Merged Clean QR Card (hover for OpenGraph Social Preview) + End-of-Page Website Link Copy */}
        <section
          id="bio-hub-qr"
          aria-label="Clean QR Code and Website Link"
          className="col-span-1 w-full space-y-5 pt-2"
        >
          <div
            className={`${theme.cardBorderWidthClass} p-6 ${isForcedMobile ? '' : 'sm:p-8'} transition-colors duration-200 ${palette.surface} ${palette.border} ${theme.radiusClass} ${theme.cardShadowClass}`}
          >
            <div className="flex flex-col items-center text-center">
              <div
                className="relative inline-block"
                onMouseEnter={(e) => openQrHover(e.currentTarget)}
                onMouseLeave={scheduleCloseQrHover}
                onFocus={(e) => openQrHover(e.currentTarget)}
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                    setQrHoverOpen(false);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && qrHoverOpen) {
                    setQrHoverOpen(false);
                  }
                }}
              >
                <div
                  tabIndex={isForcedMobile ? -1 : 0}
                  aria-label="Bio Hub QR code. Hover or focus for OpenGraph social preview."
                  className={`overflow-hidden border p-4 transition-transform duration-200 hover:-translate-y-0.5 focus:outline-none focus:ring-2 ${palette.border} ${theme.radiusClass}`}
                  style={{ backgroundColor: qrBgColor }}
                >
                  {qrPngUrl ? (
                    <img
                      src={qrPngUrl}
                      alt={`QR code linking to ${siteShareUrl}`}
                      loading="lazy"
                      decoding="async"
                      width={208}
                      height={208}
                      className={`${isForcedMobile ? 'h-44 w-44' : 'h-48 w-48 sm:h-52 sm:w-52'} object-contain`}
                    />
                  ) : (
                    <div
                      className={`flex ${isForcedMobile ? 'h-44 w-44' : 'h-48 w-48 sm:h-52 sm:w-52'} items-center justify-center`}
                    >
                      <QrCode className={`h-10 w-10 ${palette.textSecondary}`} aria-hidden="true" />
                    </div>
                  )}
                </div>

                {/* Hover OpenGraph Social Preview Popup */}
                <AnimatePresence>
                  {!isForcedMobile && qrHoverOpen && (
                    <motion.div
                      role="dialog"
                      aria-label="OpenGraph Social Preview"
                      initial={{
                        opacity: 0,
                        y: qrHoverVertical === 'above' ? 8 : -8,
                        scale: 0.96,
                      }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{
                        opacity: 0,
                        y: qrHoverVertical === 'above' ? 8 : -8,
                        scale: 0.96,
                      }}
                      transition={{ duration: 0.16, ease: 'easeOut' }}
                      onMouseEnter={clearQrHoverTimer}
                      onMouseLeave={scheduleCloseQrHover}
                      className={`hidden sm:block absolute left-1/2 -translate-x-1/2 z-50 w-[min(92vw,500px)] text-left ${
                        qrHoverVertical === 'above' ? 'bottom-full pb-3' : 'top-full pt-3'
                      }`}
                    >
                      <div
                        className={`overflow-hidden ${theme.cardBorderWidthClass} p-5 shadow-2xl ${palette.surface} ${palette.border} ${theme.radiusClass}`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <h3 className={`text-sm font-semibold ${palette.textPrimary}`}>
                              OpenGraph Social Preview
                            </h3>
                            <p className={`text-[11px] ${palette.textSecondary}`}>
                              How your link renders when shared on YouTube, X, Threads, and iMessage
                            </p>
                          </div>
                          {isOwner && (
                            <span className={`font-mono text-[11px] tabular-nums shrink-0 ${palette.textSecondary}`}>
                              {state.analytics.qrScans.toLocaleString()} QR scans
                            </span>
                          )}
                        </div>

                        <div
                          className={`mt-3 overflow-hidden border ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}
                        >
                          <div className="grid grid-cols-12">
                            <div className="col-span-5 overflow-hidden">
                              <img
                                src={featuredOgThumb}
                                alt="Social share preview card"
                                loading="lazy"
                                decoding="async"
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover"
                              />
                            </div>
                            <div className="col-span-7 p-3.5 flex flex-col justify-between">
                              <div>
                                <p className={`truncate font-mono text-[10px] ${palette.textSecondary}`}>
                                  {siteHostDisplay}
                                </p>
                                <h4 className={`mt-1 line-clamp-2 text-xs font-semibold ${palette.textPrimary}`}>
                                  {state.seo.title}
                                </h4>
                                <p className={`mt-1 line-clamp-2 text-[11px] leading-relaxed ${palette.textSecondary}`}>
                                  {state.seo.description}
                                </p>
                              </div>
                              <div className={`mt-2.5 flex items-center gap-1 text-[11px] font-medium ${palette.accentText}`}>
                                <span>{state.seo.ogSiteName}</span>
                                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <h2
                className={`mt-5 text-lg font-semibold ${theme.displayFontClass} ${palette.textPrimary}`}
              >
                {state.profile.name}
              </h2>
              <p className={`mt-1 text-xs ${palette.textSecondary}`}>
                {state.profile.handle} · Scan to open Bio Hub
              </p>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleDownloadQrPng}
                  className={`inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium transition-transform duration-150 active:scale-[0.98] ${theme.radiusClass} ${palette.accentBg} ${palette.accentSolidText}`}
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Download PNG</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadQrSvg}
                  className={`inline-flex items-center justify-center gap-2 border px-4 py-2 text-xs font-medium transition-colors ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Download SVG</span>
                </button>
              </div>
            </div>
          </div>

          {/* End-of-Page Website Link Copy Option */}
          <div
            className={`flex flex-wrap items-center justify-between gap-3 border px-4 py-3.5 sm:px-5 ${palette.surface} ${palette.border} ${theme.radiusClass}`}
          >
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <Link2 className={`h-4 w-4 shrink-0 ${palette.accentText}`} aria-hidden="true" />
              <div className="min-w-0">
                <p className={`text-[11px] font-medium ${palette.textSecondary}`}>
                  Website Link
                </p>
                <p className={`truncate font-mono text-xs ${palette.textPrimary}`}>
                  {siteShareUrl}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCopyWebsiteLink}
              className={`inline-flex items-center gap-1.5 border px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
            >
              {copiedWebsiteLink ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copied Link</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy Link</span>
                </>
              )}
            </button>
          </div>
        </section>
      </motion.div>
    </>
  );
}
