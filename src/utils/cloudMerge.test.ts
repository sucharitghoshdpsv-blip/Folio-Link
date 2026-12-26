import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_PORTFOLIO_STATE } from '../data/seedPortfolio';
import { DeviceViewport, ThemeId, type PortfolioState } from '../types/portfolio';
import {
  mergeFresherSocialPlatforms,
  mergeOwnerCloudIntoPortfolio,
  mergePublicCloudIntoPortfolio,
} from './cloudMerge';

test('mergePublicCloudIntoPortfolio applies cloud theme, links, and photos while keeping local security passcode', () => {
  const local: PortfolioState = {
    ...structuredClone(SEED_PORTFOLIO_STATE),
    theme: ThemeId.Botanical,
    darkMode: false,
  };

  const merged = mergePublicCloudIntoPortfolio(local, {
    hub: {
      theme: ThemeId.Minimalist,
      darkMode: true,
      profile: {
        ...local.profile,
        bio: 'Updated cloud bio for Coco and Mico',
      },
      links: [
        {
          ...local.links[0],
          title: 'Cloud Pin Link',
        },
      ],
    },
    galleryPhotos: [
      {
        id: 'cloud-photo-1',
        title: 'Cloud Perch',
        caption: 'Synced from Firestore',
        imageUrl: '/assets/aistudio/IMG_20250801_173839292_a12271dc.jpg',
        birdTag: 'coco',
        dateLabel: 'Aug 2025',
        likes: 99,
        visible: true,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ],
  });

  assert.equal(merged.theme, ThemeId.Minimalist);
  assert.equal(merged.darkMode, true);
  assert.equal(merged.profile.bio, 'Updated cloud bio for Coco and Mico');
  assert.equal(merged.links.length, 1);
  assert.equal(merged.links[0].title, 'Cloud Pin Link');
  assert.equal(merged.galleryPhotos?.length, 1);
  assert.equal(merged.galleryPhotos?.[0].likes, 99);
  assert.equal(merged.security.passcodeHash, local.security.passcodeHash);
});

test('mergeOwnerCloudIntoPortfolio deduplicates subscribers, preserves reviewed inquiries, and restores private analytics', () => {
  const base = structuredClone(SEED_PORTFOLIO_STATE);
  const local: PortfolioState = {
    ...base,
    links: base.links.map((l) => ({ ...l, clicks: 0 })),
    socials: base.socials.map((s) => ({ ...s, clicks: 0 })),
    analytics: {
      ...base.analytics,
      totalViews: 10,
      qrScans: 2,
      deviceBreakdown: {
        [DeviceViewport.Mobile]: 0,
        [DeviceViewport.Foldable]: 0,
        [DeviceViewport.Tablet]: 0,
        [DeviceViewport.Laptop]: 0,
      },
      subscribers: [
        {
          id: 'local-sub-1',
          email: 'fan@example.com',
          subscribedAt: '2026-02-01T00:00:00.000Z',
        },
      ],
      collabInquiries: [
        {
          id: 'inq-1',
          brandName: 'Avian Treats',
          contactEmail: 'brand@example.com',
          collabType: 'short-reel',
          budgetRange: '$500 - $1k',
          message: 'Collab pitch',
          submittedAt: '2026-02-02T00:00:00.000Z',
          status: 'new',
        },
      ],
    },
  };

  const merged = mergeOwnerCloudIntoPortfolio(local, {
    cloudSubscribers: [
      {
        id: 'cloud-sub-1',
        email: 'FAN@example.com',
        subscribedAt: '2026-02-03T00:00:00.000Z',
      },
      {
        id: 'cloud-sub-2',
        email: 'birbfan2@example.com',
        subscribedAt: '2026-02-04T00:00:00.000Z',
      },
    ],
    cloudInquiries: [
      {
        id: 'inq-1',
        brandName: 'Avian Treats',
        contactEmail: 'brand@example.com',
        collabType: 'short-reel',
        budgetRange: '$500 - $1k',
        message: 'Collab pitch',
        submittedAt: '2026-02-02T00:00:00.000Z',
        status: 'reviewed',
      },
    ],
    cloudPrivateAnalytics: {
      totalViews: 420,
      qrScans: 33,
      deviceBreakdown: {
        [DeviceViewport.Mobile]: 300,
        [DeviceViewport.Foldable]: 20,
        [DeviceViewport.Tablet]: 40,
        [DeviceViewport.Laptop]: 60,
      },
      linkClicks: {
        [local.links[0].id]: 87,
      },
      connectedSocialIds: ['youtube'],
      completedChecklistIds: ['setup-bio-hub', 'setup-connect-socials'],
    },
  });

  assert.equal(merged.analytics.totalViews, 420);
  assert.equal(merged.analytics.qrScans, 33);
  assert.equal(merged.analytics.deviceBreakdown[DeviceViewport.Mobile], 300);
  assert.equal(merged.analytics.subscribers.length, 2);
  assert.equal(merged.analytics.collabInquiries?.[0].status, 'reviewed');
  assert.equal(merged.links[0].clicks, 87);
  assert.ok(merged.insightsConfig?.connectedSocialIds.includes('youtube'));
  assert.ok(merged.insightsConfig?.completedChecklistIds.includes('setup-connect-socials'));
});

test('mergePublicCloudIntoPortfolio applies cloud visitor lock, passcodeHash, and hint when provided', () => {
  const local: PortfolioState = {
    ...structuredClone(SEED_PORTFOLIO_STATE),
  };
  const updatedHash = 'b'.repeat(64);

  const merged = mergePublicCloudIntoPortfolio(local, {
    hub: {
      security: {
        fullSiteLocked: true,
        passcodeHash: updatedHash,
        hint: 'Ask Coco for the new code',
        isDefaultDemoCode: false,
      },
    },
  });

  assert.equal(merged.security.fullSiteLocked, true);
  assert.equal(merged.security.passcodeHash, updatedHash);
  assert.equal(merged.security.hint, 'Ask Coco for the new code');
  assert.equal(merged.security.isDefaultDemoCode, false);
});

test('mergeFresherSocialPlatforms keeps newer server live counts while preserving newer cloud updates', () => {
  const localStats = [
    {
      id: 'youtube' as const,
      platform: 'youtube' as const,
      label: 'YouTube',
      handle: '@Coco_the_birb',
      profileUrl: 'https://www.youtube.com/@Coco_the_birb',
      followers: 9530,
      followersText: '9.53K subscribers',
      status: 'live' as const,
      fetchedAt: '2026-12-20T08:40:00.000Z',
    },
    {
      id: 'instagram' as const,
      platform: 'instagram' as const,
      label: 'Instagram',
      handle: '@its_cocothebirb',
      profileUrl: 'https://www.instagram.com/ITS_COCOTHEBIRB',
      followers: 3800,
      followersText: '3.8K+ followers',
      status: 'live' as const,
      fetchedAt: '2026-12-12T08:45:00.000Z',
    },
  ];

  const staleCloud = [
    {
      ...localStats[0],
      followers: 8920,
      followersText: '8.92K subscribers',
      fetchedAt: '2026-12-10T08:00:00.000Z',
    },
    {
      ...localStats[1],
      followers: 4210,
      followersText: '4,210 followers',
      fetchedAt: '2026-12-20T08:30:00.000Z',
    },
  ];

  const merged = mergeFresherSocialPlatforms(localStats, staleCloud);
  assert.equal(merged[0].followers, 9530);
  assert.equal(merged[1].followers, 4210);
});
