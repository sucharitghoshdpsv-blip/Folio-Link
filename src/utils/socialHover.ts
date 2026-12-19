import type {
  LiveSocialPlatformMetric,
  PortfolioProfile,
  SocialAccount,
  SocialPlatform,
} from '../types/portfolio.ts';
import { sanitizeHrefUrl } from './linkExtractor.ts';

export interface SocialHoverProfileData {
  platform: SocialPlatform;
  name: string;
  handle: string;
  description: string;
  image: string;
  imagePositionClass: string;
  isVerified: boolean;
  followers: number;
  followersDisplay: string;
  followersLabel: string;
  secondaryDisplay: string;
  secondaryLabel: string;
  ctaLabel: string;
  ctaUrl?: string;
  followingLabel: string;
}

const HOVER_POPUP_PLATFORMS = new Set<SocialPlatform>([
  'youtube',
  'instagram',
  'threads',
  'facebook',
]);

export function supportsSocialHoverPopup(platform: SocialPlatform): boolean {
  return HOVER_POPUP_PLATFORMS.has(platform);
}

const PLATFORM_COVER_IMAGES: Partial<Record<SocialPlatform, string>> = {
  youtube: '/assets/aistudio/20260414_160438_1__57b99e71.jpg',
  instagram: '/assets/aistudio/20250921_090634_15462edc.jpg',
  threads: '/assets/aistudio/20261129_110359_819d5c30.jpg',
  facebook: '/src/assets/images/coco_youtube_pfp.jpg',
};

const PLATFORM_IMAGE_POSITIONS: Partial<Record<SocialPlatform, string>> = {
  youtube: 'object-[50%_25%]',
  instagram: 'object-bottom',
  threads: 'object-[50%_38%]',
  facebook: 'object-center',
};

const PLATFORM_DESCRIPTIONS: Partial<Record<SocialPlatform, string>> = {
  youtube:
    'Daily cockatiel Shorts, full-length feathered episodes, and weekly community highlights.',
  instagram:
    'Cozy reels, behind-the-scenes perch snapshots, and daily @its_cocothebirb stories.',
  threads:
    'Quick daily chirps, fan replies, and unfiltered cockatiel moments on Threads.',
  facebook:
    'Community clips, family shares, and Coco & Mico updates on Facebook.',
};

function parseSecondaryPair(
  secondaryStatLabel: string | undefined,
  fallbackValue: string,
  fallbackLabel: string,
): { value: string; label: string } {
  if (!secondaryStatLabel) {
    return { value: fallbackValue, label: fallbackLabel };
  }
  const firstSegment = secondaryStatLabel.split('·')[0].trim();
  const match = firstSegment.match(/^([\d.,]+[KMB]?)\s+(.+)$/i);
  if (match) {
    return { value: match[1], label: match[2] };
  }
  return { value: firstSegment, label: '' };
}

export function buildSocialHoverProfileData(
  social: SocialAccount,
  profile: PortfolioProfile,
  platforms: LiveSocialPlatformMetric[] | undefined,
  isFollowing = false,
): SocialHoverProfileData {
  const metric = platforms?.find((m) => m.platform === social.platform);
  const coverImage =
    PLATFORM_COVER_IMAGES[social.platform] ||
    profile.avatarUrl ||
    '/src/assets/images/coco_youtube_pfp.jpg';

  const followersCount = metric?.followers ?? null;
  const followersUnit =
    social.platform === 'youtube' ? 'subscribers' : 'followers';

  let followersDisplay = 'Syncing';
  let followersLabel = '';
  if (followersCount !== null) {
    const adjusted = isFollowing ? followersCount + 1 : followersCount;
    followersDisplay = adjusted.toLocaleString();
    followersLabel = followersUnit;
  } else if (metric?.status === 'login_required') {
    followersDisplay = 'Login req.';
    followersLabel = 'on platform';
  } else if (platforms && platforms.length > 0) {
    followersDisplay = 'Unavailable';
    followersLabel = '';
  }

  let secondary = { value: social.handle, label: '' };
  if (social.platform === 'youtube') {
    secondary = parseSecondaryPair(metric?.secondaryStatLabel, 'Shorts & Vlogs', '');
  } else if (social.platform === 'instagram') {
    secondary = parseSecondaryPair(metric?.secondaryStatLabel, 'Reels & Photos', '');
  } else if (social.platform === 'threads') {
    secondary = parseSecondaryPair(metric?.secondaryStatLabel, 'Threads', '');
  } else if (social.platform === 'facebook') {
    secondary = parseSecondaryPair(metric?.secondaryStatLabel, 'Page', '');
  }

  return {
    platform: social.platform,
    name: profile.name,
    handle: social.handle,
    description: `${social.handle} — ${
      PLATFORM_DESCRIPTIONS[social.platform] || profile.bio
    }`,
    image: coverImage,
    imagePositionClass: PLATFORM_IMAGE_POSITIONS[social.platform] || 'object-center',
    isVerified: true,
    followers: followersCount ?? 0,
    followersDisplay,
    followersLabel,
    secondaryDisplay: secondary.value,
    secondaryLabel: secondary.label,
    ctaLabel:
      social.platform === 'youtube'
        ? 'Subscribe +'
        : `Follow on ${social.label} +`,
    ctaUrl: sanitizeHrefUrl(social.url) ?? undefined,
    followingLabel:
      social.platform === 'youtube' ? 'Subscribed ✓' : 'Following ✓',
  };
}
