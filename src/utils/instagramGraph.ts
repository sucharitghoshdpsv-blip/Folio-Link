/**
 * Instagram Graph API & Meta OAuth Integration utilities
 * Supports both Instagram Graph API (for Creator / Business accounts)
 * and Instagram Basic Display / Login for Professionals.
 */

export interface InstagramGraphProfileData {
  id: string;
  username: string;
  accountType?: string;
  followersCount: number | null;
  mediaCount: number | null;
  name?: string;
  profilePictureUrl?: string;
}

export function buildInstagramAuthorizeUrl(
  appId: string,
  redirectUri: string,
  stateParam = 'folio-ig-auth',
): string {
  const cleanAppId = appId.trim();
  const cleanRedirect = redirectUri.trim();

  // Using Instagram Business / Professional scopes
  const params = new URLSearchParams({
    enable_fb_login: '0',
    force_authentication: '1',
    client_id: cleanAppId,
    redirect_uri: cleanRedirect,
    response_type: 'code',
    scope: 'instagram_business_basic,instagram_business_manage_messages,instagram_business_manage_comments,instagram_business_content_publish',
    state: stateParam,
  });

  return `https://api.instagram.com/oauth/authorize?${params.toString()}`;
}

export function parseInstagramGraphResponse(data: Record<string, unknown>): InstagramGraphProfileData {
  const id = typeof data.id === 'string' ? data.id : '';
  const username = typeof data.username === 'string' ? data.username : (typeof data.name === 'string' ? data.name : 'Instagram User');
  const accountType = typeof data.account_type === 'string' ? data.account_type : undefined;

  let followersCount: number | null = null;
  if (typeof data.followers_count === 'number' && Number.isFinite(data.followers_count)) {
    followersCount = data.followers_count;
  } else if (typeof data.followers_count === 'string') {
    const parsed = Number.parseInt(data.followers_count, 10);
    if (Number.isFinite(parsed)) followersCount = parsed;
  }

  let mediaCount: number | null = null;
  if (typeof data.media_count === 'number' && Number.isFinite(data.media_count)) {
    mediaCount = data.media_count;
  } else if (typeof data.media_count === 'string') {
    const parsed = Number.parseInt(data.media_count, 10);
    if (Number.isFinite(parsed)) mediaCount = parsed;
  }

  const name = typeof data.name === 'string' ? data.name : undefined;
  const profilePictureUrl = typeof data.profile_picture_url === 'string' ? data.profile_picture_url : undefined;

  return {
    id,
    username,
    accountType,
    followersCount,
    mediaCount,
    name,
    profilePictureUrl,
  };
}

export async function fetchInstagramGraphProfile(
  accessToken: string,
  userId = 'me',
): Promise<InstagramGraphProfileData> {
  const token = accessToken.trim();
  if (!token) {
    throw new Error('Access token is required');
  }

  // 1. Try Instagram Graph API endpoint: https://graph.instagram.com/v21.0/{user_id}
  const igGraphUrl = `https://graph.instagram.com/v21.0/${encodeURIComponent(userId)}?fields=id,username,account_type,media_count,followers_count&access_token=${encodeURIComponent(token)}`;

  const res = await fetch(igGraphUrl, {
    headers: { Accept: 'application/json' },
  });

  if (res.ok) {
    const json = (await res.json()) as Record<string, unknown>;
    return parseInstagramGraphResponse(json);
  }

  // 2. If Instagram Graph fails or is a Facebook Page Token, fallback to graph.facebook.com
  const fbGraphUrl = `https://graph.facebook.com/v21.0/${encodeURIComponent(userId)}?fields=id,username,followers_count,media_count,name&access_token=${encodeURIComponent(token)}`;
  const fbRes = await fetch(fbGraphUrl, {
    headers: { Accept: 'application/json' },
  });

  if (fbRes.ok) {
    const fbJson = (await fbRes.json()) as Record<string, unknown>;
    return parseInstagramGraphResponse(fbJson);
  }

  const errorText = await res.text();
  let errorMsg = 'Failed to fetch Instagram profile data';
  try {
    const parsed = JSON.parse(errorText) as { error?: { message?: string } };
    if (parsed.error?.message) {
      errorMsg = parsed.error.message;
    }
  } catch {
    // Keep generic msg
  }

  throw new Error(`Instagram Graph API error: ${errorMsg}`);
}

export async function exchangeInstagramCodeForToken(
  code: string,
  appId: string,
  appSecret: string,
  redirectUri: string,
): Promise<{ accessToken: string; userId?: string }> {
  const form = new URLSearchParams({
    client_id: appId.trim(),
    client_secret: appSecret.trim(),
    grant_type: 'authorization_code',
    redirect_uri: redirectUri.trim(),
    code: code.trim(),
  });

  const res = await fetch('https://api.instagram.com/oauth/access_token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Instagram token exchange failed: ${errText}`);
  }

  const data = (await res.json()) as { access_token?: string; user_id?: string | number };
  if (!data.access_token) {
    throw new Error('No access_token returned by Instagram OAuth');
  }

  const shortLivedToken = data.access_token;
  const userId = data.user_id ? String(data.user_id) : undefined;

  // Try to exchange for long-lived token (valid for 60 days)
  try {
    const longLived = await exchangeLongLivedInstagramToken(shortLivedToken, appSecret);
    return { accessToken: longLived, userId };
  } catch {
    // Use short-lived token if long-lived exchange unsupported
    return { accessToken: shortLivedToken, userId };
  }
}

export async function exchangeLongLivedInstagramToken(
  shortLivedToken: string,
  appSecret: string,
): Promise<string> {
  const url = `https://graph.instagram.com/access_token?grant_type=ig_exchange_token&client_secret=${encodeURIComponent(appSecret.trim())}&access_token=${encodeURIComponent(shortLivedToken.trim())}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error('Failed to exchange for long-lived Instagram token');
  }
  const data = (await res.json()) as { access_token?: string };
  if (!data.access_token) {
    throw new Error('No long-lived access token in response');
  }
  return data.access_token;
}
