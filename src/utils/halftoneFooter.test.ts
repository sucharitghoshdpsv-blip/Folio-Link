import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hwfFitSize,
  hwfHex,
  hwfRadius,
  hwfStep,
  hwfWarmth,
} from '../../components/ui/halftone-wordmark-footer';
import { ThemeId } from '../types/portfolio';
import {
  buildHalftoneFooterColumns,
  getHalftoneFooterPalette,
} from './halftoneFooter';

test('halftone math helpers compute RGB, area radius, spring convergence, warmth, and fitted font size', () => {
  assert.deepEqual(hwfHex('#e9762b'), [233, 118, 43]);
  assert.deepEqual(hwfHex('fff'), [255, 255, 255]);
  assert.equal(hwfHex('not-hex'), null);

  assert.equal(hwfRadius(0, 6), 0);
  assert.ok(Math.abs(hwfRadius(1, 6) - 3.36) < 0.001);

  const pushed = hwfStep(100, 100, 0, 0, 100, 100, 110, 100, 80);
  assert.ok(pushed[0] < 100, 'dot is pushed away from pointer on +x side');

  assert.equal(hwfWarmth(10, 10, 10, 10, 28), 0);
  assert.equal(hwfWarmth(40, 10, 10, 10, 28), 1);

  assert.equal(hwfFitSize(200, 1000), 500);
  assert.equal(hwfFitSize(0, 1000), 0);
});

test('getHalftoneFooterPalette returns valid 6-char hex palettes for all themes in light and dark mode', () => {
  const hexRe = /^#[0-9a-f]{6}$/i;
  for (const themeId of Object.values(ThemeId)) {
    for (const darkMode of [true, false]) {
      const palette = getHalftoneFooterPalette(themeId, darkMode);
      assert.match(palette.background, hexRe);
      assert.match(palette.ink, hexRe);
      assert.match(palette.warm, hexRe);
    }
  }
});

test('buildHalftoneFooterColumns creates 3 functional columns and toggles owner Link Dropper link', () => {
  let openedCollab = false;
  let openedDropper = false;
  const socials = [
    {
      id: 'yt',
      platform: 'youtube' as const,
      label: 'YouTube',
      handle: '@Coco_the_birb',
      url: 'https://www.youtube.com/@Coco_the_birb',
      enabled: true,
      clicks: 0,
    },
    {
      id: 'mail',
      platform: 'email' as const,
      label: 'Email',
      handle: 'cocothebirb.official@gmail.com',
      url: 'mailto:cocothebirb.official@gmail.com',
      enabled: true,
      clicks: 0,
    },
  ];

  const visitorCols = buildHalftoneFooterColumns({
    socials,
    contactEmail: 'cocothebirb.official@gmail.com',
    isOwner: false,
    onNavigateSection: () => {},
    onOpenCollabKit: () => {
      openedCollab = true;
    },
  });

  assert.equal(visitorCols.length, 3);
  assert.equal(visitorCols[0].title, 'Channels');
  assert.equal(visitorCols[0].links.length, 1);
  assert.equal(visitorCols[2].links.some((l) => l.label === 'Link Dropper'), false);

  visitorCols[2].links[0].onClick?.();
  assert.equal(openedCollab, true);

  const ownerCols = buildHalftoneFooterColumns({
    socials,
    contactEmail: 'cocothebirb.official@gmail.com',
    isOwner: true,
    onNavigateSection: () => {},
    onOpenCollabKit: () => {},
    onOpenLinkDropper: () => {
      openedDropper = true;
    },
  });
  const dropperLink = ownerCols[2].links.find((l) => l.label === 'Link Dropper');
  assert.ok(dropperLink);
  dropperLink.onClick?.();
  assert.equal(openedDropper, true);
});
