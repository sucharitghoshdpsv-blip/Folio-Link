import type {
  LiveSocialPlatformMetric,
  LiveSocialPostMetric,
  SocialAccount,
} from '../types/portfolio.ts';
import { formatShortDateLabel } from './youtubeFeed.ts';

const HTML_ENTITY_MAP: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&apos;': "'",
  '&bull;': '•',
};

function decodeHtmlText(input: string): string {
  return input
    .replace(
      /&#x([0-9a-f]+);|&#(\d+);|&(?:amp|lt|gt|quot|apos|bull);/gi,
      (match, hex: string | undefined, dec: string | undefined) => {
        if (hex) {
          const cp = Number.parseInt(hex, 16);
          return Number.isFinite(cp) ? String.fromCodePoint(cp) : match;
        }
        if (dec) {
          const cp = Number.parseInt(dec, 10);
          return Number.isFinite(cp) ? String.fromCodePoint(cp) : match;
        }
        return HTML_ENTITY_MAP[match.toLowerCase()] ?? match;
      },
    )
    .trim();
}

export function parseCompactMetricCount(rawText: string): number | null {
  if (!rawText) return null;
  const match = rawText.replace(/,/g, '').match(/(\d+(?:\.\d+)?)\s*([KMB])?/i);
  if (!match) return null;
  const num = Number.parseFloat(match[1]);
  if (!Number.isFinite(num)) return null;
  const suffix = (match[2] || '').toUpperCase();
  if (suffix === 'K') return Math.round(num * 1_000);
  if (suffix === 'M') return Math.round(num * 1_000_000);
  if (suffix === 'B') return Math.round(num * 1_000_000_000);
  return Math.round(num);
}

export interface ParsedYoutubeAboutStats {
  subscribers: number | null;
  subscribersText: string;
  channelViews: number | null;
  videosCount: number | null;
  secondaryStatLabel: string;
}

export function parseYoutubeAboutHtml(html: string): ParsedYoutubeAboutStats {
  const subRaw =
    html.match(/"subscriberCountText":"([^"]+)"/)?.[1] ||
    html.match(/([\d.,]+[KMB]?\s+subscribers)/i)?.[1] ||
    '';
  const viewRaw = html.match(/"viewCountText":"([^"]+)"/)?.[1] || '';
  const vidRaw = html.match(/"videoCountText":"([^"]+)"/)?.[1] || '';

  const subscribers = parseCompactMetricCount(subRaw);
  const channelViews = parseCompactMetricCount(viewRaw);
  const videosCount = parseCompactMetricCount(vidRaw);

  const parts: string[] = [];
  if (videosCount !== null) {
    parts.push(`${videosCount.toLocaleString()} videos`);
  }
  if (channelViews !== null) {
    parts.push(`${channelViews.toLocaleString()} channel views`);
  }

  return {
    subscribers,
    subscribersText: decodeHtmlText(subRaw),
    channelViews,
    videosCount,
    secondaryStatLabel: parts.join(' · '),
  };
}

export function parseYoutubeRssCommunityPosts(xml: string): LiveSocialPostMetric[] {
  const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)];
  const posts: LiveSocialPostMetric[] = [];

  for (const match of entries) {
    const block = match[1];
    const videoId = block.match(/<yt:videoId>([^<]+)<\/yt:videoId>/)?.[1]?.trim();
    const rawTitle = block.match(/<title>([\s\S]*?)<\/title>/)?.[1] || '';
    const href = block.match(/<link[^>]+href=["']([^"']+)["']/)?.[1]?.trim() || '';
    const publishedAt = block.match(/<published>([^<]+)<\/published>/)?.[1]?.trim() || '';
    const thumb =
      block.match(/<media:thumbnail[^>]+url=["']([^"']+)["']/)?.[1]?.trim() ||
      (videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : '');

    const viewsRaw = block.match(/<media:statistics[^>]+views=["'](\d+)["']/)?.[1];
    const likesRaw = block.match(/<media:starRating[^>]+count=["'](\d+)["']/)?.[1];

    if (!videoId || !rawTitle) continue;
    const title = decodeHtmlText(rawTitle);
    const isShort = href.includes('/shorts/') || /#shorts|#ytshorts/i.test(title);
    const views = viewsRaw ? Number.parseInt(viewsRaw, 10) : 0;
    const likes = likesRaw ? Number.parseInt(likesRaw, 10) : 0;

    posts.push({
      id: `live-yt-${videoId}`,
      platform: 'youtube',
      title,
      publishedAt,
      publishedLabel: `${formatShortDateLabel(publishedAt)} · ${isShort ? 'YouTube Short' : 'YouTube Video'}`,
      views: Number.isFinite(views) ? views : 0,
      likes: Number.isFinite(likes) ? likes : 0,
      url: isShort
        ? `https://www.youtube.com/shorts/${videoId}`
        : `https://www.youtube.com/watch?v=${videoId}`,
      thumbnail: thumb,
      isShort,
    });
  }

  return posts.sort((a, b) => b.views - a.views);
}

export interface ParsedSocialSummary {
  followers: number | null;
  followersText?: string;
  secondaryStatLabel?: string;
  status: 'live' | 'login_required' | 'unavailable';
  statusNote?: string;
}

export function parseThreadsProfileHtml(html: string): ParsedSocialSummary {
  const metaDesc =
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
    html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
    html.match(/"description"\s+content="([^"]+)"/i)?.[1] ||
    '';
  const decoded = decodeHtmlText(metaDesc);

  const followersMatch = decoded.match(/([\d.,]+\s*[KMB]?)\s+Followers/i);
  const threadsMatch = decoded.match(/([\d.,]+\s*[KMB]?)\s+Threads/i);

  const followers = followersMatch ? parseCompactMetricCount(followersMatch[1]) : null;
  const threadsCount = threadsMatch ? parseCompactMetricCount(threadsMatch[1]) : null;

  if (followers !== null) {
    return {
      followers,
      followersText: `${followers.toLocaleString()} followers`,
      secondaryStatLabel:
        threadsCount !== null ? `${threadsCount.toLocaleString()} threads` : 'Live from Threads',
      status: 'live',
      statusNote: 'Live from Threads',
    };
  }

  return {
    followers: null,
    status: 'unavailable',
    statusNote: 'Could not read public Threads follower count',
  };
}

export function parseFacebookPageHtml(html: string): ParsedSocialSummary {
  const ogDescRaw =
    html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
    '';
  const decodedOg = decodeHtmlText(ogDescRaw);
  const searchSpace = `${decodedOg}\n${html}`;

  const match =
    searchSpace.match(/([\d.,]+\s*[KMB]?)\s+followers/i) ||
    searchSpace.match(/フォロワー\s*([\d.,]+\s*[KMB]?)\s*人/i) ||
    searchSpace.match(/"followers_count"\s*:\s*(\d+)/i);
  const followers = match ? parseCompactMetricCount(match[1]) : null;

  const talkingMatch =
    searchSpace.match(/([\d.,]+\s*[KMB]?)\s+talking about this/i) ||
    searchSpace.match(/([\d.,]+\s*[KMB]?)\s*人が話題/i);
  const talkingCount = talkingMatch ? parseCompactMetricCount(talkingMatch[1]) : null;

  if (followers !== null) {
    return {
      followers,
      followersText: `${followers.toLocaleString()} followers`,
      secondaryStatLabel:
        talkingCount !== null
          ? `${talkingCount.toLocaleString()} talking about this`
          : 'Live from Facebook Page',
      status: 'live',
      statusNote: 'Live from Facebook',
    };
  }

  if (/accounts\/login|log in or sign up/i.test(html)) {
    return {
      followers: null,
      status: 'login_required',
      statusNote: 'Facebook login wall active',
    };
  }

  return {
    followers: null,
    status: 'unavailable',
    statusNote: 'Facebook follower count unavailable',
  };
}

export function parseInstagramProfileHtml(html: string): ParsedSocialSummary {
  if (
    /Login\s*(?:•|&#x2022;|&bull;)\s*Instagram/i.test(html) ||
    /Welcome back to Instagram\.\s*Sign in/i.test(html)
  ) {
    return {
      followers: null,
      status: 'login_required',
      statusNote: 'Instagram requires login to read public follower metrics',
    };
  }

  const desc =
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
    html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
    '';
  const decoded = decodeHtmlText(desc);
  const match = decoded.match(/([\d.,]+\s*[KMB]?)\s+Followers/i);
  const postsMatch = decoded.match(/([\d.,]+\s*[KMB]?)\s+Posts/i);

  const followers = match ? parseCompactMetricCount(match[1]) : null;
  const postsCount = postsMatch ? parseCompactMetricCount(postsMatch[1]) : null;

  if (followers !== null) {
    return {
      followers,
      followersText: `${followers.toLocaleString()} followers`,
      secondaryStatLabel:
        postsCount !== null ? `${postsCount.toLocaleString()} posts` : 'Live from Instagram',
      status: 'live',
      statusNote: 'Live from Instagram',
    };
  }

  return {
    followers: null,
    status: 'login_required',
    statusNote: 'Instagram requires login to read public follower metrics',
  };
}

export interface SocialFollowerDisplay {
  text: string;
  isLive: boolean;
  title: string;
  ariaLabel: string;
}

export function resolveSocialFollowerDisplay(
  social: Pick<SocialAccount, 'platform' | 'label'>,
  platforms: LiveSocialPlatformMetric[] | undefined,
): SocialFollowerDisplay | null {
  if (social.platform === 'email') {
    return null;
  }

  const metric = platforms?.find((item) => item.platform === social.platform);
  if (!metric) {
    if (!platforms || platforms.length === 0) {
      return {
        text: 'Syncing count…',
        isLive: false,
        title: `Fetching live ${social.label} follower count`,
        ariaLabel: `Fetching ${social.label} follower count`,
      };
    }
    return {
      text: 'Count unavailable',
      isLive: false,
      title: `Public follower count is not exposed for ${social.label}`,
      ariaLabel: `${social.label} follower count unavailable`,
    };
  }

  if (metric.status === 'live' && metric.followers !== null) {
    const fallbackUnit = social.platform === 'youtube' ? 'subscribers' : 'followers';
    const text =
      metric.followersText?.trim() ||
      `${metric.followers.toLocaleString()} ${fallbackUnit}`;
    const detail = metric.secondaryStatLabel ? ` · ${metric.secondaryStatLabel}` : '';
    return {
      text,
      isLive: true,
      title: `${metric.followers.toLocaleString()} ${fallbackUnit}${detail}`,
      ariaLabel: `${social.label}: ${text}`,
    };
  }

  if (metric.status === 'login_required') {
    return {
      text: 'Login required',
      isLive: false,
      title: metric.statusNote || `${social.label} requires login to read public follower metrics`,
      ariaLabel: `${social.label} follower count requires login`,
    };
  }

  return {
    text: 'Count unavailable',
    isLive: false,
    title: metric.statusNote || `Could not read ${social.label} follower count`,
    ariaLabel: `${social.label} follower count unavailable`,
  };
}

