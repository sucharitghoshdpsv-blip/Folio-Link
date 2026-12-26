import { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import HalftoneWordmarkFooter from '@/components/ui/halftone-wordmark-footer';
import Velaris from '@/components/ui/velaris';
import { auth } from './lib/firebase';
import { AnalyticsView } from './components/AnalyticsView';
import { ChristmasAtmosphere } from './components/ChristmasAtmosphere';
import { CollabKitModal } from './components/CollabKitModal';
import { CustomizeView, type StudioSection } from './components/CustomizeView';
import { LinkActionModal } from './components/LinkActionModal';
import { OwnerAuthModal } from './components/OwnerAuthModal';
import { PasswordGate } from './components/PasswordGate';
import { PortfolioView } from './components/PortfolioView';
import { TopBar, type CloudSyncUiState } from './components/TopBar';
import { SEED_PORTFOLIO_STATE } from './data/seedPortfolio';
import { getVelarisPalette, PORTFOLIO_THEMES } from './data/themes';
import {
  type CollabInquiryType,
  DeviceViewport,
  type GalleryPhoto,
  type LiveSocialPlatformMetric,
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
  mergeFresherSocialPlatforms,
  mergeOwnerCloudIntoPortfolio,
  mergePublicCloudIntoPortfolio,
  type StudioAuthHashPair,
} from './utils/cloudMerge';
import {
  bootstrapCloudStoreIfNeeded,
  fetchCloudPublicHub,
  isVerifiedOwnerGoogleUser,
  reactCloudGalleryPhoto,
  setCachedStudioAuth,
  submitCloudCollabInquiry,
  submitCloudSubscriber,
  subscribeCloudGalleryPhotos,
  subscribeCloudPublicHub,
  syncGalleryPhotosDiffToCloud,
  syncOwnerAnalyticsToCloud,
  syncOwnerPublicHubToCloud,
  syncStudioAuthToCloud,
} from './utils/cloudSync';
import { isCollabKitLink } from './utils/collabKit';
import {
  mergeMissingSeedGalleryPhotos,
  SEED_GALLERY_PHOTOS,
} from './utils/galleryAndDigest';
import {
  buildHalftoneFooterColumns,
  getHalftoneFooterPalette,
} from './utils/halftoneFooter';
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

function extractReadableSyncError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'Cloud sync error');
  try {
    const parsed = JSON.parse(raw) as { error?: string };
    if (typeof parsed.error === 'string' && parsed.error) return parsed.error;
  } catch {
    // Plain error message
  }
  return raw;
}

function haveSocialMetricValuesChanged(
  prevList: LiveSocialPlatformMetric[] = [],
  nextList: LiveSocialPlatformMetric[] = [],
): boolean {
  if (prevList.length !== nextList.length) return true;
  const prevMap = new Map(prevList.map((p) => [p.id || p.platform, p]));
  for (const nextItem of nextList) {
    const key = nextItem.id || nextItem.platform;
    const prevItem = prevMap.get(key);
    if (!prevItem) return true;
    if (
      prevItem.followers !== nextItem.followers ||
      prevItem.status !== nextItem.status ||
      prevItem.followersText !== nextItem.followersText ||
      prevItem.secondaryStatLabel !== nextItem.secondaryStatLabel
    ) {
      return true;
    }
  }
  return false;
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

  const [cloudSyncState, setCloudSyncState] = useState<CloudSyncUiState>('idle');
  const [cloudSyncError, setCloudSyncError] = useState<string>('');

  const viewRecordedRef = useRef(false);
  const stateRef = useRef(state);
  stateRef.current = state;
  const cloudSyncTimerRef = useRef<number | null>(null);
  const lastSyncedPhotosRef = useRef<GalleryPhoto[]>(state.galleryPhotos ?? []);
  const latestCloudHubRef = useRef<Partial<PublicPortfolioPayload> | undefined>(undefined);
  const latestCloudPhotosRef = useRef<GalleryPhoto[] | undefined>(undefined);
  const cloudBootstrappedUidRef = useRef<string | null>(null);
  const lastLiveSocialRefreshAtRef = useRef<number>(0);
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

      const cloudHub =
        latestCloudHubRef.current ??
        (cloudResult.status === 'fulfilled' ? cloudResult.value.hub : undefined);
      const rawCloudPhotos =
        latestCloudPhotosRef.current ??
        (cloudResult.status === 'fulfilled' ? cloudResult.value.galleryPhotos : undefined);
      const cloudPhotos = Array.isArray(rawCloudPhotos)
        ? mergeMissingSeedGalleryPhotos(rawCloudPhotos, SEED_GALLERY_PHOTOS)
        : undefined;

      if (cloudHub || cloudPhotos) {
        nextState = mergePublicCloudIntoPortfolio(nextState, {
          hub: cloudHub,
          galleryPhotos: cloudPhotos,
        });
      }

      if (active) {
        lastSyncedPhotosRef.current = nextState.galleryPhotos ?? [];
        stateRef.current = nextState;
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

  // Poll live social follower counts every 60s while active and on tab focus return
  useEffect(() => {
    let active = true;
    let inFlight = false;

    async function refreshLiveSocialStats(force = false) {
      if (!active || inFlight) return;
      inFlight = true;
      try {
        const headers: Record<string, string> = {};
        if (ownerToken) {
          headers.Authorization = `Bearer ${ownerToken}`;
        }
        const res = await fetch(
          `/api/social-stats/live${force ? '?force=1' : ''}`,
          { headers },
        );
        if (!res.ok || !active) return;
        const data = (await res.json()) as {
          ok?: boolean;
          lastFetchedAt?: string | null;
          platforms?: LiveSocialPlatformMetric[];
        };
        lastLiveSocialRefreshAtRef.current = Date.now();
        if (!Array.isArray(data.platforms) || data.platforms.length === 0) return;

        const prevState = stateRef.current;
        const nextPublicStats = mergeFresherSocialPlatforms(
          prevState.publicSocialStats,
          data.platforms,
        );
        const valueChanged = haveSocialMetricValuesChanged(
          prevState.publicSocialStats,
          nextPublicStats,
        );

        const nextInsightsConfig = prevState.insightsConfig
          ? {
              ...prevState.insightsConfig,
              liveSocialMetrics: {
                lastFetchedAt:
                  data.lastFetchedAt ??
                  prevState.insightsConfig.liveSocialMetrics?.lastFetchedAt ??
                  null,
                posts: prevState.insightsConfig.liveSocialMetrics?.posts ?? [],
                platforms: mergeFresherSocialPlatforms(
                  prevState.insightsConfig.liveSocialMetrics?.platforms,
                  nextPublicStats,
                ),
              },
            }
          : prevState.insightsConfig;

        const nextState: PortfolioState = {
          ...prevState,
          publicSocialStats: nextPublicStats,
          ...(nextInsightsConfig ? { insightsConfig: nextInsightsConfig } : {}),
        };

        stateRef.current = nextState;
        setState(nextState);

        if (
          valueChanged &&
          isVerifiedOwnerGoogleUser(auth.currentUser) &&
          cloudSyncTimerRef.current === null
        ) {
          void syncOwnerPublicHubToCloud(nextState).catch(() => {});
        }
      } catch {
        // Keep last known follower counts on transient network failure
      } finally {
        inFlight = false;
      }
    }

    const initialTimer = window.setTimeout(() => {
      void refreshLiveSocialStats(false);
    }, 1500);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshLiveSocialStats(false);
      }
    }, 60_000);

    const onVisibilityChange = () => {
      if (
        document.visibilityState === 'visible' &&
        Date.now() - lastLiveSocialRefreshAtRef.current >= 60_000
      ) {
        void refreshLiveSocialStats(false);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      active = false;
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [ownerToken]);

  // Real-time Cloud Firestore listeners so owner edits sync live across all servers and visitors
  const isCloudOwnerLive = isVerifiedOwnerGoogleUser(cloudUser);
  useEffect(() => {
    const unsubHub = subscribeCloudPublicHub(
      (hub) => {
        latestCloudHubRef.current = hub;
        // Do not overwrite an unsaved local typing draft waiting in the debounce timer
        if (isVerifiedOwnerGoogleUser(auth.currentUser) && cloudSyncTimerRef.current !== null) {
          return;
        }
        setState((prev) => {
          const next = mergePublicCloudIntoPortfolio(prev, { hub });
          stateRef.current = next;
          return next;
        });
      },
      (err) => {
        if (isVerifiedOwnerGoogleUser(auth.currentUser)) {
          setCloudSyncState('error');
          setCloudSyncError(extractReadableSyncError(err));
        }
      },
    );

    const unsubGallery = subscribeCloudGalleryPhotos(
      isCloudOwnerLive,
      (photos) => {
        const mergedPhotos = mergeMissingSeedGalleryPhotos(photos, SEED_GALLERY_PHOTOS);
        latestCloudPhotosRef.current = mergedPhotos;
        if (isVerifiedOwnerGoogleUser(auth.currentUser) && cloudSyncTimerRef.current !== null) {
          return;
        }
        lastSyncedPhotosRef.current = mergedPhotos;
        setState((prev) => {
          const next = mergePublicCloudIntoPortfolio(prev, { galleryPhotos: mergedPhotos });
          stateRef.current = next;
          return next;
        });
      },
      (err) => {
        if (isVerifiedOwnerGoogleUser(auth.currentUser)) {
          setCloudSyncState('error');
          setCloudSyncError(extractReadableSyncError(err));
        }
      },
    );

    return () => {
      unsubHub();
      unsubGallery();
    };
  }, [isCloudOwnerLive]);

  // Listen to Firebase Google Auth state, bootstrap cloud data, and bridge verified Google owner to server session
  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      setCloudUser(user);

      if (!user) {
        cloudBootstrappedUidRef.current = null;
        setCachedStudioAuth(null);
        setCloudSyncState('idle');
        setCloudSyncError('');
        return;
      }

      if (!isVerifiedOwnerGoogleUser(user)) {
        return;
      }

      if (cloudBootstrappedUidRef.current === user.uid) {
        return;
      }
      cloudBootstrappedUidRef.current = user.uid;
      setCloudSyncState('syncing');
      setCloudSyncError('');

      try {
        const [cloudRes, idToken] = await Promise.all([
          bootstrapCloudStoreIfNeeded(stateRef.current),
          user.getIdToken(),
        ]);
        if (!active) return;

        let nextOwnerToken = '';
        let serverStudioAuth: StudioAuthHashPair | undefined;
        try {
          const sessRes = await fetch('/api/owner/google-session', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              idToken,
              studioAuth: cloudRes.cloudPrivateAnalytics?.studioAuth,
            }),
          });
          if (sessRes.ok) {
            const sessData = (await sessRes.json()) as {
              token?: string;
              claimed?: boolean;
              envConfigured?: boolean;
              studioAuth?: StudioAuthHashPair;
            };
            if (sessData.token) {
              nextOwnerToken = sessData.token;
              setOwnerToken(sessData.token);
              setOwnerSession({
                authenticated: true,
                claimed: Boolean(sessData.claimed),
                envConfigured: Boolean(sessData.envConfigured),
              });
            }
            serverStudioAuth = sessData.studioAuth;
          }
        } catch {
          // Local Express bridge unavailable; Firestore cloud editing continues working
        }

        if (!active) return;

        if (cloudRes.seeded) {
          lastSyncedPhotosRef.current = stateRef.current.galleryPhotos ?? [];
          if (serverStudioAuth) {
            await syncStudioAuthToCloud(stateRef.current, serverStudioAuth);
          }
          if (active) setCloudSyncState('synced');
          return;
        }

        const rawOwnerPhotos = Array.isArray(cloudRes.cloudPhotos) ? cloudRes.cloudPhotos : [];
        const mergedOwnerPhotos = Array.isArray(cloudRes.cloudPhotos)
          ? mergeMissingSeedGalleryPhotos(rawOwnerPhotos, SEED_GALLERY_PHOTOS)
          : undefined;
        const merged = mergeOwnerCloudIntoPortfolio(stateRef.current, {
          ...cloudRes,
          ...(mergedOwnerPhotos ? { cloudPhotos: mergedOwnerPhotos } : {}),
        });
        lastSyncedPhotosRef.current = merged.galleryPhotos ?? [];
        stateRef.current = merged;
        setState(merged);

        if (mergedOwnerPhotos && mergedOwnerPhotos.length > rawOwnerPhotos.length) {
          void syncGalleryPhotosDiffToCloud(rawOwnerPhotos, mergedOwnerPhotos).catch(() => {});
        }

        if (serverStudioAuth && !cloudRes.cloudPrivateAnalytics?.studioAuth) {
          await syncStudioAuthToCloud(merged, serverStudioAuth);
        }

        if (nextOwnerToken) {
          void fetch('/api/owner/portfolio', {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${nextOwnerToken}`,
            },
            body: JSON.stringify(merged),
          }).catch(() => {});
        }

        if (active) setCloudSyncState('synced');
      } catch (err) {
        if (!active) return;
        setCloudSyncState('error');
        setCloudSyncError(extractReadableSyncError(err));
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

  async function flushCloudOwnerSync(): Promise<void> {
    if (cloudSyncTimerRef.current !== null) {
      window.clearTimeout(cloudSyncTimerRef.current);
      cloudSyncTimerRef.current = null;
    }
    if (!isVerifiedOwnerGoogleUser(auth.currentUser)) return;
    const latest = stateRef.current;
    const prevPhotos = lastSyncedPhotosRef.current;
    const nextPhotos = latest.galleryPhotos ?? [];
    setCloudSyncState('syncing');
    setCloudSyncError('');
    try {
      await Promise.all([
        syncOwnerPublicHubToCloud(latest),
        syncOwnerAnalyticsToCloud(latest),
        syncGalleryPhotosDiffToCloud(prevPhotos, nextPhotos),
      ]);
      lastSyncedPhotosRef.current = nextPhotos;
      setCloudSyncState('synced');
    } catch (err) {
      setCloudSyncState('error');
      setCloudSyncError(extractReadableSyncError(err));
    }
  }

  function scheduleCloudOwnerSync() {
    if (!isVerifiedOwnerGoogleUser(auth.currentUser)) return;
    if (cloudSyncTimerRef.current !== null) {
      window.clearTimeout(cloudSyncTimerRef.current);
    }
    setCloudSyncState('syncing');
    setCloudSyncError('');
    cloudSyncTimerRef.current = window.setTimeout(() => {
      void flushCloudOwnerSync();
    }, 1000);
  }

  // Flush pending cloud edits cleanly if the user closes or switches away from the tab
  useEffect(() => {
    const flushPending = () => {
      if (cloudSyncTimerRef.current !== null && isVerifiedOwnerGoogleUser(auth.currentUser)) {
        void flushCloudOwnerSync();
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flushPending();
      }
    };
    window.addEventListener('pagehide', flushPending);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flushPending);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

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
        const nextState = isVerifiedOwnerGoogleUser(auth.currentUser)
          ? mergeOwnerCloudIntoPortfolio(fullState, {
              cloudHub: latestCloudHubRef.current,
              cloudPhotos: latestCloudPhotosRef.current ?? stateRef.current.galleryPhotos,
              cloudSubscribers: stateRef.current.analytics.subscribers,
              cloudInquiries: stateRef.current.analytics.collabInquiries,
            })
          : latestCloudHubRef.current || latestCloudPhotosRef.current
            ? mergePublicCloudIntoPortfolio(fullState, {
                hub: latestCloudHubRef.current,
                galleryPhotos: latestCloudPhotosRef.current,
              })
            : fullState;
        stateRef.current = nextState;
        setState(nextState);
      }
    } catch {
      // Ignore transient network errors
    }
  }

  async function handleLockOwner() {
    await flushCloudOwnerSync();
    await fetch('/api/owner/logout', { method: 'POST' }).catch(() => {});
    setOwnerToken('');
    setOwnerSession((prev) => ({ ...prev, authenticated: false }));
    setCachedStudioAuth(null);
    if (auth.currentUser) {
      cloudBootstrappedUidRef.current = null;
      await signOut(auth).catch(() => {});
    }
    if (
      activeTab === WorkspaceTab.Analytics ||
      activeTab === WorkspaceTab.Customize
    ) {
      setActiveTab(WorkspaceTab.Portfolio);
    }
    // Strip private analytics from client memory immediately while keeping synced public data intact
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
    const next = updater(stateRef.current);
    stateRef.current = next;
    setState(next);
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

      const nextState: PortfolioState = {
        ...stateRef.current,
        links: data.links.map((l) => ({ ...l, clicks: l.clicks ?? 0 })),
        youtubeSync: data.youtubeSync ?? stateRef.current.youtubeSync,
      };
      stateRef.current = nextState;
      setState(nextState);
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
    const previousLikes =
      stateRef.current.galleryPhotos?.find((p) => p.id === photoId)?.likes ?? 0;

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

      const serverOk = serverRes.status === 'fulfilled' && serverRes.value.ok;
      const cloudOk = cloudRes.status === 'fulfilled' && typeof cloudRes.value === 'number';

      let nextLikes: number | null = null;
      if (cloudOk) {
        nextLikes = cloudRes.value as number;
      } else if (serverOk) {
        const data = (await serverRes.value.json()) as { id?: string; likes?: number };
        if (typeof data.likes === 'number') {
          nextLikes = data.likes;
        }
      }

      if (!serverOk && !cloudOk) {
        // Roll back optimistic reaction when both persistence paths reject
        setState((prev) => ({
          ...prev,
          galleryPhotos: (prev.galleryPhotos ?? []).map((p) =>
            p.id === photoId ? { ...p, likes: previousLikes } : p,
          ),
        }));
        return;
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
      setState((prev) => ({
        ...prev,
        galleryPhotos: (prev.galleryPhotos ?? []).map((p) =>
          p.id === photoId ? { ...p, likes: previousLikes } : p,
        ),
      }));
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
      {activeTheme.id === ThemeId.Christmas && (
        <ChristmasAtmosphere darkMode={state.darkMode} />
      )}
      <div className="relative z-10 flex min-h-screen flex-col">
      <main className="flex-1">
        <AnimatePresence mode="wait">
          <motion.div
            key={`${activeTab}-${isOwner ? 'owner' : 'visitor'}`}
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
                    const nextState = (await res.json()) as PortfolioState;
                    stateRef.current = nextState;
                    setState(nextState);
                    scheduleCloudOwnerSync();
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
                onStudioAuthSynced={(studioAuth) => {
                  if (!isVerifiedOwnerGoogleUser(auth.currentUser)) return;
                  setCloudSyncState('syncing');
                  setCloudSyncError('');
                  void syncStudioAuthToCloud(stateRef.current, studioAuth)
                    .then(() => setCloudSyncState('synced'))
                    .catch((err) => {
                      setCloudSyncState('error');
                      setCloudSyncError(extractReadableSyncError(err));
                    });
                }}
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
          cloudSyncState={cloudSyncState}
          cloudSyncError={cloudSyncError}
          onRetryCloudSync={() => {
            void flushCloudOwnerSync();
          }}
          onSelectTab={handleSelectTab}
          onOpenAuthModal={() => setAuthModalOpen(true)}
          onLockOwner={() => {
            void handleLockOwner();
          }}
          theme={activeTheme}
          darkMode={state.darkMode}
        />
      )}

      <HalftoneWordmarkFooter
        wordmark={state.profile.name || 'Coco the Birb'}
        label={state.profile.name}
        meta={`© 2026 · ${state.profile.handle}`}
        palette={getHalftoneFooterPalette(activeTheme.id, state.darkMode)}
        fontFamily='"Outfit", "Plus Jakarta Sans", system-ui, sans-serif'
        fontWeight={700}
        monoFamily='"JetBrains Mono", ui-monospace, monospace'
        dotGap={6}
        crop={0.18}
        height="clamp(430px, 40vw, 540px)"
        onBrandClick={handleCopyrightTrigger}
        columns={buildHalftoneFooterColumns({
          socials: state.socials,
          contactEmail: state.profile.contactEmail,
          isOwner,
          onNavigateSection: (sectionId) => {
            setActiveTab(WorkspaceTab.Portfolio);
            window.setTimeout(() => {
              document
                .getElementById(sectionId)
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 120);
          },
          onOpenCollabKit: () => setCollabModalOpen(true),
          onOpenLinkDropper: isOwner
            ? () => setActiveTab(WorkspaceTab.Customize)
            : undefined,
        })}
      />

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
        socialMetrics={mergeFresherSocialPlatforms(
          state.publicSocialStats,
          state.insightsConfig?.liveSocialMetrics?.platforms,
        )}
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
