export const ThemeId = {
  Botanical: 'botanical',
  Christmas: 'christmas',
  Minimalist: 'minimalist',
  Retro: 'retro',
  Cyberpunk: 'cyberpunk',
  Professional: 'professional',
  Pastel: 'pastel',
} as const;
export type ThemeId = (typeof ThemeId)[keyof typeof ThemeId];

export const DeviceViewport = {
  Mobile: 'mobile',
  Foldable: 'foldable',
  Tablet: 'tablet',
  Laptop: 'laptop',
} as const;
export type DeviceViewport = (typeof DeviceViewport)[keyof typeof DeviceViewport];

export const WorkspaceTab = {
  Portfolio: 'portfolio',
  Analytics: 'analytics',
  Customize: 'customize',
} as const;
export type WorkspaceTab = (typeof WorkspaceTab)[keyof typeof WorkspaceTab];

export type QrColorStyle = 'theme' | 'classic';

export type SocialPlatform =
  | 'youtube'
  | 'instagram'
  | 'threads'
  | 'facebook'
  | 'github'
  | 'x'
  | 'linkedin'
  | 'dribbble'
  | 'email';

export type LinkCategory =
  | 'video'
  | 'social'
  | 'work'
  | 'writing'
  | 'open-source'
  | 'contact';

export interface PortfolioLink {
  id: string;
  title: string;
  subtitle: string;
  url: string;
  category: LinkCategory;
  featured?: boolean;
  thumbnail?: string;
  year?: string;
  metricLabel?: string;
  isProtected?: boolean;
  sourceTag?: 'weekly-video' | 'recent-short' | 'manual';
  clicks: number;
  visible: boolean;
}

export interface SocialAccount {
  id: string;
  platform: SocialPlatform;
  label: string;
  handle: string;
  url: string;
  enabled: boolean;
  clicks: number;
}

export interface PortfolioProfile {
  name: string;
  handle: string;
  role: string;
  location: string;
  availability: string;
  bio: string;
  avatarUrl: string;
  contactEmail: string;
  primaryCtaLabel: string;
  primaryCtaUrl: string;
}

export interface CustomDomainConfig {
  domain: string;
  slug: string;
  sslEnabled: boolean;
  dnsVerified: boolean;
  verificationToken: string;
  lastCheckedAt: string | null;
}

export interface PasswordProtectionConfig {
  fullSiteLocked: boolean;
  passcodeHash: string;
  hint: string;
  isDefaultDemoCode: boolean;
}

export interface SeoConfig {
  title: string;
  description: string;
  keywords: string;
  ogSiteName: string;
  robotsIndex: boolean;
}

export interface DailyMetricPoint {
  date: string;
  label: string;
  views: number;
  clicks: number;
  qrScans: number;
}

export interface SubscriberEntry {
  id: string;
  email: string;
  subscribedAt: string;
}

export type CollabInquiryType =
  | 'short-reel'
  | 'video-integration'
  | 'product-feature'
  | 'ambassador';

export interface CollabInquiryEntry {
  id: string;
  brandName: string;
  contactEmail: string;
  collabType: CollabInquiryType;
  budgetRange: string;
  message: string;
  submittedAt: string;
  status: 'new' | 'reviewed';
}

export interface AnalyticsState {
  totalViews: number;
  qrScans: number;
  deviceBreakdown: Record<DeviceViewport, number>;
  referrers: Record<string, number>;
  dailyHistory: DailyMetricPoint[];
  subscribers: SubscriberEntry[];
  collabInquiries?: CollabInquiryEntry[];
}

export interface YoutubeSyncConfig {
  channelId: string;
  lastSyncedAt: string | null;
  weeklyAutoSync: boolean;
}

export type InsightsTimeframe = '7d' | '30d' | 'all';

export type InsightsSubView =
  | 'overview'
  | 'activity'
  | 'traffic-sources'
  | 'content'
  | 'visitors'
  | 'contacts';

export type AdminSectionTab =
  | 'my-hub'
  | 'earn'
  | 'messaging'
  | 'insights'
  | 'more';

export interface FeedbackEntry {
  id: string;
  category: string;
  message: string;
  submittedAt: string;
}

export interface LiveSocialPlatformMetric {
  id: 'youtube' | 'instagram' | 'threads' | 'facebook';
  platform: SocialPlatform;
  label: string;
  handle: string;
  profileUrl: string;
  followers: number | null;
  followersText?: string;
  secondaryStatLabel?: string;
  status: 'live' | 'login_required' | 'unavailable';
  statusNote?: string;
  fetchedAt: string;
}

export interface LiveSocialPostMetric {
  id: string;
  platform: SocialPlatform;
  title: string;
  publishedAt: string;
  publishedLabel: string;
  views: number;
  likes: number;
  url: string;
  thumbnail?: string;
  isShort: boolean;
}

export interface LiveSocialMetricsSnapshot {
  lastFetchedAt: string | null;
  platforms: LiveSocialPlatformMetric[];
  posts: LiveSocialPostMetric[];
}

export interface InstagramGraphConfig {
  connected: boolean;
  username?: string;
  userId?: string;
  followersCount?: number;
  mediaCount?: number;
  connectedAt?: string;
  tokenType?: 'oauth' | 'manual' | 'env' | 'manual_count';
  manualFollowersCount?: number;
  manualMediaCount?: number;
  error?: string;
}

export interface CreatorInsightsConfig {
  planStatus: 'free-unlimited';
  connectedSocialIds: string[];
  completedChecklistIds: string[];
  feedbackSubmissions: FeedbackEntry[];
  liveSocialMetrics?: LiveSocialMetricsSnapshot;
  instagramGraphConfig?: InstagramGraphConfig;
}

export type GalleryBirdTag = 'coco' | 'mico' | 'duo';

export interface GalleryPhoto {
  id: string;
  title: string;
  caption: string;
  imageUrl: string;
  birdTag: GalleryBirdTag;
  dateLabel?: string;
  objectPosition?: string;
  likes: number;
  visible: boolean;
  createdAt: string;
}

export interface WeeklyDigestDraft {
  subject: string;
  previewText: string;
  wellbeingParagraph: string;
  videoUpdateParagraph: string;
  closingParagraph: string;
  highlightedVideoTitles: string[];
  generatedAt: string;
  generatedBy: 'ai' | 'manual';
}

export interface WeeklyDigestSchedule {
  enabled: boolean;
  autoSend: boolean;
  dayOfWeek: number; // 0 = Sunday .. 6 = Saturday (UTC)
  hourUtc: number; // 0 .. 23
  senderName: string;
  customNote: string;
  lastRunAt: string | null;
  lastSentAt: string | null;
}

export interface WeeklyDigestHistoryEntry {
  id: string;
  subject: string;
  status: 'sent' | 'draft_ready' | 'failed';
  recipientCount: number;
  trigger: 'scheduled' | 'manual';
  createdAt: string;
  error?: string;
}

export interface WeeklyDigestConfig {
  schedule: WeeklyDigestSchedule;
  currentDraft: WeeklyDigestDraft | null;
  history: WeeklyDigestHistoryEntry[];
}

export interface PortfolioState {
  version: number;
  theme: ThemeId;
  darkMode: boolean;
  qrColorStyle?: QrColorStyle;
  profile: PortfolioProfile;
  links: PortfolioLink[];
  socials: SocialAccount[];
  galleryPhotos?: GalleryPhoto[];
  customDomain: CustomDomainConfig;
  security: PasswordProtectionConfig;
  seo: SeoConfig;
  analytics: AnalyticsState;
  youtubeSync?: YoutubeSyncConfig;
  insightsConfig?: CreatorInsightsConfig;
  publicSocialStats?: LiveSocialPlatformMetric[];
}

export interface PublicPortfolioPayload {
  version: number;
  theme: ThemeId;
  darkMode: boolean;
  qrColorStyle?: QrColorStyle;
  profile: PortfolioProfile;
  links: Array<Omit<PortfolioLink, 'clicks'>>;
  socials: Array<Omit<SocialAccount, 'clicks'>>;
  galleryPhotos?: GalleryPhoto[];
  customDomain: CustomDomainConfig;
  security: PasswordProtectionConfig;
  seo: SeoConfig;
  youtubeSync?: YoutubeSyncConfig;
  publicSocialStats?: LiveSocialPlatformMetric[];
}

export interface ExtractedLinkData {
  url: string;
  title: string;
  subtitle: string;
  category: LinkCategory;
  platform: SocialPlatform | 'web';
  siteName: string;
  handle: string;
  metricLabel: string;
  imageUrl?: string;
  detectedEmail?: string;
  detectedSocials: Array<{
    platform: SocialPlatform;
    label: string;
    handle: string;
    url: string;
  }>;
  detectedProfile?: {
    name?: string;
    handle?: string;
    bio?: string;
    contactEmail?: string;
  };
}

export interface OwnerSessionStatus {
  authenticated: boolean;
  claimed: boolean;
  envConfigured: boolean;
}
