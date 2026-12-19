export interface YoutubeEmbedInfo {
  videoId: string;
  isShort: boolean;
  embedUrl: string;
  watchUrl: string;
}

const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;

/**
 * Safely parses a YouTube video or Short URL into a privacy-enhanced
 * youtube-nocookie.com embed URL. Returns null for channels, playlists,
 * non-YouTube URLs, or malformed identifiers.
 */
export function parseYoutubeEmbedInfo(rawUrl: string): YoutubeEmbedInfo | null {
  const trimmed = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (!trimmed || /[\u0000-\u001f\u007f]/.test(trimmed)) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const parts = parsed.pathname.split('/').filter(Boolean);

  let videoId = '';
  let isShort = false;

  if (host === 'youtu.be') {
    videoId = parts[0] ?? '';
  } else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
    if (parts[0] === 'watch') {
      videoId = parsed.searchParams.get('v') ?? '';
    } else if (parts[0] === 'shorts' && parts[1]) {
      videoId = parts[1];
      isShort = true;
    } else if (parts[0] === 'embed' && parts[1]) {
      videoId = parts[1];
    } else if (parts[0] === 'live' && parts[1]) {
      videoId = parts[1];
    }
  } else {
    return null;
  }

  const cleanId = videoId.trim();
  if (!YOUTUBE_ID_RE.test(cleanId)) {
    return null;
  }

  const embedParams = new URLSearchParams({
    rel: '0',
    modestbranding: '1',
    autoplay: '1',
    playsinline: '1',
  });

  return {
    videoId: cleanId,
    isShort,
    embedUrl: `https://www.youtube-nocookie.com/embed/${cleanId}?${embedParams.toString()}`,
    watchUrl: isShort
      ? `https://www.youtube.com/shorts/${cleanId}`
      : `https://www.youtube.com/watch?v=${cleanId}`,
  };
}
