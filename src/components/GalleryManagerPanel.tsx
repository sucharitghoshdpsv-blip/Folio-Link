import React, { useRef, useState } from 'react';
import {
  Camera,
  Eye,
  EyeOff,
  Heart,
  ImagePlus,
  Trash2,
  Upload,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import type { ThemeTokens } from '../data/themes';
import type { GalleryBirdTag, GalleryPhoto } from '../types/portfolio';
import { isVerifiedOwnerGoogleUser } from '../utils/cloudSync';
import {
  GALLERY_BIRD_OPTIONS,
  getBirdTagLabel,
} from '../utils/galleryAndDigest';
import { sanitizeSafeAssetUrl } from '../utils/linkExtractor';

interface GalleryManagerPanelProps {
  photos: GalleryPhoto[];
  theme: ThemeTokens;
  darkMode: boolean;
  ownerToken: string;
  onPhotosChange: (nextPhotos: GalleryPhoto[]) => void;
}

const MAX_CLOUD_DATA_URL_LENGTH = 220_000;

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported image format.'));
      img.onload = () => {
        const renderAt = (maxSide: number, quality: number): string => {
          const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
          const targetW = Math.max(1, Math.round(img.width * scale));
          const targetH = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            throw new Error('Canvas compression unavailable.');
          }
          ctx.drawImage(img, 0, 0, targetW, targetH);
          const webpDataUrl = canvas.toDataURL('image/webp', quality);
          if (webpDataUrl.startsWith('data:image/webp')) {
            return webpDataUrl;
          }
          return canvas.toDataURL('image/jpeg', quality);
        };

        try {
          let result = renderAt(960, 0.82);
          for (const q of [0.72, 0.6, 0.5]) {
            if (result.length <= MAX_CLOUD_DATA_URL_LENGTH) break;
            result = renderAt(960, q);
          }
          if (result.length > 280_000) {
            result = renderAt(720, 0.55);
          }
          if (result.length > 290_000) {
            reject(new Error('Photo is still too detailed after compression. Pick a smaller photo or paste an image link.'));
            return;
          }
          resolve(result);
        } catch (err) {
          reject(err instanceof Error ? err : new Error('Canvas compression unavailable.'));
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function GalleryManagerPanel({
  photos,
  theme,
  darkMode,
  ownerToken,
  onPhotosChange,
}: GalleryManagerPanelProps) {
  const palette = darkMode ? theme.dark : theme.light;
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [birdTag, setBirdTag] = useState<GalleryBirdTag>('coco');
  const [dateLabel, setDateLabel] = useState('Dec 2026');
  const [imageUrl, setImageUrl] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [previewName, setPreviewName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setStatusMsg('');
    if (!file.type.startsWith('image/')) {
      setError('Choose a JPEG, PNG, or WebP photo.');
      return;
    }
    try {
      const compressed = await compressImageToDataUrl(file);
      setImageDataUrl(compressed);
      setImageUrl('');
      setPreviewName(file.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load image.');
    }
  }

  async function handleAddPhoto(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    if (title.trim().length < 2) {
      setError('Add a short title for this moment.');
      return;
    }
    if (!imageDataUrl && !imageUrl.trim()) {
      setError('Upload a photo from your device or paste an image URL.');
      return;
    }

    const canFallbackToCloud = isVerifiedOwnerGoogleUser(auth.currentUser);
    const buildDirectPhoto = (): GalleryPhoto | null => {
      const safeAsset = sanitizeSafeAssetUrl(imageDataUrl || imageUrl.trim());
      if (!safeAsset) return null;
      return {
        id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: title.trim().slice(0, 80),
        caption: caption.trim().slice(0, 260),
        imageUrl: safeAsset,
        birdTag,
        dateLabel: dateLabel.trim().slice(0, 24) || 'Dec 2026',
        objectPosition: 'object-center',
        likes: 0,
        visible: true,
        createdAt: new Date().toISOString(),
      };
    };

    setSaving(true);
    try {
      let updatedViaServer = false;
      if (ownerToken) {
        try {
          const res = await fetch('/api/owner/gallery', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${ownerToken}`,
            },
            body: JSON.stringify({
              title: title.trim(),
              caption: caption.trim(),
              birdTag,
              dateLabel: dateLabel.trim(),
              ...(imageDataUrl
                ? { imageDataUrl, storeInlineDataUrl: true }
                : { imageUrl: imageUrl.trim() }),
            }),
          });
          const data = (await res.json()) as {
            error?: string;
            galleryPhotos?: GalleryPhoto[];
          };
          if (res.ok && data.galleryPhotos) {
            onPhotosChange(data.galleryPhotos);
            updatedViaServer = true;
          } else if (!canFallbackToCloud) {
            setError(data.error || 'Could not add photo.');
            return;
          }
        } catch {
          if (!canFallbackToCloud) {
            setError('Network error adding photo.');
            return;
          }
        }
      }

      if (!updatedViaServer) {
        if (!canFallbackToCloud) {
          setError('Owner session required to add photos.');
          return;
        }
        const directPhoto = buildDirectPhoto();
        if (!directPhoto) {
          setError('Provide a valid HTTPS image URL or compressed JPEG/PNG/WebP photo.');
          return;
        }
        onPhotosChange([directPhoto, ...photos]);
      }

      setTitle('');
      setCaption('');
      setImageUrl('');
      setImageDataUrl('');
      setPreviewName('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      setStatusMsg('Added to the Coco & Mico Photo Gallery and synced to cloud.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleVisible(photo: GalleryPhoto) {
    const canFallbackToCloud = isVerifiedOwnerGoogleUser(auth.currentUser);
    const optimistic = photos.map((p) =>
      p.id === photo.id ? { ...p, visible: !p.visible } : p,
    );
    if (!ownerToken && canFallbackToCloud) {
      onPhotosChange(optimistic);
      return;
    }
    try {
      const res = await fetch(`/api/owner/gallery/${encodeURIComponent(photo.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({ visible: !photo.visible }),
      });
      const data = (await res.json()) as { galleryPhotos?: GalleryPhoto[] };
      if (res.ok && data.galleryPhotos) {
        onPhotosChange(data.galleryPhotos);
      } else if (canFallbackToCloud) {
        onPhotosChange(optimistic);
      }
    } catch {
      if (canFallbackToCloud) {
        onPhotosChange(optimistic);
      }
    }
  }

  async function handleDelete(photoId: string) {
    const canFallbackToCloud = isVerifiedOwnerGoogleUser(auth.currentUser);
    const optimistic = photos.filter((p) => p.id !== photoId);
    if (!ownerToken && canFallbackToCloud) {
      onPhotosChange(optimistic);
      return;
    }
    try {
      const res = await fetch(`/api/owner/gallery/${encodeURIComponent(photoId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${ownerToken}` },
      });
      const data = (await res.json()) as { galleryPhotos?: GalleryPhoto[] };
      if (res.ok && data.galleryPhotos) {
        onPhotosChange(data.galleryPhotos);
      } else if (canFallbackToCloud) {
        onPhotosChange(optimistic);
      }
    } catch {
      if (canFallbackToCloud) {
        onPhotosChange(optimistic);
      }
    }
  }

  return (
    <div className="space-y-6">
      <div className={`border p-6 ${palette.surface} ${palette.border} ${theme.radiusClass}`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className={`inline-flex items-center gap-1.5 text-xs font-medium ${palette.accentText}`}>
              <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Gallery Snapshot</span>
            </p>
            <h2 className={`mt-1 text-xl font-semibold ${theme.displayFontClass} ${palette.textPrimary}`}>
              Coco &amp; Mico Photo Gallery
            </h2>
            <p className={`mt-1 text-xs ${palette.textSecondary}`}>
              Upload photos directly from your phone or paste an image link. Visitors can filter by bird and leave persistent hearts.
            </p>
          </div>
          <span className={`font-mono text-xs tabular-nums ${palette.textSecondary}`}>
            {photos.length} / 60 photos
          </span>
        </div>

        <form onSubmit={(e) => void handleAddPhoto(e)} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="gal-title" className={`block text-xs font-medium ${palette.textPrimary}`}>
                Photo Title
              </label>
              <input
                id="gal-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Cozy Sunday Perch"
                className={`mt-1 w-full border px-3 py-2 text-xs ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="gal-bird" className={`block text-xs font-medium ${palette.textPrimary}`}>
                  Bird
                </label>
                <select
                  id="gal-bird"
                  value={birdTag}
                  onChange={(e) => setBirdTag(e.target.value as GalleryBirdTag)}
                  className={`mt-1 w-full border px-3 py-2 text-xs ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                >
                  {GALLERY_BIRD_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="gal-date" className={`block text-xs font-medium ${palette.textPrimary}`}>
                  Date Label
                </label>
                <input
                  id="gal-date"
                  type="text"
                  value={dateLabel}
                  onChange={(e) => setDateLabel(e.target.value)}
                  placeholder="Dec 2026"
                  className={`mt-1 w-full border px-3 py-2 text-xs ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                />
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="gal-caption" className={`block text-xs font-medium ${palette.textPrimary}`}>
              Short Caption
            </label>
            <textarea
              id="gal-caption"
              rows={2}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Tell fans the story behind this moment..."
              className={`mt-1 w-full border px-3 py-2 text-xs ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="gal-url" className={`block text-xs font-medium ${palette.textPrimary}`}>
                Image URL (optional if uploading)
              </label>
              <input
                id="gal-url"
                type="url"
                value={imageUrl}
                onChange={(e) => {
                  setImageUrl(e.target.value);
                  if (e.target.value.trim()) {
                    setImageDataUrl('');
                    setPreviewName('');
                  }
                }}
                placeholder="https://..."
                className={`mt-1 w-full border px-3 py-2 text-xs ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
              />
            </div>

            <div>
              <span className={`block text-xs font-medium ${palette.textPrimary}`}>
                Or Upload From Device
              </span>
              <div className="mt-1 flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => void handleFileSelected(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className={`inline-flex items-center gap-1.5 border px-3 py-2 text-xs font-medium ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{previewName ? 'Change Photo' : 'Choose Image'}</span>
                </button>
                {previewName && (
                  <span className={`truncate text-xs ${palette.accentText}`}>
                    {previewName}
                  </span>
                )}
              </div>
            </div>
          </div>

          {error && (
            <p className="text-xs text-rose-500" role="alert">
              {error}
            </p>
          )}
          {statusMsg && (
            <p className={`text-xs font-medium ${palette.accentText}`} role="status">
              {statusMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium disabled:opacity-60 ${theme.radiusClass} ${palette.accentBg} ${palette.accentSolidText}`}
          >
            <Camera className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{saving ? 'Adding Photo...' : 'Add to Gallery'}</span>
          </button>
        </form>
      </div>

      {/* Existing Photos */}
      <div className={`border p-6 ${palette.surface} ${palette.border} ${theme.radiusClass}`}>
        <h3 className={`text-sm font-semibold ${palette.textPrimary}`}>
          Published Snapshots ({photos.length})
        </h3>
        {photos.length === 0 ? (
          <p className={`mt-3 text-xs ${palette.textSecondary}`}>
            No gallery photos yet. Add Coco or Mico&apos;s first snapshot above.
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {photos.map((photo) => {
              const safeSrc = sanitizeSafeAssetUrl(photo.imageUrl);
              return (
                <div
                  key={photo.id}
                  className={`flex flex-col overflow-hidden border ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass} ${
                    photo.visible ? '' : 'opacity-60'
                  }`}
                >
                  <div className="aspect-[4/3] w-full overflow-hidden bg-black/20">
                    {safeSrc ? (
                      <img
                        src={safeSrc}
                        alt={photo.title}
                        className={`h-full w-full object-cover ${photo.objectPosition || 'object-center'}`}
                      />
                    ) : null}
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-3.5">
                    <div>
                      <p className={`text-[11px] font-medium ${palette.accentText}`}>
                        {getBirdTagLabel(photo.birdTag)}
                        {photo.dateLabel ? ` · ${photo.dateLabel}` : ''}
                      </p>
                      <h4 className={`mt-0.5 text-sm font-semibold ${palette.textPrimary}`}>
                        {photo.title}
                      </h4>
                      {photo.caption && (
                        <p className={`mt-1 line-clamp-2 text-xs ${palette.textSecondary}`}>
                          {photo.caption}
                        </p>
                      )}
                    </div>

                    <div className={`mt-3 flex items-center justify-between gap-2 border-t pt-2.5 text-xs ${palette.border}`}>
                      <span className={`inline-flex items-center gap-1 tabular-nums ${palette.textSecondary}`}>
                        <Heart className="h-3.5 w-3.5 text-rose-400" aria-hidden="true" />
                        {photo.likes}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleToggleVisible(photo)}
                          aria-label={photo.visible ? 'Hide photo' : 'Show photo'}
                          className={`inline-flex items-center gap-1 border px-2 py-1 text-[11px] ${palette.surface} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                        >
                          {photo.visible ? (
                            <>
                              <Eye className="h-3 w-3" aria-hidden="true" />
                              <span>Visible</span>
                            </>
                          ) : (
                            <>
                              <EyeOff className="h-3 w-3" aria-hidden="true" />
                              <span>Hidden</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(photo.id)}
                          aria-label={`Delete ${photo.title}`}
                          className={`inline-flex items-center justify-center border p-1.5 text-rose-400 ${palette.surface} ${palette.border} ${theme.radiusClass}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
