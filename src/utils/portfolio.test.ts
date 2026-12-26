import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_DEMO_PASSCODE, SEED_PORTFOLIO_STATE } from '../data/seedPortfolio';
import { DeviceViewport } from '../types/portfolio';
import {
  computeAnalyticsSummary,
  detectDeviceCategory,
  exportAnalyticsCsv,
  recordLinkClick,
  recordPageView,
  recordSocialClick,
  resetAnalyticsCounters,
} from './analytics';
import { hashPasscode, validateNewPasscode, verifyPasscode } from './crypto';
import {
  auditSeoConfig,
  buildShareUrl,
  sanitizeSlugInput,
  validateChannelSlug,
} from './domain';
import {
  detectPlatformFromUrl,
  escapeHtml,
  isPrivateOrLoopbackIp,
  parseExtractedPageMetadata,
  sanitizeHrefUrl,
  sanitizeSafeAssetUrl,
  validateExternalDropUrl,
} from './linkExtractor';
import {
  createSignedOAuthState,
  verifySignedOAuthState,
} from './oauthState';
import {
  isWeeklySyncDue,
  mergeWeeklyYoutubeLinks,
  parseYoutubeRssEntries,
} from './youtubeFeed';
import {
  parseCompactMetricCount,
  parseFacebookPageHtml,
  parseInstagramProfileHtml,
  parseThreadsProfileHtml,
  parseYoutubeAboutHtml,
  parseYoutubeRssCommunityPosts,
  resolveSocialFollowerDisplay,
} from './socialSync';

test('detectDeviceCategory classifies mobile, foldable, tablet, and laptop widths accurately', () => {
  assert.equal(detectDeviceCategory(390), DeviceViewport.Mobile);
  assert.equal(detectDeviceCategory(680), DeviceViewport.Foldable);
  assert.equal(detectDeviceCategory(820), DeviceViewport.Tablet);
  assert.equal(detectDeviceCategory(1440), DeviceViewport.Laptop);
});

test('recordPageView, recordLinkClick, and recordSocialClick update totals and daily history', () => {
  const afterView = recordPageView(SEED_PORTFOLIO_STATE, DeviceViewport.Foldable, 'qr');
  assert.equal(afterView.analytics.totalViews, SEED_PORTFOLIO_STATE.analytics.totalViews + 1);
  assert.equal(afterView.analytics.qrScans, SEED_PORTFOLIO_STATE.analytics.qrScans + 1);
  assert.equal(
    afterView.analytics.deviceBreakdown[DeviceViewport.Foldable],
    SEED_PORTFOLIO_STATE.analytics.deviceBreakdown[DeviceViewport.Foldable] + 1,
  );

  const targetLinkId = SEED_PORTFOLIO_STATE.links[0].id;
  const afterClick = recordLinkClick(afterView, targetLinkId);
  assert.equal(afterClick.links[0].clicks, SEED_PORTFOLIO_STATE.links[0].clicks + 1);

  const targetSocialId = SEED_PORTFOLIO_STATE.socials[0].id;
  const afterSocial = recordSocialClick(afterClick, targetSocialId);
  assert.equal(afterSocial.socials[0].clicks, SEED_PORTFOLIO_STATE.socials[0].clicks + 1);

  const summary = computeAnalyticsSummary(
    afterSocial.analytics,
    afterSocial.links,
    afterSocial.socials,
  );
  assert.ok(summary.ctrPercent > 0);
  assert.equal(summary.topLinks.length, SEED_PORTFOLIO_STATE.links.length);
});

test('resetAnalyticsCounters zeroes views, clicks, and QR scans', () => {
  const reset = resetAnalyticsCounters(SEED_PORTFOLIO_STATE);
  assert.equal(reset.analytics.totalViews, 0);
  assert.equal(reset.analytics.qrScans, 0);
  assert.equal(
    reset.links.reduce((sum, l) => sum + l.clicks, 0),
    0,
  );
});

test('exportAnalyticsCsv emits header and daily rows', () => {
  const csv = exportAnalyticsCsv(SEED_PORTFOLIO_STATE);
  const lines = csv.split('\n');
  assert.equal(lines[0], 'Date,Label,Views,Clicks,QR Scans');
  assert.equal(lines.length, SEED_PORTFOLIO_STATE.analytics.dailyHistory.length + 1);
});

test('password hashing and verification work deterministically', async () => {
  const validDefault = await verifyPasscode(
    DEFAULT_DEMO_PASSCODE,
    SEED_PORTFOLIO_STATE.security.passcodeHash,
  );
  assert.equal(validDefault, true);

  const wrong = await verifyPasscode('wrong-pass', SEED_PORTFOLIO_STATE.security.passcodeHash);
  assert.equal(wrong, false);

  const newHash = await hashPasscode('studio-99');
  assert.equal(await verifyPasscode('studio-99', newHash), true);
  assert.equal(validateNewPasscode('12').valid, false);
  assert.equal(validateNewPasscode('valid-pass').valid, true);
});

test('channel slug sanitization, validation, and site-domain share URL formatting', () => {
  assert.equal(sanitizeSlugInput('/Coco_the_birb/'), 'Coco_the_birb');
  assert.equal(sanitizeSlugInput('https://example.com/@Coco_the_birb'), '@Coco_the_birb');
  assert.equal(validateChannelSlug('coco_the_birb').valid, true);
  assert.equal(validateChannelSlug('@').valid, false);

  const shareUrl = buildShareUrl(SEED_PORTFOLIO_STATE.customDomain, {
    fallbackOrigin: 'https://my-site.run.app',
  });
  assert.equal(shareUrl, 'https://my-site.run.app');

  const qrUrl = buildShareUrl(SEED_PORTFOLIO_STATE.customDomain, {
    includeQrTracking: true,
    fallbackOrigin: 'https://my-site.run.app',
  });
  assert.equal(qrUrl, 'https://my-site.run.app/?src=qr');
});

test('SEO audit scores optimal configuration at 100', () => {
  const audit = auditSeoConfig(SEED_PORTFOLIO_STATE.seo, SEED_PORTFOLIO_STATE.customDomain);
  assert.equal(audit.titleOptimal, true);
  assert.equal(audit.descriptionOptimal, true);
  assert.equal(audit.canonicalReady, true);
  assert.equal(audit.score, 100);
});

test('Link Dropper SSRF validation and metadata extraction handle YouTube and LinkMe profiles', () => {
  assert.equal(validateExternalDropUrl('http://127.0.0.1:8080').valid, false);
  assert.equal(validateExternalDropUrl('http://169.254.169.254/latest').valid, false);
  assert.equal(validateExternalDropUrl('javascript:alert(1)').valid, false);
  assert.equal(isPrivateOrLoopbackIp('192.168.1.5'), true);
  assert.equal(isPrivateOrLoopbackIp('8.8.8.8'), false);

  const ytInfo = detectPlatformFromUrl('https://www.youtube.com/@Coco_the_birb');
  assert.equal(ytInfo.platform, 'youtube');
  assert.equal(ytInfo.handle, '@Coco_the_birb');

  const linkmeHtml = `
    <html>
      <head>
        <title>Check out Coco the Birb (@coco_the_birb) on Linkme</title>
        <meta property="og:title" content="Check out Coco the Birb (@coco_the_birb) on Linkme" />
        <meta property="og:description" content="Discover Coco the Birb on LinkMe: Let Your inner birb out ;): Connect and see what they're passionate about." />
      </head>
      <body>
        <a href="https://www.instagram.com/ITS_COCOTHEBIRB">IG</a>
        <a href="https://www.youtube.com/@coco_the_birb">YT</a>
        <a href="mailto:cocothebirb.official@gmail.com">Email</a>
      </body>
    </html>
  `;

  const extracted = parseExtractedPageMetadata({
    url: 'https://link.me/coco_the_birb',
    html: linkmeHtml,
  });

  assert.equal(extracted.title, 'Coco the Birb');
  assert.equal(extracted.handle, '@coco_the_birb');
  assert.equal(extracted.subtitle, 'Let Your inner birb out ;)');
  assert.equal(extracted.detectedEmail, 'cocothebirb.official@gmail.com');
  assert.equal(extracted.detectedSocials.length, 3);
  assert.equal(extracted.detectedProfile?.name, 'Coco the Birb');
});

test('YouTube feed parser and weekly merge update recent Shorts and 1 video while keeping manual links', () => {
  const sampleXml = `
    <feed>
      <entry>
        <yt:videoId>shortNew1234</yt:videoId>
        <title>New Birb Dance #ytshorts</title>
        <link rel="alternate" href="https://www.youtube.com/shorts/shortNew1234" />
        <published>2026-12-09T06:00:00+00:00</published>
        <media:thumbnail url="https://i.ytimg.com/vi/shortNew1234/hqdefault.jpg" />
      </entry>
      <entry>
        <yt:videoId>fullVid98765</yt:videoId>
        <title>Weekly Cockatiel Vlog Episode 4</title>
        <link rel="alternate" href="https://www.youtube.com/watch?v=fullVid98765" />
        <published>2026-12-08T10:00:00+00:00</published>
        <media:thumbnail url="https://i.ytimg.com/vi/fullVid98765/hqdefault.jpg" />
      </entry>
    </feed>
  `;

  const entries = parseYoutubeRssEntries(sampleXml);
  assert.equal(entries.length, 2);
  assert.equal(entries[0].isShort, true);
  assert.equal(entries[1].isShort, false);

  assert.equal(isWeeklySyncDue('2026-12-01T00:00:00.000Z', Date.parse('2026-12-09T00:00:00.000Z')), true);
  assert.equal(isWeeklySyncDue('2026-12-08T00:00:00.000Z', Date.parse('2026-12-09T00:00:00.000Z')), false);

  const merged = mergeWeeklyYoutubeLinks(SEED_PORTFOLIO_STATE.links, {
    latestVideo: entries[1],
    recentShorts: [entries[0]],
    nowIso: '2026-12-09T08:00:00.000Z',
  });

  assert.equal(merged[0].id, 'link-yt-video-fullVid98765');
  assert.equal(merged[1].id, 'link-yt-short-shortNew1234');
  // Manual links remain preserved
  assert.ok(merged.some((l) => l.id === 'link-coco-linkme'));
  assert.ok(merged.some((l) => l.id === 'link-coco-collabs'));

  // Empty RSS Shorts list must NEVER wipe out existing Shorts
  const preservedAfterEmptyRss = mergeWeeklyYoutubeLinks(SEED_PORTFOLIO_STATE.links, {
    latestVideo: entries[1],
    recentShorts: [],
    nowIso: '2026-12-19T08:00:00.000Z',
  });
  const preservedShorts = preservedAfterEmptyRss.filter((l) => l.sourceTag === 'recent-short');
  assert.equal(preservedShorts.length, 4);
});

import {
  ALL_SAMPLE_ON_FLAGS,
  buildInsightsSnapshot,
  computeSetupProgress,
  DEFAULT_SAMPLE_FLAGS,
} from './insightsData';

test('computeSetupProgress calculates 17% initial progress and updates dynamically as steps complete', () => {
  const initial = computeSetupProgress(['setup-bio-hub']);
  assert.equal(initial.completedCount, 1);
  assert.equal(initial.totalCount, 6);
  assert.equal(initial.percent, 17);

  const half = computeSetupProgress([
    'setup-bio-hub',
    'setup-connect-socials',
    'setup-capture-contacts',
  ]);
  assert.equal(half.percent, 50);

  const full = computeSetupProgress([
    'setup-bio-hub',
    'setup-connect-socials',
    'setup-capture-contacts',
    'setup-share-qr',
    'setup-domain-seo',
    'setup-weekly-sync',
  ]);
  assert.equal(full.percent, 100);
});

test('buildInsightsSnapshot supports empty preview zero states, timeframe scaling, connected socials, and sample data toggles', () => {
  const emptySnap = buildInsightsSnapshot(
    SEED_PORTFOLIO_STATE,
    '7d',
    DEFAULT_SAMPLE_FLAGS,
    true,
  );
  assert.equal(emptySnap.kpi.views, 0);
  assert.equal(emptySnap.kpi.clicks, 0);
  assert.equal(emptySnap.kpi.newContacts, 0);
  assert.equal(emptySnap.activityPoints.length, 0);
  assert.equal(emptySnap.trafficSources.length, 0);
  assert.equal(emptySnap.clickedLinks.length, 0);
  assert.equal(emptySnap.contacts.length, 0);
  assert.equal(emptySnap.engagingPosts.length, 0);
  assert.equal(emptySnap.lifetime.clickRatePercent, 0);

  const sample7d = buildInsightsSnapshot(
    SEED_PORTFOLIO_STATE,
    '7d',
    ALL_SAMPLE_ON_FLAGS,
    false,
  );
  const sample30d = buildInsightsSnapshot(
    SEED_PORTFOLIO_STATE,
    '30d',
    ALL_SAMPLE_ON_FLAGS,
    false,
  );
  const sampleAll = buildInsightsSnapshot(
    SEED_PORTFOLIO_STATE,
    'all',
    ALL_SAMPLE_ON_FLAGS,
    false,
  );

  assert.equal(sample7d.activityPoints.length, 7);
  assert.equal(sample30d.activityPoints.length, 30);
  assert.ok(sample30d.kpi.views > sample7d.kpi.views);
  assert.ok(sampleAll.kpi.views > sample30d.kpi.views);
  assert.ok(sample7d.followerGrowth.every((f) => (f.followers ?? 0) > 0 && f.isSample));
  assert.ok(sample7d.engagingPosts.length >= 3);
  assert.ok(sample7d.engagingPosts.every((p) => p.isSample));
  assert.ok(sample7d.trafficSources.length >= 4);
  assert.ok(sample7d.clickedLinks.length >= 4);
  assert.equal(sample7d.deviceBreakdown.length, 4);
  assert.ok(sample7d.contacts.length >= 3);

  const liveSyncedState = {
    ...SEED_PORTFOLIO_STATE,
    insightsConfig: {
      planStatus: 'free-unlimited' as const,
      connectedSocialIds: ['youtube', 'threads', 'facebook'],
      completedChecklistIds: ['setup-bio-hub', 'setup-connect-socials'],
      feedbackSubmissions: [],
      liveSocialMetrics: {
        lastFetchedAt: '2026-12-09T08:05:00.000Z',
        platforms: [
          {
            id: 'youtube' as const,
            platform: 'youtube' as const,
            label: 'YouTube',
            handle: '@Coco_the_birb',
            profileUrl: 'https://www.youtube.com/@Coco_the_birb',
            followers: 8920,
            followersText: '8.92K subscribers',
            secondaryStatLabel: '522 videos · 1,332,659 channel views',
            status: 'live' as const,
            fetchedAt: '2026-12-09T08:05:00.000Z',
          },
          {
            id: 'threads' as const,
            platform: 'threads' as const,
            label: 'Threads',
            handle: '@its_cocothebirb',
            profileUrl: 'https://www.threads.net/@its_cocothebirb',
            followers: 46,
            followersText: '46 followers',
            secondaryStatLabel: '298 threads',
            status: 'live' as const,
            fetchedAt: '2026-12-09T08:05:00.000Z',
          },
          {
            id: 'facebook' as const,
            platform: 'facebook' as const,
            label: 'Facebook',
            handle: 'Coco the Birb',
            profileUrl: 'https://www.facebook.com/people/Cocco-Thebirb/61585544648042/',
            followers: 975,
            followersText: '975 followers',
            secondaryStatLabel: 'Live from Facebook Page',
            status: 'live' as const,
            fetchedAt: '2026-12-09T08:05:00.000Z',
          },
          {
            id: 'instagram' as const,
            platform: 'instagram' as const,
            label: 'Instagram',
            handle: '@its_cocothebirb',
            profileUrl: 'https://www.instagram.com/ITS_COCOTHEBIRB',
            followers: null,
            status: 'login_required' as const,
            statusNote: 'Instagram requires login to read public follower metrics',
            fetchedAt: '2026-12-09T08:05:00.000Z',
          },
        ],
        posts: [
          {
            id: 'live-yt-Oxwld8LZKKE',
            platform: 'youtube' as const,
            title: "Mico's Villian Arc has started 🗿😬 ... #ytshorts",
            publishedAt: '2026-12-08T12:00:00+00:00',
            publishedLabel: 'Dec 08 · YouTube Short',
            views: 1138,
            likes: 14,
            url: 'https://www.youtube.com/shorts/Oxwld8LZKKE',
            isShort: true,
          },
        ],
      },
    },
  };

  const liveOnly = buildInsightsSnapshot(
    liveSyncedState,
    '7d',
    DEFAULT_SAMPLE_FLAGS,
    false,
  );
  const ytGrowth = liveOnly.followerGrowth.find((f) => f.id === 'youtube');
  const threadsGrowth = liveOnly.followerGrowth.find((f) => f.id === 'threads');
  const fbGrowth = liveOnly.followerGrowth.find((f) => f.id === 'facebook');
  const igGrowth = liveOnly.followerGrowth.find((f) => f.id === 'instagram');

  assert.equal(ytGrowth?.connected, true);
  assert.equal(ytGrowth?.followers, 8920);
  assert.equal(ytGrowth?.isSample, false);
  assert.equal(threadsGrowth?.followers, 46);
  assert.equal(fbGrowth?.followers, 975);
  assert.equal(igGrowth?.followers, null);
  assert.equal(igGrowth?.status, 'login_required');
  assert.equal(liveOnly.engagingPosts.length, 1);
  assert.equal(liveOnly.engagingPosts[0].views, 1138);
  assert.equal(liveOnly.engagingPosts[0].likes, 14);
  assert.equal(liveOnly.engagingPosts[0].comments, null);
  assert.equal(liveOnly.engagingPosts[0].isSample, false);
});

test('socialSync parses real YouTube, Threads, Facebook, and Instagram login-wall responses', () => {
  assert.equal(parseCompactMetricCount('8.92K subscribers'), 8920);
  assert.equal(parseCompactMetricCount('1,332,659 views'), 1332659);

  const ytHtml = `
    <script>
      var ytInitialData = {"subscriberCountText":"8.92K subscribers","viewCountText":"1,332,659 views","videoCountText":"522 videos"};
    </script>
  `;
  const ytStats = parseYoutubeAboutHtml(ytHtml);
  assert.equal(ytStats.subscribers, 8920);
  assert.equal(ytStats.channelViews, 1332659);
  assert.equal(ytStats.videosCount, 522);
  assert.equal(ytStats.secondaryStatLabel, '522 videos · 1,332,659 channel views');

  const rssXml = `
    <feed>
      <entry>
        <yt:videoId>Oxwld8LZKKE</yt:videoId>
        <title>Mico&#39;s Villian Arc #ytshorts</title>
        <link rel="alternate" href="https://www.youtube.com/shorts/Oxwld8LZKKE" />
        <published>2026-12-08T10:00:00+00:00</published>
        <media:group>
          <media:thumbnail url="https://i.ytimg.com/vi/Oxwld8LZKKE/hqdefault.jpg" />
          <media:community>
            <media:starRating count="14" average="5.00" min="1" max="5" />
            <media:statistics views="1138" />
          </media:community>
        </media:group>
      </entry>
    </feed>
  `;
  const posts = parseYoutubeRssCommunityPosts(rssXml);
  assert.equal(posts.length, 1);
  assert.equal(posts[0].views, 1138);
  assert.equal(posts[0].likes, 14);
  assert.equal(posts[0].isShort, true);

  const threadsHtml = `<meta name="description" content="46 Followers • 298 Threads • Let your inner birb out♥️" />`;
  const threadsStats = parseThreadsProfileHtml(threadsHtml);
  assert.equal(threadsStats.status, 'live');
  assert.equal(threadsStats.followers, 46);
  assert.equal(threadsStats.secondaryStatLabel, '298 threads');

  const fbHtml = `<div>975 followers · 12 following</div>`;
  const fbStats = parseFacebookPageHtml(fbHtml);
  assert.equal(fbStats.status, 'live');
  assert.equal(fbStats.followers, 975);

  const fbEntityHtml = `<meta property="og:description" content="Cocco Thebirb - &#x30d5;&#x30a9;&#x30ed;&#x30ef;&#x30fc;975&#x4eba; &#xb7; 2,036&#x4eba;&#x304c;&#x8a71;&#x984c;&#x306b;" />`;
  const fbEntityStats = parseFacebookPageHtml(fbEntityHtml);
  assert.equal(fbEntityStats.status, 'live');
  assert.equal(fbEntityStats.followers, 975);
  assert.equal(fbEntityStats.secondaryStatLabel, '2,036 talking about this');

  const igLoginHtml = `<html><head><title>Login • Instagram</title></head></html>`;
  const igStats = parseInstagramProfileHtml(igLoginHtml);
  assert.equal(igStats.status, 'login_required');
  assert.equal(igStats.followers, null);
});

import { getVelarisPalette } from '../data/themes';
import { ThemeId } from '../types/portfolio';

test('getVelarisPalette supplies valid 6-char hex tokens for every theme in light and dark mode', () => {
  const hexRegex = /^#[0-9a-fA-F]{6}$/;
  for (const themeId of Object.values(ThemeId)) {
    for (const darkMode of [true, false]) {
      const palette = getVelarisPalette(themeId, darkMode);
      assert.match(palette.bg, hexRegex);
      assert.equal(palette.colors.length, 4);
      for (const c of palette.colors) {
        assert.match(c, hexRegex);
      }
      assert.ok(palette.speed > 0);
      assert.ok(palette.grain >= 0);
    }
  }
});

test('resolveSocialFollowerDisplay formats live counts, login_required status, syncing fallback, and skips email', () => {
  const samplePlatforms = [
    {
      id: 'youtube' as const,
      platform: 'youtube' as const,
      label: 'YouTube',
      handle: '@Coco_the_birb',
      profileUrl: 'https://www.youtube.com/@Coco_the_birb',
      followers: 8920,
      followersText: '8.92K subscribers',
      secondaryStatLabel: '522 videos',
      status: 'live' as const,
      fetchedAt: '2026-12-09T08:05:00.000Z',
    },
    {
      id: 'threads' as const,
      platform: 'threads' as const,
      label: 'Threads',
      handle: '@its_cocothebirb',
      profileUrl: 'https://www.threads.net/@its_cocothebirb',
      followers: 46,
      followersText: '46 followers',
      status: 'live' as const,
      fetchedAt: '2026-12-09T08:05:00.000Z',
    },
    {
      id: 'instagram' as const,
      platform: 'instagram' as const,
      label: 'Instagram',
      handle: '@its_cocothebirb',
      profileUrl: 'https://www.instagram.com/ITS_COCOTHEBIRB',
      followers: null,
      status: 'login_required' as const,
      statusNote: 'Instagram requires login to read public follower metrics',
      fetchedAt: '2026-12-09T08:05:00.000Z',
    },
  ];

  assert.equal(
    resolveSocialFollowerDisplay({ platform: 'email', label: 'Email' }, samplePlatforms),
    null,
  );

  const yt = resolveSocialFollowerDisplay({ platform: 'youtube', label: 'YouTube' }, samplePlatforms);
  assert.equal(yt?.text, '8.92K subscribers');
  assert.equal(yt?.isLive, true);

  const th = resolveSocialFollowerDisplay({ platform: 'threads', label: 'Threads' }, samplePlatforms);
  assert.equal(th?.text, '46 followers');
  assert.equal(th?.isLive, true);

  const ig = resolveSocialFollowerDisplay({ platform: 'instagram', label: 'Instagram' }, samplePlatforms);
  assert.equal(ig?.text, 'Login required');
  assert.equal(ig?.isLive, false);

  const syncing = resolveSocialFollowerDisplay({ platform: 'youtube', label: 'YouTube' }, []);
  assert.equal(syncing?.text, 'Syncing count…');
  assert.equal(syncing?.isLive, false);
});

import {
  buildInstagramAuthorizeUrl,
  parseInstagramGraphResponse,
} from './instagramGraph';

test('buildInstagramAuthorizeUrl generates valid Meta OAuth URL with required scopes and redirect_uri', () => {
  const urlString = buildInstagramAuthorizeUrl(
    '1234567890',
    'https://ais-dev-ozxat5xzpu55hq26hk7hyd-867490999412.asia-northeast1.run.app/auth/instagram/callback',
    'custom-state-token',
  );
  const parsed = new URL(urlString);
  assert.equal(parsed.origin, 'https://api.instagram.com');
  assert.equal(parsed.pathname, '/oauth/authorize');
  assert.equal(parsed.searchParams.get('client_id'), '1234567890');
  assert.equal(
    parsed.searchParams.get('redirect_uri'),
    'https://ais-dev-ozxat5xzpu55hq26hk7hyd-867490999412.asia-northeast1.run.app/auth/instagram/callback',
  );
  assert.equal(parsed.searchParams.get('response_type'), 'code');
  assert.equal(parsed.searchParams.get('state'), 'custom-state-token');
  assert.ok(parsed.searchParams.get('scope')?.includes('instagram_business_basic'));
});

test('parseInstagramGraphResponse extracts numbers, strings, and fallback usernames correctly', () => {
  const numericData = {
    id: '17841400000000',
    username: 'its_cocothebirb',
    account_type: 'BUSINESS',
    followers_count: 1250,
    media_count: 88,
    name: 'Coco the Birb',
  };
  const parsedNum = parseInstagramGraphResponse(numericData);
  assert.equal(parsedNum.id, '17841400000000');
  assert.equal(parsedNum.username, 'its_cocothebirb');
  assert.equal(parsedNum.accountType, 'BUSINESS');
  assert.equal(parsedNum.followersCount, 1250);
  assert.equal(parsedNum.mediaCount, 88);
  assert.equal(parsedNum.name, 'Coco the Birb');

  const stringData = {
    id: '99999999',
    name: 'Cockatiel Star',
    followers_count: '4500',
    media_count: '120',
  };
  const parsedStr = parseInstagramGraphResponse(stringData);
  assert.equal(parsedStr.username, 'Cockatiel Star');
  assert.equal(parsedStr.followersCount, 4500);
  assert.equal(parsedStr.mediaCount, 120);

  const fallbackData = {};
  const parsedFallback = parseInstagramGraphResponse(fallbackData);
  assert.equal(parsedFallback.username, 'Instagram User');
  assert.equal(parsedFallback.followersCount, null);
  assert.equal(parsedFallback.mediaCount, null);
});

import {
  buildSocialHoverProfileData,
  supportsSocialHoverPopup,
} from './socialHover';

test('supportsSocialHoverPopup enables YouTube, Instagram, Threads, and Facebook only, and maps live counts cleanly', () => {
  assert.equal(supportsSocialHoverPopup('youtube'), true);
  assert.equal(supportsSocialHoverPopup('instagram'), true);
  assert.equal(supportsSocialHoverPopup('threads'), true);
  assert.equal(supportsSocialHoverPopup('facebook'), true);
  assert.equal(supportsSocialHoverPopup('email'), false);

  const sampleMetrics = [
    {
      id: 'youtube' as const,
      platform: 'youtube' as const,
      label: 'YouTube',
      handle: '@Coco_the_birb',
      profileUrl: 'https://www.youtube.com/@Coco_the_birb',
      followers: 8920,
      followersText: '8.92K subscribers',
      secondaryStatLabel: '522 videos · 1,332,659 channel views',
      status: 'live' as const,
      fetchedAt: '2026-12-10T00:00:00.000Z',
    },
    {
      id: 'instagram' as const,
      platform: 'instagram' as const,
      label: 'Instagram',
      handle: '@its_cocothebirb',
      profileUrl: 'https://www.instagram.com/ITS_COCOTHEBIRB',
      followers: 1480,
      followersText: '1,480 followers',
      secondaryStatLabel: '95 posts',
      status: 'live' as const,
      fetchedAt: '2026-12-10T00:00:00.000Z',
    },
  ];

  const ytSocial = SEED_PORTFOLIO_STATE.socials.find((s) => s.platform === 'youtube')!;
  const ytHover = buildSocialHoverProfileData(
    ytSocial,
    SEED_PORTFOLIO_STATE.profile,
    sampleMetrics,
    false,
  );
  assert.equal(ytHover.followersDisplay, '8,920');
  assert.equal(ytHover.followersLabel, 'subscribers');
  assert.equal(ytHover.secondaryDisplay, '522');
  assert.equal(ytHover.secondaryLabel, 'videos');
  assert.equal(ytHover.ctaLabel, 'Subscribe +');
  assert.equal(ytHover.ctaUrl, 'https://www.youtube.com/@Coco_the_birb');
  assert.equal(ytHover.image, '/assets/aistudio/20260414_160438_1__57b99e71.jpg');

  const igSocial = SEED_PORTFOLIO_STATE.socials.find((s) => s.platform === 'instagram')!;
  const igHoverFollowing = buildSocialHoverProfileData(
    igSocial,
    SEED_PORTFOLIO_STATE.profile,
    sampleMetrics,
    true,
  );
  assert.equal(igHoverFollowing.followersDisplay, '1,481');
  assert.equal(igHoverFollowing.secondaryDisplay, '95');
  assert.equal(igHoverFollowing.secondaryLabel, 'posts');
  assert.equal(igHoverFollowing.followingLabel, 'Following ✓');
  assert.equal(igHoverFollowing.image, '/assets/aistudio/20250921_090634_15462edc.jpg');

  const thSocial = SEED_PORTFOLIO_STATE.socials.find((s) => s.platform === 'threads')!;
  const thHover = buildSocialHoverProfileData(thSocial, SEED_PORTFOLIO_STATE.profile, sampleMetrics);
  assert.equal(thHover.image, '/assets/aistudio/20261129_110359_819d5c30.jpg');

  const fbSocial = SEED_PORTFOLIO_STATE.socials.find((s) => s.platform === 'facebook')!;
  const fbHover = buildSocialHoverProfileData(fbSocial, SEED_PORTFOLIO_STATE.profile, sampleMetrics);
  assert.equal(fbHover.image, '/src/assets/images/coco_youtube_pfp.jpg');
});

import { HERO_GALLERY_SLIDES } from '../components/CocoScrollHero';

test('HERO_GALLERY_SLIDES provides non-empty local Coco gallery images without external CDN dependencies', () => {
  assert.ok(HERO_GALLERY_SLIDES.length >= 6);
  for (const slide of HERO_GALLERY_SLIDES) {
    assert.ok(slide.id);
    assert.ok(slide.title);
    assert.ok(slide.src.startsWith('/assets/') || slide.src.startsWith('/src/assets/'));
  }
});

import { getLiquidGlassThemeConfig } from '../data/themes';

test('getLiquidGlassThemeConfig maps every theme in light and dark mode to valid accent and foreground hex tokens', () => {
  const hexRegex = /^#[0-9a-fA-F]{6}$/;
  for (const themeId of Object.values(ThemeId)) {
    for (const darkMode of [true, false]) {
      const cfg = getLiquidGlassThemeConfig(themeId, darkMode);
      assert.match(cfg.accentHex, hexRegex);
      assert.match(cfg.foregroundHex, hexRegex);
    }
  }
  assert.notEqual(
    getLiquidGlassThemeConfig(ThemeId.Botanical, true).accentHex,
    getLiquidGlassThemeConfig(ThemeId.Cyberpunk, true).accentHex,
  );
  assert.notEqual(
    getLiquidGlassThemeConfig(ThemeId.Pastel, false).accentHex,
    getLiquidGlassThemeConfig(ThemeId.Retro, false).accentHex,
  );
});

test('security helpers block IPv6-mapped IPv4/CGNAT SSRF, unsafe URL schemes, XSS characters, and OAuth state replay', () => {
  // IPv6-mapped IPv4 (dotted + hex normalized) and CGNAT blocking
  assert.equal(isPrivateOrLoopbackIp('::ffff:127.0.0.1'), true);
  assert.equal(isPrivateOrLoopbackIp('[::ffff:7f00:1]'), true);
  assert.equal(isPrivateOrLoopbackIp('::ffff:a9fe:a9fe'), true);
  assert.equal(isPrivateOrLoopbackIp('100.64.0.1'), true);
  assert.equal(isPrivateOrLoopbackIp('::ffff:8.8.8.8'), false);

  assert.equal(validateExternalDropUrl('http://[::ffff:127.0.0.1]/admin').valid, false);
  assert.equal(validateExternalDropUrl('https://user:pass@example.com').valid, false);
  assert.equal(validateExternalDropUrl('http://internal-service.local').valid, false);
  assert.equal(validateExternalDropUrl('https://www.youtube.com/@Coco_the_birb').valid, true);

  // URL scheme & asset path sanitization
  assert.equal(sanitizeHrefUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeHrefUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(sanitizeHrefUrl('mailto:test@example.com\r\nbcc:evil@example.com'), null);
  assert.equal(sanitizeHrefUrl('https://www.youtube.com/@Coco_the_birb'), 'https://www.youtube.com/@Coco_the_birb');
  assert.equal(sanitizeHrefUrl('mailto:cocothebirb.official@gmail.com'), 'mailto:cocothebirb.official@gmail.com');

  assert.equal(sanitizeSafeAssetUrl('/assets/aistudio/coco.jpg'), '/assets/aistudio/coco.jpg');
  assert.equal(sanitizeSafeAssetUrl('/assets/../etc/passwd'), null);
  assert.equal(sanitizeSafeAssetUrl('data:image/svg+xml,<svg onload=alert(1)>'), null);
  assert.equal(sanitizeSafeAssetUrl('data:image/jpeg;base64,abc<script>alert(1)</script>'), null);
  assert.equal(sanitizeSafeAssetUrl('data:image/png;base64,iVBORw0KGgoAAAANSUhEUg=='), 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==');

  // HTML escaping
  assert.equal(
    escapeHtml('<img src=x onerror="alert(1)">'),
    '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;',
  );

  // Signed single-use OAuth state verification
  const secret = 'test-signing-secret-0123456789abcdef';
  const consumed = new Map<string, number>();
  const signedState = createSignedOAuthState(secret, 60_000);
  assert.equal(verifySignedOAuthState('folio-ig-auth', secret, consumed), false);
  assert.equal(verifySignedOAuthState(`${signedState}tamper`, secret, consumed), false);
  assert.equal(verifySignedOAuthState(signedState, secret, consumed), true);
  // Single-use nonce replay is rejected on second attempt
  assert.equal(verifySignedOAuthState(signedState, secret, consumed), false);
});

