import type { PortfolioLink, PortfolioState } from '../types/portfolio.ts';

export const COCO_YOUTUBE_CHANNEL_ID = 'UC305pftmFZ3MDr28FBvTFVA';
export const COCO_YOUTUBE_HANDLE_URL = 'https://www.youtube.com/@Coco_the_birb';
export const WEEKLY_SYNC_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;

export interface ParsedYoutubeItem {
  videoId: string;
  title: string;
  url: string;
  thumbnail: string;
  publishedAt: string;
  isShort: boolean;
}

const XML_ENTITY_MAP: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&#x27;': "'",
};

function decodeXmlEntities(text: string): string {
  return text
    .replace(
      /&(?:amp|lt|gt|quot|#39|#x27);/g,
      (entity) => XML_ENTITY_MAP[entity] ?? entity,
    )
    .trim();
}

export function formatShortDateLabel(isoString: string): string {
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return 'Recent';
  return dt.toLocaleDateString('en-US', { month: 'short', day: '2-digit' });
}

export function parseYoutubeRssEntries(xml: string): ParsedYoutubeItem[] {
  const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)];
  const results: ParsedYoutubeItem[] = [];

  for (const match of entries) {
    const block = match[1];
    const videoId = block.match(/<yt:videoId>([^<]+)<\/yt:videoId>/)?.[1]?.trim();
    const rawTitle = block.match(/<title>([\s\S]*?)<\/title>/)?.[1] || '';
    const href = block.match(/<link[^>]+href=["']([^"']+)["']/)?.[1]?.trim() || '';
    const publishedAt = block.match(/<published>([^<]+)<\/published>/)?.[1]?.trim() || '';
    const thumb =
      block.match(/<media:thumbnail[^>]+url=["']([^"']+)["']/)?.[1]?.trim() ||
      (videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : '');

    if (!videoId || !rawTitle) continue;
    const isShort = href.includes('/shorts/') || /#shorts|#ytshorts/i.test(rawTitle);

    results.push({
      videoId,
      title: decodeXmlEntities(rawTitle),
      url: isShort
        ? `https://www.youtube.com/shorts/${videoId}`
        : `https://www.youtube.com/watch?v=${videoId}`,
      thumbnail: thumb,
      publishedAt,
      isShort,
    });
  }

  return results;
}

export function extractVideoIdsFromHtml(html: string): string[] {
  const matches = [...html.matchAll(/"videoId":"([A-Za-z0-9_-]{11})"/g)].map((m) => m[1]);
  return [...new Set(matches)];
}

export function isWeeklySyncDue(lastSyncedAt: string | null | undefined, nowMs = Date.now()): boolean {
  if (!lastSyncedAt) return true;
  const parsed = Date.parse(lastSyncedAt);
  if (Number.isNaN(parsed)) return true;
  return nowMs - parsed >= WEEKLY_SYNC_INTERVAL_MS;
}

export function mergeWeeklyYoutubeLinks(
  existingLinks: PortfolioLink[],
  options: {
    latestVideo: ParsedYoutubeItem | null;
    recentShorts: ParsedYoutubeItem[];
    nowIso: string;
  },
): PortfolioLink[] {
  const clickLookup = new Map<string, number>();
  for (const link of existingLinks) {
    clickLookup.set(link.url, link.clicks);
    clickLookup.set(link.id, link.clicks);
  }

  // Keep user-curated non-auto links intact (channel, linkme, private kit, user dropped links)
  const manualLinks = existingLinks.filter(
    (l) => l.sourceTag !== 'weekly-video' && l.sourceTag !== 'recent-short',
  );
  const existingWeeklyVideo = existingLinks.find((l) => l.sourceTag === 'weekly-video') ?? null;
  const existingShorts = existingLinks.filter((l) => l.sourceTag === 'recent-short');

  const syncedLinks: PortfolioLink[] = [];

  if (options.latestVideo) {
    const v = options.latestVideo;
    syncedLinks.push({
      id: `link-yt-video-${v.videoId}`,
      title: v.title,
      subtitle: 'Latest weekly full video from @Coco_the_birb on YouTube',
      url: v.url,
      category: 'video',
      featured: true,
      thumbnail: v.thumbnail,
      year: v.publishedAt ? v.publishedAt.slice(0, 4) : '2026',
      metricLabel: `Weekly Video · ${formatShortDateLabel(v.publishedAt || options.nowIso)}`,
      isProtected: false,
      sourceTag: 'weekly-video',
      clicks: clickLookup.get(v.url) ?? clickLookup.get(`link-yt-video-${v.videoId}`) ?? 0,
      visible: true,
    });
  } else if (existingWeeklyVideo) {
    syncedLinks.push(existingWeeklyVideo);
  }

  if (options.recentShorts.length > 0) {
    options.recentShorts.slice(0, 4).forEach((shortItem, index) => {
      syncedLinks.push({
        id: `link-yt-short-${shortItem.videoId}`,
        title: shortItem.title,
        subtitle: 'Recent YouTube Short on @Coco_the_birb',
        url: shortItem.url,
        category: 'video',
        featured: index < 2,
        thumbnail: shortItem.thumbnail,
        year: shortItem.publishedAt ? shortItem.publishedAt.slice(0, 4) : '2026',
        metricLabel: `Recent Short · ${formatShortDateLabel(shortItem.publishedAt || options.nowIso)}`,
        isProtected: false,
        sourceTag: 'recent-short',
        clicks:
          clickLookup.get(shortItem.url) ??
          clickLookup.get(`link-yt-short-${shortItem.videoId}`) ??
          0,
        visible: true,
      });
    });
  } else if (existingShorts.length > 0) {
    // Preserve previously synced Shorts if YouTube RSS is unreachable or returns no Shorts
    syncedLinks.push(...existingShorts);
  }

  return [...syncedLinks, ...manualLinks];
}

export function restoreMissingSeedShorts(
  existingLinks: PortfolioLink[],
  seedLinks: PortfolioLink[],
): PortfolioLink[] {
  const hasShorts = existingLinks.some((l) => l.sourceTag === 'recent-short');
  if (hasShorts) return existingLinks;

  const seedShorts = seedLinks.filter((l) => l.sourceTag === 'recent-short');
  if (seedShorts.length === 0) return existingLinks;

  const weeklyIdx = existingLinks.findIndex((l) => l.sourceTag === 'weekly-video');
  const existingIds = new Set(existingLinks.map((l) => l.id));
  const additions = seedShorts
    .filter((s) => !existingIds.has(s.id))
    .map((s) => structuredClone(s));

  if (additions.length === 0) return existingLinks;
  if (weeklyIdx >= 0) {
    return [
      ...existingLinks.slice(0, weeklyIdx + 1),
      ...additions,
      ...existingLinks.slice(weeklyIdx + 1),
    ];
  }
  return [...additions, ...existingLinks];
}

export function applyYoutubeSyncToState(
  state: PortfolioState,
  options: {
    latestVideo: ParsedYoutubeItem | null;
    recentShorts: ParsedYoutubeItem[];
    nowIso: string;
  },
): PortfolioState {
  const nextLinks = mergeWeeklyYoutubeLinks(state.links, options);
  return {
    ...state,
    links: nextLinks,
    youtubeSync: {
      channelId: state.youtubeSync?.channelId || COCO_YOUTUBE_CHANNEL_ID,
      lastSyncedAt: options.nowIso,
      weeklyAutoSync: true,
    },
  };
}
