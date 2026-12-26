import { useEffect, useRef } from 'react';
import { ChevronDown } from 'lucide-react';
import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from 'motion/react';
import { ScrollVelocity } from '@/components/ui/scroll-velocity';
import type { ThemeTokens } from '../data/themes';
import { ThemeId, type PortfolioProfile } from '../types/portfolio';
import { SantaHatAccent } from './ChristmasAtmosphere';

export interface HeroGallerySlide {
  id: string;
  title: string;
  src: string;
  objectPosition?: string;
}

export const HERO_GALLERY_SLIDES: HeroGallerySlide[] = [
  {
    id: 'hat-birb',
    title: 'Mico in Straw Hat',
    src: '/assets/aistudio/20260414_160438_1__57b99e71.jpg',
    objectPosition: 'object-[50%_25%]',
  },
  {
    id: 'coco-studio-crest',
    title: 'Coco Slate-Blue Portrait',
    src: '/assets/aistudio/20261222_120623_e0d3566c.jpg',
    objectPosition: 'object-[50%_26%]',
  },
  {
    id: 'mico-midnight-portrait',
    title: 'Mico Midnight Studio',
    src: '/assets/aistudio/20261224_112644_7844ea60.jpg',
    objectPosition: 'object-[50%_28%]',
  },
  {
    id: 'blue-tilt',
    title: 'Sky-Blue Head Tilt',
    src: '/assets/aistudio/20250814_131844_bd3bd012.jpg',
    objectPosition: 'object-[50%_42%]',
  },
  {
    id: 'coco-cilantro-crunch',
    title: 'Coco Cilantro Crunch',
    src: '/assets/aistudio/20261222_122739_4fbd22bc.jpg',
    objectPosition: 'object-[50%_30%]',
  },
  {
    id: 'hand-scritches',
    title: 'Cupped-Hand Scritches',
    src: '/assets/aistudio/20260814_152530_22f8dc87.jpg',
    objectPosition: 'object-[50%_38%]',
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
  const bgParallaxRef = useRef<HTMLDivElement>(null);
  const centerTiltRef = useRef<HTMLDivElement>(null);
  const avatarDepthRef = useRef<HTMLDivElement>(null);
  const glowDepthRef = useRef<HTMLDivElement>(null);
  const sheenRef = useRef<HTMLDivElement>(null);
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

  // Smooth damped cursor-reacting parallax & 3D tilt (exponential decay tau = 0.16s).
  useEffect(() => {
    const hero = heroRef.current;
    if (!hero || shouldReduceMotion) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reduced.matches) return;

    const controller = new AbortController();
    const { signal } = controller;

    let tx = 0;
    let ty = 0;
    let px = 0;
    let py = 0;
    let last = 0;
    let raf = 0;
    let disposed = false;

    const applyTransforms = () => {
      if (bgParallaxRef.current) {
        bgParallaxRef.current.style.transform = `translate3d(${(-px * 18).toFixed(2)}px, ${(-py * 12).toFixed(2)}px, 0)`;
      }
      if (centerTiltRef.current) {
        centerTiltRef.current.style.transform = `perspective(1200px) translate3d(${(px * 12).toFixed(2)}px, ${(py * 10).toFixed(2)}px, 0) rotateY(${(px * 7.5).toFixed(3)}deg) rotateX(${(-py * 6.5).toFixed(3)}deg)`;
      }
      if (avatarDepthRef.current) {
        avatarDepthRef.current.style.transform = `translate3d(${(px * 8).toFixed(2)}px, ${(py * 7).toFixed(2)}px, 24px)`;
      }
      if (glowDepthRef.current) {
        glowDepthRef.current.style.transform = `translate3d(${(px * 18).toFixed(2)}px, ${(py * 14).toFixed(2)}px, 0)`;
      }
      if (sheenRef.current) {
        const sx = 50 + px * 32;
        const sy = 40 + py * 32;
        const strength = Math.min(0.28, (Math.abs(px) + Math.abs(py)) * 0.16);
        sheenRef.current.style.background = `radial-gradient(circle at ${sx.toFixed(1)}% ${sy.toFixed(1)}%, rgba(255,255,255,${strength.toFixed(3)}), transparent 62%)`;
      }
      hero.dataset.cursorX = px.toFixed(3);
      hero.dataset.cursorY = py.toFixed(3);
    };

    const tick = (now: number) => {
      raf = 0;
      const dt = last ? Math.min(0.08, (now - last) / 1000) : 1 / 60;
      last = now;
      const pk = 1 - Math.exp(-dt / 0.16);
      px += (tx - px) * pk;
      py += (ty - py) * pk;

      if (Math.abs(tx - px) < 0.001 && Math.abs(ty - py) < 0.001) {
        px = tx;
        py = ty;
      }

      applyTransforms();

      if (Math.abs(tx - px) > 0.001 || Math.abs(ty - py) > 0.001) {
        wake();
      } else {
        last = 0;
      }
    };

    const wake = () => {
      if (!disposed && !raf && !reduced.matches) {
        raf = window.requestAnimationFrame(tick);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const r = hero.getBoundingClientRect();
      if (!r.width || !r.height) return;
      tx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
      ty = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
      wake();
    };

    const onPointerLeave = () => {
      tx = 0;
      ty = 0;
      wake();
    };

    const onReducedChange = () => {
      if (reduced.matches) {
        tx = 0;
        ty = 0;
        px = 0;
        py = 0;
        if (raf) {
          window.cancelAnimationFrame(raf);
          raf = 0;
        }
        applyTransforms();
      }
    };

    hero.addEventListener('pointermove', onPointerMove, { passive: true, signal });
    hero.addEventListener('pointerleave', onPointerLeave, { signal });
    reduced.addEventListener('change', onReducedChange, { signal });
    applyTransforms();

    return () => {
      disposed = true;
      controller.abort();
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [shouldReduceMotion]);

  const topRowSlides = HERO_GALLERY_SLIDES;
  const bottomRowSlides = [...HERO_GALLERY_SLIDES.slice(3), ...HERO_GALLERY_SLIDES.slice(0, 3)];

  return (
    <section
      ref={heroRef}
      aria-label="Coco the Birb showcase intro"
      className="relative flex min-h-[100svh] w-full flex-col items-center justify-center overflow-hidden px-5 py-10 sm:px-6 sm:py-12 select-none"
    >
      {/* Flowing ScrollVelocity Gallery Backdrop */}
      <motion.div
        style={
          shouldReduceMotion
            ? undefined
            : { opacity: marqueeOpacity, scale: marqueeScale }
        }
        className="pointer-events-none absolute inset-0 flex flex-col justify-center opacity-22 sm:opacity-35 dark:opacity-18 sm:dark:opacity-30"
        aria-hidden="true"
      >
        <div
          ref={bgParallaxRef}
          className="flex flex-col justify-center gap-4 sm:gap-8 will-change-transform"
        >
          <ScrollVelocity velocity={2.8} className="py-1">
            {topRowSlides.map((slide) => (
              <div
                key={`top-${slide.id}`}
                className={`relative h-[6.25rem] w-[8.75rem] sm:h-[10rem] sm:w-[15rem] lg:h-[12.5rem] lg:w-[19rem] overflow-hidden border ${palette.border} ${theme.radiusClass}`}
              >
                <img
                  src={slide.src}
                  alt={slide.title}
                  loading="eager"
                  decoding="async"
                  className={`h-full w-full object-cover ${slide.objectPosition || 'object-center'}`}
                />
              </div>
            ))}
          </ScrollVelocity>

          <ScrollVelocity
            velocity={2.2}
            className={`py-1 sm:py-2 tracking-wider ${theme.displayFontClass} ${palette.accentText} opacity-65 sm:opacity-75`}
          >
            {`${profile.name} · ${profile.handle} · YouTube Shorts · Instagram · Threads · `}
          </ScrollVelocity>

          <ScrollVelocity velocity={-2.8} className="py-1">
            {bottomRowSlides.map((slide) => (
              <div
                key={`bot-${slide.id}`}
                className={`relative h-[6.25rem] w-[8.75rem] sm:h-[10rem] sm:w-[15rem] lg:h-[12.5rem] lg:w-[19rem] overflow-hidden border ${palette.border} ${theme.radiusClass}`}
              >
                <img
                  src={slide.src}
                  alt={slide.title}
                  loading="eager"
                  decoding="async"
                  className={`h-full w-full object-cover ${slide.objectPosition || 'object-center'}`}
                />
              </div>
            ))}
          </ScrollVelocity>
        </div>
      </motion.div>

      {/* Soft Radial Vignette so Center Portrait & Text Pop Cleanly */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            theme.id === ThemeId.Christmas
              ? darkMode
                ? 'radial-gradient(ellipse 88% 68% at 50% 52%, rgba(10, 22, 16, 0.94) 0%, rgba(10, 22, 16, 0.72) 50%, rgba(10, 22, 16, 0.9) 100%)'
                : 'radial-gradient(ellipse 88% 68% at 50% 52%, rgba(245, 248, 245, 0.95) 0%, rgba(245, 248, 245, 0.74) 50%, rgba(245, 248, 245, 0.9) 100%)'
              : darkMode
                ? 'radial-gradient(ellipse 88% 68% at 50% 52%, rgba(9, 13, 8, 0.94) 0%, rgba(9, 13, 8, 0.74) 50%, rgba(9, 13, 8, 0.9) 100%)'
                : 'radial-gradient(ellipse 88% 68% at 50% 52%, rgba(250, 250, 247, 0.95) 0%, rgba(250, 250, 247, 0.76) 50%, rgba(250, 250, 247, 0.9) 100%)',
        }}
      />

      {/* Centered Coco the Birb PFP (>= 220px diameter on desktop, crisp compact framing on mobile) & Smooth Intro */}
      <motion.div
        style={
          shouldReduceMotion
            ? undefined
            : { scale: centerScale, opacity: centerOpacity, y: centerY }
        }
        initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 flex w-full max-w-xl flex-col items-center text-center"
      >
        <div
          ref={centerTiltRef}
          className="flex w-full flex-col items-center text-center will-change-transform"
          style={{ transformStyle: 'preserve-3d' }}
        >
          <div className="relative group coco-avatar-float cursor-pointer">
            {/* Circular Accent Glow */}
            <div
              ref={glowDepthRef}
              className="absolute -inset-4 sm:-inset-5 rounded-full opacity-70 blur-3xl transition-all duration-500 group-hover:opacity-95 group-hover:scale-105 dark:opacity-90 will-change-transform"
              style={{ backgroundColor: theme.accentHex }}
              aria-hidden="true"
            />
            <div
              ref={avatarDepthRef}
              className={`coco-avatar-frame relative h-[184px] w-[184px] sm:h-[248px] sm:w-[248px] overflow-hidden rounded-full border-2 will-change-transform ${palette.surfaceSubtle} ${palette.border}`}
            >
              <img
                src={profile.avatarUrl || '/src/assets/images/coco_youtube_pfp.jpg'}
                alt={`${profile.name} centered portrait`}
                fetchPriority="high"
                decoding="async"
                referrerPolicy="no-referrer"
                className="coco-avatar-img h-full w-full object-cover"
              />
              {/* Subtle cursor-tracked sheen */}
              <div
                ref={sheenRef}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full"
              />
            </div>
            {theme.id === ThemeId.Christmas && (
              <SantaHatAccent className="absolute -top-9 left-4 z-20 h-16 w-20 -rotate-12 sm:-top-12 sm:left-6 sm:h-20 sm:w-28" />
            )}
          </div>

          <h2
            className={`mt-5 sm:mt-7 text-3xl sm:text-5xl font-semibold tracking-tight ${theme.displayFontClass} ${palette.textPrimary}`}
          >
            {profile.name}
          </h2>
          <p className={`mt-1.5 sm:mt-2 font-mono text-xs sm:text-sm ${palette.accentText}`}>
            {profile.handle}
          </p>
          <p className={`mt-2 max-w-[32ch] sm:max-w-md px-2 text-xs leading-relaxed sm:text-sm ${palette.textSecondary}`}>
            {profile.availability} · {profile.role}
          </p>

          <button
            type="button"
            onClick={onScrollToHub}
            className="liquid-glass-pill mt-6 sm:mt-8 inline-flex items-center gap-2 px-6 py-2.5 text-xs sm:text-sm font-medium transition-transform duration-200 hover:-translate-y-0.5 active:scale-[0.98]"
          >
            <span className="relative z-10">Scroll to Bio Hub</span>
            <ChevronDown className="relative z-10 h-4 w-4 animate-bounce opacity-85" aria-hidden="true" />
          </button>
        </div>
      </motion.div>
    </section>
  );
}
