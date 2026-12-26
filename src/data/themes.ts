import { ThemeId } from '../types/portfolio';

export interface ThemeTokens {
  id: ThemeId;
  name: string;
  tagline: string;
  displayFontClass: string;
  bodyFontClass: string;
  light: {
    canvas: string;
    surface: string;
    surfaceSubtle: string;
    textPrimary: string;
    textSecondary: string;
    border: string;
    linkHoverClass: string;
    accentBg: string;
    accentText: string;
    accentSolidText: string;
    qrForeground: string;
    qrBackground: string;
  };
  dark: {
    canvas: string;
    surface: string;
    surfaceSubtle: string;
    textPrimary: string;
    textSecondary: string;
    border: string;
    linkHoverClass: string;
    accentBg: string;
    accentText: string;
    accentSolidText: string;
    qrForeground: string;
    qrBackground: string;
  };
  radiusClass: string;
  cardBorderWidthClass: string;
  cardShadowClass: string;
  accentHex: string;
}

export const PORTFOLIO_THEMES: Record<ThemeId, ThemeTokens> = {
  [ThemeId.Botanical]: {
    id: ThemeId.Botanical,
    name: 'Botanical Olive',
    tagline: 'Deep woodland olive, warm parchment, and natural serif poise',
    displayFontClass: 'font-editorial',
    bodyFontClass: 'font-body-dm',
    light: {
      canvas: 'bg-[#F3F2EB]',
      surface: 'bg-[#FCFBF7]',
      surfaceSubtle: 'bg-[#E7E5DA]',
      textPrimary: 'text-[#1F2712]',
      textSecondary: 'text-[#4F593D]',
      border: 'border-[#D7D4C5]',
      linkHoverClass:
        'hover:border-[#4D6328] hover:shadow-[0_14px_30px_-8px_rgba(77,99,40,0.32),0_0_0_1px_rgba(77,99,40,0.45)]',
      accentBg: 'bg-[#35441D] hover:bg-[#273314]',
      accentText: 'text-[#4D6328]',
      accentSolidText: 'text-[#FCFBF7]',
      qrForeground: '#1F2712',
      qrBackground: '#FCFBF7',
    },
    dark: {
      canvas: 'bg-[#19200D]',
      surface: 'bg-[#232D13]',
      surfaceSubtle: 'bg-[#2E3A1A]',
      textPrimary: 'text-[#F5F2E8]',
      textSecondary: 'text-[#C8C7B4]',
      border: 'border-[#3E4C24]',
      linkHoverClass:
        'hover:border-[#D6DBB8]/85 hover:shadow-[0_14px_32px_-8px_rgba(214,219,184,0.28),0_0_0_1px_rgba(214,219,184,0.45)]',
      accentBg: 'bg-[#C9CEAE] hover:bg-[#D9DEC2]',
      accentText: 'text-[#D6DBB8]',
      accentSolidText: 'text-[#19200D]',
      qrForeground: '#F5F2E8',
      qrBackground: '#232D13',
    },
    radiusClass: 'rounded-2xl',
    cardBorderWidthClass: 'border',
    cardShadowClass: 'shadow-none',
    accentHex: '#4D6328',
  },

  [ThemeId.Christmas]: {
    id: ThemeId.Christmas,
    name: 'Christmas Pine & Holly',
    tagline: 'Midnight spruce, frosted snow, cranberry holly, and warm candlelight gold',
    displayFontClass: 'font-editorial',
    bodyFontClass: 'font-body-dm',
    light: {
      canvas: 'bg-[#F5F8F5]',
      surface: 'bg-[#FFFFFF]',
      surfaceSubtle: 'bg-[#E9F0EA]',
      textPrimary: 'text-[#13251D]',
      textSecondary: 'text-[#3D544A]',
      border: 'border-[#CFE0D5]',
      linkHoverClass:
        'hover:border-[#B3263A] hover:shadow-[0_14px_30px_-8px_rgba(179,38,58,0.28),0_0_0_1px_rgba(179,38,58,0.45)]',
      accentBg: 'bg-[#B3263A] hover:bg-[#961E2F]',
      accentText: 'text-[#B3263A]',
      accentSolidText: 'text-[#FFFDFB]',
      qrForeground: '#13251D',
      qrBackground: '#FFFFFF',
    },
    dark: {
      canvas: 'bg-[#0C1813]',
      surface: 'bg-[#13231C]',
      surfaceSubtle: 'bg-[#1C3329]',
      textPrimary: 'text-[#F8F3E9]',
      textSecondary: 'text-[#BDD1C6]',
      border: 'border-[#2A473A]',
      linkHoverClass:
        'hover:border-[#E8B86D]/85 hover:shadow-[0_14px_32px_-8px_rgba(232,184,109,0.28),0_0_0_1px_rgba(200,51,73,0.48)]',
      accentBg: 'bg-[#C83349] hover:bg-[#DC4359]',
      accentText: 'text-[#EBBF75]',
      accentSolidText: 'text-[#FFF9F3]',
      qrForeground: '#F8F3E9',
      qrBackground: '#13231C',
    },
    radiusClass: 'rounded-2xl',
    cardBorderWidthClass: 'border',
    cardShadowClass: 'shadow-none',
    accentHex: '#B3263A',
  },

  [ThemeId.Minimalist]: {
    id: ThemeId.Minimalist,
    name: 'Minimalist Editorial',
    tagline: 'Warm paper, stark ink, and measured typographic poise',
    displayFontClass: 'font-editorial',
    bodyFontClass: 'font-pro',
    light: {
      canvas: 'bg-[#FAF9F6]',
      surface: 'bg-white',
      surfaceSubtle: 'bg-[#F3F1EC]',
      textPrimary: 'text-[#141413]',
      textSecondary: 'text-[#5C5B57]',
      border: 'border-[#E5E2DC]',
      linkHoverClass:
        'hover:border-[#B45309] hover:shadow-[0_14px_28px_-8px_rgba(180,83,9,0.25),0_0_0_1px_rgba(180,83,9,0.42)]',
      accentBg: 'bg-[#141413] hover:bg-[#2A2927]',
      accentText: 'text-[#B45309]',
      accentSolidText: 'text-[#FAF9F6]',
      qrForeground: '#141413',
      qrBackground: '#FFFFFF',
    },
    dark: {
      canvas: 'bg-[#0C0C0B]',
      surface: 'bg-[#161614]',
      surfaceSubtle: 'bg-[#1E1E1B]',
      textPrimary: 'text-[#F5F4EF]',
      textSecondary: 'text-[#A6A49D]',
      border: 'border-[#2A2925]',
      linkHoverClass:
        'hover:border-[#F59E0B]/85 hover:shadow-[0_14px_32px_-8px_rgba(245,158,11,0.3),0_0_0_1px_rgba(245,158,11,0.48)]',
      accentBg: 'bg-[#F5F4EF] hover:bg-[#E4E2D9]',
      accentText: 'text-[#F59E0B]',
      accentSolidText: 'text-[#0C0C0B]',
      qrForeground: '#F5F4EF',
      qrBackground: '#161614',
    },
    radiusClass: 'rounded-xl',
    cardBorderWidthClass: 'border',
    cardShadowClass: 'shadow-none',
    accentHex: '#B45309',
  },

  [ThemeId.Retro]: {
    id: ThemeId.Retro,
    name: 'Retro Gaming Cartridge',
    tagline: 'Crisp stepped pixels, tactile contrast, and 16-bit clarity',
    displayFontClass: 'font-retro-mono',
    bodyFontClass: 'font-retro-mono',
    light: {
      canvas: 'bg-[#F2EFE4]',
      surface: 'bg-[#FFFDF7]',
      surfaceSubtle: 'bg-[#E5E0CF]',
      textPrimary: 'text-[#1B221B]',
      textSecondary: 'text-[#4B574B]',
      border: 'border-[#1B221B]',
      linkHoverClass:
        'hover:border-[#15803D] hover:shadow-[6px_6px_0px_0px_rgba(21,128,61,0.85),0_0_20px_rgba(21,128,61,0.24)]',
      accentBg: 'bg-[#15803D] hover:bg-[#166534]',
      accentText: 'text-[#15803D]',
      accentSolidText: 'text-[#FFFDF7]',
      qrForeground: '#1B221B',
      qrBackground: '#FFFDF7',
    },
    dark: {
      canvas: 'bg-[#0D130F]',
      surface: 'bg-[#141E17]',
      surfaceSubtle: 'bg-[#1C2A20]',
      textPrimary: 'text-[#DCFCE7]',
      textSecondary: 'text-[#86EFAC]/80',
      border: 'border-[#22C55E]/50',
      linkHoverClass:
        'hover:border-[#4ADE80] hover:shadow-[6px_6px_0px_0px_rgba(74,222,128,0.68),0_0_24px_rgba(74,222,128,0.34)]',
      accentBg: 'bg-[#22C55E] hover:bg-[#4ADE80]',
      accentText: 'text-[#4ADE80]',
      accentSolidText: 'text-[#052E16]',
      qrForeground: '#DCFCE7',
      qrBackground: '#141E17',
    },
    radiusClass: 'rounded-sm',
    cardBorderWidthClass: 'border-2',
    cardShadowClass: 'shadow-[4px_4px_0px_0px_rgba(27,34,27,0.85)] dark:shadow-[4px_4px_0px_0px_rgba(34,197,94,0.35)]',
    accentHex: '#16A34A',
  },

  [ThemeId.Cyberpunk]: {
    id: ThemeId.Cyberpunk,
    name: 'Neon Cyberpunk',
    tagline: 'Sharp obsidian planes with electric cyan and magenta edge lines',
    displayFontClass: 'font-cyber',
    bodyFontClass: 'font-pro',
    light: {
      canvas: 'bg-[#F1F5F9]',
      surface: 'bg-white',
      surfaceSubtle: 'bg-[#E2E8F0]',
      textPrimary: 'text-[#090D16]',
      textSecondary: 'text-[#475569]',
      border: 'border-[#0891B2]/35',
      linkHoverClass:
        'hover:border-[#0891B2] hover:shadow-[0_14px_30px_-6px_rgba(8,145,178,0.38),0_0_0_1px_rgba(8,145,178,0.58)]',
      accentBg: 'bg-[#0891B2] hover:bg-[#0E7490]',
      accentText: 'text-[#0891B2]',
      accentSolidText: 'text-white',
      qrForeground: '#090D16',
      qrBackground: '#FFFFFF',
    },
    dark: {
      canvas: 'bg-[#060810]',
      surface: 'bg-[#0D111E]',
      surfaceSubtle: 'bg-[#151B2E]',
      textPrimary: 'text-[#F8FAFC]',
      textSecondary: 'text-[#94A3B8]',
      border: 'border-[#06B6D4]/35',
      linkHoverClass:
        'hover:border-[#22D3EE] hover:shadow-[0_14px_34px_-6px_rgba(34,211,238,0.48),0_0_0_1px_rgba(34,211,238,0.72)]',
      accentBg: 'bg-[#06B6D4] hover:bg-[#22D3EE]',
      accentText: 'text-[#22D3EE]',
      accentSolidText: 'text-[#060810]',
      qrForeground: '#22D3EE',
      qrBackground: '#0D111E',
    },
    radiusClass: 'rounded-lg',
    cardBorderWidthClass: 'border',
    cardShadowClass: 'shadow-none dark:shadow-[0_0_18px_-6px_rgba(6,182,212,0.28)]',
    accentHex: '#06B6D4',
  },

  [ThemeId.Professional]: {
    id: ThemeId.Professional,
    name: 'Clean Professional',
    tagline: 'Architectural slate grids with cobalt focus accents',
    displayFontClass: 'font-pro',
    bodyFontClass: 'font-body-dm',
    light: {
      canvas: 'bg-[#F8FAFC]',
      surface: 'bg-white',
      surfaceSubtle: 'bg-[#F1F5F9]',
      textPrimary: 'text-[#0F172A]',
      textSecondary: 'text-[#475569]',
      border: 'border-[#E2E8F0]',
      linkHoverClass:
        'hover:border-[#2563EB] hover:shadow-[0_14px_30px_-8px_rgba(37,99,235,0.3),0_0_0_1px_rgba(37,99,235,0.48)]',
      accentBg: 'bg-[#2563EB] hover:bg-[#1D4ED8]',
      accentText: 'text-[#2563EB]',
      accentSolidText: 'text-white',
      qrForeground: '#0F172A',
      qrBackground: '#FFFFFF',
    },
    dark: {
      canvas: 'bg-[#0B1120]',
      surface: 'bg-[#111827]',
      surfaceSubtle: 'bg-[#1E293B]',
      textPrimary: 'text-[#F8FAFC]',
      textSecondary: 'text-[#94A3B8]',
      border: 'border-[#1E293B]',
      linkHoverClass:
        'hover:border-[#60A5FA] hover:shadow-[0_14px_32px_-8px_rgba(96,165,250,0.36),0_0_0_1px_rgba(96,165,250,0.52)]',
      accentBg: 'bg-[#3B82F6] hover:bg-[#60A5FA]',
      accentText: 'text-[#60A5FA]',
      accentSolidText: 'text-[#0B1120]',
      qrForeground: '#F8FAFC',
      qrBackground: '#111827',
    },
    radiusClass: 'rounded-xl',
    cardBorderWidthClass: 'border',
    cardShadowClass: 'shadow-sm',
    accentHex: '#2563EB',
  },

  [ThemeId.Pastel]: {
    id: ThemeId.Pastel,
    name: 'Pastel Botanical',
    tagline: 'Soft sage-blush surfaces with editorial serif warmth',
    displayFontClass: 'font-pastel-serif',
    bodyFontClass: 'font-body-dm',
    light: {
      canvas: 'bg-[#FBF7F5]',
      surface: 'bg-[#FFFFFF]',
      surfaceSubtle: 'bg-[#F3EAE8]',
      textPrimary: 'text-[#2E2628]',
      textSecondary: 'text-[#6B5D61]',
      border: 'border-[#E9DCD9]',
      linkHoverClass:
        'hover:border-[#9D4E63] hover:shadow-[0_14px_28px_-8px_rgba(157,78,99,0.28),0_0_0_1px_rgba(157,78,99,0.42)]',
      accentBg: 'bg-[#9D4E63] hover:bg-[#833D50]',
      accentText: 'text-[#9D4E63]',
      accentSolidText: 'text-[#FFFDFC]',
      qrForeground: '#2E2628',
      qrBackground: '#FFFFFF',
    },
    dark: {
      canvas: 'bg-[#181316]',
      surface: 'bg-[#231B20]',
      surfaceSubtle: 'bg-[#2D2329]',
      textPrimary: 'text-[#F8EFF2]',
      textSecondary: 'text-[#C2B1B7]',
      border: 'border-[#3C2E36]',
      linkHoverClass:
        'hover:border-[#F2B5C4]/85 hover:shadow-[0_14px_32px_-8px_rgba(242,181,196,0.3),0_0_0_1px_rgba(242,181,196,0.46)]',
      accentBg: 'bg-[#E295A8] hover:bg-[#EDA9B9]',
      accentText: 'text-[#F2B5C4]',
      accentSolidText: 'text-[#181316]',
      qrForeground: '#F8EFF2',
      qrBackground: '#231B20',
    },
    radiusClass: 'rounded-2xl',
    cardBorderWidthClass: 'border',
    cardShadowClass: 'shadow-none',
    accentHex: '#9D4E63',
  },
};

export interface VelarisPalette {
  bg: string;
  colors: [string, string, string, string];
  speed: number;
  grain: number;
  opacityClass: string;
}

const VELARIS_PALETTES: Record<
  ThemeId,
  { light: Omit<VelarisPalette, 'opacityClass'>; dark: Omit<VelarisPalette, 'opacityClass'> }
> = {
  [ThemeId.Botanical]: {
    light: {
      bg: '#F3F2EB',
      colors: ['#DCE2CB', '#C8D3B0', '#E7E5DA', '#F3F2EB'],
      speed: 1.0,
      grain: 0.16,
    },
    dark: {
      bg: '#19200D',
      colors: ['#3B4C1F', '#566E2E', '#263113', '#19200D'],
      speed: 1.2,
      grain: 0.22,
    },
  },
  [ThemeId.Christmas]: {
    light: {
      bg: '#F5F8F5',
      colors: ['#E0EDE5', '#F3E3E4', '#EFECE0', '#F5F8F5'],
      speed: 0.85,
      grain: 0.14,
    },
    dark: {
      bg: '#0C1813',
      colors: ['#183B2C', '#4E1A24', '#3D2E16', '#0C1813'],
      speed: 0.95,
      grain: 0.22,
    },
  },
  [ThemeId.Minimalist]: {
    light: {
      bg: '#FAF9F6',
      colors: ['#EDEAE1', '#DFD9CA', '#F3F1EC', '#FAF9F6'],
      speed: 0.9,
      grain: 0.14,
    },
    dark: {
      bg: '#0C0C0B',
      colors: ['#3D2B10', '#5E4215', '#1F1D19', '#0C0C0B'],
      speed: 1.0,
      grain: 0.2,
    },
  },
  [ThemeId.Retro]: {
    light: {
      bg: '#F2EFE4',
      colors: ['#D5E4CE', '#B9D6B1', '#E5E0CF', '#F2EFE4'],
      speed: 1.3,
      grain: 0.18,
    },
    dark: {
      bg: '#0D130F',
      colors: ['#14532D', '#16A34A', '#0D2616', '#0D130F'],
      speed: 1.5,
      grain: 0.25,
    },
  },
  [ThemeId.Cyberpunk]: {
    light: {
      bg: '#F1F5F9',
      colors: ['#BAE6FD', '#A5F3FC', '#E2E8F0', '#F1F5F9'],
      speed: 1.4,
      grain: 0.18,
    },
    dark: {
      bg: '#060810',
      colors: ['#0E4F66', '#06B6D4', '#1E1B4B', '#060810'],
      speed: 1.8,
      grain: 0.26,
    },
  },
  [ThemeId.Professional]: {
    light: {
      bg: '#F8FAFC',
      colors: ['#DBEAFE', '#BFDBFE', '#E2E8F0', '#F8FAFC'],
      speed: 0.9,
      grain: 0.12,
    },
    dark: {
      bg: '#0B1120',
      colors: ['#1E3A8A', '#2563EB', '#0F172A', '#0B1120'],
      speed: 1.1,
      grain: 0.18,
    },
  },
  [ThemeId.Pastel]: {
    light: {
      bg: '#FBF7F5',
      colors: ['#F3D5DD', '#E8C5CF', '#F3EAE8', '#FBF7F5'],
      speed: 1.0,
      grain: 0.14,
    },
    dark: {
      bg: '#181316',
      colors: ['#612B3D', '#9D4E63', '#2E1F27', '#181316'],
      speed: 1.1,
      grain: 0.2,
    },
  },
};

export function getVelarisPalette(themeId: ThemeId, darkMode: boolean): VelarisPalette {
  const entry = VELARIS_PALETTES[themeId] ?? VELARIS_PALETTES[ThemeId.Botanical];
  const palette = darkMode ? entry.dark : entry.light;
  return {
    ...palette,
    opacityClass: darkMode ? 'opacity-100' : 'opacity-30',
  };
}

export interface LiquidGlassThemeConfig {
  accentHex: string;
  foregroundHex: string;
}

const LIQUID_GLASS_DARK_ACCENTS: Record<ThemeId, string> = {
  [ThemeId.Botanical]: '#A3B86C',
  [ThemeId.Christmas]: '#E8B86D',
  [ThemeId.Minimalist]: '#F59E0B',
  [ThemeId.Retro]: '#4ADE80',
  [ThemeId.Cyberpunk]: '#22D3EE',
  [ThemeId.Professional]: '#60A5FA',
  [ThemeId.Pastel]: '#F2B5C4',
};

export function getLiquidGlassThemeConfig(
  themeId: ThemeId,
  darkMode: boolean,
): LiquidGlassThemeConfig {
  const theme = PORTFOLIO_THEMES[themeId] ?? PORTFOLIO_THEMES[ThemeId.Botanical];
  return {
    accentHex: darkMode
      ? LIQUID_GLASS_DARK_ACCENTS[theme.id] ?? theme.accentHex
      : theme.accentHex,
    foregroundHex: darkMode ? theme.dark.qrForeground : theme.light.qrForeground,
  };
}


