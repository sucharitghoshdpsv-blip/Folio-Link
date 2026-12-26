import type {
  GalleryBirdTag,
  GalleryPhoto,
  PortfolioLink,
  WeeklyDigestDraft,
  WeeklyDigestSchedule,
} from '../types/portfolio.ts';
import { sanitizeSafeAssetUrl } from './linkExtractor.ts';

export const GALLERY_BIRD_OPTIONS: Array<{
  id: GalleryBirdTag;
  label: string;
}> = [
  { id: 'coco', label: 'Coco' },
  { id: 'mico', label: 'Mico' },
  { id: 'duo', label: 'Coco & Mico' },
];

export const WEEKDAY_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 0, label: 'Sunday' },
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
  { value: 6, label: 'Saturday' },
];

export const DEFAULT_WEEKLY_DIGEST_SCHEDULE: WeeklyDigestSchedule = {
  enabled: true,
  autoSend: false,
  dayOfWeek: 0, // Sunday
  hourUtc: 15, // 15:00 UTC
  senderName: 'Coco the Birb',
  customNote: '',
  lastRunAt: null,
  lastSentAt: null,
};

export const SEED_GALLERY_PHOTOS: GalleryPhoto[] = [
  {
    id: 'photo-coco-hat',
    title: 'Straw Hat Royalty',
    caption: 'Serving cozy garden-party vibes in the tiniest woven hat and red bow.',
    imageUrl: '/assets/aistudio/20260414_160438_1__57b99e71.jpg',
    birdTag: 'mico',
    dateLabel: 'Apr 2026',
    objectPosition: 'object-[50%_22%]',
    likes: 42,
    visible: true,
    createdAt: '2026-04-14T16:04:38.000Z',
  },
  {
    id: 'photo-coco-balcony',
    title: 'Morning Balcony Lookout',
    caption: 'Checking out the breeze, chirping at the trees, and soaking up sunlight.',
    imageUrl: '/assets/aistudio/20250921_090634_15462edc.jpg',
    birdTag: 'coco',
    dateLabel: 'Sep 2025',
    objectPosition: 'object-[50%_40%]',
    likes: 37,
    visible: true,
    createdAt: '2025-09-21T09:06:34.000Z',
  },
  {
    id: 'photo-mico-peek',
    title: 'Side-Eye Check-In',
    caption: 'Caught mid-peek right before a fresh burst of happy cockatiel zoomies.',
    imageUrl: '/assets/aistudio/20261129_110359_819d5c30.jpg',
    birdTag: 'mico',
    dateLabel: 'Nov 2026',
    objectPosition: 'object-[50%_38%]',
    likes: 29,
    visible: true,
    createdAt: '2026-11-29T11:03:59.000Z',
  },
  {
    id: 'photo-coco-chair-crest',
    title: 'Chair Back Lookout',
    caption: 'Crest straight up and keeping a polite watch from the favorite black chair.',
    imageUrl: '/assets/aistudio/IMG_20250801_173839292_a12271dc.jpg',
    birdTag: 'coco',
    dateLabel: 'Aug 2025',
    objectPosition: 'object-[50%_30%]',
    likes: 34,
    visible: true,
    createdAt: '2025-08-01T17:38:39.000Z',
  },
  {
    id: 'photo-coco-front-stare',
    title: 'No Thoughts, Just Fluff',
    caption: 'Direct eye contact from the chair back waiting for the next sunflower seed.',
    imageUrl: '/assets/aistudio/20251018_195954_f3577103.jpg',
    birdTag: 'coco',
    dateLabel: 'Oct 2025',
    objectPosition: 'object-[50%_52%]',
    likes: 48,
    visible: true,
    createdAt: '2025-10-18T19:59:54.000Z',
  },
  {
    id: 'photo-coco-railing-profile',
    title: 'Garden Breeze Profile',
    caption: 'Striking a calm side profile on the balcony rail beside the leafy trees.',
    imageUrl: '/assets/aistudio/20251015_104414_f0dbd0b8.jpg',
    birdTag: 'coco',
    dateLabel: 'Oct 2025',
    objectPosition: 'object-[50%_46%]',
    likes: 39,
    visible: true,
    createdAt: '2025-10-15T10:44:14.000Z',
  },
  {
    id: 'photo-coco-blue-wall',
    title: 'Sky-Blue Head Tilt',
    caption: 'Curious head tilt against the bright blue wall while perched on the white rail.',
    imageUrl: '/assets/aistudio/20250814_131844_bd3bd012.jpg',
    birdTag: 'coco',
    dateLabel: 'Aug 2025',
    objectPosition: 'object-[50%_48%]',
    likes: 53,
    visible: true,
    createdAt: '2025-08-14T13:18:44.000Z',
  },
  {
    id: 'photo-coco-cheeky-smile',
    title: 'Cheeky Cage Grin',
    caption: 'Mid-chatter squint and the happiest little cockatiel smile inside the cage.',
    imageUrl: '/assets/aistudio/20260426_090142_1__db8ff453.jpg',
    birdTag: 'coco',
    dateLabel: 'Apr 2026',
    objectPosition: 'object-[50%_35%]',
    likes: 61,
    visible: true,
    createdAt: '2026-04-26T09:01:42.000Z',
  },
  {
    id: 'photo-mico-balcony-spiky',
    title: 'Balcony Boss Mico',
    caption: 'Spiky crest on high alert while surveying the neighborhood from the railing.',
    imageUrl: '/assets/aistudio/20260426_084710_8276f17b.jpg',
    birdTag: 'mico',
    dateLabel: 'Apr 2026',
    objectPosition: 'object-[50%_42%]',
    likes: 44,
    visible: true,
    createdAt: '2026-04-26T08:47:10.000Z',
  },
  {
    id: 'photo-mico-beak-crumb',
    title: 'Snack Evidence',
    caption: 'Swears nobody touched the millet, ignoring the tiny crumb right on the beak.',
    imageUrl: '/assets/aistudio/20260422_100010_60fd58cf.jpg',
    birdTag: 'mico',
    dateLabel: 'Apr 2026',
    objectPosition: 'object-[50%_48%]',
    likes: 58,
    visible: true,
    createdAt: '2026-04-22T10:00:10.000Z',
  },
  {
    id: 'photo-coco-big-screm',
    title: 'Maximum Volume Screm',
    caption: 'Fluffed up to full roundness to deliver an urgent announcement from the perch.',
    imageUrl: '/assets/aistudio/IMG-20260531-WA0016_6d43ce5d.jpg',
    birdTag: 'coco',
    dateLabel: 'May 2026',
    objectPosition: 'object-[50%_55%]',
    likes: 67,
    visible: true,
    createdAt: '2026-05-31T12:00:00.000Z',
  },
  {
    id: 'photo-mico-hand-scritches',
    title: 'Cupped-Hand Scritches',
    caption: 'Melting straight into cozy chin scritches with sleepy eyes and soft cheek fluff.',
    imageUrl: '/assets/aistudio/20260814_152530_22f8dc87.jpg',
    birdTag: 'mico',
    dateLabel: 'Aug 2026',
    objectPosition: 'object-[50%_38%]',
    likes: 72,
    visible: true,
    createdAt: '2026-08-14T15:25:30.000Z',
  },
  {
    id: 'photo-mico-noir-portrait',
    title: 'Midnight Studio Mico',
    caption: 'Striking a dramatic dark-backdrop portrait with every snowy feather glowing.',
    imageUrl: '/assets/aistudio/20261224_112644_7844ea60.jpg',
    birdTag: 'mico',
    dateLabel: 'Dec 2026',
    objectPosition: 'object-[50%_28%]',
    likes: 54,
    visible: true,
    createdAt: '2026-12-24T11:26:44.000Z',
  },
  {
    id: 'photo-mico-head-tilt-crest',
    title: 'Curious Head-Tilt Check',
    caption: 'Tall crest perched straight up with the sweetest sideways glance by the bars.',
    imageUrl: '/assets/aistudio/20261224_112247_3e1c40a9.jpg',
    birdTag: 'mico',
    dateLabel: 'Dec 2026',
    objectPosition: 'object-[50%_24%]',
    likes: 49,
    visible: true,
    createdAt: '2026-12-24T11:22:47.000Z',
  },
  {
    id: 'photo-coco-cilantro-munch',
    title: 'Cilantro Crunch Time',
    caption: 'Fully locked in on a fresh green stem with happy rosy-cheek concentration.',
    imageUrl: '/assets/aistudio/20261222_122739_4fbd22bc.jpg',
    birdTag: 'coco',
    dateLabel: 'Dec 2026',
    objectPosition: 'object-[50%_30%]',
    likes: 63,
    visible: true,
    createdAt: '2026-12-22T12:27:39.000Z',
  },
  {
    id: 'photo-mico-stem-trophy',
    title: 'Green Stem Trophy',
    caption: 'Holding the crunchiest herb stem sideways like a proud little champion.',
    imageUrl: '/assets/aistudio/20261222_122621_b4e501f2.jpg',
    birdTag: 'mico',
    dateLabel: 'Dec 2026',
    objectPosition: 'object-[50%_30%]',
    likes: 57,
    visible: true,
    createdAt: '2026-12-22T12:26:21.000Z',
  },
  {
    id: 'photo-coco-studio-crest',
    title: 'Slate-Blue Studio Portrait',
    caption: 'Crisp crest, bright cheeks, and pure school-picture-day posture.',
    imageUrl: '/assets/aistudio/20261222_120623_e0d3566c.jpg',
    birdTag: 'coco',
    dateLabel: 'Dec 2026',
    objectPosition: 'object-[50%_25%]',
    likes: 68,
    visible: true,
    createdAt: '2026-12-22T12:06:23.000Z',
  },
  {
    id: 'photo-coco-bars-profile',
    title: 'Rosy Cheek Side Profile',
    caption: 'Peeking calmly through the cage bars with a swept-back golden crest.',
    imageUrl: '/assets/aistudio/20261222_115606_18730b57.jpg',
    birdTag: 'coco',
    dateLabel: 'Dec 2026',
    objectPosition: 'object-[50%_32%]',
    likes: 41,
    visible: true,
    createdAt: '2026-12-22T11:56:06.000Z',
  },
  {
    id: 'photo-mico-macro-eye',
    title: 'Close-Up Snack Witness',
    caption: 'Macro fluff, glossy dark eye, and one tiny green leaf crumb left on the beak.',
    imageUrl: '/assets/aistudio/20261220_100251_f4a26c9e.jpg',
    birdTag: 'mico',
    dateLabel: 'Dec 2026',
    objectPosition: 'object-[50%_36%]',
    likes: 60,
    visible: true,
    createdAt: '2026-12-20T10:02:51.000Z',
  },
  {
    id: 'photo-coco-cilantro-grin',
    title: 'Happy Greens Smile',
    caption: 'Caught mid-grin diving straight into a fresh bunch of leafy cilantro.',
    imageUrl: '/assets/aistudio/20261220_100135_391b6ade.jpg',
    birdTag: 'coco',
    dateLabel: 'Dec 2026',
    objectPosition: 'object-[50%_28%]',
    likes: 65,
    visible: true,
    createdAt: '2026-12-20T10:01:35.000Z',
  },
];

export const REMOVED_STOCK_GALLERY_PHOTO_IDS = new Set<string>([
  'photo-coco-portrait',
  'photo-coco-window',
  'photo-coco-clock',
]);

export const REMOVED_STOCK_GALLERY_PHOTO_URLS = new Set<string>([
  '/src/assets/images/coco_avatar_1796801797002.jpg',
  '/src/assets/images/coco_banner_happy_1796801797278.jpg',
  '/src/assets/images/coco_shorts_perch_1796801797559.jpg',
]);

export function mergeMissingSeedGalleryPhotos(
  existing: GalleryPhoto[],
  seeds: GalleryPhoto[] = SEED_GALLERY_PHOTOS,
): GalleryPhoto[] {
  const withoutStock = existing.filter(
    (p) =>
      !REMOVED_STOCK_GALLERY_PHOTO_IDS.has(p.id) &&
      !REMOVED_STOCK_GALLERY_PHOTO_URLS.has(p.imageUrl.trim().toLowerCase()),
  );
  const seenIds = new Set(withoutStock.map((p) => p.id));
  const seenUrls = new Set(withoutStock.map((p) => p.imageUrl.trim().toLowerCase()));
  const additions = seeds.filter((seed) => {
    const normalizedUrl = seed.imageUrl.trim().toLowerCase();
    return !seenIds.has(seed.id) && !seenUrls.has(normalizedUrl);
  });
  return additions.length > 0 ? [...withoutStock, ...additions] : withoutStock;
}

export function filterGalleryPhotos(
  photos: GalleryPhoto[],
  filter: 'all' | GalleryBirdTag,
  includeHidden = false,
): GalleryPhoto[] {
  return photos.filter((photo) => {
    if (!includeHidden && !photo.visible) return false;
    if (filter === 'all') return true;
    return photo.birdTag === filter;
  });
}

export function getBirdTagLabel(tag: GalleryBirdTag): string {
  if (tag === 'coco') return 'Coco';
  if (tag === 'mico') return 'Mico';
  return 'Coco & Mico';
}

export function validateGalleryPhotoInput(raw: Record<string, unknown>):
  | {
      ok: true;
      data: {
        title: string;
        caption: string;
        imageUrl: string;
        birdTag: GalleryBirdTag;
        dateLabel: string;
      };
    }
  | { ok: false; error: string } {
  const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 80) : '';
  const caption = typeof raw.caption === 'string' ? raw.caption.trim().slice(0, 260) : '';
  const rawUrl = typeof raw.imageUrl === 'string' ? raw.imageUrl.trim() : '';
  const safeUrl = sanitizeSafeAssetUrl(rawUrl);
  const rawTag = typeof raw.birdTag === 'string' ? raw.birdTag : 'coco';
  const birdTag: GalleryBirdTag =
    rawTag === 'mico' || rawTag === 'duo' ? rawTag : 'coco';
  const dateLabel =
    typeof raw.dateLabel === 'string' && raw.dateLabel.trim()
      ? raw.dateLabel.trim().slice(0, 24)
      : '2026';

  if (title.length < 2) {
    return { ok: false, error: 'Add a short photo title (at least 2 characters).' };
  }
  if (!safeUrl) {
    return {
      ok: false,
      error: 'Provide a valid image URL (https://...) or upload a photo.',
    };
  }
  return {
    ok: true,
    data: {
      title,
      caption,
      imageUrl: safeUrl,
      birdTag,
      dateLabel,
    },
  };
}

export function validateWeeklyDigestScheduleInput(
  raw: Record<string, unknown>,
  fallback: WeeklyDigestSchedule,
): WeeklyDigestSchedule {
  const enabled = typeof raw.enabled === 'boolean' ? raw.enabled : fallback.enabled;
  const autoSend = typeof raw.autoSend === 'boolean' ? raw.autoSend : fallback.autoSend;
  const dayRaw = typeof raw.dayOfWeek === 'number' ? raw.dayOfWeek : fallback.dayOfWeek;
  const dayOfWeek = Number.isInteger(dayRaw) && dayRaw >= 0 && dayRaw <= 6
    ? dayRaw
    : fallback.dayOfWeek;
  const hourRaw = typeof raw.hourUtc === 'number' ? raw.hourUtc : fallback.hourUtc;
  const hourUtc = Number.isInteger(hourRaw) && hourRaw >= 0 && hourRaw <= 23
    ? hourRaw
    : fallback.hourUtc;
  const senderName =
    typeof raw.senderName === 'string' && raw.senderName.trim()
      ? raw.senderName.replace(/[\r\n\0]/g, '').trim().slice(0, 80)
      : fallback.senderName;
  const customNote =
    typeof raw.customNote === 'string'
      ? raw.customNote.replace(/[\0]/g, '').trim().slice(0, 400)
      : fallback.customNote;

  return {
    ...fallback,
    enabled,
    autoSend,
    dayOfWeek,
    hourUtc,
    senderName,
    customNote,
  };
}

const SIX_DAYS_MS = 6 * 24 * 60 * 60 * 1000;

export function isWeeklyDigestDue(
  schedule: WeeklyDigestSchedule,
  nowMs: number = Date.now(),
): boolean {
  if (!schedule.enabled) return false;
  const now = new Date(nowMs);
  const utcDay = now.getUTCDay();
  const utcHour = now.getUTCHours();
  if (utcDay !== schedule.dayOfWeek || utcHour < schedule.hourUtc) {
    return false;
  }
  const lastMarker = schedule.lastSentAt || schedule.lastRunAt;
  if (!lastMarker) return true;
  const parsed = Date.parse(lastMarker);
  if (!Number.isFinite(parsed)) return true;
  return nowMs - parsed >= SIX_DAYS_MS;
}

export function computeNextWeeklyDigestRun(
  schedule: WeeklyDigestSchedule,
  nowMs: number = Date.now(),
): string | null {
  if (!schedule.enabled) return null;
  const now = new Date(nowMs);
  const candidate = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate(),
      schedule.hourUtc,
      0,
      0,
      0,
    ),
  );
  const dayDiff = (schedule.dayOfWeek - now.getUTCDay() + 7) % 7;
  candidate.setUTCDate(candidate.getUTCDate() + dayDiff);
  if (candidate.getTime() <= nowMs) {
    candidate.setUTCDate(candidate.getUTCDate() + 7);
  }
  return candidate.toISOString();
}

export function sanitizeDigestDraft(
  raw: unknown,
  fallbackVideos: string[] = [],
  generatedBy: 'ai' | 'manual' = 'ai',
): WeeklyDigestDraft | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const cleanLine = (val: unknown, max: number) =>
    typeof val === 'string' ? val.replace(/[\r\n\0]+/g, ' ').trim().slice(0, max) : '';
  const cleanBlock = (val: unknown, max: number) =>
    typeof val === 'string' ? val.replace(/\0/g, '').trim().slice(0, max) : '';

  const subject = cleanLine(obj.subject, 120);
  const previewText = cleanLine(obj.previewText, 160);
  const wellbeingParagraph = cleanBlock(obj.wellbeingParagraph, 900);
  const videoUpdateParagraph = cleanBlock(obj.videoUpdateParagraph, 900);
  const closingParagraph = cleanBlock(obj.closingParagraph, 500);

  if (!subject || !wellbeingParagraph || !videoUpdateParagraph) {
    return null;
  }

  return {
    subject,
    previewText: previewText || subject,
    wellbeingParagraph,
    videoUpdateParagraph,
    closingParagraph: closingParagraph || 'With happy chirps,\nCoco & Mico',
    highlightedVideoTitles: fallbackVideos.slice(0, 4),
    generatedAt: new Date().toISOString(),
    generatedBy,
  };
}

export function getLatestVideoLinks(links: PortfolioLink[]): PortfolioLink[] {
  return links
    .filter((l) => l.visible && l.category === 'video')
    .slice(0, 4);
}

function escapeHtmlEmail(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function buildPlainTextDigestEmail(params: {
  draft: WeeklyDigestDraft;
  videos: PortfolioLink[];
  hubUrl: string;
  unsubscribeUrl: string;
  senderName: string;
}): string {
  const { draft, videos, hubUrl, unsubscribeUrl, senderName } = params;
  const videoLines = videos
    .filter((v) => isSafeHttpUrl(v.url))
    .map((v) => `• ${v.title}\n  ${v.url}`)
    .join('\n');

  return [
    draft.wellbeingParagraph,
    '',
    draft.videoUpdateParagraph,
    videoLines ? `\nLatest Uploads:\n${videoLines}` : '',
    '',
    draft.closingParagraph,
    '',
    isSafeHttpUrl(hubUrl) ? `Visit the Bio Hub: ${hubUrl}` : '',
    `— ${senderName}`,
    '',
    `Unsubscribe anytime: ${unsubscribeUrl}`,
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n')
    .trim();
}

export function buildSafeHtmlDigestEmail(params: {
  draft: WeeklyDigestDraft;
  videos: PortfolioLink[];
  hubUrl: string;
  unsubscribeUrl: string;
  senderName: string;
}): string {
  const { draft, videos, hubUrl, unsubscribeUrl, senderName } = params;
  const safeVideos = videos.filter((v) => isSafeHttpUrl(v.url));
  const videoListHtml = safeVideos.length
    ? `<div style="margin:20px 0;padding:16px;border-radius:12px;background:#242e1b;border:1px solid #3c4a2e;">
         <p style="margin:0 0 10px;font-size:12px;letter-spacing:0.06em;text-transform:uppercase;color:#b8c99d;">Latest Uploads</p>
         ${safeVideos
           .map(
             (v) =>
               `<p style="margin:8px 0;font-size:14px;line-height:1.45;">
                  <a href="${escapeHtmlEmail(v.url)}" style="color:#e9f0d8;text-decoration:underline;">${escapeHtmlEmail(v.title)}</a>
                </p>`,
           )
           .join('')}
       </div>`
    : '';

  const safeClosing = escapeHtmlEmail(draft.closingParagraph).replace(/\n/g, '<br />');
  const hubCta = isSafeHttpUrl(hubUrl)
    ? `<p style="margin:24px 0 8px;">
         <a href="${escapeHtmlEmail(hubUrl)}" style="display:inline-block;padding:10px 18px;border-radius:999px;background:#dde6c9;color:#1a2113;text-decoration:none;font-size:13px;font-weight:600;">Visit Coco's Bio Hub</a>
       </p>`
    : '';

  return `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#141a0f;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#eef2e6;">
    <div style="max-width:560px;margin:0 auto;background:#1d2516;border:1px solid #354229;border-radius:16px;padding:28px;">
      <p style="margin:0 0 6px;font-size:12px;color:#b8c99d;">Weekly Flock Check-In · ${escapeHtmlEmail(senderName)}</p>
      <h1 style="margin:0 0 18px;font-size:22px;line-height:1.3;color:#f5f8ee;font-family:Georgia,serif;">${escapeHtmlEmail(draft.subject)}</h1>
      <p style="margin:0 0 16px;font-size:15px;line-height:1.65;color:#e3ead5;">${escapeHtmlEmail(draft.wellbeingParagraph)}</p>
      <p style="margin:0 0 16px;font-size:15px;line-height:1.65;color:#e3ead5;">${escapeHtmlEmail(draft.videoUpdateParagraph)}</p>
      ${videoListHtml}
      <p style="margin:20px 0 0;font-size:15px;line-height:1.6;color:#d6dfc4;">${safeClosing}</p>
      ${hubCta}
      <hr style="margin:26px 0 14px;border:none;border-top:1px solid #334027;" />
      <p style="margin:0;font-size:12px;color:#98a883;">
        You're receiving this weekly note because you joined the Flock Updates list.
        <a href="${escapeHtmlEmail(unsubscribeUrl)}" style="color:#c9d8b0;text-decoration:underline;">Unsubscribe</a>
      </p>
    </div>
  </body>
</html>`;
}
