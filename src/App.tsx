import { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import Velaris from '@/components/ui/velaris';
import { auth } from './lib/firebase';
import { AnalyticsView } from './components/AnalyticsView';
import { CollabKitModal } from './components/CollabKitModal';
import { CustomizeView, type StudioSection } from './components/CustomizeView';
import { LinkActionModal } from './components/LinkActionModal';
import { OwnerAuthModal } from './components/OwnerAuthModal';
import { PasswordGate } from './components/PasswordGate';
import { PortfolioView } from './components/PortfolioView';
import { TopBar } from './components/TopBar';
import { SEED_PORTFOLIO_STATE } from './data/seedPortfolio';
import { getVelarisPalette, PORTFOLIO_THEMES } from './data/themes';
import {
  type CollabInquiryType,
  DeviceViewport,
  type GalleryPhoto,
  OwnerSessionStatus,
  PortfolioLink,
  PortfolioState,
  PublicPortfolioPayload,
  SocialAccount,
  ThemeId,
  WorkspaceTab,
  type YoutubeSyncConfig,
} from './types/portfolio';
import {
  mergeOwnerCloudIntoPortfolio,
  mergePublicCloudIntoPortfolio,
} from './utils/cloudMerge';
import {
  bootstrapCloudStoreIfNeeded,
  fetchCloudPublicHub,
  isVerifiedOwnerGoogleUser,
  reactCloudGalleryPhoto,
  submitCloudCollabInquiry,
  submitCloudSubscriber,
  syncGalleryPhotosDiffToCloud,
  syncOwnerAnalyticsToCloud,
  syncOwnerPublicHubToCloud,
} from './utils/cloudSync';
import { isCollabKitLink } from './utils/collabKit';
import { SEED_GALLERY_PHOTOS } from './utils/galleryAndDigest';
import {
  detectDeviceCategory,
  recordLinkClick,
  recordPageView,
  recordSocialClick,
} from './utils/analytics';
import { syncDocumentSeo } from './utils/seo';

function hydratePublicState(payload: PublicPortfolioPayload): PortfolioState {
  return {
    ...SEED_PORTFOLIO_STATE,
    ...payload,
    qrColorStyle: payload.qrColorStyle === 'classic' ? 'classic' : 'theme',
    links: payload.links.map((l) => ({ ...l, clicks: 0 })),
    socials: payload.socials.map((s) => ({ ...s, clicks: 0 })),
    analytics: {
      totalViews: 0,
      qrScans: 0,
      deviceBreakdown: {
        [DeviceViewport.Mobile]: 0,
        [DeviceViewport.Foldable]: 0,
        [DeviceViewport.Tablet]: 0,
        [DeviceViewport.Laptop]: 0,
      },
      referrers: {},
      dailyHistory: [],
      subscribers: [],
    },
    youtubeSync: payload.youtubeSync ?? SEED_PORTFOLIO_STATE.youtubeSync,
    publicSocialStats: payload.publicSocialStats ?? [],
    galleryPhotos: payload.galleryPhotos ?? structuredClone(SEED_GALLERY_PHOTOS),
  };
}

export default function App() {
  const [state, setState] = useState<PortfolioState>(() =>
    hydratePublicState({
      version: SEED_PORTFOLIO_STATE.version,
      theme: SEED_PORTFOLIO_STATE.theme,
      darkMode: SEED_PORTFOLIO_STATE.darkMode,
      qrColorStyle: SEED_PORTFOLIO_STATE.qrColorStyle,
      profile: SEED_PORTFOLIO_STATE.profile,
      links: SEED_PORTFOLIO_STATE.links.map(({ clicks: _c, ...rest }) => rest),
      socials: SEED_PORTFOLIO_STATE.socials.map(({ clicks: _c, ...rest }) => rest),
      customDomain: SEED_PORTFOLIO_STATE.customDomain,
      security: SEED_PORTFOLIO_STATE.security,
      seo: SEED_PORTFOLIO_STATE.seo,
      youtubeSync: SEED_PORTFOLIO_STATE.youtubeSync,
    }),
  );

  // Owner session token lives strictly in React memory (never localStorage)
  const [ownerToken, setOwnerToken] = useState<string>('');
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [ownerSession, setOwnerSession] = useState<OwnerSessionStatus>({
    authenticated: false,
    claimed: false,
    envConfigured: false,
  });
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>(WorkspaceTab.Portfolio);
  const [customizeInitialSection, setCustomizeInitialSection] =
    useState<StudioSection>('links');
  const [selectedLink, setSelectedLink] = useState<PortfolioLink | null>(null);
  const [collabModalOpen, setCollabModalOpen] = useState(false);
  const [unlockedLinkIds, setUnlockedLinkIds] = useState<string[]>([]);
  const [sessionUnlocked, setSessionUnlocked] = useState(false);
  const [manualLockPreview, setManualLockPreview] = useState(false);

  const viewRecordedRef = useRef(false);
  const stateRef = useRef(state);
  stateRef.current = state;
  const cloudSyncTimerRef = useRef<number | null>(null);
  const lastSyncedPhotosRef = useRef<GalleryPhoto[]>(state.galleryPhotos ?? []);
  const cloudBootstrappedUidRef = useRef<string | null>(null);
  const copyrightTapRef = useRef<{ count: number; lastAt: number }>({
    count: 0,
    lastAt: 0,
  });

  // Sync Tailwind v4 .dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (state.darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.darkMode]);

  // Sync live SEO tags
  useEffect(() => {
    syncDocumentSeo(state);
  }, [state]);

  // Load public portfolio (Express + Cloud Firestore) & owner session status
  useEffect(() => {
    let active = true;
    async function bootstrap() {
      const [pubResult, sessResult, cloudResult] = await Promise.allSettled([
        fetch('/api/portfolio'),
        fetch('/api/owner/session'),
        fetchCloudPublicHub(),
      ]);

      let nextState = stateRef.current;

      if (pubResult.status === 'fulfilled' && pubResult.value.ok) {
        try {
          const pubData = (await pubResult.value.json()) as PublicPortfolioPayload;
          nextState = hydratePublicState(pubData);
        } catch {
          // Keep initial hydrated state
        }
      }

      if (cloudResult.status === 'fulfilled') {
        const cloudData = cloudResult.value;
        if (cloudData.hub || cloudData.galleryPhotos?.length) {
          nextState = mergePublicCloudIntoPortfolio(nextState, cloudData);
        }
      }

      if (active) {
        lastSyncedPhotosRef.current = nextState.galleryPhotos ?? [];
        setState(nextState);
      }

      if (sessResult.status === 'fulfilled' && sessResult.value.ok && active) {
        try {
          const sessData = (await sessResult.value.json()) as OwnerSessionStatus;
          setOwnerSession(sessData);
        } catch {
          // Ignore malformed response
        }
      }
    }
    void bootstrap();
    return () => {
      active = false;
    };
  }, []);

  // Listen to Firebase Google Auth state and bootstrap owner Cloud Firestore sync
  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      setCloudUser(user);

      if (!user) {
        cloudBootstrappedUidRef.current = null;
        return;
      }

      if (!isVerifiedOwnerGoogleUser(user)) {
        return;
      }

      if (cloudBootstrappedUidRef.current === user.uid) {
        return;
      }
      cloudBootstrappedUidRef.current = user.uid;

      try {
        const cloudRes = await bootstrapCloudStoreIfNeeded(stateRef.current);
        if (!active) return;
        if (cloudRes.seeded) {
          lastSyncedPhotosRef.current = stateRef.current.galleryPhotos ?? [];
          return;
        }
        setState((prev) => {
          const merged = mergeOwnerCloudIntoPortfolio(prev, cloudRes);
          lastSyncedPhotosRef.current = merged.galleryPhotos ?? [];
          return merged;
        });
      } catch {
        // Keep working with local state if cloud bootstrap transiently fails
      }
    });

    return () => {
      active = false;
      unsubscribe();
      if (cloudSyncTimerRef.current !== null) {
        window.clearTimeout(cloudSyncTimerRef.current);
        cloudSyncTimerRef.current = null;
      }
    };
  }, []);

  // Record visitor page view once per session
  useEffect(() => {
    if (viewRecordedRef.current) return;
    viewRecordedRef.current = true;

    const params = new URLSearchParams(window.location.search);
    const isQr = params.get('src') === 'qr';
    const device = detectDeviceCategory(window.innerWidth);

    void fetch('/api/analytics/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'view',
        device,
        source: isQr ? 'qr' : 'direct',
      }),
    }).catch(() => {});
  }, []);

  const isCloudOwner = isVerifiedOwnerGoogleUser(cloudUser);
  const isOwner = Boolean(ownerToken) || isCloudOwner;

  // Discreet owner-only sign-in triggers: #owner / ?owner URL, Ctrl+Shift+O / Cmd+Shift+O
  useEffect(() => {
    const checkUrlTrigger = () => {
      const url = new URL(window.location.href);
      const hasOwnerQuery = url.searchParams.has('owner');
      const hasOwnerHash = url.hash.toLowerCase() === '#owner';
      if ((hasOwnerQuery || hasOwnerHash) && !isOwner) {
        setAuthModalOpen(true);
        if (hasOwnerQuery) url.searchParams.delete('owner');
        if (hasOwnerHash) url.hash = '';
        window.history.replaceState(null, '', url.pathname + url.search + url.hash);
      }
    };

    checkUrlTrigger();
    window.addEventListener('hashchange', checkUrlTrigger);

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        if (!isOwner) {
          setAuthModalOpen(true);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('hashchange', checkUrlTrigger);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOwner]);

  function handleCopyrightTrigger() {
    if (isOwner) return;
    const now = Date.now();
    if (now - copyrightTapRef.current.lastAt > 1500) {
      copyrightTapRef.current = { count: 1, lastAt: now };
      return;
    }
    const nextCount = copyrightTapRef.current.count + 1;
    copyrightTapRef.current = { count: nextCount, lastAt: now };
    if (nextCount >= 3) {
      copyrightTapRef.current = { count: 0, lastAt: 0 };
      setAuthModalOpen(true);
    }
  }

  function scheduleCloudOwnerSync() {
    if (!isVerifiedOwnerGoogleUser(auth.currentUser)) return;
    if (cloudSyncTimerRef.current !== null) {
      window.clearTimeout(cloudSyncTimerRef.current);
    }
    cloudSyncTimerRef.current = window.setTimeout(() => {
      cloudSyncTimerRef.current = null;
      const latest = stateRef.current;
      const prevPhotos = lastSyncedPhotosRef.current;
      const nextPhotos = latest.galleryPhotos ?? [];
      void Promise.all([
        syncOwnerPublicHubToCloud(latest),
        syncOwnerAnalyticsToCloud(latest),
        syncGalleryPhotosDiffToCloud(prevPhotos, nextPhotos),
      ])
        .then(() => {
          lastSyncedPhotosRef.current = nextPhotos;
        })
        .catch(() => {});
    }, 1200);
  }

  // Fetch full private analytics + state when owner logs in via studio password
  async function handleOwnerAuthenticated(token: string) {
    setOwnerToken(token);
    setOwnerSession((prev) => ({
      ...prev,
      authenticated: true,
      claimed: true,
    }));

    try {
      const res = await fetch('/api/owner/portfolio', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const fullState = (await res.json()) as PortfolioState;
        setState((prev) =>
          isVerifiedOwnerGoogleUser(auth.currentUser)
            ? mergeOwnerCloudIntoPortfolio(fullState, {
                cloudPhotos: prev.galleryPhotos,
                cloudSubscribers: prev.analytics.subscribers,
                cloudInquiries: prev.analytics.collabInquiries,
              })
            : fullState,
        );
      }
    } catch {
      // Ignore transient network errors
    }
  }

  function handleLockOwner() {
    if (cloudSyncTimerRef.current !== null) {
      window.clearTimeout(cloudSyncTimerRef.current);
      cloudSyncTimerRef.current = null;
    }
    setOwnerToken('');
    setOwnerSession((prev) => ({ ...prev, authenticated: false }));
    if (auth.currentUser) {
      cloudBootstrappedUidRef.current = null;
      void signOut(auth).catch(() => {});
    }
    if (
      activeTab === WorkspaceTab.Analytics ||
      activeTab === WorkspaceTab.Customize
    ) {
      setActiveTab(WorkspaceTab.Portfolio);
    }
    // Strip private analytics from client memory immediately
    setState((prev) =>
      hydratePublicState({
        version: prev.version,
        theme: prev.theme,
        darkMode: prev.darkMode,
        qrColorStyle: prev.qrColorStyle,
        profile: prev.profile,
        links: prev.links.map(({ clicks: _c, ...rest }) => rest),
        socials: prev.socials.map(({ clicks: _c, ...rest }) => rest),
        customDomain: prev.customDomain,
        security: prev.security,
        seo: prev.seo,
        youtubeSync: prev.youtubeSync,
        publicSocialStats:
          prev.publicSocialStats?.length
            ? prev.publicSocialStats
            : prev.insightsConfig?.liveSocialMetrics?.platforms ?? [],
        galleryPhotos: (prev.galleryPhotos ?? []).filter((p) => p.visible !== false),
      }),
    );
  }

  function updatePortfolioAndPersist(
    updater: (prev: PortfolioState) => PortfolioState,
  ) {
    setState((prev) => {
      const next = updater(prev);
      if (ownerToken) {
        void fetch('/api/owner/portfolio', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${ownerToken}`,
          },
          body: JSON.stringify(next),
        }).catch(() => {});
      }
      return next;
    });
    scheduleCloudOwnerSync();
  }

  const activeTheme =
    PORTFOLIO_THEMES[state.theme] ?? PORTFOLIO_THEMES[ThemeId.Botanical];
  const palette = state.darkMode ? activeTheme.dark : activeTheme.light;
  const velarisPalette = getVelarisPalette(activeTheme.id, state.darkMode);

  const isGateBlocking =
    manualLockPreview || (state.security.fullSiteLocked && !sessionUnlocked);

  if (isGateBlocking) {
    return (
      <PasswordGate
        ownerName={state.profile.name}
        passcodeHash={state.security.passcodeHash}
        hint={state.security.hint}
        isDefaultDemoCode={state.security.isDefaultDemoCode}
        onUnlock={() => {
          setSessionUnlocked(true);
          setManualLockPreview(false);
        }}
        theme={activeTheme}
        darkMode={state.darkMode}
      />
    );
  }

  function handleSelectTab(tab: WorkspaceTab) {
    if (
      !isOwner &&
      (tab === WorkspaceTab.Analytics || tab === WorkspaceTab.Customize)
    ) {
      setAuthModalOpen(true);
      return;
    }
    setActiveTab(tab);
  }

  function handleOpenLink(link: PortfolioLink) {
    if (!link.isProtected || unlockedLinkIds.includes(link.id)) {
      void fetch('/api/analytics/event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'link_click', linkId: link.id }),
      }).catch(() => {});
      if (isOwner) {
        setState((prev) => recordLinkClick(prev, link.id));
      }
    }
    if (isCollabKitLink(link) && (!link.isProtected || unlockedLinkIds.includes(link.id))) {
      setCollabModalOpen(true);
      return;
    }
    setSelectedLink(link);
  }

  function handleUnlockLink(linkId: string) {
    setUnlockedLinkIds((prev) => (prev.includes(linkId) ? prev : [...prev, linkId]));
    void fetch('/api/analytics/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'link_click', linkId }),
    }).catch(() => {});
    if (isOwner) {
      setState((prev) => recordLinkClick(prev, linkId));
    }
  }

  function handleSocialClick(social: SocialAccount) {
    void fetch('/api/analytics/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'social_click', socialId: social.id }),
    }).catch(() => {});
    if (isOwner) {
      setState((prev) => recordSocialClick(prev, social.id));
    }
  }

  async function handleSubscribeEmail(
    email: string,
  ): Promise<{ ok: boolean; message: string }> {
    try {
      const [serverOutcome, cloudOutcome] = await Promise.allSettled([
        fetch('/api/subscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email }),
        }),
        submitCloudSubscriber(email),
      ]);

      let serverOk = false;
      let serverMessage = '';
      let serverError = '';

      if (serverOutcome.status === 'fulfilled') {
        const res = serverOutcome.value;
        const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
        if (res.ok) {
          serverOk = true;
          serverMessage = data.message || '';
        } else {
          serverError = data.error || 'Could not subscribe.';
        }
      }

      const cloudOk =
        cloudOutcome.status === 'fulfilled' && cloudOutcome.value === true;

      if (!serverOk && !cloudOk) {
        return { ok: false, message: serverError || 'Could not subscribe.' };
      }

      if (ownerToken) {
        const ownerRes = await fetch('/api/owner/portfolio', {
          headers: { Authorization: `Bearer ${ownerToken}` },
        }).catch(() => null);
        if (ownerRes?.ok) {
          setState((await ownerRes.json()) as PortfolioState);
        }
      } else if (isCloudOwner) {
        const normalized = email.trim().toLowerCase();
        setState((prev) => {
          const already = prev.analytics.subscribers.some(
            (s) => s.email.toLowerCase() === normalized,
          );
          if (already) return prev;
          return {
            ...prev,
            analytics: {
              ...prev.analytics,
              subscribers: [
                {
                  id: `sub_${Date.now()}`,
                  email: normalized,
                  subscribedAt: new Date().toISOString(),
                },
                ...prev.analytics.subscribers,
              ],
            },
          };
        });
      }

      return {
        ok: true,
        message: serverMessage || 'Added to the Coco the Birb flock list.',
      };
    } catch {
      return { ok: false, message: 'Network error. Please try again.' };
    }
  }

  async function handleSubmitCollabInquiry(payload: {
    brandName: string;
    contactEmail: string;
    collabType: CollabInquiryType;
    budgetRange: string;
    message: string;
  }): Promise<{ ok: boolean; message: string }> {
    try {
      const [serverOutcome, cloudOutcome] = await Promise.allSettled([
        fetch('/api/collab-inquiry', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }),
        submitCloudCollabInquiry(payload),
      ]);

      let serverOk = false;
      let serverMessage = '';
      let serverError = '';

      if (serverOutcome.status === 'fulfilled') {
        const res = serverOutcome.value;
        const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
        if (res.ok) {
          serverOk = true;
          serverMessage = data.message || '';
        } else {
          serverError = data.error || 'Could not send inquiry.';
        }
      }

      const cloudOk = cloudOutcome.status === 'fulfilled' && Boolean(cloudOutcome.value);

      if (!serverOk && !cloudOk) {
        return { ok: false, message: serverError || 'Could not send inquiry.' };
      }

      if (ownerToken) {
        const ownerRes = await fetch('/api/owner/portfolio', {
          headers: { Authorization: `Bearer ${ownerToken}` },
        }).catch(() => null);
        if (ownerRes?.ok) {
          setState((await ownerRes.json()) as PortfolioState);
        }
      } else if (isCloudOwner && cloudOutcome.status === 'fulfilled') {
        setState((prev) => ({
          ...prev,
          analytics: {
            ...prev.analytics,
            collabInquiries: [
              {
                id: cloudOutcome.value,
                ...payload,
                submittedAt: new Date().toISOString(),
                status: 'new',
              },
              ...(prev.analytics.collabInquiries ?? []),
            ],
          },
        }));
      }

      return {
        ok: true,
        message: serverMessage || 'Your collab inquiry has been sent to Coco the Birb.',
      };
    } catch {
      return { ok: false, message: 'Network error. Please try again.' };
    }
  }

  async function handleRefreshYoutube(): Promise<{ ok: boolean; message: string }> {
    try {
      const headers: Record<string, string> = {};
      if (ownerToken) {
        headers.Authorization = `Bearer ${ownerToken}`;
      }
      const res = await fetch('/api/youtube/refresh', {
        method: 'POST',
        headers,
      });
      if (!res.ok) {
        return { ok: false, message: 'Could not refresh @Coco_the_birb feed.' };
      }
      const data = (await res.json()) as {
        links: Array<Omit<PortfolioLink, 'clicks'> & { clicks?: number }>;
        youtubeSync?: YoutubeSyncConfig;
        shortsCount?: number;
        hasVideo?: boolean;
      };

      setState((prev) => ({
        ...prev,
        links: data.links.map((l) => ({ ...l, clicks: l.clicks ?? 0 })),
        youtubeSync: data.youtubeSync ?? prev.youtubeSync,
      }));
      scheduleCloudOwnerSync();

      const shortsNum = data.shortsCount ?? 4;
      const vidPart = data.hasVideo ? ' & 1 weekly video' : '';
      return {
        ok: true,
        message:
          shortsNum === 0
            ? `Kept your existing Shorts${vidPart ? ' & refreshed 1 weekly video' : ''} from @Coco_the_birb.`
            : `Synced ${shortsNum} recent Shorts${vidPart} from @Coco_the_birb.`,
      };
    } catch {
      return { ok: false, message: 'Could not reach YouTube feed right now.' };
    }
  }

  async function handleReactGalleryPhoto(
    photoId: string,
    action: 'like' | 'unlike',
  ): Promise<void> {
    setState((prev) => ({
      ...prev,
      galleryPhotos: (prev.galleryPhotos ?? []).map((p) =>
        p.id === photoId
          ? { ...p, likes: Math.max(0, p.likes + (action === 'unlike' ? -1 : 1)) }
          : p,
      ),
    }));
    try {
      const [serverRes, cloudRes] = await Promise.allSettled([
        fetch(`/api/gallery/${encodeURIComponent(photoId)}/like`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action }),
        }),
        reactCloudGalleryPhoto(photoId, action),
      ]);

      let nextLikes: number | null = null;
      if (cloudRes.status === 'fulfilled' && typeof cloudRes.value === 'number') {
        nextLikes = cloudRes.value;
      } else if (serverRes.status === 'fulfilled' && serverRes.value.ok) {
        const data = (await serverRes.value.json()) as { id?: string; likes?: number };
        if (typeof data.likes === 'number') {
          nextLikes = data.likes;
        }
      }

      if (typeof nextLikes === 'number') {
        setState((prev) => ({
          ...prev,
          galleryPhotos: (prev.galleryPhotos ?? []).map((p) =>
            p.id === photoId ? { ...p, likes: nextLikes! } : p,
          ),
        }));
      }
    } catch {
      // Keep optimistic update on transient network error
    }
  }

  const liveSelectedLink = selectedLink
    ? state.links.find((l) => l.id === selectedLink.id) ?? selectedLink
    : null;

  return (
    <div
      data-theme={activeTheme.id}
      data-mode={state.darkMode ? 'dark' : 'light'}
      className={`relative min-h-screen transition-colors duration-200 ${palette.canvas} ${palette.textPrimary}`}
    >
      <Velaris
        bg={velarisPalette.bg}
        colors={velarisPalette.colors}
        speed={velarisPalette.speed}
        grain={velarisPalette.grain}
        height="100vh"
        className={`!fixed inset-0 z-0 pointer-events-none transition-opacity duration-300 ${velarisPalette.opacityClass}`}
      />
      <div className="relative z-10 flex min-h-screen flex-col">
      <main className="flex-1">
        <AnimatePresence mode="wait">
          <motion.div
            key={`${activeTab}-${state.theme}-${isOwner ? 'owner' : 'visitor'}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          >
            {activeTab === WorkspaceTab.Portfolio && (
              <PortfolioView
                state={state}
                theme={activeTheme}
                isOwner={isOwner}
                unlockedLinkIds={unlockedLinkIds}
                onSelectTheme={(themeId) =>
                  updatePortfolioAndPersist((prev) => ({ ...prev, theme: themeId }))
                }
                onToggleDarkMode={() =>
                  updatePortfolioAndPersist((prev) => ({
                    ...prev,
                    darkMode: !prev.darkMode,
                  }))
                }
                onOpenLink={handleOpenLink}
                onSocialClick={handleSocialClick}
                onSubscribeEmail={handleSubscribeEmail}
                onRefreshYoutube={handleRefreshYoutube}
                onOpenCollabKit={() => setCollabModalOpen(true)}
                onReactGalleryPhoto={handleReactGalleryPhoto}
                onOpenManageGallery={() => {
                  setCustomizeInitialSection('gallery');
                  setActiveTab(WorkspaceTab.Customize);
                }}
              />
            )}

            {activeTab === WorkspaceTab.Analytics && isOwner && (
              <AnalyticsView
                state={state}
                theme={activeTheme}
                ownerToken={ownerToken}
                onUpdateState={updatePortfolioAndPersist}
                onNavigateTab={handleSelectTab}
                onSimulateQrVisit={async () => {
                  const device = detectDeviceCategory(window.innerWidth);
                  await fetch('/api/analytics/event', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ type: 'view', device, source: 'qr' }),
                  });
                  setState((prev) => recordPageView(prev, device, 'qr'));
                }}
                onResetAnalytics={async () => {
                  const res = await fetch('/api/analytics/reset', {
                    method: 'POST',
                    headers: { Authorization: `Bearer ${ownerToken}` },
                  });
                  if (res.ok) {
                    setState((await res.json()) as PortfolioState);
                  }
                }}
                onRecordDemoVisit={async (device: DeviceViewport) => {
                  await fetch('/api/analytics/event', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ type: 'view', device, source: 'direct' }),
                  });
                  setState((prev) => recordPageView(prev, device, 'direct'));
                }}
              />
            )}

            {activeTab === WorkspaceTab.Customize && isOwner && (
              <CustomizeView
                state={state}
                theme={activeTheme}
                ownerToken={ownerToken}
                envPasscodeManaged={ownerSession.envConfigured}
                unlockedLinkIds={unlockedLinkIds}
                initialSection={customizeInitialSection}
                onUpdateState={updatePortfolioAndPersist}
                onLockNow={() => setManualLockPreview(true)}
                onSimulateQrScan={async () => {
                  const device = detectDeviceCategory(window.innerWidth);
                  await fetch('/api/analytics/event', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ type: 'view', device, source: 'qr' }),
                  });
                  setState((prev) => recordPageView(prev, device, 'qr'));
                }}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      {isOwner && (
        <TopBar
          activeTab={activeTab}
          isOwner={isOwner}
          isCloudSynced={isCloudOwner}
          onSelectTab={handleSelectTab}
          onOpenAuthModal={() => setAuthModalOpen(true)}
          onLockOwner={handleLockOwner}
          theme={activeTheme}
          darkMode={state.darkMode}
        />
      )}

      <footer className={`border-t py-6 ${palette.border}`}>
        <div className="flex w-full flex-col gap-3 px-5 text-xs sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p
              onClick={handleCopyrightTrigger}
              className={`select-none ${palette.textSecondary}`}
            >
              © 2026 {state.profile.name} ({state.profile.handle})
            </p>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setCollabModalOpen(true)}
                className={`hover:underline ${palette.textSecondary}`}
              >
                Collab Kit
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab(WorkspaceTab.Portfolio);
                  window.setTimeout(() => {
                    document
                      .getElementById('bio-hub-qr')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }, 120);
                }}
                className={`hover:underline ${palette.textSecondary}`}
              >
                QR Code
              </button>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => setActiveTab(WorkspaceTab.Customize)}
                  className={`hover:underline ${palette.textSecondary}`}
                >
                  Link Dropper
                </button>
              )}
            </div>
          </div>
        </div>
      </footer>

      <LinkActionModal
        link={liveSelectedLink}
        isOwner={isOwner}
        passcodeHash={state.security.passcodeHash}
        hint={state.security.hint}
        isDefaultDemoCode={state.security.isDefaultDemoCode}
        alreadyUnlocked={
          liveSelectedLink ? unlockedLinkIds.includes(liveSelectedLink.id) : false
        }
        onClose={() => setSelectedLink(null)}
        onUnlockLink={handleUnlockLink}
        theme={activeTheme}
        darkMode={state.darkMode}
      />

      <CollabKitModal
        open={collabModalOpen}
        profile={state.profile}
        socialMetrics={
          state.insightsConfig?.liveSocialMetrics?.platforms?.length
            ? state.insightsConfig.liveSocialMetrics.platforms
            : state.publicSocialStats
        }
        theme={activeTheme}
        darkMode={state.darkMode}
        onClose={() => setCollabModalOpen(false)}
        onSubmitInquiry={handleSubmitCollabInquiry}
      />

      <OwnerAuthModal
        open={authModalOpen}
        sessionStatus={ownerSession}
        cloudUser={cloudUser}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleOwnerAuthenticated}
        onGoogleAuthenticated={(user) => setCloudUser(user)}
        onGoogleSignedOut={() => {
          cloudBootstrappedUidRef.current = null;
          setCloudUser(null);
        }}
        theme={activeTheme}
        darkMode={state.darkMode}
      />
      </div>
    </div>
  );
}
