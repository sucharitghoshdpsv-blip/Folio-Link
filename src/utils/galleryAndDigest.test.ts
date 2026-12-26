import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPlainTextDigestEmail,
  buildSafeHtmlDigestEmail,
  computeNextWeeklyDigestRun,
  DEFAULT_WEEKLY_DIGEST_SCHEDULE,
  filterGalleryPhotos,
  isWeeklyDigestDue,
  mergeMissingSeedGalleryPhotos,
  sanitizeDigestDraft,
  SEED_GALLERY_PHOTOS,
  validateGalleryPhotoInput,
  validateWeeklyDigestScheduleInput,
} from './galleryAndDigest.ts';
import { sanitizeSafeAssetUrl } from './linkExtractor.ts';
import { wrappedDelta, wrap } from '../../components/ui/polaroid-line-carousel.tsx';
import type { PortfolioLink } from '../types/portfolio.ts';

test('filterGalleryPhotos filters by bird tag and excludes hidden photos by default', () => {
  const photos = [
    ...SEED_GALLERY_PHOTOS,
    {
      id: 'hidden-test',
      title: 'Hidden Birb',
      caption: '',
      imageUrl: '/assets/aistudio/20250921_090634_15462edc.jpg',
      birdTag: 'coco' as const,
      likes: 0,
      visible: false,
      createdAt: '2026-12-01T00:00:00.000Z',
    },
  ];

  const publicAll = filterGalleryPhotos(photos, 'all');
  assert.equal(publicAll.length, SEED_GALLERY_PHOTOS.length);
  assert.equal(
    publicAll.some((p) => p.id === 'hidden-test'),
    false,
  );

  const micoOnly = filterGalleryPhotos(photos, 'mico');
  assert.ok(micoOnly.length >= 2);
  assert.ok(micoOnly.every((p) => p.birdTag === 'mico'));

  const ownerAll = filterGalleryPhotos(photos, 'all', true);
  assert.equal(ownerAll.length, SEED_GALLERY_PHOTOS.length + 1);
});

test('validateGalleryPhotoInput enforces title and safe asset URL', () => {
  const badScheme = validateGalleryPhotoInput({
    title: 'Bad',
    imageUrl: 'javascript:alert(1)',
    birdTag: 'coco',
  });
  assert.equal(badScheme.ok, false);

  const goodUploadPath = validateGalleryPhotoInput({
    title: 'Cozy Perch',
    caption: 'Morning sun',
    imageUrl: '/api/gallery-uploads/123e4567-e89b-12d3-a456-426614174000.jpg',
    birdTag: 'duo',
    dateLabel: 'Dec 2026',
  });
  assert.equal(goodUploadPath.ok, true);
  if (goodUploadPath.ok) {
    assert.equal(goodUploadPath.data.birdTag, 'duo');
  }
});

test('weekly digest schedule due check and next run calculation work accurately', () => {
  // Sunday 2026-12-20 16:00 UTC
  const sundayAfterHour = Date.UTC(2026, 11, 20, 16, 0, 0);
  const schedule = {
    ...DEFAULT_WEEKLY_DIGEST_SCHEDULE,
    enabled: true,
    dayOfWeek: 0,
    hourUtc: 15,
    lastSentAt: null,
    lastRunAt: null,
  };
  assert.equal(isWeeklyDigestDue(schedule, sundayAfterHour), true);

  // Already sent 1 day ago -> not due
  const sentYesterday = {
    ...schedule,
    lastSentAt: new Date(sundayAfterHour - 24 * 60 * 60 * 1000).toISOString(),
  };
  assert.equal(isWeeklyDigestDue(sentYesterday, sundayAfterHour), false);

  // Already sent 7 days ago -> due again
  const sentLastWeek = {
    ...schedule,
    lastSentAt: new Date(sundayAfterHour - 7 * 24 * 60 * 60 * 1000).toISOString(),
  };
  assert.equal(isWeeklyDigestDue(sentLastWeek, sundayAfterHour), true);

  // Next run after Sunday 16:00 UTC should be next Sunday 15:00 UTC
  const nextRun = computeNextWeeklyDigestRun(schedule, sundayAfterHour);
  assert.equal(nextRun, new Date(Date.UTC(2026, 11, 27, 15, 0, 0)).toISOString());

  // Disabled schedule returns null
  assert.equal(computeNextWeeklyDigestRun({ ...schedule, enabled: false }, sundayAfterHour), null);
});

test('validateWeeklyDigestScheduleInput clamps invalid day/hour values safely', () => {
  const updated = validateWeeklyDigestScheduleInput(
    {
      enabled: true,
      autoSend: true,
      dayOfWeek: 99,
      hourUtc: -5,
      senderName: 'Coco\r\nInjected',
      customNote: 'Say hi to Mico',
    },
    DEFAULT_WEEKLY_DIGEST_SCHEDULE,
  );
  assert.equal(updated.dayOfWeek, DEFAULT_WEEKLY_DIGEST_SCHEDULE.dayOfWeek);
  assert.equal(updated.hourUtc, DEFAULT_WEEKLY_DIGEST_SCHEDULE.hourUtc);
  assert.equal(updated.senderName, 'CocoInjected');
  assert.equal(updated.autoSend, true);
});

test('sanitizeDigestDraft and email builders escape HTML and include unsubscribe links', () => {
  const draft = sanitizeDigestDraft(
    {
      subject: 'Hello <script>alert(1)</script> Flock',
      previewText: 'Weekly note',
      wellbeingParagraph: 'Hope you are resting well & drinking water!',
      videoUpdateParagraph: 'Watch our new Short today.',
      closingParagraph: 'Chirps,\nCoco & Mico',
    },
    ['Cookie Cookie Performance'],
    'ai',
  );
  assert.ok(draft);

  const sampleVideos: PortfolioLink[] = [
    {
      id: 'v1',
      title: 'Cookie Cookie <Ft. Mico>',
      subtitle: 'Short',
      url: 'https://www.youtube.com/watch?v=fZlRTpsBIAE',
      category: 'video',
      clicks: 0,
      visible: true,
    },
    {
      id: 'bad',
      title: 'Evil Link',
      subtitle: '',
      url: 'javascript:alert(1)',
      category: 'video',
      clicks: 0,
      visible: true,
    },
  ];

  const html = buildSafeHtmlDigestEmail({
    draft: draft!,
    videos: sampleVideos,
    hubUrl: 'https://example.com',
    unsubscribeUrl: 'https://example.com/api/unsubscribe?token=abc',
    senderName: 'Coco the Birb',
  });
  assert.equal(html.includes('<script>'), false);
  assert.equal(html.includes('&lt;script&gt;'), true);
  assert.equal(html.includes('javascript:alert'), false);
  assert.equal(html.includes('https://example.com/api/unsubscribe?token=abc'), true);

  const plain = buildPlainTextDigestEmail({
    draft: draft!,
    videos: sampleVideos,
    hubUrl: 'https://example.com',
    unsubscribeUrl: 'https://example.com/api/unsubscribe?token=abc',
    senderName: 'Coco the Birb',
  });
  assert.equal(plain.includes('Unsubscribe anytime: https://example.com/api/unsubscribe?token=abc'), true);
  assert.equal(plain.includes('javascript:alert'), false);
});

test('SEED_GALLERY_PHOTOS has 20 unique real photos and mergeMissingSeedGalleryPhotos removes stock images without duplicating', () => {
  assert.equal(SEED_GALLERY_PHOTOS.length, 20);
  const uniqueIds = new Set(SEED_GALLERY_PHOTOS.map((p) => p.id));
  const uniqueUrls = new Set(SEED_GALLERY_PHOTOS.map((p) => p.imageUrl.toLowerCase()));
  assert.equal(uniqueIds.size, 20);
  assert.equal(uniqueUrls.size, 20);

  const legacyWithStock = [
    ...SEED_GALLERY_PHOTOS.slice(0, 3).map((p, idx) =>
      idx === 1 ? { ...p, likes: 99 } : p,
    ),
    {
      id: 'photo-coco-portrait',
      title: 'Leafy Perch Portrait',
      caption: '',
      imageUrl: '/src/assets/images/coco_avatar_1796801797002.jpg',
      birdTag: 'coco' as const,
      likes: 51,
      visible: true,
      createdAt: '2026-08-10T10:00:00.000Z',
    },
    {
      id: 'photo-coco-window',
      title: 'Sunlit Window Lounge',
      caption: '',
      imageUrl: '/src/assets/images/coco_banner_happy_1796801797278.jpg',
      birdTag: 'coco' as const,
      likes: 33,
      visible: true,
      createdAt: '2026-07-18T14:00:00.000Z',
    },
    {
      id: 'photo-coco-clock',
      title: 'Time for Millet?',
      caption: '',
      imageUrl: '/src/assets/images/coco_shorts_perch_1796801797559.jpg',
      birdTag: 'duo' as const,
      likes: 46,
      visible: true,
      createdAt: '2026-06-22T12:00:00.000Z',
    },
  ];
  const merged = mergeMissingSeedGalleryPhotos(legacyWithStock, SEED_GALLERY_PHOTOS);
  assert.equal(merged.length, 20);
  assert.equal(merged[1].likes, 99);
  assert.equal(merged.some((p) => p.id === 'photo-coco-portrait'), false);
  assert.equal(merged.some((p) => p.id === 'photo-coco-window'), false);
  assert.equal(merged.some((p) => p.id === 'photo-coco-clock'), false);
});

test('wrappedDelta and wrap keep looping polaroid positions continuous', () => {
  assert.equal(wrap(-1, 15), 14);
  assert.equal(wrap(15, 15), 0);
  assert.equal(wrappedDelta(14, 0, 15), -1);
  assert.equal(wrappedDelta(0, 14, 15), 1);
  assert.equal(wrappedDelta(0, 15, 15), 0);
  assert.equal(wrappedDelta(1, 0, 15), 1);
});

test('sanitizeSafeAssetUrl accepts bounded raster data URLs and blocks SVG or oversized blobs', () => {
  const safeJpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/';
  assert.equal(sanitizeSafeAssetUrl(safeJpeg), safeJpeg);

  assert.equal(
    sanitizeSafeAssetUrl('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='),
    null,
  );
  assert.equal(
    sanitizeSafeAssetUrl(`data:image/jpeg;base64,${'A'.repeat(300_500)}`),
    null,
  );
});

