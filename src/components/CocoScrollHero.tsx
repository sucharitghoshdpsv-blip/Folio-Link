import { useRef } from 'react';
import { ChevronDown } from 'lucide-react';
import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from 'motion/react';
import { ScrollVelocity } from '@/components/ui/scroll-velocity';
import type { ThemeTokens } from '../data/themes';
import type { PortfolioProfile } from '../types/portfolio';

export interface HeroGallerySlide {
  id: string;
  title: string;
  src: string;
  objectPosition?: string;
}

export const HERO_GALLERY_SLIDES: HeroGallerySlide[] = [
  {
    id: 'hat-birb',
    title: 'Coco in Straw Hat',
    src: '/assets/aistudio/20260414_160438_1__57b99e71.jpg',
    objectPosition: 'object-[50%_25%]',
  },
  {
    id: 'balcony-birb',
    title: 'Coco on Balcony Perch',
    src: '/assets/aistudio/20250921_090634_15462edc.jpg',
    objectPosition: 'object-bottom',
  },
  {
    id: 'pearl-birb',
    title: 'Mico & Coco Perch',
    src: '/assets/aistudio/20261129_110359_819d5c30.jpg',
    objectPosition: 'object-[50%_35%]',
  },
  {
    id: 'happy-banner',
    title: 'Daily Cockatiel Joy',
    src: '/src/assets/images/coco_banner_happy_1796801797278.jpg',
    objectPosition: 'object-center',
  },
  {
    id: 'shorts-perch',
    title: 'Coco Shorts Moments',
    src: '/src/assets/images/coco_shorts_perch_1796801797559.jpg',
    objectPosition: 'object-center',
  },
  {
    id: 'coco-closeup',
    title: 'Cozy Morning Chirps',
    src: '/src/assets/images/coco_avatar_1796801797002.jpg',
    objectPosition: 'object-center',
  },
];

interface CocoScrollHeroProps {
  profile: PortfolioProfile;
  theme: ThemeTokens;
  darkMode: boolean;
  onScrollToHub: () => void;
}

export function CocoScrollHero({
  profile,
  theme,
  darkMode,
  onScrollToHub,
}: CocoScrollHeroProps) {
  const heroRef = useRef<HTMLElement>(null);
  const shouldReduceMotion = useReducedMotion();
  const palette = darkMode ? theme.dark : theme.light;

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });

  const centerScale = useTransform(scrollYProgress, [0, 0.85], [1, 0.84]);
  const centerOpacity = useTransform(scrollYProgress, [0, 0.75], [1, 0]);
  const centerY = useTransform(scrollYProgress, [0, 0.85], [0, -56]);
  const marqueeOpacity = useTransform(scrollYProgress, [0, 0.9], [1, 0.15]);
  const marqueeScale = useTransform(scrollYProgress, [0, 1], [1, 1.06]);

  const topRowSlides = HERO_GALLERY_SLIDES;
  const bottomRowSlides = [...HERO_GALLERY_SLIDES.slice(3), ...HERO_GALLERY_SLIDES.slice(0, 3)];

  return (
    <section
      ref={heroRef}
      aria-label="Coco the Birb showcase intro"
      className="relative flex min-h-[100svh] w-full flex-col items-center justify-center overflow-hidden px-4 py-12 select-none"
    >
      {/* Flowing ScrollVelocity Gallery Backdrop */}
      <motion.div
        style={
          shouldReduceMotion
            ? undefined
            : { opacity: marqueeOpacity, scale: marqueeScale }
        }
        className="pointer-events-none absolute inset-0 flex flex-col justify-center gap-6 sm:gap-8 opacity-35 dark:opacity-30"
        aria-hidden="true"
      >
        <ScrollVelocity velocity={2.8} className="py-1">
          {topRowSlides.map((slide) => (
            <div
              key={`top-${slide.id}`}
              className={`relative h-[7.5rem] w-[11rem] sm:h-[10rem] sm:w-[15rem] lg:h-[12.5rem] lg:w-[19rem] overflow-hidden border ${palette.border} ${theme.radiusClass}`}
            >
              <img
                src={slide.src}
                alt={slide.title}
                loading="eager"
                className={`h-full w-full object-cover ${slide.objectPosition || 'object-center'}`}
              />
            </div>
          ))}
        </ScrollVelocity>

        <ScrollVelocity
          velocity={2.2}
          className={`py-2 tracking-wider ${theme.displayFontClass} ${palette.accentText} opacity-75`}
        >
          {`${profile.name} · ${profile.handle} · YouTube Shorts · Instagram · Threads · `}
        </ScrollVelocity>

        <ScrollVelocity velocity={-2.8} className="py-1">
          {bottomRowSlides.map((slide) => (
            <div
              key={`bot-${slide.id}`}
              className={`relative h-[7.5rem] w-[11rem] sm:h-[10rem] sm:w-[15rem] lg:h-[12.5rem] lg:w-[19rem] overflow-hidden border ${palette.border} ${theme.radiusClass}`}
            >
              <img
                src={slide.src}
                alt={slide.title}
                loading="eager"
                className={`h-full w-full object-cover ${slide.objectPosition || 'object-center'}`}
              />
            </div>
          ))}
        </ScrollVelocity>
      </motion.div>

      {/* Soft Radial Vignette so Center Portrait & Text Pop Cleanly */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: darkMode
            ? 'radial-gradient(ellipse 85% 65% at 50% 54%, rgba(9, 13, 8, 0.92) 0%, rgba(9, 13, 8, 0.68) 48%, rgba(9, 13, 8, 0.88) 100%)'
            : 'radial-gradient(ellipse 85% 65% at 50% 54%, rgba(250, 250, 247, 0.94) 0%, rgba(250, 250, 247, 0.7) 48%, rgba(250, 250, 247, 0.88) 100%)',
        }}
      />

      {/* Centered Coco the Birb PFP (>= 220px diameter) & Smooth Intro */}
      <motion.div
        style={
          shouldReduceMotion
            ? undefined
            : { scale: centerScale, opacity: centerOpacity, y: centerY }
        }
        initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 flex flex-col items-center text-center"
      >
        <div className="relative">
          {/* Circular Accent Glow */}
          <div
            className="absolute -inset-5 rounded-full opacity-70 blur-3xl transition-opacity duration-500 dark:opacity-90"
            style={{ backgroundColor: theme.accentHex }}
            aria-hidden="true"
          />
          <div
            className={`relative h-[220px] w-[220px] sm:h-[260px] sm:w-[260px] overflow-hidden rounded-full border-2 ${palette.surfaceSubtle} ${palette.border}`}
            style={{
              boxShadow: `0 0 60px -6px ${theme.accentHex}AA`,
            }}
          >
            <img
              src={profile.avatarUrl || '/src/assets/images/coco_youtube_pfp.jpg'}
              alt={`${profile.name} centered portrait`}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
        </div>

        <h2
          className={`mt-7 text-3xl sm:text-5xl font-semibold tracking-tight ${theme.displayFontClass} ${palette.textPrimary}`}
        >
          {profile.name}
        </h2>
        <p className={`mt-2 font-mono text-xs sm:text-sm ${palette.accentText}`}>
          {profile.handle}
        </p>
        <p className={`mt-2 max-w-md text-xs sm:text-sm ${palette.textSecondary}`}>
          {profile.availability} · {profile.role}
        </p>

        <button
          type="button"
          onClick={onScrollToHub}
          className="liquid-glass-pill mt-8 inline-flex items-center gap-2 px-6 py-2.5 text-xs sm:text-sm font-medium transition-transform duration-200 hover:-translate-y-0.5 active:scale-[0.98]"
        >
          <span className="relative z-10">Scroll to Bio Hub</span>
          <ChevronDown className="relative z-10 h-4 w-4 animate-bounce opacity-85" aria-hidden="true" />
        </button>
      </motion.div>
    </section>
  );
}
