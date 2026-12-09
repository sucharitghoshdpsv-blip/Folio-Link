import type { ExtractedLinkData, LinkCategory, SocialPlatform } from '../types/portfolio.ts';

const PRIVATE_HOSTNAMES = new Set([
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  '::1',
  '[::1]',
  'metadata.google.internal',
]);

export function isPrivateOrLoopbackIp(ip: string): boolean {
  const clean = ip.replace(/^\[|\]$/g, '').toLowerCase();
  if (clean === '::1' || clean === '0:0:0:0:0:0:0:1' || clean === '::') {
    return true;
  }
  if (clean.startsWith('fe80:') || clean.startsWith('fc') || clean.startsWith('fd')) {
    return true;
  }
  const v4Match = clean.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!v4Match) return false;
  const [, a, b] = v4Match.map(Number);
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
}

export function validateExternalDropUrl(rawUrl: string): {
  valid: boolean;
  normalizedUrl: string;
  error?: string;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, normalizedUrl: '', error: 'Paste a webpage or social URL to extract.' };
  }
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { valid: false, normalizedUrl: '', error: 'Only http:// and https:// URLs are supported.' };
    }
    const host = parsed.hostname.toLowerCase();
    if (PRIVATE_HOSTNAMES.has(host) || isPrivateOrLoopbackIp(host)) {
      return { valid: false, normalizedUrl: '', error: 'Local or private network URLs cannot be fetched.' };
    }
    return { valid: true, normalizedUrl: parsed.toString() };
  } catch {
    return { valid: false, normalizedUrl: '', error: 'Enter a valid web address (e.g. https://www.youtube.com/@Coco_the_birb).' };
  }
}

export function sanitizeHrefUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .trim();
}

function extractMetaAttribute(html: string, key: string): string {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const patternA = new RegExp(
    `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']*)["'][^>]*>`,
    'i',
  );
  const patternB = new RegExp(
    `<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${escaped}["'][^>]*>`,
    'i',
  );
  const match = html.match(patternA) || html.match(patternB);
  return match?.[1] ? decodeHtmlEntities(match[1]) : '';
}

function extractTitleTag(html: string): string {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return match?.[1] ? decodeHtmlEntities(match[1].replace(/\s+/g, ' ')) : '';
}

export function detectPlatformFromUrl(urlStr: string): {
  platform: SocialPlatform | 'web';
  label: string;
  category: LinkCategory;
  handle: string;
} {
  try {
    const parsed = new URL(urlStr);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const pathParts = parsed.pathname.split('/').filter(Boolean);

    if (host === 'youtube.com' || host === 'youtu.be' || host === 'm.youtube.com') {
      const handlePart = pathParts.find((p) => p.startsWith('@')) || '';
      const isShort = pathParts.includes('shorts');
      const isVideo = host === 'youtu.be' || pathParts.includes('watch') || isShort;
      return {
        platform: 'youtube',
        label: isShort ? 'YouTube Short' : isVideo ? 'YouTube Video' : 'YouTube Channel',
        category: isVideo ? 'video' : 'social',
        handle: handlePart,
      };
    }
    if (host === 'instagram.com') {
      return {
        platform: 'instagram',
        label: 'Instagram',
        category: 'social',
        handle: pathParts[0] ? `@${pathParts[0].replace(/^@/, '')}` : '',
      };
    }
    if (host === 'threads.net' || host === 'threads.com') {
      return {
        platform: 'threads',
        label: 'Threads',
        category: 'social',
        handle: pathParts[0] ? `@${pathParts[0].replace(/^@/, '')}` : '',
      };
    }
    if (host === 'facebook.com' || host === 'fb.com') {
      return {
        platform: 'facebook',
        label: 'Facebook',
        category: 'social',
        handle: pathParts[1] || pathParts[0] || '',
      };
    }
    if (host === 'github.com') {
      return {
        platform: 'github',
        label: 'GitHub',
        category: 'open-source',
        handle: pathParts[0] ? `@${pathParts[0]}` : '',
      };
    }
    if (host === 'x.com' || host === 'twitter.com') {
      return {
        platform: 'x',
        label: 'X / Twitter',
        category: 'social',
        handle: pathParts[0] ? `@${pathParts[0].replace(/^@/, '')}` : '',
      };
    }
    if (host === 'linkedin.com') {
      return {
        platform: 'linkedin',
        label: 'LinkedIn',
        category: 'social',
        handle: pathParts.slice(0, 2).join('/'),
      };
    }
    if (host === 'dribbble.com') {
      return {
        platform: 'dribbble',
        label: 'Dribbble',
        category: 'work',
        handle: pathParts[0] || '',
      };
    }
    if (host === 'link.me') {
      return {
        platform: 'web',
        label: 'LinkMe Profile',
        category: 'social',
        handle: pathParts[0] ? `@${pathParts[0]}` : '',
      };
    }

    return {
      platform: 'web',
      label: host,
      category: 'work',
      handle: '',
    };
  } catch {
    return {
      platform: 'web',
      label: 'Web Link',
      category: 'work',
      handle: '',
    };
  }
}

export function extractSocialLinksFromHtml(
  html: string,
): ExtractedLinkData['detectedSocials'] {
  const hrefMatches = html.match(/https?:\/\/[^\s"'<>]+|mailto:[^\s"'<>]+/gi) ?? [];
  const seen = new Set<string>();
  const results: ExtractedLinkData['detectedSocials'] = [];

  for (const raw of hrefMatches) {
    const clean = sanitizeHrefUrl(raw.replace(/[),.;]+$/, ''));
    if (!clean) continue;

    if (clean.startsWith('mailto:')) {
      const addr = clean.replace(/^mailto:/i, '').split('?')[0];
      if (addr && !seen.has(`email:${addr}`)) {
        seen.add(`email:${addr}`);
        results.push({
          platform: 'email',
          label: 'Email',
          handle: addr,
          url: `mailto:${addr}`,
        });
      }
      continue;
    }

    const detected = detectPlatformFromUrl(clean);
    if (
      detected.platform !== 'web' &&
      detected.handle &&
      !clean.includes('/signup') &&
      !clean.includes('/sharer')
    ) {
      const key = `${detected.platform}:${detected.handle.toLowerCase()}`;
      if (!seen.has(key)) {
        seen.add(key);
        results.push({
          platform: detected.platform,
          label: detected.label.replace(/ Channel| Video| Short/g, ''),
          handle: detected.handle,
          url: clean,
        });
      }
    }
  }

  return results.slice(0, 8);
}

export function parseExtractedPageMetadata(options: {
  url: string;
  html: string;
  oembed?: { title?: string; author_name?: string; thumbnail_url?: string } | null;
}): ExtractedLinkData {
  const { url, html, oembed } = options;
  const info = detectPlatformFromUrl(url);

  const rawOgTitle = extractMetaAttribute(html, 'og:title') || extractMetaAttribute(html, 'twitter:title');
  const rawDocTitle = extractTitleTag(html);
  const rawDescription =
    extractMetaAttribute(html, 'og:description') ||
    extractMetaAttribute(html, 'twitter:description') ||
    extractMetaAttribute(html, 'description');
  const siteName = extractMetaAttribute(html, 'og:site_name') || info.label;
  const ogImage = sanitizeHrefUrl(extractMetaAttribute(html, 'og:image') || '') ?? undefined;

  let cleanTitle = oembed?.title || rawOgTitle || rawDocTitle || info.label;
  cleanTitle = cleanTitle
    .replace(/\s*-\s*YouTube$/i, '')
    .replace(/^Check out\s+/i, '')
    .replace(/\s+on Linkme$/i, '')
    .trim();

  let detectedHandle = info.handle;
  const handleInTitle = cleanTitle.match(/\(@([a-zA-Z0-9._-]+)\)/);
  if (handleInTitle?.[1]) {
    detectedHandle = `@${handleInTitle[1]}`;
    cleanTitle = cleanTitle.replace(/\s*\(@[a-zA-Z0-9._-]+\)/, '').trim();
  }

  let subtitle = rawDescription;
  if (!subtitle && oembed?.author_name) {
    subtitle = `By ${oembed.author_name} on ${siteName}`;
  }
  if (!subtitle) {
    subtitle = `Opened from ${siteName}`;
  }

  // Clean LinkMe wrapper phrasing if present
  let cleanBio = subtitle;
  const linkmeMatch = subtitle.match(/Discover .+ on LinkMe:\s*(.+?):\s*Connect and see/i);
  if (linkmeMatch?.[1]) {
    cleanBio = linkmeMatch[1].trim();
  }

  const detectedSocials = extractSocialLinksFromHtml(html);
  const emailEntry = detectedSocials.find((s) => s.platform === 'email');

  const isProfilePage =
    info.platform === 'youtube' && !url.includes('watch') && !url.includes('shorts') && !url.includes('youtu.be')
      ? true
      : url.includes('link.me/') || (info.platform !== 'web' && info.category === 'social');

  const metricLabel = oembed?.author_name
    ? `${info.label} · ${oembed.author_name}`
    : detectedHandle
      ? `${info.label} · ${detectedHandle}`
      : siteName;

  return {
    url,
    title: cleanTitle,
    subtitle: cleanBio,
    category: info.category,
    platform: info.platform,
    siteName,
    handle: detectedHandle,
    metricLabel,
    imageUrl: oembed?.thumbnail_url || ogImage,
    detectedEmail: emailEntry?.handle,
    detectedSocials,
    detectedProfile: isProfilePage
      ? {
          name: cleanTitle,
          handle: detectedHandle || undefined,
          bio: cleanBio,
          contactEmail: emailEntry?.handle,
        }
      : undefined,
  };
}
