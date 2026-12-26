import type { FooterColumn, HalftonePalette } from '@/components/ui/halftone-wordmark-footer';
import { type SocialAccount, ThemeId } from '../types/portfolio';
import { sanitizeHrefUrl } from './linkExtractor';

const HALFTONE_THEME_PALETTES: Record<
  ThemeId,
  { light: HalftonePalette; dark: HalftonePalette }
> = {
  [ThemeId.Botanical]: {
    light: { background: '#E7E5DA', ink: '#1F2712', warm: '#C2591C' },
    dark: { background: '#111708', ink: '#EDE9DA', warm: '#E88D48' },
  },
  [ThemeId.Christmas]: {
    light: { background: '#E6EEE8', ink: '#13251D', warm: '#B3263A' },
    dark: { background: '#09130E', ink: '#F4EFE4', warm: '#D94B5E' },
  },
  [ThemeId.Minimalist]: {
    light: { background: '#EFEBE3', ink: '#17150F', warm: '#C2361C' },
    dark: { background: '#0C0C0B', ink: '#E9E4DA', warm: '#E9762B' },
  },
  [ThemeId.Retro]: {
    light: { background: '#E5E0CF', ink: '#1B221B', warm: '#15803D' },
    dark: { background: '#0A100C', ink: '#DCFCE7', warm: '#4ADE80' },
  },
  [ThemeId.Cyberpunk]: {
    light: { background: '#E2E8F0', ink: '#090D16', warm: '#0891B2' },
    dark: { background: '#05070E', ink: '#E2E8F0', warm: '#22D3EE' },
  },
  [ThemeId.Professional]: {
    light: { background: '#EFF4FA', ink: '#0F172A', warm: '#2563EB' },
    dark: { background: '#090E1A', ink: '#E2E8F0', warm: '#60A5FA' },
  },
  [ThemeId.Pastel]: {
    light: { background: '#F3EAE8', ink: '#2E2628', warm: '#9D4E63' },
    dark: { background: '#140F12', ink: '#F8EFF2', warm: '#F2B5C4' },
  },
};

export function getHalftoneFooterPalette(
  themeId: ThemeId,
  darkMode: boolean,
): HalftonePalette {
  const entry =
    HALFTONE_THEME_PALETTES[themeId] ?? HALFTONE_THEME_PALETTES[ThemeId.Botanical];
  return darkMode ? entry.dark : entry.light;
}

export interface BuildHalftoneFooterColumnsParams {
  socials: SocialAccount[];
  contactEmail?: string;
  isOwner: boolean;
  onNavigateSection: (sectionId: string) => void;
  onOpenCollabKit: () => void;
  onOpenLinkDropper?: () => void;
}

export function buildHalftoneFooterColumns({
  socials,
  contactEmail,
  isOwner,
  onNavigateSection,
  onOpenCollabKit,
  onOpenLinkDropper,
}: BuildHalftoneFooterColumnsParams): FooterColumn[] {
  const channelLinks = socials
    .filter((s) => s.enabled && s.platform !== 'email')
    .slice(0, 4)
    .map((s) => ({
      label: s.label,
      href: sanitizeHrefUrl(s.url) ?? '#',
      external: true,
    }));

  const safeChannels =
    channelLinks.length > 0
      ? channelLinks
      : [
          {
            label: 'YouTube',
            href: 'https://www.youtube.com/@Coco_the_birb',
            external: true,
          },
          {
            label: 'Instagram',
            href: 'https://www.instagram.com/ITS_COCOTHEBIRB',
            external: true,
          },
        ];

  const connectLinks = [
    {
      label: 'Collab Kit',
      href: '#collab-kit',
      onClick: onOpenCollabKit,
    },
    ...(contactEmail
      ? [
          {
            label: contactEmail,
            href: `mailto:${contactEmail}`,
            external: false,
          },
        ]
      : []),
    ...(isOwner && onOpenLinkDropper
      ? [
          {
            label: 'Link Dropper',
            href: '#link-dropper',
            onClick: onOpenLinkDropper,
          },
        ]
      : []),
  ];

  return [
    {
      title: 'Channels',
      links: safeChannels,
    },
    {
      title: 'Explore',
      links: [
        {
          label: 'Bio & Links',
          href: '#bio-hub-main',
          onClick: () => onNavigateSection('bio-hub-main'),
        },
        {
          label: 'Photo Gallery',
          href: '#coco-mico-gallery',
          onClick: () => onNavigateSection('coco-mico-gallery'),
        },
        {
          label: 'QR Code',
          href: '#bio-hub-qr',
          onClick: () => onNavigateSection('bio-hub-qr'),
        },
      ],
    },
    {
      title: 'Connect',
      links: connectLinks,
    },
  ];
}
