import type {
  CollabInquiryEntry,
  DailyMetricPoint,
  DeviceViewport,
  GalleryPhoto,
  PortfolioState,
  PublicPortfolioPayload,
  SubscriberEntry,
} from '../types/portfolio';

export interface CloudPrivateAnalyticsData {
  totalViews?: number;
  qrScans?: number;
  deviceBreakdown?: Record<DeviceViewport, number>;
  linkClicks?: Record<string, number>;
  socialClicks?: Record<string, number>;
  dailyHistory?: DailyMetricPoint[];
  connectedSocialIds?: string[];
  completedChecklistIds?: string[];
}

export interface CloudPublicPayload {
  hub?: Partial<PublicPortfolioPayload>;
  galleryPhotos?: GalleryPhoto[];
}

export interface CloudOwnerBootstrapPayload {
  cloudHub?: Partial<PublicPortfolioPayload>;
  cloudPhotos?: GalleryPhoto[];
  cloudSubscribers?: SubscriberEntry[];
  cloudInquiries?: CollabInquiryEntry[];
  cloudPrivateAnalytics?: CloudPrivateAnalyticsData;
}

/**
 * Merges public Cloud Firestore hub data and visible gallery photos into local state,
 * preserving local-only security passcodes and existing click counters.
 */
export function mergePublicCloudIntoPortfolio(
  localState: PortfolioState,
  cloud: CloudPublicPayload,
): PortfolioState {
  const hub = cloud.hub;
  const existingLinkClicks = new Map(
    localState.links.map((l) => [l.id, l.clicks ?? 0]),
  );
  const existingSocialClicks = new Map(
    localState.socials.map((s) => [s.id, s.clicks ?? 0]),
  );

  const nextLinks = hub?.links?.length
    ? hub.links.map((l) => ({
        ...l,
        clicks: existingLinkClicks.get(l.id) ?? 0,
      }))
    : localState.links;

  const nextSocials = hub?.socials?.length
    ? hub.socials.map((s) => ({
        ...s,
        clicks: existingSocialClicks.get(s.id) ?? 0,
      }))
    : localState.socials;

  const nextGalleryPhotos = cloud.galleryPhotos?.length
    ? cloud.galleryPhotos
    : localState.galleryPhotos;

  return {
    ...localState,
    ...(hub
      ? {
          version: hub.version ?? localState.version,
          theme: hub.theme ?? localState.theme,
          darkMode:
            typeof hub.darkMode === 'boolean' ? hub.darkMode : localState.darkMode,
          qrColorStyle:
            hub.qrColorStyle === 'classic' || hub.qrColorStyle === 'theme'
              ? hub.qrColorStyle
              : localState.qrColorStyle,
          profile: hub.profile ?? localState.profile,
          customDomain: hub.customDomain ?? localState.customDomain,
          seo: hub.seo ?? localState.seo,
          youtubeSync: hub.youtubeSync ?? localState.youtubeSync,
          publicSocialStats: hub.publicSocialStats?.length
            ? hub.publicSocialStats
            : localState.publicSocialStats,
        }
      : {}),
    links: nextLinks,
    socials: nextSocials,
    galleryPhotos: nextGalleryPhotos,
  };
}

function mergeSubscribersUnique(
  cloudSubs: SubscriberEntry[] = [],
  localSubs: SubscriberEntry[] = [],
): SubscriberEntry[] {
  const byEmail = new Map<string, SubscriberEntry>();
  for (const sub of [...cloudSubs, ...localSubs]) {
    const key = sub.email.trim().toLowerCase();
    if (!key) continue;
    if (!byEmail.has(key)) {
      byEmail.set(key, sub);
    }
  }
  return Array.from(byEmail.values()).sort((a, b) =>
    b.subscribedAt.localeCompare(a.subscribedAt),
  );
}

function mergeCollabInquiriesUnique(
  cloudInquiries: CollabInquiryEntry[] = [],
  localInquiries: CollabInquiryEntry[] = [],
): CollabInquiryEntry[] {
  const byId = new Map<string, CollabInquiryEntry>();
  for (const inq of cloudInquiries) {
    byId.set(inq.id, inq);
  }
  for (const inq of localInquiries) {
    if (!byId.has(inq.id)) {
      byId.set(inq.id, inq);
    }
  }
  return Array.from(byId.values()).sort((a, b) =>
    b.submittedAt.localeCompare(a.submittedAt),
  );
}

/**
 * Merges full owner Cloud Firestore collections (public hub, all photos,
 * subscribers, collab inquiries, and private analytics) into owner state.
 */
export function mergeOwnerCloudIntoPortfolio(
  localState: PortfolioState,
  cloud: CloudOwnerBootstrapPayload,
): PortfolioState {
  const withPublic = mergePublicCloudIntoPortfolio(localState, {
    hub: cloud.cloudHub,
    galleryPhotos: cloud.cloudPhotos,
  });

  const priv = cloud.cloudPrivateAnalytics;
  const linksWithClicks = withPublic.links.map((l) => {
    const cloudClick = priv?.linkClicks?.[l.id];
    const nextClicks =
      typeof cloudClick === 'number'
        ? Math.max(l.clicks ?? 0, cloudClick)
        : (l.clicks ?? 0);
    return { ...l, clicks: nextClicks };
  });

  const socialsWithClicks = withPublic.socials.map((s) => {
    const cloudClick = priv?.socialClicks?.[s.id];
    const nextClicks =
      typeof cloudClick === 'number'
        ? Math.max(s.clicks ?? 0, cloudClick)
        : (s.clicks ?? 0);
    return { ...s, clicks: nextClicks };
  });

  const mergedSubscribers = mergeSubscribersUnique(
    cloud.cloudSubscribers ?? [],
    localState.analytics.subscribers ?? [],
  );

  const mergedInquiries = mergeCollabInquiriesUnique(
    cloud.cloudInquiries ?? [],
    localState.analytics.collabInquiries ?? [],
  );

  const nextDeviceBreakdown = priv?.deviceBreakdown
    ? {
        ...localState.analytics.deviceBreakdown,
        ...Object.fromEntries(
          Object.entries(priv.deviceBreakdown).map(([k, v]) => [
            k,
            Math.max(
              Number((localState.analytics.deviceBreakdown as Record<string, number>)[k] || 0),
              Number(v || 0),
            ),
          ]),
        ),
      }
    : localState.analytics.deviceBreakdown;

  const nextInsightsConfig = localState.insightsConfig
    ? {
        ...localState.insightsConfig,
        connectedSocialIds: Array.from(
          new Set([
            ...(priv?.connectedSocialIds ?? []),
            ...(localState.insightsConfig.connectedSocialIds ?? []),
          ]),
        ),
        completedChecklistIds: Array.from(
          new Set([
            ...(priv?.completedChecklistIds ?? []),
            ...(localState.insightsConfig.completedChecklistIds ?? []),
          ]),
        ),
      }
    : undefined;

  return {
    ...withPublic,
    links: linksWithClicks,
    socials: socialsWithClicks,
    ...(nextInsightsConfig ? { insightsConfig: nextInsightsConfig } : {}),
    analytics: {
      ...localState.analytics,
      totalViews: Math.max(
        localState.analytics.totalViews ?? 0,
        priv?.totalViews ?? 0,
      ),
      qrScans: Math.max(
        localState.analytics.qrScans ?? 0,
        priv?.qrScans ?? 0,
      ),
      deviceBreakdown: nextDeviceBreakdown as Record<DeviceViewport, number>,
      dailyHistory:
        (priv?.dailyHistory?.length ?? 0) >=
        (localState.analytics.dailyHistory?.length ?? 0)
          ? (priv?.dailyHistory ?? localState.analytics.dailyHistory)
          : localState.analytics.dailyHistory,
      subscribers: mergedSubscribers,
      collabInquiries: mergedInquiries,
    },
  };
}
