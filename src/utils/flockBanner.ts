import type { NewsletterAccentPreset } from '../../components/ui/newsletter-banner';
import { ThemeId } from '../types/portfolio';

export interface FlockBannerConfig {
  accentPreset: NewsletterAccentPreset;
  borderRadius: number;
  headlineTop: string;
  headlineLead: string;
  headlineItalic: string;
  headlineSuffix: string;
  description: string;
  ctaLabel: string;
  inputPlaceholder: string;
  submitLabel: string;
  successHeadlineTop: string;
  successHeadlineLead: string;
  successHeadlineItalic: string;
  successDescription: string;
}

const THEME_RADIUS_MAP: Record<string, number> = {
  'rounded-sm': 10,
  'rounded-lg': 18,
  'rounded-xl': 22,
  'rounded-2xl': 26,
};

export function resolveFlockAccentPreset(
  themeId: ThemeId,
  darkMode: boolean,
): NewsletterAccentPreset {
  switch (themeId) {
    case ThemeId.Botanical:
    case ThemeId.Retro:
      return 'emerald-aurora';
    case ThemeId.Christmas:
      return darkMode ? 'crimson-rose' : 'emerald-aurora';
    case ThemeId.Minimalist:
      return 'midnight-noir';
    case ThemeId.Cyberpunk:
      return darkMode ? 'obsidian-indigo' : 'cobalt-sky';
    case ThemeId.Professional:
      return 'cobalt-sky';
    case ThemeId.Pastel:
      return 'crimson-rose';
    default:
      return 'emerald-aurora';
  }
}

export function resolveFlockBannerConfig(
  themeId: ThemeId,
  radiusClass: string,
  darkMode: boolean,
  brandName = 'Coco & Mico',
): FlockBannerConfig {
  return {
    accentPreset: resolveFlockAccentPreset(themeId, darkMode),
    borderRadius: THEME_RADIUS_MAP[radiusClass] ?? 26,
    headlineTop: 'Join the Flock',
    headlineLead: 'and',
    headlineItalic: 'Never',
    headlineSuffix: 'Miss a Chirp',
    description: `Weekly ${brandName} moments, new YouTube Shorts, and behind-the-scenes perches delivered to your inbox.`,
    ctaLabel: 'Join Flock Updates',
    inputPlaceholder: 'Your@email.com',
    submitLabel: 'Subscribe',
    successHeadlineTop: "You're in the Flock",
    successHeadlineLead: 'Welcome',
    successHeadlineItalic: 'Aboard',
    successDescription: `Fresh ${brandName} Shorts and weekly photo notes are headed your way.`,
  };
}

export async function subscribeWithStatusAdapter(
  onSubscribeEmail: (email: string) => Promise<{ ok: boolean; message: string }>,
  email: string,
): Promise<void> {
  const result = await onSubscribeEmail(email);
  if (!result.ok) {
    throw new Error(result.message || 'Could not subscribe right now.');
  }
}
