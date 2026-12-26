import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  FoldHorizontal,
  Laptop,
  Link2,
  Lock,
  Moon,
  Plus,
  QrCode,
  ScanLine,
  Search,
  Shield,
  Smartphone,
  Sparkles,
  Sun,
  Tablet,
  Trash2,
} from 'lucide-react';
import QRCode from 'qrcode';
import { PORTFOLIO_THEMES, ThemeTokens } from '../data/themes';
import {
  CreatorInsightsConfig,
  DeviceViewport,
  ExtractedLinkData,
  LinkCategory,
  PortfolioLink,
  PortfolioState,
  SocialAccount,
  ThemeId,
} from '../types/portfolio';
import { hashPasscode, validateNewPasscode } from '../utils/crypto';
import {
  auditSeoConfig,
  buildShareUrl,
} from '../utils/domain';
import { sanitizeHrefUrl, sanitizeSafeAssetUrl } from '../utils/linkExtractor';
import { PortfolioView } from './PortfolioView';
import { GalleryManagerPanel } from './GalleryManagerPanel';

interface CustomizeViewProps {
  state: PortfolioState;
  theme: ThemeTokens;
  ownerToken: string;
  envPasscodeManaged: boolean;
  unlockedLinkIds: string[];
  initialSection?: StudioSection;
  onUpdateState: (updater: (prev: PortfolioState) => PortfolioState) => void;
  onLockNow: () => void;
  onSimulateQrScan?: () => void;
  onStudioAuthSynced?: (studioAuth: { passcodeHash: string; salt: string }) => void;
}

export type StudioSection = 'links' | 'gallery' | 'appearance' | 'domain-security' | 'seo';

const DEVICE_FRAMES: Array<{
  id: DeviceViewport;
  label: string;
  widthPx: number;
  widthLabel: string;
}> = [
  { id: DeviceViewport.Mobile, label: 'Mobile', widthPx: 390, widthLabel: '390px' },
  { id: DeviceViewport.Foldable, label: 'Foldable', widthPx: 717, widthLabel: '717px' },
  { id: DeviceViewport.Tablet, label: 'Tablet', widthPx: 820, widthLabel: '820px' },
  { id: DeviceViewport.Laptop, label: 'Laptop', widthPx: 1120, widthLabel: '1120px' },
];

export function CustomizeView({
  state,
  theme,
  ownerToken,
  envPasscodeManaged,
  unlockedLinkIds,
  initialSection = 'links',
  onUpdateState,
  onLockNow,
  onSimulateQrScan,
  onStudioAuthSynced,
}: CustomizeViewProps) {
  const [section, setSection] = useState<StudioSection>(initialSection);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);
  const [previewDevice, setPreviewDevice] = useState<DeviceViewport>(DeviceViewport.Foldable);
  const [copiedQrUrl, setCopiedQrUrl] = useState(false);
  const [qrPngUrl, setQrPngUrl] = useState('');
  const [qrSvgText, setQrSvgText] = useState('');

  // Link Dropper Auto-Extractor State
  const [dropUrl, setDropUrl] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState('');
  const [extractedPreview, setExtractedPreview] = useState<ExtractedLinkData | null>(null);
  const [profileAppliedBanner, setProfileAppliedBanner] = useState('');

  // Editable Auto-Filled Link Draft State
  const [newTitle, setNewTitle] = useState('');
  const [newSubtitle, setNewSubtitle] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newCategory, setNewCategory] = useState<LinkCategory>('video');
  const [newMetricLabel, setNewMetricLabel] = useState('');
  const [newThumbnail, setNewThumbnail] = useState('');
  const [newProtected, setNewProtected] = useState(false);
  const [linkFormError, setLinkFormError] = useState('');

  // Inline Edit Existing Link State
  const [editingLinkId, setEditingLinkId] = useState<string | null>(null);

  // Password Security State
  const [newPasscode, setNewPasscode] = useState('');
  const [passcodeMessage, setPasscodeMessage] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [ownerPasswordInput, setOwnerPasswordInput] = useState('');
  const [ownerPassMsg, setOwnerPassMsg] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  // Manual Instagram Followers Editor State
  const currentIgConfig = state.insightsConfig?.instagramGraphConfig;
  const currentIgMetric = state.insightsConfig?.liveSocialMetrics?.platforms?.find(
    (p) => p.platform === 'instagram',
  );
  const [igManualFollowers, setIgManualFollowers] = useState<string>(() => {
    const val =
      currentIgConfig?.manualFollowersCount ??
      currentIgMetric?.followers ??
      currentIgConfig?.followersCount;
    return val !== null && val !== undefined ? String(val) : '';
  });
  const [igManualMedia, setIgManualMedia] = useState<string>(() => {
    const val = currentIgConfig?.manualMediaCount ?? currentIgConfig?.mediaCount;
    return val !== null && val !== undefined ? String(val) : '';
  });
  const [savingIgManual, setSavingIgManual] = useState(false);
  const [igManualStatus, setIgManualStatus] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const palette = state.darkMode ? theme.dark : theme.light;
  const seoAudit = auditSeoConfig(state.seo, state.customDomain);
  const activeFrame =
    DEVICE_FRAMES.find((f) => f.id === previewDevice) ?? DEVICE_FRAMES[1];
  const qrShareUrl = buildShareUrl(state.customDomain);
  const siteHubHost = qrShareUrl.replace(/^https?:\/\//, '');
  const qrColorStyle = state.qrColorStyle === 'classic' ? 'classic' : 'theme';
  const qrFgColor = qrColorStyle === 'theme' ? palette.qrForeground : '#0F172A';
  const qrBgColor = qrColorStyle === 'theme' ? palette.qrBackground : '#FFFFFF';

  useEffect(() => {
    let active = true;
    async function generateQr() {
      try {
        const [dataUrl, svgString] = await Promise.all([
          QRCode.toDataURL(qrShareUrl, {
            width: 512,
            margin: 2,
            color: { dark: qrFgColor, light: qrBgColor },
          }),
          QRCode.toString(qrShareUrl, {
            type: 'svg',
            margin: 2,
            color: { dark: qrFgColor, light: qrBgColor },
          }),
        ]);
        if (active) {
          setQrPngUrl(dataUrl);
          setQrSvgText(svgString);
        }
      } catch {
        if (active) {
          setQrPngUrl('');
          setQrSvgText('');
        }
      }
    }
    void generateQr();
    return () => {
      active = false;
    };
  }, [qrShareUrl, qrFgColor, qrBgColor]);

  async function handleCopyQrShareUrl() {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(qrShareUrl);
      } else {
        throw new Error('Clipboard API unavailable');
      }
    } catch {
      if (typeof document !== 'undefined') {
        const el = document.createElement('textarea');
        el.value = qrShareUrl;
        el.setAttribute('readonly', '');
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        try {
          document.execCommand('copy');
        } catch {
          // Ignore fallback errors in restricted environments
        }
        document.body.removeChild(el);
      }
    }
    setCopiedQrUrl(true);
    setTimeout(() => setCopiedQrUrl(false), 1800);
  }

  function handleDownloadQrPng() {
    if (!qrPngUrl) return;
    const a = document.createElement('a');
    a.href = qrPngUrl;
    a.download = `${state.profile.name.toLowerCase().replace(/\s+/g, '-')}-qr.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  function handleDownloadQrSvg() {
    if (!qrSvgText) return;
    const blob = new Blob([qrSvgText], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${state.profile.name.toLowerCase().replace(/\s+/g, '-')}-qr.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  async function handleSaveManualIgFollowers(clear = false) {
    if (savingIgManual) return;
    if (!clear) {
      const cleaned = igManualFollowers.replace(/,/g, '').trim();
      const num = Number(cleaned);
      if (!cleaned || !Number.isFinite(num) || num < 0) {
        setIgManualStatus({
          type: 'err',
          text: 'Enter a valid non-negative followers count.',
        });
        return;
      }
    }

    setSavingIgManual(true);
    setIgManualStatus(null);
    try {
      const igSocial = state.socials.find((s) => s.platform === 'instagram');
      const cleanedMedia = igManualMedia.replace(/,/g, '').trim();
      const res = await fetch('/api/instagram/manual', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify(
          clear
            ? { clear: true }
            : {
                followersCount: Math.round(
                  Number(igManualFollowers.replace(/,/g, '').trim()),
                ),
                mediaCount: cleanedMedia ? Math.round(Number(cleanedMedia)) : undefined,
                username: igSocial?.handle?.replace(/^@+/, '') || undefined,
              },
        ),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        cleared?: boolean;
        insightsConfig?: CreatorInsightsConfig;
      };
      if (!res.ok || !data.ok) {
        setIgManualStatus({
          type: 'err',
          text: data.error || 'Could not save Instagram follower count.',
        });
        return;
      }
      if (data.insightsConfig) {
        onUpdateState((prev) => ({
          ...prev,
          insightsConfig: data.insightsConfig,
          publicSocialStats:
            data.insightsConfig?.liveSocialMetrics?.platforms ??
            prev.publicSocialStats,
        }));
      }
      if (clear) {
        setIgManualFollowers('');
        setIgManualMedia('');
        setIgManualStatus({ type: 'ok', text: 'Manual count cleared.' });
      } else {
        setIgManualStatus({
          type: 'ok',
          text: `Saved ${Math.round(
            Number(igManualFollowers.replace(/,/g, '').trim()),
          ).toLocaleString()} live followers.`,
        });
      }
    } catch {
      setIgManualStatus({
        type: 'err',
        text: 'Network error saving Instagram followers.',
      });
    } finally {
      setSavingIgManual(false);
    }
  }

  async function runLinkExtraction(targetUrl: string) {
    if (!targetUrl.trim()) {
      setExtractError('Paste a page URL to auto-fill.');
      return;
    }
    setExtracting(true);
    setExtractError('');
    setProfileAppliedBanner('');

    try {
      const res = await fetch('/api/extract-link', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({ url: targetUrl.trim() }),
      });

      const data = (await res.json()) as ExtractedLinkData & { error?: string };
      if (!res.ok) {
        setExtractError(data.error || 'Could not extract page details.');
        return;
      }

      setExtractedPreview(data);
      // Auto-fill every editable field in the link draft
      setNewTitle(data.title || '');
      setNewSubtitle(data.subtitle || '');
      setNewUrl(data.url || targetUrl.trim());
      setNewCategory(data.category || 'work');
      setNewMetricLabel(data.metricLabel || data.siteName || '');
      setNewThumbnail(data.imageUrl || '');
      setLinkFormError('');
    } catch {
      setExtractError('Network error while extracting link metadata.');
    } finally {
      setExtracting(false);
    }
  }

  function handleExtractSubmit(e: React.FormEvent) {
    e.preventDefault();
    void runLinkExtraction(dropUrl);
  }

  function handleApplyExtractedProfile() {
    if (!extractedPreview) return;
    onUpdateState((prev) => {
      const nextSocials = [...prev.socials];
      for (const detected of extractedPreview.detectedSocials) {
        const existingIdx = nextSocials.findIndex(
          (s) => s.platform === detected.platform,
        );
        if (existingIdx >= 0) {
          nextSocials[existingIdx] = {
            ...nextSocials[existingIdx],
            handle: detected.handle || nextSocials[existingIdx].handle,
            url: detected.url,
            enabled: true,
          };
        } else {
          nextSocials.push({
            id: `soc-${detected.platform}-${Date.now()}`,
            platform: detected.platform,
            label: detected.label,
            handle: detected.handle,
            url: detected.url,
            enabled: true,
            clicks: 0,
          });
        }
      }

      return {
        ...prev,
        profile: {
          ...prev.profile,
          name: extractedPreview.detectedProfile?.name || prev.profile.name,
          handle: extractedPreview.detectedProfile?.handle || prev.profile.handle,
          bio: extractedPreview.detectedProfile?.bio || prev.profile.bio,
          contactEmail:
            extractedPreview.detectedProfile?.contactEmail ||
            extractedPreview.detectedEmail ||
            prev.profile.contactEmail,
        },
        socials: nextSocials,
      };
    });

    setProfileAppliedBanner(
      'Profile info and detected social channels synced. Edit any field below anytime.',
    );
  }

  function handleAddLink(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim() || !newUrl.trim()) {
      setLinkFormError('Provide both a link title and destination URL.');
      return;
    }
    let candidateUrl = newUrl.trim();
    if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(candidateUrl)) {
      candidateUrl = `https://${candidateUrl}`;
    }
    const normalizedUrl = sanitizeHrefUrl(candidateUrl);
    if (!normalizedUrl) {
      setLinkFormError('Only http://, https://, or mailto: URLs are allowed.');
      return;
    }
    const safeThumb = newThumbnail.trim()
      ? sanitizeSafeAssetUrl(newThumbnail.trim())
      : null;
    if (newThumbnail.trim() && !safeThumb) {
      setLinkFormError('Cover image URL must start with http://, https://, or a local asset path.');
      return;
    }

    const created: PortfolioLink = {
      id: `link-${Date.now()}`,
      title: newTitle.trim(),
      subtitle: newSubtitle.trim() || 'Dropped webpage link',
      url: normalizedUrl,
      category: newCategory,
      featured: Boolean(safeThumb),
      thumbnail: safeThumb ?? undefined,
      year: '2026',
      metricLabel:
        newMetricLabel.trim() ||
        (newProtected ? 'Passcode protected' : newCategory.replace('-', ' ')),
      isProtected: newProtected,
      clicks: 0,
      visible: true,
    };

    onUpdateState((prev) => ({
      ...prev,
      links: [created, ...prev.links],
    }));

    setDropUrl('');
    setNewTitle('');
    setNewSubtitle('');
    setNewUrl('');
    setNewMetricLabel('');
    setNewThumbnail('');
    setNewProtected(false);
    setExtractedPreview(null);
    setLinkFormError('');
  }

  function handleMoveLink(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= state.links.length) return;
    onUpdateState((prev) => {
      const next = [...prev.links];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return { ...prev, links: next };
    });
  }

  async function handleUpdatePasscode(e: React.FormEvent) {
    e.preventDefault();
    const check = validateNewPasscode(newPasscode);
    if (!check.valid) {
      setPasscodeMessage({ type: 'err', text: check.error || 'Invalid passcode.' });
      return;
    }
    const digest = await hashPasscode(newPasscode);
    onUpdateState((prev) => ({
      ...prev,
      security: {
        ...prev.security,
        passcodeHash: digest,
        isDefaultDemoCode: false,
      },
    }));
    setNewPasscode('');
    setPasscodeMessage({
      type: 'ok',
      text: 'Visitor link passcode updated and hashed with SHA-256.',
    });
  }

  async function handleUpdateOwnerPassword(e: React.FormEvent) {
    e.preventDefault();
    if (ownerPasswordInput.trim().length < 4) {
      setOwnerPassMsg({
        type: 'err',
        text: 'Owner password must be at least 4 characters.',
      });
      return;
    }
    try {
      const res = await fetch('/api/owner/password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({ passcode: ownerPasswordInput.trim() }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        studioAuth?: { passcodeHash: string; salt: string };
      };
      if (!res.ok) {
        setOwnerPassMsg({
          type: 'err',
          text: data.error || 'Could not update owner password.',
        });
        return;
      }
      if (data.studioAuth) {
        onStudioAuthSynced?.(data.studioAuth);
      }
      setOwnerPasswordInput('');
      setOwnerPassMsg({
        type: 'ok',
        text: 'Owner studio password updated and synced across your servers.',
      });
    } catch {
      setOwnerPassMsg({ type: 'err', text: 'Failed to update password.' });
    }
  }

  return (
    <div className={`w-full px-5 py-6 sm:px-6 sm:py-10 ${theme.bodyFontClass}`}>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className={`text-xs font-medium ${palette.accentText}`}>
            Owner Studio
          </p>
          <h1
            className={`mt-1 text-2xl sm:text-3xl font-semibold tracking-tight ${theme.displayFontClass} ${palette.textPrimary}`}
          >
            Link Dropper, Themes &amp; Settings
          </h1>
        </div>

        <div
          role="tablist"
          aria-label="Studio sections"
          className={`inline-flex flex-wrap items-center gap-1 border p-1 ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}
        >
          {(
            [
              { id: 'links', label: 'Link Dropper & Profile' },
              { id: 'gallery', label: 'Photo Gallery' },
              { id: 'appearance', label: 'Themes & Devices' },
              { id: 'domain-security', label: 'Security & Locks' },
              { id: 'seo', label: 'SEO & Cards' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={section === tab.id}
              onClick={() => setSection(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${theme.radiusClass} ${
                section === tab.id
                  ? `${palette.surface} ${palette.textPrimary}`
                  : palette.textSecondary
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Photo Gallery Manager */}
      {section === 'gallery' && (
        <GalleryManagerPanel
          photos={state.galleryPhotos ?? []}
          theme={theme}
          darkMode={state.darkMode}
          ownerToken={ownerToken}
          onPhotosChange={(nextPhotos) =>
            onUpdateState((prev) => ({
              ...prev,
              galleryPhotos: nextPhotos,
            }))
          }
        />
      )}

      {/* SECTION 1: Link Dropper, Auto-Fill & Profile Editor */}
      {section === 'links' && (
        <div className="space-y-8">
          {/* Smart Link Dropper Banner */}
          <div
            className={`${theme.cardBorderWidthClass} p-6 ${palette.surface} ${palette.border} ${theme.radiusClass} ${theme.cardShadowClass}`}
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <Sparkles className={`h-4 w-4 ${palette.accentText}`} aria-hidden="true" />
                  <h2 className={`text-base font-semibold ${palette.textPrimary}`}>
                    Smart Link Dropper
                  </h2>
                </div>
                <p className={`mt-1 text-xs leading-relaxed ${palette.textSecondary}`}>
                  Drop any page link (YouTube channel, Video, Short, LinkMe, Instagram, or website). Every available field auto-fills below so you can inspect and edit it personally.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const sample = 'https://www.youtube.com/@Coco_the_birb';
                    setDropUrl(sample);
                    void runLinkExtraction(sample);
                  }}
                  className={`border px-3 py-1.5 text-xs font-medium whitespace-nowrap ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                >
                  Drop @Coco_the_birb YouTube
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const sample = 'https://link.me/coco_the_birb';
                    setDropUrl(sample);
                    void runLinkExtraction(sample);
                  }}
                  className={`border px-3 py-1.5 text-xs font-medium whitespace-nowrap ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                >
                  Drop LinkMe Reference
                </button>
              </div>
            </div>

            <form onSubmit={handleExtractSubmit} className="mt-4 flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Link2
                  className={`pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${palette.textSecondary}`}
                  aria-hidden="true"
                />
                <input
                  id="link-dropper-url"
                  aria-label="Drop page URL to auto-fill"
                  type="text"
                  value={dropUrl}
                  onChange={(e) => {
                    setDropUrl(e.target.value);
                    if (extractError) setExtractError('');
                  }}
                  placeholder="Paste any URL (e.g. https://www.youtube.com/@Coco_the_birb)"
                  className={`w-full border py-2.5 pl-10 pr-3 text-sm focus:outline-none focus:ring-2 ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                />
              </div>
              <button
                type="submit"
                disabled={extracting}
                className={`px-5 py-2.5 text-xs font-medium whitespace-nowrap shrink-0 disabled:opacity-60 ${theme.radiusClass} ${palette.accentBg} ${palette.accentSolidText}`}
              >
                {extracting ? 'Extracting Info...' : 'Extract & Auto-Fill'}
              </button>
            </form>

            {extractError && (
              <p role="alert" className="mt-2.5 text-xs font-medium text-rose-600 dark:text-rose-400">
                {extractError}
              </p>
            )}

            {extractedPreview && (
              <div
                className={`mt-5 border p-4 ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className={`text-xs font-semibold ${palette.textPrimary}`}>
                      Auto-filled from {extractedPreview.siteName}
                      {extractedPreview.handle ? ` · ${extractedPreview.handle}` : ''}
                    </p>
                    <p className={`mt-0.5 text-xs ${palette.textSecondary}`}>
                      All fields below are ready for your personal edits.
                      {extractedPreview.detectedSocials.length > 0
                        ? ` Detected ${extractedPreview.detectedSocials.length} social/contact links.`
                        : ''}
                    </p>
                  </div>

                  {(extractedPreview.detectedProfile ||
                    extractedPreview.detectedSocials.length > 0) && (
                    <button
                      type="button"
                      onClick={handleApplyExtractedProfile}
                      className={`px-3.5 py-2 text-xs font-medium whitespace-nowrap ${theme.radiusClass} ${palette.accentBg} ${palette.accentSolidText}`}
                    >
                      Sync Profile &amp; Socials
                    </button>
                  )}
                </div>

                {profileAppliedBanner && (
                  <p className={`mt-2 text-xs font-medium ${palette.accentText}`}>
                    {profileAppliedBanner}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Two-Column Editable Draft + Existing Links & Profile */}
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
            {/* Left: Editable Auto-Filled Link Form + Identity */}
            <div className="lg:col-span-5 space-y-6">
              <form
                onSubmit={handleAddLink}
                className={`border p-6 ${palette.surface} ${palette.border} ${theme.radiusClass}`}
              >
                <h2 className={`text-base font-semibold ${palette.textPrimary}`}>
                  Editable Link Draft
                </h2>
                <p className={`mt-1 text-xs ${palette.textSecondary}`}>
                  Review or customize auto-filled fields before adding to your page.
                </p>

                <div className="mt-4 space-y-3">
                  <div>
                    <label
                      htmlFor="new-link-title"
                      className={`mb-1 block text-xs font-medium ${palette.textSecondary}`}
                    >
                      Link Title
                    </label>
                    <input
                      id="new-link-title"
                      type="text"
                      value={newTitle}
                      onChange={(e) => {
                        setNewTitle(e.target.value);
                        if (linkFormError) setLinkFormError('');
                      }}
                      placeholder="Auto-filled or custom title"
                      className={`w-full border px-3 py-2 text-sm ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="new-link-url"
                      className={`mb-1 block text-xs font-medium ${palette.textSecondary}`}
                    >
                      Destination URL
                    </label>
                    <input
                      id="new-link-url"
                      type="text"
                      value={newUrl}
                      onChange={(e) => {
                        setNewUrl(e.target.value);
                        if (linkFormError) setLinkFormError('');
                      }}
                      placeholder="https://www.youtube.com/@Coco_the_birb"
                      className={`w-full border px-3 py-2 text-sm ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="new-link-subtitle"
                      className={`mb-1 block text-xs font-medium ${palette.textSecondary}`}
                    >
                      Description / Subtitle
                    </label>
                    <textarea
                      id="new-link-subtitle"
                      rows={2}
                      value={newSubtitle}
                      onChange={(e) => setNewSubtitle(e.target.value)}
                      placeholder="Short summary for visitors"
                      className={`w-full border px-3 py-2 text-sm ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="new-link-category"
                        className={`mb-1 block text-xs font-medium ${palette.textSecondary}`}
                      >
                        Category
                      </label>
                      <select
                        id="new-link-category"
                        value={newCategory}
                        onChange={(e) => setNewCategory(e.target.value as LinkCategory)}
                        className={`w-full border px-3 py-2 text-xs ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                      >
                        <option value="video">Videos &amp; Shorts</option>
                        <option value="social">Social Channel</option>
                        <option value="work">Featured Work</option>
                        <option value="writing">Writing</option>
                        <option value="open-source">Open Source</option>
                        <option value="contact">Contact / Collabs</option>
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="new-link-metric"
                        className={`mb-1 block text-xs font-medium ${palette.textSecondary}`}
                      >
                        Tag Label
                      </label>
                      <input
                        id="new-link-metric"
                        type="text"
                        value={newMetricLabel}
                        onChange={(e) => setNewMetricLabel(e.target.value)}
                        placeholder="YouTube Video"
                        className={`w-full border px-3 py-2 text-xs ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                      />
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="new-link-thumb"
                      className={`mb-1 block text-xs font-medium ${palette.textSecondary}`}
                    >
                      Cover Image URL (Optional)
                    </label>
                    <input
                      id="new-link-thumb"
                      type="text"
                      value={newThumbnail}
                      onChange={(e) => setNewThumbnail(e.target.value)}
                      placeholder="Auto-filled from OpenGraph if available"
                      className={`w-full border px-3 py-2 text-xs ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                    />
                  </div>
                  <label className="flex items-center gap-2 pt-1 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newProtected}
                      onChange={(e) => setNewProtected(e.target.checked)}
                      className="h-4 w-4 rounded"
                    />
                    <span className={palette.textPrimary}>
                      Require passcode to open this link
                    </span>
                  </label>
                  {linkFormError && (
                    <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                      {linkFormError}
                    </p>
                  )}
                  <button
                    type="submit"
                    className={`mt-2 inline-flex w-full items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium ${theme.radiusClass} ${palette.accentBg} ${palette.accentSolidText}`}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Save Link to Bio Hub</span>
                  </button>
                </div>
              </form>

              {/* Profile Identity Editor */}
              <div
                className={`border p-6 ${palette.surface} ${palette.border} ${theme.radiusClass}`}
              >
                <h2 className={`text-base font-semibold ${palette.textPrimary}`}>
                  Edit Creator Profile
                </h2>
                <div className="mt-4 space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="profile-name"
                        className={`mb-1 block text-xs font-medium ${palette.textSecondary}`}
                      >
                        Display Name
                      </label>
                      <input
                        id="profile-name"
                        type="text"
                        value={state.profile.name}
                        onChange={(e) =>
                          onUpdateState((prev) => ({
                            ...prev,
                            profile: { ...prev.profile, name: e.target.value },
                          }))
                        }
                        className={`w-full border px-3 py-2 text-sm ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="profile-handle"
                        className={`mb-1 block text-xs font-medium ${palette.textSecondary}`}
                      >
                        Handle
                      </label>
                      <input
                        id="profile-handle"
                        type="text"
                        value={state.profile.handle}
                        onChange={(e) =>
                          onUpdateState((prev) => ({
                            ...prev,
                            profile: { ...prev.profile, handle: e.target.value },
                          }))
                        }
                        className={`w-full border px-3 py-2 font-mono text-xs ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="profile-role"
                        className={`mb-1 block text-xs font-medium ${palette.textSecondary}`}
                      >
                        Subtitle / Channel Type
                      </label>
                      <input
                        id="profile-role"
                        type="text"
                        value={state.profile.role}
                        onChange={(e) =>
                          onUpdateState((prev) => ({
                            ...prev,
                            profile: { ...prev.profile, role: e.target.value },
                          }))
                        }
                        className={`w-full border px-3 py-2 text-sm ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="profile-email"
                        className={`mb-1 block text-xs font-medium ${palette.textSecondary}`}
                      >
                        Contact Email
                      </label>
                      <input
                        id="profile-email"
                        type="email"
                        value={state.profile.contactEmail}
                        onChange={(e) =>
                          onUpdateState((prev) => ({
                            ...prev,
                            profile: { ...prev.profile, contactEmail: e.target.value },
                          }))
                        }
                        className={`w-full border px-3 py-2 text-xs ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                      />
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="profile-bio"
                      className={`mb-1 block text-xs font-medium ${palette.textSecondary}`}
                    >
                      Bio
                    </label>
                    <textarea
                      id="profile-bio"
                      rows={3}
                      value={state.profile.bio}
                      onChange={(e) =>
                        onUpdateState((prev) => ({
                          ...prev,
                          profile: { ...prev.profile, bio: e.target.value },
                        }))
                      }
                      className={`w-full border px-3 py-2 text-sm ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Existing Links (with Inline Personal Editor) + Social Channels */}
            <div className="lg:col-span-7 space-y-6">
              <div
                className={`border p-6 ${palette.surface} ${palette.border} ${theme.radiusClass}`}
              >
                <h2 className={`text-base font-semibold ${palette.textPrimary}`}>
                  Saved Links ({state.links.length})
                </h2>
                <p className={`mt-1 text-xs ${palette.textSecondary}`}>
                  Click Edit on any link to customize its title, subtitle, URL, or visibility.
                </p>
                <div className={`mt-4 divide-y ${palette.border}`}>
                  {state.links.map((link, idx) => {
                    const isEditing = editingLinkId === link.id;
                    return (
                      <div key={link.id} className="py-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <p className={`truncate text-sm font-medium ${palette.textPrimary}`}>
                              {link.title}
                            </p>
                            <p className={`truncate font-mono text-xs ${palette.textSecondary}`}>
                              {link.url}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setEditingLinkId(isEditing ? null : link.id)
                              }
                              className={`border px-2.5 py-1.5 text-xs font-medium ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                            >
                              {isEditing ? 'Done' : 'Edit'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveLink(idx, -1)}
                              disabled={idx === 0}
                              aria-label={`Move ${link.title} up`}
                              className={`flex h-8 w-8 items-center justify-center border disabled:opacity-35 ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                            >
                              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveLink(idx, 1)}
                              disabled={idx === state.links.length - 1}
                              aria-label={`Move ${link.title} down`}
                              className={`flex h-8 w-8 items-center justify-center border disabled:opacity-35 ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                            >
                              <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateState((prev) => ({
                                  ...prev,
                                  links: prev.links.map((item) =>
                                    item.id === link.id
                                      ? { ...item, isProtected: !item.isProtected }
                                      : item,
                                  ),
                                }))
                              }
                              aria-label={`Toggle password lock for ${link.title}`}
                              aria-pressed={Boolean(link.isProtected)}
                              className={`flex h-8 w-8 items-center justify-center border ${
                                link.isProtected
                                  ? `${palette.accentBg} ${palette.accentSolidText} border-transparent`
                                  : `${palette.surfaceSubtle} ${palette.border} ${palette.textSecondary}`
                              } ${theme.radiusClass}`}
                            >
                              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateState((prev) => ({
                                  ...prev,
                                  links: prev.links.map((item) =>
                                    item.id === link.id
                                      ? { ...item, visible: !item.visible }
                                      : item,
                                  ),
                                }))
                              }
                              aria-label={
                                link.visible ? `Hide ${link.title}` : `Show ${link.title}`
                              }
                              className={`flex h-8 w-8 items-center justify-center border ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                            >
                              {link.visible ? (
                                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateState((prev) => ({
                                  ...prev,
                                  links: prev.links.filter((item) => item.id !== link.id),
                                }))
                              }
                              aria-label={`Delete ${link.title}`}
                              className={`flex h-8 w-8 items-center justify-center border text-rose-600 dark:text-rose-400 ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        {isEditing && (
                          <div
                            className={`mt-3 grid grid-cols-1 gap-3 border p-4 sm:grid-cols-2 ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}
                          >
                            <div>
                              <label className={`mb-1 block text-[11px] font-medium ${palette.textSecondary}`}>
                                Title
                              </label>
                              <input
                                type="text"
                                value={link.title}
                                onChange={(e) =>
                                  onUpdateState((prev) => ({
                                    ...prev,
                                    links: prev.links.map((item) =>
                                      item.id === link.id
                                        ? { ...item, title: e.target.value }
                                        : item,
                                    ),
                                  }))
                                }
                                className={`w-full border px-2.5 py-1.5 text-xs ${palette.surface} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                              />
                            </div>
                            <div>
                              <label className={`mb-1 block text-[11px] font-medium ${palette.textSecondary}`}>
                                Destination URL
                              </label>
                              <input
                                type="text"
                                value={link.url}
                                onChange={(e) =>
                                  onUpdateState((prev) => ({
                                    ...prev,
                                    links: prev.links.map((item) =>
                                      item.id === link.id
                                        ? { ...item, url: e.target.value }
                                        : item,
                                    ),
                                  }))
                                }
                                className={`w-full border px-2.5 py-1.5 font-mono text-xs ${palette.surface} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label className={`mb-1 block text-[11px] font-medium ${palette.textSecondary}`}>
                                Description
                              </label>
                              <input
                                type="text"
                                value={link.subtitle}
                                onChange={(e) =>
                                  onUpdateState((prev) => ({
                                    ...prev,
                                    links: prev.links.map((item) =>
                                      item.id === link.id
                                        ? { ...item, subtitle: e.target.value }
                                        : item,
                                    ),
                                  }))
                                }
                                className={`w-full border px-2.5 py-1.5 text-xs ${palette.surface} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Social Media Integration Editor */}
              <div
                className={`border p-6 ${palette.surface} ${palette.border} ${theme.radiusClass}`}
              >
                <h2 className={`text-base font-semibold ${palette.textPrimary}`}>
                  Social Channels ({state.socials.length})
                </h2>
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {state.socials.map((soc: SocialAccount) => (
                    <div
                      key={soc.id}
                      className={`border p-3.5 ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-xs font-semibold ${palette.textPrimary}`}>
                          {soc.label}
                        </span>
                        <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={soc.enabled}
                            onChange={(e) =>
                              onUpdateState((prev) => ({
                                ...prev,
                                socials: prev.socials.map((s) =>
                                  s.id === soc.id
                                    ? { ...s, enabled: e.target.checked }
                                    : s,
                                ),
                              }))
                            }
                            className="h-3.5 w-3.5 rounded"
                          />
                          <span className={palette.textSecondary}>Active</span>
                        </label>
                      </div>
                      <input
                        type="text"
                        aria-label={`${soc.label} handle`}
                        value={soc.handle}
                        onChange={(e) =>
                          onUpdateState((prev) => ({
                            ...prev,
                            socials: prev.socials.map((s) =>
                              s.id === soc.id ? { ...s, handle: e.target.value } : s,
                            ),
                          }))
                        }
                        className={`mt-2 w-full border px-2.5 py-1.5 text-xs ${palette.surface} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                      />
                      <input
                        type="text"
                        aria-label={`${soc.label} URL`}
                        value={soc.url}
                        onChange={(e) =>
                          onUpdateState((prev) => ({
                            ...prev,
                            socials: prev.socials.map((s) =>
                              s.id === soc.id ? { ...s, url: e.target.value } : s,
                            ),
                          }))
                        }
                        className={`mt-1.5 w-full border px-2.5 py-1.5 font-mono text-[11px] ${palette.surface} ${palette.border} ${palette.textSecondary} ${theme.radiusClass}`}
                      />
                      {soc.platform === 'instagram' && (
                        <div className={`mt-2.5 border-t pt-2.5 ${palette.border}`}>
                          <div className="flex items-center justify-between gap-2">
                            <span className={`text-[11px] font-medium ${palette.textPrimary}`}>
                              Manual Instagram Followers
                            </span>
                            {state.insightsConfig?.instagramGraphConfig?.manualFollowersCount !==
                              undefined && (
                              <button
                                type="button"
                                onClick={() => void handleSaveManualIgFollowers(true)}
                                disabled={savingIgManual}
                                className="text-[10px] font-medium text-rose-500 hover:underline disabled:opacity-50"
                              >
                                Clear
                              </button>
                            )}
                          </div>
                          <div className="mt-1.5 flex items-center gap-1.5">
                            <input
                              type="number"
                              min={0}
                              step={1}
                              aria-label="Manual Instagram followers count"
                              value={igManualFollowers}
                              onChange={(e) => setIgManualFollowers(e.target.value)}
                              placeholder="Followers (e.g. 1250)"
                              className={`min-w-0 flex-1 border px-2.5 py-1 text-xs font-mono tabular-nums ${palette.surface} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                            />
                            <input
                              type="number"
                              min={0}
                              step={1}
                              aria-label="Manual Instagram posts count"
                              value={igManualMedia}
                              onChange={(e) => setIgManualMedia(e.target.value)}
                              placeholder="Posts"
                              className={`w-20 border px-2 py-1 text-xs font-mono tabular-nums ${palette.surface} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                            />
                            <button
                              type="button"
                              onClick={() => void handleSaveManualIgFollowers(false)}
                              disabled={savingIgManual || !igManualFollowers.trim()}
                              className={`px-2.5 py-1 text-[11px] font-medium whitespace-nowrap disabled:opacity-50 ${palette.accentBg} ${palette.accentSolidText} ${theme.radiusClass}`}
                            >
                              {savingIgManual ? 'Saving...' : 'Save'}
                            </button>
                          </div>
                          {igManualStatus && (
                            <p
                              role="status"
                              className={`mt-1 text-[10px] ${
                                igManualStatus.type === 'err'
                                  ? 'text-rose-500'
                                  : palette.accentText
                              }`}
                            >
                              {igManualStatus.text}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: Themes, Dark Mode & Multi-Device Preview */}
      {section === 'appearance' && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {(Object.values(PORTFOLIO_THEMES) as ThemeTokens[]).map((item) => {
                const isSelected = state.theme === item.id;
                const itemPalette = state.darkMode ? item.dark : item.light;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      onUpdateState((prev) => ({ ...prev, theme: item.id as ThemeId }))
                    }
                    className={`flex flex-col justify-between border p-5 text-left transition-all ${palette.surface} ${
                      item.id === ThemeId.Christmas ? 'sm:col-span-2' : ''
                    } ${
                      isSelected
                        ? 'ring-2 ring-offset-1 ring-current'
                        : palette.border
                    } ${theme.radiusClass}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h2
                          className={`text-base font-semibold ${item.displayFontClass} ${palette.textPrimary}`}
                        >
                          {item.name}
                        </h2>
                        <p className={`mt-1 text-xs leading-relaxed ${palette.textSecondary}`}>
                          {item.tagline}
                        </p>
                      </div>
                      <span
                        className="mt-1 h-5 w-5 shrink-0 rounded-full border border-black/10"
                        style={{ backgroundColor: item.accentHex }}
                        aria-hidden="true"
                      />
                    </div>

                    <div
                      className={`mt-4 flex items-center justify-between border px-3 py-2 text-xs ${itemPalette.canvas} ${itemPalette.border} ${item.radiusClass}`}
                    >
                      <span className={itemPalette.textPrimary}>Surface Preview</span>
                      <span className={`font-medium ${itemPalette.accentText}`}>
                        {isSelected ? 'Active' : 'Select'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div
              className={`lg:col-span-4 border p-6 flex flex-col justify-between ${palette.surface} ${palette.border} ${theme.radiusClass}`}
            >
              <div>
                <h2 className={`text-base font-semibold ${palette.textPrimary}`}>
                  Appearance &amp; Dark Mode
                </h2>
                <p className={`mt-1.5 text-xs leading-relaxed ${palette.textSecondary}`}>
                  Switch seamlessly between calibrated Light and Dark surface tokens across mobile, foldable, tablet, and laptop viewports.
                </p>

                <div className="mt-5 grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateState((prev) => ({ ...prev, darkMode: false }))
                    }
                    aria-pressed={!state.darkMode}
                    className={`flex items-center justify-center gap-2 border px-4 py-3 text-xs font-medium ${
                      !state.darkMode
                        ? `${palette.accentBg} ${palette.accentSolidText} border-transparent`
                        : `${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary}`
                    } ${theme.radiusClass}`}
                  >
                    <Sun className="h-4 w-4" aria-hidden="true" />
                    <span>Light Mode</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateState((prev) => ({ ...prev, darkMode: true }))
                    }
                    aria-pressed={state.darkMode}
                    className={`flex items-center justify-center gap-2 border px-4 py-3 text-xs font-medium ${
                      state.darkMode
                        ? `${palette.accentBg} ${palette.accentSolidText} border-transparent`
                        : `${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary}`
                    } ${theme.radiusClass}`}
                  >
                    <Moon className="h-4 w-4" aria-hidden="true" />
                    <span>Dark Mode</span>
                  </button>
                </div>
              </div>

              <div className={`mt-6 border-t pt-5 ${palette.border}`}>
                <p className={`text-xs font-medium ${palette.textPrimary}`}>
                  Active Typography Pairing
                </p>
                <p className={`mt-1 text-xs ${palette.textSecondary}`}>
                  Display + Body tuned for {theme.name}
                </p>
              </div>
            </div>
          </div>

          {/* QR Routing & Palette Options (moved from QR page into Owner Studio) */}
          <div
            id="owner-qr-routing"
            className={`border p-5 sm:p-6 ${palette.surface} ${palette.border} ${theme.radiusClass}`}
          >
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-8">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className={`text-base font-semibold ${palette.textPrimary}`}>
                      QR Routing &amp; Palette Options
                    </h2>
                    <p className={`mt-1 text-xs ${palette.textSecondary}`}>
                      Configure how the QR card on your Bio Hub renders and verify scan tracking.
                    </p>
                  </div>
                  <span className={`font-mono text-xs tabular-nums ${palette.textSecondary}`}>
                    {state.analytics.qrScans.toLocaleString()} QR scans
                  </span>
                </div>

                <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <div>
                    <p className={`mb-2 text-xs font-medium ${palette.textSecondary}`}>
                      Site Hub Address
                    </p>
                    <div
                      className={`flex h-[38px] items-center justify-between border px-3 font-mono text-xs ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                    >
                      <span className="truncate">{siteHubHost}</span>
                      <span className={`ml-2 shrink-0 text-[11px] ${palette.accentText}`}>
                        Active
                      </span>
                    </div>
                  </div>

                  <div>
                    <p className={`mb-2 text-xs font-medium ${palette.textSecondary}`}>
                      QR Code Ink
                    </p>
                    <div
                      className={`inline-flex w-full border p-1 ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateState((prev) => ({ ...prev, qrColorStyle: 'theme' }))
                        }
                        className={`flex-1 px-3 py-1.5 text-xs font-medium ${theme.radiusClass} ${
                          qrColorStyle === 'theme'
                            ? `${palette.surface} ${palette.textPrimary}`
                            : palette.textSecondary
                        }`}
                      >
                        Match Theme
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateState((prev) => ({ ...prev, qrColorStyle: 'classic' }))
                        }
                        className={`flex-1 px-3 py-1.5 text-xs font-medium ${theme.radiusClass} ${
                          qrColorStyle === 'classic'
                            ? `${palette.surface} ${palette.textPrimary}`
                            : palette.textSecondary
                        }`}
                      >
                        Classic Print
                      </button>
                    </div>
                  </div>
                </div>

                <div className={`mt-5 flex flex-wrap items-center gap-2 border-t pt-4 ${palette.border}`}>
                  <button
                    type="button"
                    onClick={handleCopyQrShareUrl}
                    className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                  >
                    {copiedQrUrl ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copy URL</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadQrPng}
                    className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Download PNG</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadQrSvg}
                    className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Download SVG</span>
                  </button>
                  {onSimulateQrScan && (
                    <button
                      type="button"
                      onClick={onSimulateQrScan}
                      className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium ${palette.surfaceSubtle} ${palette.border} ${palette.accentText} ${theme.radiusClass}`}
                    >
                      <ScanLine className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Test Scan (+1)</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="lg:col-span-4 flex flex-col items-center justify-center">
                <div
                  className={`overflow-hidden border p-3 ${palette.border} ${theme.radiusClass}`}
                  style={{ backgroundColor: qrBgColor }}
                >
                  {qrPngUrl ? (
                    <img
                      src={qrPngUrl}
                      alt={`QR preview for ${qrShareUrl}`}
                      className="h-32 w-32 object-contain"
                    />
                  ) : (
                    <div className="flex h-32 w-32 items-center justify-center">
                      <QrCode className={`h-8 w-8 ${palette.textSecondary}`} aria-hidden="true" />
                    </div>
                  )}
                </div>
                <p className={`mt-2 text-[11px] font-mono ${palette.textSecondary}`}>
                  {qrColorStyle === 'theme' ? 'Matched to active theme' : 'High-contrast print'}
                </p>
              </div>
            </div>
          </div>

          {/* Interactive Responsive Device Preview Stage */}
          <div
            className={`border p-5 sm:p-6 ${palette.surface} ${palette.border} ${theme.radiusClass}`}
          >
            <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className={`text-base font-semibold ${palette.textPrimary}`}>
                  Multi-Device Visibility Preview
                </h2>
                <p className={`text-xs ${palette.textSecondary}`}>
                  Inspect layout geometry on Mobile, Foldable dual-pane, Tablet, and Laptop viewports
                </p>
              </div>

              <div
                className={`inline-flex flex-wrap items-center gap-1 border p-1 ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}
              >
                {DEVICE_FRAMES.map((frame) => {
                  const active = previewDevice === frame.id;
                  return (
                    <button
                      key={frame.id}
                      type="button"
                      onClick={() => setPreviewDevice(frame.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium whitespace-nowrap ${theme.radiusClass} ${
                        active
                          ? `${palette.surface} ${palette.textPrimary}`
                          : palette.textSecondary
                      }`}
                    >
                      {frame.id === DeviceViewport.Mobile && (
                        <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {frame.id === DeviceViewport.Foldable && (
                        <FoldHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {frame.id === DeviceViewport.Tablet && (
                        <Tablet className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {frame.id === DeviceViewport.Laptop && (
                        <Laptop className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{frame.label}</span>
                      <span className="hidden sm:inline font-mono text-[10px] opacity-70">
                        {frame.widthLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              className={`overflow-x-auto border p-4 sm:p-6 ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}
            >
              <div
                style={{ width: `${activeFrame.widthPx}px`, maxWidth: '100%' }}
                className={`mx-auto overflow-hidden border transition-all duration-300 ${palette.canvas} ${palette.border} ${theme.radiusClass}`}
              >
                <PortfolioView
                  state={state}
                  theme={theme}
                  isOwner={false}
                  unlockedLinkIds={unlockedLinkIds}
                  forcedViewport={previewDevice}
                  onSelectTheme={(t) =>
                    onUpdateState((prev) => ({ ...prev, theme: t }))
                  }
                  onToggleDarkMode={() =>
                    onUpdateState((prev) => ({ ...prev, darkMode: !prev.darkMode }))
                  }
                  onOpenLink={() => {}}
                  onSocialClick={() => {}}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3: Security & Password Protection */}
      {section === 'domain-security' && (
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2 items-start">
          {/* Owner Studio Password */}
          <div
            className={`border p-6 ${palette.surface} ${palette.border} ${theme.radiusClass}`}
          >
              <div className="flex items-center gap-2.5">
                <Lock className={`h-5 w-5 ${palette.accentText}`} aria-hidden="true" />
                <h2 className={`text-base font-semibold ${palette.textPrimary}`}>
                  Private Insights Password
                </h2>
              </div>
              <p className={`mt-1.5 text-xs leading-relaxed ${palette.textSecondary}`}>
                Protects Analytics, Insights, and this Link Dropper studio so only you can view or edit them.
              </p>

              {envPasscodeManaged ? (
                <p className={`mt-4 text-xs ${palette.textSecondary}`}>
                  Managed by your server environment secret.
                </p>
              ) : (
                <form onSubmit={handleUpdateOwnerPassword} className="mt-4 space-y-3">
                  <div>
                    <label
                      htmlFor="owner-studio-passcode"
                      className={`mb-1 block text-xs font-medium ${palette.textSecondary}`}
                    >
                      New Owner Password
                    </label>
                    <input
                      id="owner-studio-passcode"
                      type="password"
                      value={ownerPasswordInput}
                      onChange={(e) => {
                        setOwnerPasswordInput(e.target.value);
                        if (ownerPassMsg) setOwnerPassMsg(null);
                      }}
                      placeholder="Minimum 4 characters"
                      className={`w-full border px-3 py-2 text-sm ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                    />
                  </div>
                  {ownerPassMsg && (
                    <p
                      role="status"
                      className={`text-xs font-medium ${
                        ownerPassMsg.type === 'ok'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {ownerPassMsg.text}
                    </p>
                  )}
                  <button
                    type="submit"
                    className={`w-full px-4 py-2 text-xs font-medium ${theme.radiusClass} ${palette.accentBg} ${palette.accentSolidText}`}
                  >
                    Update Owner Password
                  </button>
                </form>
              )}
            </div>

            {/* Public Page / Private Link Lock */}
            <div
              className={`border p-6 ${palette.surface} ${palette.border} ${theme.radiusClass}`}
            >
              <div className="flex items-center gap-2.5">
                <Shield className={`h-5 w-5 ${palette.accentText}`} aria-hidden="true" />
                <h2 className={`text-base font-semibold ${palette.textPrimary}`}>
                  Visitor Page &amp; Link Lock
                </h2>
              </div>

              <div
                className={`mt-4 flex items-center justify-between border p-4 ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}
              >
                <div>
                  <p className={`text-xs font-semibold ${palette.textPrimary}`}>
                    Full-Page Visitor Lock
                  </p>
                  <p className={`text-[11px] ${palette.textSecondary}`}>
                    Require passcode before loading public links
                  </p>
                </div>
                <input
                  type="checkbox"
                  aria-label="Enable full-page password protection"
                  checked={state.security.fullSiteLocked}
                  onChange={(e) =>
                    onUpdateState((prev) => ({
                      ...prev,
                      security: {
                        ...prev.security,
                        fullSiteLocked: e.target.checked,
                      },
                    }))
                  }
                  className="h-4 w-4 rounded"
                />
              </div>

              <form onSubmit={handleUpdatePasscode} className="mt-4 space-y-3">
                <div>
                  <label
                    htmlFor="security-new-passcode"
                    className={`mb-1 block text-xs font-medium ${palette.textSecondary}`}
                  >
                    Visitor Link Passcode
                  </label>
                  <input
                    id="security-new-passcode"
                    type="password"
                    value={newPasscode}
                    onChange={(e) => {
                      setNewPasscode(e.target.value);
                      if (passcodeMessage) setPasscodeMessage(null);
                    }}
                    placeholder="Minimum 4 characters"
                    className={`w-full border px-3 py-2 text-sm ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                  />
                </div>

                <div>
                  <label
                    htmlFor="security-hint"
                    className={`mb-1 block text-xs font-medium ${palette.textSecondary}`}
                  >
                    Visitor Hint
                  </label>
                  <input
                    id="security-hint"
                    type="text"
                    value={state.security.hint}
                    onChange={(e) =>
                      onUpdateState((prev) => ({
                        ...prev,
                        security: { ...prev.security, hint: e.target.value },
                      }))
                    }
                    className={`w-full border px-3 py-2 text-sm ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                  />
                </div>

                {passcodeMessage && (
                  <p
                    role="status"
                    className={`text-xs font-medium ${
                      passcodeMessage.type === 'ok'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {passcodeMessage.text}
                  </p>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="submit"
                    className={`flex-1 px-4 py-2 text-xs font-medium ${theme.radiusClass} ${palette.accentBg} ${palette.accentSolidText}`}
                  >
                    Update Visitor Code
                  </button>
                  <button
                    type="button"
                    onClick={onLockNow}
                    className={`border px-4 py-2 text-xs font-medium ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                  >
                    Test Lock Gate
                  </button>
                </div>
              </form>
            </div>
        </div>
      )}

      {/* SECTION 4: SEO & Search Optimization */}
      {section === 'seo' && (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
          <div
            className={`lg:col-span-7 border p-6 ${palette.surface} ${palette.border} ${theme.radiusClass}`}
          >
            <div className="flex items-center gap-2.5">
              <Search className={`h-5 w-5 ${palette.accentText}`} aria-hidden="true" />
              <h2 className={`text-base font-semibold ${palette.textPrimary}`}>
                Search &amp; Schema.org Metadata
              </h2>
            </div>

            <div className="mt-5 space-y-4">
              <div>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <label
                    htmlFor="seo-title"
                    className={`font-medium ${palette.textSecondary}`}
                  >
                    Page Title (&lt;title&gt; &amp; og:title)
                  </label>
                  <span className={`font-mono tabular-nums ${palette.textSecondary}`}>
                    {seoAudit.titleLength} / 60 chars
                  </span>
                </div>
                <input
                  id="seo-title"
                  type="text"
                  value={state.seo.title}
                  onChange={(e) =>
                    onUpdateState((prev) => ({
                      ...prev,
                      seo: { ...prev.seo, title: e.target.value },
                    }))
                  }
                  className={`w-full border px-3 py-2 text-sm ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <label
                    htmlFor="seo-description"
                    className={`font-medium ${palette.textSecondary}`}
                  >
                    Meta Description
                  </label>
                  <span className={`font-mono tabular-nums ${palette.textSecondary}`}>
                    {seoAudit.descriptionLength} / 160 chars
                  </span>
                </div>
                <textarea
                  id="seo-description"
                  rows={3}
                  value={state.seo.description}
                  onChange={(e) =>
                    onUpdateState((prev) => ({
                      ...prev,
                      seo: { ...prev.seo, description: e.target.value },
                    }))
                  }
                  className={`w-full border px-3 py-2 text-sm ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                />
              </div>

              <div>
                <label
                  htmlFor="seo-keywords"
                  className={`mb-1 block text-xs font-medium ${palette.textSecondary}`}
                >
                  Focus Keywords (Comma-separated)
                </label>
                <input
                  id="seo-keywords"
                  type="text"
                  value={state.seo.keywords}
                  onChange={(e) =>
                    onUpdateState((prev) => ({
                      ...prev,
                      seo: { ...prev.seo, keywords: e.target.value },
                    }))
                  }
                  className={`w-full border px-3 py-2 text-sm ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                />
              </div>

              <label className="flex items-center gap-2.5 text-xs cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={state.seo.robotsIndex}
                  onChange={(e) =>
                    onUpdateState((prev) => ({
                      ...prev,
                      seo: { ...prev.seo, robotsIndex: e.target.checked },
                    }))
                  }
                  className="h-4 w-4 rounded"
                />
                <span className={palette.textPrimary}>
                  Allow search engines to index this page (index, follow)
                </span>
              </label>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-6">
            <div
              className={`border p-6 ${palette.surface} ${palette.border} ${theme.radiusClass}`}
            >
              <div className="flex items-center justify-between">
                <h2 className={`text-base font-semibold ${palette.textPrimary}`}>
                  Search Result Preview
                </h2>
                <span className={`font-mono text-xs tabular-nums ${palette.accentText}`}>
                  Audit: {seoAudit.score}/100
                </span>
              </div>

              <div
                className={`mt-4 border p-4 ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}
              >
                <p className={`truncate text-xs ${palette.textSecondary}`}>
                  {buildShareUrl(state.customDomain)}
                </p>
                <p className="mt-1 text-base font-medium text-blue-600 dark:text-blue-400">
                  {state.seo.title || 'Page Title'}
                </p>
                <p className={`mt-1 line-clamp-2 text-xs leading-relaxed ${palette.textSecondary}`}>
                  {state.seo.description}
                </p>
              </div>

              <div className={`mt-4 divide-y text-xs ${palette.border}`}>
                <div className="flex items-center justify-between py-2">
                  <span className={palette.textSecondary}>Title length (30–65 chars)</span>
                  <span className={seoAudit.titleOptimal ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'text-amber-600 font-medium'}>
                    {seoAudit.titleOptimal ? 'Optimal' : 'Adjust length'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2">
                  <span className={palette.textSecondary}>Meta description (110–165 chars)</span>
                  <span className={seoAudit.descriptionOptimal ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'text-amber-600 font-medium'}>
                    {seoAudit.descriptionOptimal ? 'Optimal' : 'Adjust length'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2">
                  <span className={palette.textSecondary}>Schema.org ProfilePage JSON-LD</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                    Synced
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
