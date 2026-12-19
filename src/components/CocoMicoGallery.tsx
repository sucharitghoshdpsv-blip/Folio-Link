import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Heart,
  Maximize2,
  Settings2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import PolaroidLineCarousel, {
  type Slide,
} from '@/components/ui/polaroid-line-carousel';
import type { ThemeTokens } from '../data/themes';
import type { GalleryBirdTag, GalleryPhoto } from '../types/portfolio';
import {
  filterGalleryPhotos,
  getBirdTagLabel,
} from '../utils/galleryAndDigest';
import { sanitizeSafeAssetUrl } from '../utils/linkExtractor';

interface CocoMicoGalleryProps {
  photos: GalleryPhoto[];
  theme: ThemeTokens;
  darkMode: boolean;
  isOwner: boolean;
  forcedMobile?: boolean;
  onReactPhoto: (photoId: string, action: 'like' | 'unlike') => Promise<void>;
  onOpenManageGallery?: () => void;
}

const LIKED_STORAGE_KEY = 'coco-birb-gallery-liked-v1';

const FILTER_TABS: Array<{ id: 'all' | GalleryBirdTag; label: string }> = [
  { id: 'all', label: 'All Moments' },
  { id: 'coco', label: 'Coco' },
  { id: 'mico', label: 'Mico' },
  { id: 'duo', label: 'Duo' },
];

function readLikedIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LIKED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string')
      : [];
  } catch {
    return [];
  }
}

export function CocoMicoGallery({
  photos,
  theme,
  darkMode,
  isOwner,
  forcedMobile = false,
  onReactPhoto,
  onOpenManageGallery,
}: CocoMicoGalleryProps) {
  const [filter, setFilter] = useState<'all' | GalleryBirdTag>('all');
  const [carouselIndex, setCarouselIndex] = useState(0);
  const [activePhotoId, setActivePhotoId] = useState<string | null>(null);
  const [likedIds, setLikedIds] = useState<string[]>(() => readLikedIds());
  const shouldReduceMotion = useReducedMotion();

  const palette = darkMode ? theme.dark : theme.light;
  const visiblePhotos = useMemo(
    () => photos.filter((p) => p.visible !== false),
    [photos],
  );
  const availableTabs = useMemo(
    () =>
      FILTER_TABS.filter(
        (tab) => tab.id === 'all' || visiblePhotos.some((p) => p.birdTag === tab.id),
      ),
    [visiblePhotos],
  );
  const activeFilter: 'all' | GalleryBirdTag = availableTabs.some((t) => t.id === filter)
    ? filter
    : 'all';
  const filteredPhotos = useMemo(
    () => filterGalleryPhotos(visiblePhotos, activeFilter),
    [visiblePhotos, activeFilter],
  );

  const safeCarouselIndex = Math.min(
    Math.max(0, carouselIndex),
    Math.max(0, filteredPhotos.length - 1),
  );
  const currentCarouselPhoto = filteredPhotos[safeCarouselIndex] ?? null;

  const slides: Slide[] = useMemo(
    () =>
      filteredPhotos.map((photo) => {
        const tagText = getBirdTagLabel(photo.birdTag);
        const metaPrefix = photo.dateLabel ? `${tagText} · ${photo.dateLabel}` : tagText;
        return {
          id: photo.id,
          image: sanitizeSafeAssetUrl(photo.imageUrl) ?? undefined,
          title: photo.title,
          caption: photo.caption ? `${metaPrefix} — ${photo.caption}` : metaPrefix,
          alt: `${photo.title} (${tagText})`,
          objectPositionClass: photo.objectPosition || 'object-center',
        };
      }),
    [filteredPhotos],
  );

  const activeIndex = activePhotoId
    ? filteredPhotos.findIndex((p) => p.id === activePhotoId)
    : -1;
  const activePhoto = activeIndex >= 0 ? filteredPhotos[activeIndex] : null;

  const handleSlideClick = useCallback(
    (idx: number) => {
      const target = filteredPhotos[idx];
      if (target) setActivePhotoId(target.id);
    },
    [filteredPhotos],
  );

  useEffect(() => {
    if (!activePhoto) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setActivePhotoId(null);
      } else if (e.key === 'ArrowRight' && filteredPhotos.length > 1) {
        const nextIdx = (activeIndex + 1) % filteredPhotos.length;
        setActivePhotoId(filteredPhotos[nextIdx].id);
      } else if (e.key === 'ArrowLeft' && filteredPhotos.length > 1) {
        const prevIdx =
          (activeIndex - 1 + filteredPhotos.length) % filteredPhotos.length;
        setActivePhotoId(filteredPhotos[prevIdx].id);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activePhoto, activeIndex, filteredPhotos]);

  function toggleLike(photo: GalleryPhoto) {
    const alreadyLiked = likedIds.includes(photo.id);
    const nextAction = alreadyLiked ? 'unlike' : 'like';
    const nextLiked = alreadyLiked
      ? likedIds.filter((id) => id !== photo.id)
      : [...likedIds, photo.id];
    setLikedIds(nextLiked);
    try {
      window.localStorage.setItem(LIKED_STORAGE_KEY, JSON.stringify(nextLiked));
    } catch {
      // Ignore storage errors
    }
    void onReactPhoto(photo.id, nextAction);
  }

  function stepPhoto(delta: number) {
    if (filteredPhotos.length < 2 || activeIndex < 0) return;
    const nextIdx =
      (activeIndex + delta + filteredPhotos.length) % filteredPhotos.length;
    setActivePhotoId(filteredPhotos[nextIdx].id);
  }

  if (visiblePhotos.length === 0 && !isOwner) {
    return null;
  }

  const isCurrentLiked = currentCarouselPhoto
    ? likedIds.includes(currentCarouselPhoto.id)
    : false;

  return (
    <section
      id="coco-mico-gallery"
      aria-label="Coco and Mico Photo Gallery"
      className="col-span-1 w-full pt-2"
    >
      <div
        className={`${theme.cardBorderWidthClass} overflow-hidden transition-colors duration-200 ${palette.surface} ${palette.border} ${theme.radiusClass} ${theme.cardShadowClass}`}
      >
        <div
          className={`flex flex-wrap items-end justify-between gap-4 border-b p-5 ${
            forcedMobile ? '' : 'sm:px-7 sm:py-5'
          } ${palette.border}`}
        >
          <div>
            <p
              className={`inline-flex items-center gap-1.5 text-xs font-medium ${palette.accentText}`}
            >
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Community Scrapbook</span>
            </p>
            <h2
              className={`mt-1 text-xl sm:text-2xl font-semibold tracking-tight ${theme.displayFontClass} ${palette.textPrimary}`}
            >
              Coco &amp; Mico Photo Gallery
            </h2>
            <p className={`mt-1 text-xs ${palette.textSecondary}`}>
              Drag the clothesline or use arrows to swing through snapshots — click the center print to view full-size.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="tablist"
              aria-label="Filter gallery photos"
              className={`inline-flex flex-wrap items-center gap-1 border p-1 ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}
            >
              {availableTabs.map((tab) => {
                const selected = activeFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => {
                      setFilter(tab.id);
                      setCarouselIndex(0);
                    }}
                    className={`min-h-[34px] px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${theme.radiusClass} ${
                      selected
                        ? `${palette.surface} ${palette.textPrimary}`
                        : `${palette.textSecondary} hover:opacity-85`
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {isOwner && onOpenManageGallery && (
              <button
                type="button"
                onClick={onOpenManageGallery}
                className={`inline-flex min-h-[36px] items-center gap-1.5 border px-3 py-1.5 text-xs font-medium whitespace-nowrap ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
              >
                <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Manage</span>
              </button>
            )}
          </div>
        </div>

        {filteredPhotos.length === 0 ? (
          <div
            className={`m-5 border border-dashed p-8 text-center text-xs ${palette.surfaceSubtle} ${palette.border} ${palette.textSecondary} ${theme.radiusClass}`}
          >
            No photos in this filter yet.
          </div>
        ) : (
          <div className="relative w-full">
            <PolaroidLineCarousel
              slides={slides}
              height={forcedMobile ? 460 : 530}
              cardWidth={forcedMobile ? 220 : 275}
              sag={forcedMobile ? 30 : 42}
              swing={shouldReduceMotion ? 0 : 1}
              autoplay={shouldReduceMotion ? 0 : 4800}
              loop
              string={darkMode ? '#b9a88e' : '#8a7f72'}
              background={palette.qrBackground}
              ink={palette.qrForeground}
              ariaLabel="Coco and Mico polaroid clothesline carousel"
              onChange={setCarouselIndex}
              onActiveSlideClick={handleSlideClick}
              barExtra={
                currentCarouselPhoto ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => toggleLike(currentCarouselPhoto)}
                      aria-label={`${isCurrentLiked ? 'Unlike' : 'Like'} ${currentCarouselPhoto.title}`}
                      aria-pressed={isCurrentLiked}
                      className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-medium tabular-nums transition-transform duration-150 active:scale-95 ${
                        isCurrentLiked
                          ? 'border-rose-500/70 bg-rose-500 text-white'
                          : `${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary}`
                      }`}
                    >
                      <Heart
                        className={`h-3.5 w-3.5 ${isCurrentLiked ? 'fill-current' : ''}`}
                        aria-hidden="true"
                      />
                      <span>{currentCarouselPhoto.likes}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActivePhotoId(currentCarouselPhoto.id)}
                      aria-label={`View full size: ${currentCarouselPhoto.title}`}
                      title="View full size"
                      className={`inline-flex h-9 w-9 items-center justify-center rounded-full border transition-colors ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary}`}
                    >
                      <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ) : null
              }
            />
          </div>
        )}
      </div>

      {/* Lightbox Modal */}
      <AnimatePresence>
        {activePhoto && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setActivePhotoId(null)}
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-3 sm:p-6 backdrop-blur-sm"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={activePhoto.title}
              initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className={`relative flex w-full max-w-4xl flex-col overflow-hidden border md:grid md:grid-cols-12 ${palette.surface} ${palette.border} ${theme.radiusClass} shadow-2xl max-h-[90vh]`}
            >
              <button
                type="button"
                onClick={() => setActivePhotoId(null)}
                aria-label="Close photo viewer"
                className="absolute right-3 top-3 z-20 flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-black/60 text-white backdrop-blur-md transition-colors hover:bg-black/80"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>

              <div className="relative flex items-center justify-center bg-black/45 md:col-span-7 max-h-[56vh] md:max-h-[78vh] overflow-hidden">
                {sanitizeSafeAssetUrl(activePhoto.imageUrl) && (
                  <img
                    src={sanitizeSafeAssetUrl(activePhoto.imageUrl)!}
                    alt={activePhoto.title}
                    className="h-full max-h-[56vh] md:max-h-[78vh] w-full object-contain"
                  />
                )}

                {filteredPhotos.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => stepPhoto(-1)}
                      aria-label="Previous photo"
                      className="absolute left-3 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-black/55 text-white backdrop-blur-md transition-transform hover:scale-105"
                    >
                      <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => stepPhoto(1)}
                      aria-label="Next photo"
                      className="absolute right-3 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-black/55 text-white backdrop-blur-md transition-transform hover:scale-105"
                    >
                      <ChevronRight className="h-5 w-5" aria-hidden="true" />
                    </button>
                  </>
                )}
              </div>

              <div className="flex flex-col justify-between p-5 sm:p-6 md:col-span-5 overflow-y-auto">
                <div>
                  <p className={`text-xs font-medium ${palette.accentText}`}>
                    {getBirdTagLabel(activePhoto.birdTag)}
                    {activePhoto.dateLabel ? ` · ${activePhoto.dateLabel}` : ''}
                    <span className={`ml-2 font-mono ${palette.textSecondary}`}>
                      {activeIndex + 1} / {filteredPhotos.length}
                    </span>
                  </p>
                  <h3
                    className={`mt-2 text-xl sm:text-2xl font-semibold tracking-tight ${theme.displayFontClass} ${palette.textPrimary}`}
                  >
                    {activePhoto.title}
                  </h3>
                  {activePhoto.caption && (
                    <p className={`mt-3 text-sm leading-relaxed ${palette.textSecondary}`}>
                      {activePhoto.caption}
                    </p>
                  )}
                </div>

                <div className={`mt-6 flex items-center justify-between gap-3 border-t pt-4 ${palette.border}`}>
                  <button
                    type="button"
                    onClick={() => toggleLike(activePhoto)}
                    aria-pressed={likedIds.includes(activePhoto.id)}
                    className={`inline-flex min-h-[40px] items-center gap-2 border px-4 py-2 text-xs font-medium transition-transform active:scale-95 ${theme.radiusClass} ${
                      likedIds.includes(activePhoto.id)
                        ? 'border-rose-500/60 bg-rose-500 text-white'
                        : `${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary}`
                    }`}
                  >
                    <Heart
                      className={`h-4 w-4 ${
                        likedIds.includes(activePhoto.id) ? 'fill-current' : ''
                      }`}
                      aria-hidden="true"
                    />
                    <span>
                      {likedIds.includes(activePhoto.id) ? 'Loved' : 'Send Heart'} ·{' '}
                      <span className="tabular-nums">{activePhoto.likes}</span>
                    </span>
                  </button>

                  {filteredPhotos.length > 1 && (
                    <span className={`text-[11px] ${palette.textSecondary}`}>
                      ← / → keys
                    </span>
                  )}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
