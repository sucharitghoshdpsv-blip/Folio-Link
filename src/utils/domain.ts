import { CustomDomainConfig, SeoConfig } from '../types/portfolio';

export const DEFAULT_CHANNEL_SLUG = 'coco_the_birb';

export interface SeoAuditResult {
  titleLength: number;
  titleOptimal: boolean;
  descriptionLength: number;
  descriptionOptimal: boolean;
  hasKeywords: boolean;
  canonicalReady: boolean;
  score: number;
}

export function sanitizeSlugInput(raw: string): string {
  return raw
    .trim()
    .replace(/^https?:\/\/[^/]+/i, '')
    .replace(/^\/+|\/+$/g, '')
    .replace(/\s+/g, '_')
    .replace(/[^a-zA-Z0-9-_@]/g, '');
}

export function validateChannelSlug(slug: string): {
  valid: boolean;
  sanitized: string;
  error?: string;
} {
  const sanitized = sanitizeSlugInput(slug);
  if (!sanitized || sanitized.replace(/^@/, '').length < 2) {
    return {
      valid: false,
      sanitized,
      error: 'Enter a channel path slug (at least 2 characters, e.g. coco_the_birb).',
    };
  }
  return { valid: true, sanitized };
}

export function resolveSiteOrigin(fallbackOrigin?: string): string {
  if (fallbackOrigin && fallbackOrigin.trim()) {
    return fallbackOrigin.trim().replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin.replace(/\/+$/, '');
  }
  return 'http://localhost:3000';
}

export function buildShareUrl(
  config: Pick<CustomDomainConfig, 'slug'>,
  options?: { includeQrTracking?: boolean; fallbackOrigin?: string },
): string {
  const origin = resolveSiteOrigin(options?.fallbackOrigin);
  const slug = sanitizeSlugInput(config.slug) || DEFAULT_CHANNEL_SLUG;
  const full = `${origin}/${slug}`;
  if (options?.includeQrTracking) {
    return `${full}?src=qr`;
  }
  return full;
}

export function auditSeoConfig(
  seo: SeoConfig,
  domainConfig: Pick<CustomDomainConfig, 'slug'>,
): SeoAuditResult {
  const titleLength = seo.title.trim().length;
  const descriptionLength = seo.description.trim().length;
  const titleOptimal = titleLength >= 30 && titleLength <= 65;
  const descriptionOptimal = descriptionLength >= 110 && descriptionLength <= 165;
  const hasKeywords =
    seo.keywords
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean).length >= 3;
  const canonicalReady = validateChannelSlug(domainConfig.slug).valid;

  let score = 0;
  if (titleOptimal) score += 30;
  else if (titleLength >= 15) score += 15;

  if (descriptionOptimal) score += 30;
  else if (descriptionLength >= 50) score += 15;

  if (hasKeywords) score += 20;
  if (canonicalReady) score += 20;

  return {
    titleLength,
    titleOptimal,
    descriptionLength,
    descriptionOptimal,
    hasKeywords,
    canonicalReady,
    score,
  };
}
