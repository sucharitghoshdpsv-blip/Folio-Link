import test from 'node:test';
import assert from 'node:assert/strict';
import { parseYoutubeEmbedInfo } from './youtubeEmbed';
import {
  computeTotalCrossPlatformReach,
  formatCompactReach,
  isCollabKitLink,
  validateCollabInquiryInput,
} from './collabKit';

test('parseYoutubeEmbedInfo parses standard videos, Shorts, youtu.be, and rejects unsafe/non-video URLs', () => {
  const video = parseYoutubeEmbedInfo('https://www.youtube.com/watch?v=fZlRTpsBIAE');
  assert.ok(video);
  assert.equal(video.videoId, 'fZlRTpsBIAE');
  assert.equal(video.isShort, false);
  assert.ok(video.embedUrl.startsWith('https://www.youtube-nocookie.com/embed/fZlRTpsBIAE?'));
  assert.equal(video.watchUrl, 'https://www.youtube.com/watch?v=fZlRTpsBIAE');

  const short = parseYoutubeEmbedInfo('https://www.youtube.com/shorts/Oxwld8LZKKE');
  assert.ok(short);
  assert.equal(short.videoId, 'Oxwld8LZKKE');
  assert.equal(short.isShort, true);
  assert.ok(short.embedUrl.startsWith('https://www.youtube-nocookie.com/embed/Oxwld8LZKKE?'));
  assert.equal(short.watchUrl, 'https://www.youtube.com/shorts/Oxwld8LZKKE');

  const shortHost = parseYoutubeEmbedInfo('https://youtu.be/-8YWZ57KOO4');
  assert.ok(shortHost);
  assert.equal(shortHost.videoId, '-8YWZ57KOO4');

  // Channel URL, non-YouTube URL, javascript scheme, and invalid ID must return null
  assert.equal(parseYoutubeEmbedInfo('https://www.youtube.com/@Coco_the_birb'), null);
  assert.equal(parseYoutubeEmbedInfo('https://www.instagram.com/ITS_COCOTHEBIRB'), null);
  assert.equal(parseYoutubeEmbedInfo('javascript:alert(1)'), null);
  assert.equal(parseYoutubeEmbedInfo('https://www.youtube.com/watch?v=bad'), null);
});

test('collabKit helpers calculate reach, identify media kit links, and validate inquiries strictly', () => {
  assert.equal(formatCompactReach(0), '0');
  assert.equal(formatCompactReach(46), '46');
  assert.equal(formatCompactReach(13975), '14K+');
  assert.equal(formatCompactReach(1_250_000), '1.3M+');

  const reach = computeTotalCrossPlatformReach([
    {
      id: 'youtube',
      platform: 'youtube',
      label: 'YouTube',
      handle: '@Coco_the_birb',
      profileUrl: 'https://www.youtube.com/@Coco_the_birb',
      followers: 9070,
      status: 'live',
      fetchedAt: '2026-12-19T00:00:00.000Z',
    },
    {
      id: 'instagram',
      platform: 'instagram',
      label: 'Instagram',
      handle: '@its_cocothebirb',
      profileUrl: 'https://www.instagram.com/ITS_COCOTHEBIRB',
      followers: 3800,
      status: 'live',
      fetchedAt: '2026-12-19T00:00:00.000Z',
    },
    {
      id: 'threads',
      platform: 'threads',
      label: 'Threads',
      handle: '@its_cocothebirb',
      profileUrl: 'https://www.threads.net/@its_cocothebirb',
      followers: null,
      status: 'unavailable',
      fetchedAt: '2026-12-19T00:00:00.000Z',
    },
  ]);
  assert.equal(reach.totalFollowers, 12870);
  assert.equal(reach.activeCount, 2);
  assert.equal(reach.formatted, '12.9K+');

  assert.equal(isCollabKitLink({ id: 'link-coco-collabs', title: 'Anything' }), true);
  assert.equal(isCollabKitLink({ id: 'custom-1', title: 'Sponsor & Collab Media Kit' }), true);
  assert.equal(isCollabKitLink({ id: 'custom-2', title: 'Latest Video' }), false);

  const valid = validateCollabInquiryInput({
    brandName: '  Perch & Seed Co. ',
    contactEmail: 'BRAND@example.com ',
    collabType: 'short-reel',
    budgetRange: '$250 – $500',
    message: 'Would love to send Coco our organic millet perch for a Short!',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.brandName, 'Perch & Seed Co.');
    assert.equal(valid.data.contactEmail, 'brand@example.com');
  }

  assert.equal(
    validateCollabInquiryInput({
      brandName: 'A',
      contactEmail: 'brand@example.com',
      collabType: 'short-reel',
      message: 'Valid message length here',
    }).ok,
    false,
  );
  assert.equal(
    validateCollabInquiryInput({
      brandName: 'SeedCo',
      contactEmail: 'not-an-email',
      collabType: 'short-reel',
      message: 'Valid message length here',
    }).ok,
    false,
  );
  assert.equal(
    validateCollabInquiryInput({
      brandName: 'SeedCo',
      contactEmail: 'brand@example.com',
      collabType: 'invalid-type',
      message: 'Valid message length here',
    }).ok,
    false,
  );
  assert.equal(
    validateCollabInquiryInput({
      brandName: 'SeedCo',
      contactEmail: 'brand@example.com',
      collabType: 'product-feature',
      message: 'Too short',
    }).ok,
    false,
  );
});
