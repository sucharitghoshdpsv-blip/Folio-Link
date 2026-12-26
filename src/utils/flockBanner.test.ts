import test from 'node:test';
import assert from 'node:assert/strict';
import { ThemeId } from '../types/portfolio';
import {
  resolveFlockAccentPreset,
  resolveFlockBannerConfig,
  subscribeWithStatusAdapter,
} from './flockBanner';

test('resolveFlockAccentPreset maps every ThemeId in light and dark mode', () => {
  assert.equal(resolveFlockAccentPreset(ThemeId.Botanical, false), 'emerald-aurora');
  assert.equal(resolveFlockAccentPreset(ThemeId.Botanical, true), 'emerald-aurora');
  assert.equal(resolveFlockAccentPreset(ThemeId.Christmas, false), 'emerald-aurora');
  assert.equal(resolveFlockAccentPreset(ThemeId.Christmas, true), 'crimson-rose');
  assert.equal(resolveFlockAccentPreset(ThemeId.Minimalist, false), 'midnight-noir');
  assert.equal(resolveFlockAccentPreset(ThemeId.Retro, true), 'emerald-aurora');
  assert.equal(resolveFlockAccentPreset(ThemeId.Cyberpunk, false), 'cobalt-sky');
  assert.equal(resolveFlockAccentPreset(ThemeId.Cyberpunk, true), 'obsidian-indigo');
  assert.equal(resolveFlockAccentPreset(ThemeId.Professional, false), 'cobalt-sky');
  assert.equal(resolveFlockAccentPreset(ThemeId.Pastel, false), 'crimson-rose');
});

test('resolveFlockBannerConfig returns Coco Flock copy and matched radius', () => {
  const config = resolveFlockBannerConfig(ThemeId.Retro, 'rounded-sm', false);
  assert.equal(config.borderRadius, 10);
  assert.equal(config.headlineTop, 'Join the Flock');
  assert.equal(config.ctaLabel, 'Join Flock Updates');
  assert.equal(config.submitLabel, 'Subscribe');
});

test('subscribeWithStatusAdapter resolves when ok and throws server error message when failed', async () => {
  await assert.doesNotReject(async () => {
    await subscribeWithStatusAdapter(
      async () => ({ ok: true, message: 'Added' }),
      'fan@example.com',
    );
  });

  await assert.rejects(
    async () => {
      await subscribeWithStatusAdapter(
        async () => ({ ok: false, message: 'Invalid email address.' }),
        'bad-email',
      );
    },
    { message: 'Invalid email address.' },
  );
});
