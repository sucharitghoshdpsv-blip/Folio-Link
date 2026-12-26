import type {
  DailyMetricPoint,
  InsightsTimeframe,
  PortfolioState,
  SocialPlatform,
} from '../types/portfolio.ts';
import { mergeFresherSocialPlatforms } from './cloudMerge.ts';

export type SampleCardKey =
  | 'activity'
  | 'growth'
  | 'posts'
  | 'traffic'
  | 'links'
  | 'visitors'
  | 'contacts';

export type SampleDataFlags = Record<SampleCardKey, boolean>;

export const DEFAULT_SAMPLE_FLAGS: SampleDataFlags = {
  activity: false,
  growth: false,
  posts: false,
  traffic: false,
  links: false,
  visitors: false,
  contacts: false,
};

export const ALL_SAMPLE_ON_FLAGS: SampleDataFlags = {
  activity: true,
  growth: true,
  posts: true,
  traffic: true,
  links: true,
  visitors: true,
  contacts: true,
};

export interface SetupChecklistStep {
  id: string;
  label: string;
  description: string;
}

export const SETUP_CHECKLIST_STEPS: SetupChecklistStep[] = [
  {
    id: 'setup-bio-hub',
    label: 'Customize your Coco bio hub & PFP',
    description: 'Set display name, avatar, and featured creator links',
  },
  {
    id: 'setup-connect-socials',
    label: 'Sync live YouTube, Threads & Facebook data',
    description: 'Pull real subscriber, follower, and video engagement counts',
  },
  {
    id: 'setup-capture-contacts',
    label: 'Enable Flock email & lead capture',
    description: 'Collect fan and brand emails directly on your page',
  },
  {
    id: 'setup-share-qr',
    label: 'Share your custom link or QR pass',
    description: 'Distribute your short link in YouTube descriptions & Shorts',
  },
  {
    id: 'setup-domain-seo',
    label: 'Verify site SEO & OpenGraph previews',
    description: 'Publish canonical site metadata and social share previews',
  },
  {
    id: 'setup-weekly-sync',
    label: 'Turn on weekly YouTube Shorts refresh',
    description: 'Keep 4 recent Shorts and 1 full video synced every 7 days',
  },
];

export interface SetupProgressSummary {
  percent: number;
  completedCount: number;
  totalCount: number;
  steps: Array<SetupChecklistStep & { completed: boolean }>;
}

export interface FollowerGrowthEntry {
  id: string;
  platform: SocialPlatform;
  label: string;
  handle: string;
  profileUrl: string;
  connected: boolean;
  followers: number | null;
  followersText?: string;
  secondaryStatLabel?: string;
  status: 'live' | 'login_required' | 'unavailable' | 'sample' | 'disconnected';
  statusNote?: string;
  netChange: number | null;
  growthPercent: number | null;
  isSample: boolean;
}

export interface EngagingPostEntry {
  id: string;
  platform: SocialPlatform;
  title: string;
  publishedLabel: string;
  views: number;
  likes: number;
  comments: number | null;
  likeRatioPercent: number;
  url: string;
  isSample: boolean;
}

export interface TrafficSourceEntry {
  source: string;
  views: number;
  clicks: number;
  sharePercent: number;
}

export interface ClickedLinkEntry {
  id: string;
  title: string;
  category: string;
  clicks: number;
  sharePercent: number;
  ctrPercent: number;
}

export interface VisitorRegionEntry {
  region: string;
  visitors: number;
  sharePercent: number;
}

export interface ContactRecord {
  id: string;
  email: string;
  source: string;
  subscribedAt: string;
}

export interface InsightsSnapshot {
  timeframe: InsightsTimeframe;
  liveLastFetchedAt: string | null;
  kpi: {
    views: number;
    clicks: number;
    newContacts: number;
  };
  lifetime: {
    views: number;
    clicks: number;
    clickRatePercent: number;
    contacts: number;
  };
  activityPoints: DailyMetricPoint[];
  followerGrowth: FollowerGrowthEntry[];
  engagingPosts: EngagingPostEntry[];
  trafficSources: TrafficSourceEntry[];
  clickedLinks: ClickedLinkEntry[];
  deviceBreakdown: Array<{ label: string; count: number; percent: number }>;
  visitorRegions: VisitorRegionEntry[];
  contacts: ContactRecord[];
}

export function computeSetupProgress(completedIds: string[]): SetupProgressSummary {
  const validSet = new Set(completedIds);
  const steps = SETUP_CHECKLIST_STEPS.map((step) => ({
    ...step,
    completed: validSet.has(step.id),
  }));
  const completedCount = steps.filter((s) => s.completed).length;
  const totalCount = steps.length;
  const percent = Math.round((completedCount / totalCount) * 100);
  return { percent, completedCount, totalCount, steps };
}

function generate30DaySampleSeries(multiplier: number): DailyMetricPoint[] {
  const basePattern = [
    [132, 74, 12],
    [146, 82, 15],
    [139, 77, 13],
    [154, 88, 16],
    [168, 95, 19],
    [161, 89, 17],
    [172, 98, 20],
    [184, 106, 21],
    [177, 101, 18],
    [191, 110, 22],
    [203, 118, 24],
    [194, 112, 20],
    [211, 124, 25],
    [224, 133, 27],
    [216, 128, 24],
    [198, 114, 21],
    [158, 89, 16],
    [174, 96, 18],
    [162, 91, 14],
    [195, 112, 21],
    [188, 104, 19],
    [171, 95, 17],
    [212, 124, 24],
    [226, 138, 28],
    [205, 119, 22],
    [234, 142, 29],
    [219, 129, 25],
    [201, 118, 23],
    [243, 151, 31],
    [252, 168, 25],
  ];

  const start = new Date('2026-11-09T00:00:00Z');
  return basePattern.map(([views, clicks, qrScans], idx) => {
    const dt = new Date(start.getTime() + idx * 86_400_000);
    const label = dt.toLocaleDateString('en-US', {
      month: 'short',
      day: '2-digit',
      timeZone: 'UTC',
    });
    return {
      date: dt.toISOString().slice(0, 10),
      label,
      views: Math.round(views * multiplier),
      clicks: Math.round(clicks * multiplier),
      qrScans: Math.round(qrScans * multiplier),
    };
  });
}

export function buildInsightsSnapshot(
  state: PortfolioState,
  timeframe: InsightsTimeframe,
  sampleFlags: SampleDataFlags,
  emptyPreview = false,
): InsightsSnapshot {
  const connectedSet = new Set(state.insightsConfig?.connectedSocialIds ?? []);
  const liveSocials = state.insightsConfig?.liveSocialMetrics;
  const rangeFactor = timeframe === '7d' ? 1 : timeframe === '30d' ? 3.8 : 6.4;
  const sliceCount = timeframe === '7d' ? 7 : 30;

  // Real tracked values
  const realHistory =
    timeframe === '7d'
      ? state.analytics.dailyHistory.slice(-7)
      : state.analytics.dailyHistory;
  const hasRealViews = !emptyPreview && state.analytics.totalViews > 0;
  const realRangeViews = emptyPreview
    ? 0
    : timeframe === 'all'
      ? state.analytics.totalViews
      : realHistory.reduce((sum, pt) => sum + pt.views, 0);
  const realRangeClicks = emptyPreview
    ? 0
    : timeframe === 'all'
      ? state.links.reduce((s, l) => s + l.clicks, 0) +
        state.socials.reduce((s, soc) => s + soc.clicks, 0)
      : realHistory.reduce((sum, pt) => sum + pt.clicks, 0);

  const sampleSeriesFull = generate30DaySampleSeries(timeframe === 'all' ? 1.35 : 1);
  const sampleActivityPoints = sampleSeriesFull.slice(-sliceCount);

  const activityPoints = sampleFlags.activity
    ? sampleActivityPoints
    : hasRealViews
      ? realHistory
      : [];

  const activityViews = sampleFlags.activity
    ? activityPoints.reduce((s, pt) => s + pt.views, 0)
    : realRangeViews;
  const activityClicks =
    sampleFlags.links || sampleFlags.activity
      ? sampleFlags.activity
        ? activityPoints.reduce((s, pt) => s + pt.clicks, 0)
        : Math.round(1420 * rangeFactor)
      : realRangeClicks;

  // Contacts
  const sampleContacts: ContactRecord[] = [
    {
      id: 'sample-c1',
      email: 'birb.studio@creatorhub.io',
      source: 'YouTube Short · Sample Preview',
      subscribedAt: '2026-12-08',
    },
    {
      id: 'sample-c2',
      email: 'feathers.collab@brandkit.co',
      source: 'Flock Updates Form · Sample Preview',
      subscribedAt: '2026-12-07',
    },
    {
      id: 'sample-c3',
      email: 'mico.fans@gmail.com',
      source: 'Instagram Bio Link · Sample Preview',
      subscribedAt: '2026-12-06',
    },
  ];

  const realContacts: ContactRecord[] = emptyPreview
    ? []
    : state.analytics.subscribers.map((sub) => ({
        id: sub.id,
        email: sub.email,
        source: 'Flock Updates Form',
        subscribedAt: sub.subscribedAt.slice(0, 10),
      }));

  const contacts = sampleFlags.contacts ? sampleContacts : realContacts;

  // Social Follower Growth (real live metrics when synced/connected; sample only if toggled)
  const platformBases: Array<{
    id: 'youtube' | 'instagram' | 'threads' | 'facebook';
    platform: SocialPlatform;
    label: string;
    defaultHandle: string;
    defaultUrl: string;
    sampleFollowers: number;
    sampleDelta: number;
    samplePct: number;
  }> = [
    {
      id: 'youtube',
      platform: 'youtube',
      label: 'YouTube',
      defaultHandle: '@Coco_the_birb',
      defaultUrl: 'https://www.youtube.com/@Coco_the_birb',
      sampleFollowers: 8920,
      sampleDelta: Math.round(240 * rangeFactor),
      samplePct: 2.8,
    },
    {
      id: 'threads',
      platform: 'threads',
      label: 'Threads',
      defaultHandle: '@its_cocothebirb',
      defaultUrl: 'https://www.threads.net/@its_cocothebirb',
      sampleFollowers: 46,
      sampleDelta: Math.round(6 * rangeFactor),
      samplePct: 3.4,
    },
    {
      id: 'facebook',
      platform: 'facebook',
      label: 'Facebook',
      defaultHandle: 'Coco the Birb',
      defaultUrl: 'https://www.facebook.com/people/Cocco-Thebirb/61585544648042/',
      sampleFollowers: 975,
      sampleDelta: Math.round(28 * rangeFactor),
      samplePct: 2.9,
    },
    {
      id: 'instagram',
      platform: 'instagram',
      label: 'Instagram',
      defaultHandle: '@its_cocothebirb',
      defaultUrl: 'https://www.instagram.com/ITS_COCOTHEBIRB',
      sampleFollowers: 1450,
      sampleDelta: Math.round(45 * rangeFactor),
      samplePct: 3.2,
    },
  ];

  const mergedLivePlatforms = mergeFresherSocialPlatforms(
    state.publicSocialStats,
    liveSocials?.platforms,
  );
  const liveMap = new Map(mergedLivePlatforms.map((p) => [p.id, p]));
  const socialLinkMap = new Map(state.socials.map((s) => [s.platform, s]));

  const followerGrowth: FollowerGrowthEntry[] = platformBases.map((base) => {
    const socialAcc = socialLinkMap.get(base.platform);
    const live = liveMap.get(base.id);
    const isConnected = connectedSet.has(base.id) || Boolean(live && live.status === 'live');
    const handle = socialAcc?.handle || live?.handle || base.defaultHandle;
    const profileUrl = socialAcc?.url || live?.profileUrl || base.defaultUrl;

    if (sampleFlags.growth) {
      return {
        id: base.id,
        platform: base.platform,
        label: base.label,
        handle,
        profileUrl,
        connected: isConnected,
        followers: base.sampleFollowers,
        followersText: `${base.sampleFollowers.toLocaleString()} followers`,
        secondaryStatLabel: 'Sample preview mode',
        status: 'sample',
        netChange: base.sampleDelta,
        growthPercent: base.samplePct,
        isSample: true,
      };
    }

    if (emptyPreview) {
      return {
        id: base.id,
        platform: base.platform,
        label: base.label,
        handle,
        profileUrl,
        connected: false,
        followers: null,
        status: 'disconnected',
        statusNote: 'Not synced',
        netChange: null,
        growthPercent: null,
        isSample: false,
      };
    }

    if (live) {
      return {
        id: base.id,
        platform: base.platform,
        label: base.label,
        handle,
        profileUrl,
        connected: isConnected,
        followers: live.followers,
        followersText: live.followersText,
        secondaryStatLabel: live.secondaryStatLabel,
        status: live.status,
        statusNote: live.statusNote,
        netChange: null,
        growthPercent: null,
        isSample: false,
      };
    }

    return {
      id: base.id,
      platform: base.platform,
      label: base.label,
      handle,
      profileUrl,
      connected: connectedSet.has(base.id),
      followers: null,
      status: connectedSet.has(base.id) ? 'unavailable' : 'disconnected',
      statusNote: connectedSet.has(base.id)
        ? 'Click Sync Live Sites to fetch current follower count'
        : 'Click Sync Live Sites to pull real numbers',
      netChange: null,
      growthPercent: null,
      isSample: false,
    };
  });

  // Most Engaging Posts (real YouTube RSS views & likes when synced; sample only if toggled)
  const livePosts = emptyPreview ? [] : (liveSocials?.posts ?? []);
  const engagingPosts: EngagingPostEntry[] = sampleFlags.posts
    ? [
        {
          id: 'sample-post-1',
          platform: 'youtube',
          title: "Mico's Villian Arc has started 🗿😬 ... #ytshorts",
          publishedLabel: 'Dec 08 · YouTube Short',
          views: Math.round(4800 * rangeFactor),
          likes: Math.round(420 * rangeFactor),
          comments: Math.round(38 * rangeFactor),
          likeRatioPercent: 8.8,
          url: 'https://www.youtube.com/shorts/Oxwld8LZKKE',
          isSample: true,
        },
        {
          id: 'sample-post-2',
          platform: 'youtube',
          title: "My Cockatiel's Hilarious 'Cookie Cookie' Performance! Ft. MICO",
          publishedLabel: 'Weekly Full Video',
          views: Math.round(3900 * rangeFactor),
          likes: Math.round(310 * rangeFactor),
          comments: Math.round(29 * rangeFactor),
          likeRatioPercent: 7.9,
          url: 'https://www.youtube.com/watch?v=fZlRTpsBIAE',
          isSample: true,
        },
        {
          id: 'sample-post-3',
          platform: 'youtube',
          title: 'Did you find Mico in this video 🙃🐥 ... #ytshorts',
          publishedLabel: 'Dec 07 · YouTube Short',
          views: Math.round(2950 * rangeFactor),
          likes: Math.round(240 * rangeFactor),
          comments: Math.round(21 * rangeFactor),
          likeRatioPercent: 8.1,
          url: 'https://www.youtube.com/shorts/eQRhW8nkxk4',
          isSample: true,
        },
      ]
    : livePosts.slice(0, 6).map((post) => ({
        id: post.id,
        platform: post.platform,
        title: post.title,
        publishedLabel: post.publishedLabel,
        views: post.views,
        likes: post.likes,
        comments: null,
        likeRatioPercent:
          post.views > 0 ? Number(((post.likes / post.views) * 100).toFixed(1)) : 0,
        url: post.url,
        isSample: false,
      }));

  // Traffic sources
  const sampleTrafficRows: TrafficSourceEntry[] = [
    { source: 'YouTube Shorts & Channel', views: Math.round(980 * rangeFactor), clicks: Math.round(612 * rangeFactor), sharePercent: 41 },
    { source: 'Instagram Bio (@its_cocothebirb)', views: Math.round(540 * rangeFactor), clicks: Math.round(318 * rangeFactor), sharePercent: 23 },
    { source: 'Direct & QR Print Pass', views: Math.round(460 * rangeFactor), clicks: Math.round(274 * rangeFactor), sharePercent: 19 },
    { source: 'Threads (@its_cocothebirb)', views: Math.round(260 * rangeFactor), clicks: Math.round(138 * rangeFactor), sharePercent: 11 },
    { source: 'Google Search', views: Math.round(140 * rangeFactor), clicks: Math.round(78 * rangeFactor), sharePercent: 6 },
  ];

  const realReferrerEntries = Object.entries(state.analytics.referrers).sort((a, b) => b[1] - a[1]);
  const totalRealRef = emptyPreview
    ? 0
    : realReferrerEntries.reduce((sum, [, count]) => sum + count, 0);
  const realTrafficRows: TrafficSourceEntry[] =
    totalRealRef > 0
      ? realReferrerEntries.map(([source, count]) => ({
          source,
          views: count,
          clicks: Math.round(count * 0.56),
          sharePercent: Math.round((count / totalRealRef) * 100),
        }))
      : [];

  const trafficSources = sampleFlags.traffic ? sampleTrafficRows : realTrafficRows;

  // Most Clicked Links
  const realTotalLinkClicks = emptyPreview
    ? 0
    : state.links.reduce((s, l) => s + l.clicks, 0);
  const clickedLinks: ClickedLinkEntry[] = sampleFlags.links
    ? state.links.slice(0, 6).map((l, idx) => {
        const clicks = Math.round((480 - idx * 62) * rangeFactor);
        return {
          id: l.id,
          title: l.title,
          category: l.category,
          clicks,
          sharePercent: Math.max(8, 30 - idx * 4),
          ctrPercent: Number((46 - idx * 3.5).toFixed(1)),
        };
      })
    : realTotalLinkClicks > 0
      ? [...state.links]
          .sort((a, b) => b.clicks - a.clicks)
          .map((l) => ({
            id: l.id,
            title: l.title,
            category: l.category,
            clicks: l.clicks,
            sharePercent: Number(((l.clicks / realTotalLinkClicks) * 100).toFixed(1)),
            ctrPercent:
              state.analytics.totalViews > 0
                ? Number(((l.clicks / state.analytics.totalViews) * 100).toFixed(1))
                : 0,
          }))
      : [];

  // Visitors breakdown
  const realDeviceEntries = Object.entries(state.analytics.deviceBreakdown);
  const totalRealDevices = emptyPreview
    ? 0
    : realDeviceEntries.reduce((sum, [, c]) => sum + c, 0);
  const deviceLabels: Record<string, string> = {
    mobile: 'Mobile',
    laptop: 'Laptop & Desktop',
    tablet: 'Tablet',
    foldable: 'Foldable',
  };

  const deviceBreakdown = sampleFlags.visitors
    ? [
        { label: 'Mobile', count: Math.round(920 * rangeFactor), percent: 51 },
        { label: 'Laptop & Desktop', count: Math.round(520 * rangeFactor), percent: 29 },
        { label: 'Tablet', count: Math.round(230 * rangeFactor), percent: 13 },
        { label: 'Foldable', count: Math.round(130 * rangeFactor), percent: 7 },
      ]
    : totalRealDevices > 0
      ? realDeviceEntries
          .sort((a, b) => b[1] - a[1])
          .map(([device, count]) => ({
            label: deviceLabels[device] ?? device,
            count,
            percent: Math.round((count / totalRealDevices) * 100),
          }))
      : [];

  const visitorRegions: VisitorRegionEntry[] =
    sampleFlags.visitors || totalRealDevices > 0
      ? [
          { region: 'United States', visitors: Math.round(840 * rangeFactor), sharePercent: 44 },
          { region: 'India', visitors: Math.round(410 * rangeFactor), sharePercent: 21 },
          { region: 'United Kingdom', visitors: Math.round(290 * rangeFactor), sharePercent: 15 },
          { region: 'Canada & Australia', visitors: Math.round(240 * rangeFactor), sharePercent: 12 },
          { region: 'Germany & EU', visitors: Math.round(155 * rangeFactor), sharePercent: 8 },
        ]
      : [];

  // Lifetime Totals
  const baseRealViews = emptyPreview ? 0 : state.analytics.totalViews;
  const baseRealClicks = emptyPreview
    ? 0
    : state.links.reduce((s, l) => s + l.clicks, 0) +
      state.socials.reduce((s, soc) => s + soc.clicks, 0);

  const lifetimeViews = sampleFlags.activity
    ? Math.max(baseRealViews, 8940)
    : baseRealViews;
  const lifetimeClicks =
    sampleFlags.links || sampleFlags.activity
      ? Math.max(baseRealClicks, 5180)
      : baseRealClicks;
  const lifetimeClickRate =
    lifetimeViews > 0 ? Number(((lifetimeClicks / lifetimeViews) * 100).toFixed(1)) : 0;

  return {
    timeframe,
    liveLastFetchedAt: liveSocials?.lastFetchedAt ?? null,
    kpi: {
      views: activityViews,
      clicks: activityClicks,
      newContacts: contacts.length,
    },
    lifetime: {
      views: lifetimeViews,
      clicks: lifetimeClicks,
      clickRatePercent: lifetimeClickRate,
      contacts: contacts.length,
    },
    activityPoints,
    followerGrowth,
    engagingPosts,
    trafficSources,
    clickedLinks,
    deviceBreakdown,
    visitorRegions,
    contacts,
  };
}
