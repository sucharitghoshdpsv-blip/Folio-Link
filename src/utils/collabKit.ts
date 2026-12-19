import type {
  CollabInquiryType,
  LiveSocialPlatformMetric,
  PortfolioLink,
} from '../types/portfolio.ts';

export const COLLAB_TYPE_OPTIONS: Array<{
  id: CollabInquiryType;
  label: string;
  description: string;
}> = [
  {
    id: 'short-reel',
    label: 'Dedicated Short / Reel',
    description: 'Vertical 30–60s video tailored for YouTube Shorts & Instagram Reels.',
  },
  {
    id: 'video-integration',
    label: 'Full Video Integration',
    description: 'Natural mid-roll shoutout inside a weekly Coco & Mico YouTube episode.',
  },
  {
    id: 'product-feature',
    label: 'Product Feature / Gift',
    description: 'Organic reaction, unboxing, or bird-safe perch/toy showcase.',
  },
  {
    id: 'ambassador',
    label: 'Ongoing Partnership',
    description: 'Multi-post campaign across YouTube, Instagram, Threads, and Facebook.',
  },
];

export const COLLAB_BUDGET_OPTIONS: string[] = [
  'Gifted / Product Exchange',
  'Under $250',
  '$250 – $500',
  '$500 – $1,000',
  '$1,000+',
  'Open to Discuss',
];

export function isCollabKitLink(link: Pick<PortfolioLink, 'id' | 'title'>): boolean {
  if (link.id === 'link-coco-collabs') return true;
  return /collab\s+media\s+kit|sponsor\s*&\s*collab/i.test(link.title);
}

export function formatCompactReach(total: number): string {
  if (!Number.isFinite(total) || total <= 0) return '0';
  if (total >= 1_000_000) return `${(total / 1_000_000).toFixed(1).replace(/\.0$/, '')}M+`;
  if (total >= 1_000) return `${(total / 1_000).toFixed(1).replace(/\.0$/, '')}K+`;
  return total.toLocaleString();
}

export function computeTotalCrossPlatformReach(
  platforms: LiveSocialPlatformMetric[] | undefined,
): { totalFollowers: number; formatted: string; activeCount: number } {
  if (!platforms || platforms.length === 0) {
    return { totalFollowers: 0, formatted: '0', activeCount: 0 };
  }
  let totalFollowers = 0;
  let activeCount = 0;
  for (const p of platforms) {
    if (typeof p.followers === 'number' && Number.isFinite(p.followers) && p.followers >= 0) {
      totalFollowers += p.followers;
      activeCount += 1;
    }
  }
  return {
    totalFollowers,
    formatted: formatCompactReach(totalFollowers),
    activeCount,
  };
}

export interface ValidatedCollabInquiryInput {
  brandName: string;
  contactEmail: string;
  collabType: CollabInquiryType;
  budgetRange: string;
  message: string;
}

const VALID_COLLAB_TYPES = new Set<CollabInquiryType>([
  'short-reel',
  'video-integration',
  'product-feature',
  'ambassador',
]);

function stripControls(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

export function validateCollabInquiryInput(
  raw: Record<string, unknown> | undefined,
):
  | { ok: true; data: ValidatedCollabInquiryInput }
  | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Invalid inquiry submission.' };
  }

  const brandName = stripControls(raw.brandName, 120);
  const contactEmail = stripControls(raw.contactEmail, 254).toLowerCase();
  const collabTypeRaw = stripControls(raw.collabType, 40) as CollabInquiryType;
  const budgetRange = stripControls(raw.budgetRange, 80) || 'Open to Discuss';
  const message = stripControls(raw.message, 1500);

  if (brandName.length < 2) {
    return { ok: false, error: 'Please enter your name or brand name.' };
  }
  if (!contactEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
    return { ok: false, error: 'Please enter a valid contact email address.' };
  }
  if (!VALID_COLLAB_TYPES.has(collabTypeRaw)) {
    return { ok: false, error: 'Please select a collaboration type.' };
  }
  if (message.length < 10) {
    return { ok: false, error: 'Please share a short note about your collab idea (at least 10 characters).' };
  }

  return {
    ok: true,
    data: {
      brandName,
      contactEmail,
      collabType: collabTypeRaw,
      budgetRange,
      message,
    },
  };
}
