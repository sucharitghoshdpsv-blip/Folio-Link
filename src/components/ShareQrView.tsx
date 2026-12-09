import { useEffect, useState } from 'react';
import { Check, Copy, Download, ExternalLink, QrCode, ScanLine } from 'lucide-react';
import QRCode from 'qrcode';
import { ThemeTokens } from '../data/themes';
import { PortfolioState } from '../types/portfolio';
import { buildShareUrl } from '../utils/domain';

interface ShareQrViewProps {
  state: PortfolioState;
  theme: ThemeTokens;
  isOwner: boolean;
  onSimulateQrScan: () => void;
}

export function ShareQrView({
  state,
  theme,
  isOwner,
  onSimulateQrScan,
}: ShareQrViewProps) {
  const [colorStyle, setColorStyle] = useState<'theme' | 'classic'>('theme');
  const [includeTracking, setIncludeTracking] = useState(true);
  const [qrPngUrl, setQrPngUrl] = useState<string>('');
  const [qrSvgText, setQrSvgText] = useState<string>('');
  const [copiedUrl, setCopiedUrl] = useState(false);

  const palette = state.darkMode ? theme.dark : theme.light;
  const qrTargetUrl = buildShareUrl(state.customDomain, {
    includeQrTracking: includeTracking,
  });
  const channelRoutePath = `/${state.customDomain.slug || 'coco_the_birb'}`;

  const fgColor = colorStyle === 'theme' ? palette.qrForeground : '#0F172A';
  const bgColor = colorStyle === 'theme' ? palette.qrBackground : '#FFFFFF';

  useEffect(() => {
    let active = true;
    async function generateCodes() {
      try {
        const [dataUrl, svgString] = await Promise.all([
          QRCode.toDataURL(qrTargetUrl, {
            width: 512,
            margin: 2,
            color: { dark: fgColor, light: bgColor },
          }),
          QRCode.toString(qrTargetUrl, {
            type: 'svg',
            margin: 2,
            color: { dark: fgColor, light: bgColor },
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
    void generateCodes();
    return () => {
      active = false;
    };
  }, [qrTargetUrl, fgColor, bgColor]);

  function handleCopyUrl() {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(qrTargetUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1800);
    }
  }

  function handleDownloadPng() {
    if (!qrPngUrl) return;
    const a = document.createElement('a');
    a.href = qrPngUrl;
    a.download = `${state.profile.name.toLowerCase().replace(/\s+/g, '-')}-qr.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  function handleDownloadSvg() {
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

  return (
    <div className={`mx-auto w-full max-w-[1160px] px-4 py-6 sm:px-6 sm:py-10 ${theme.bodyFontClass}`}>
      <div className="mb-8">
        <p className={`text-xs font-medium ${palette.textSecondary}`}>
          Distribution &amp; Print Pass
        </p>
        <h1
          className={`mt-1 text-2xl sm:text-3xl font-semibold tracking-tight ${theme.displayFontClass} ${palette.textPrimary}`}
        >
          QR Code &amp; Social Share Pass
        </h1>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
        {/* Left: Live QR Card & Downloads */}
        <div
          className={`lg:col-span-5 border p-6 sm:p-8 ${palette.surface} ${palette.border} ${theme.radiusClass} ${theme.cardShadowClass}`}
        >
          <div className="flex flex-col items-center text-center">
            <div
              className={`overflow-hidden border p-4 ${palette.border} ${theme.radiusClass}`}
              style={{ backgroundColor: bgColor }}
            >
              {qrPngUrl ? (
                <img
                  src={qrPngUrl}
                  alt={`QR code linking to ${qrTargetUrl}`}
                  className="h-56 w-56 object-contain"
                />
              ) : (
                <div className="flex h-56 w-56 items-center justify-center">
                  <QrCode className={`h-10 w-10 ${palette.textSecondary}`} aria-hidden="true" />
                </div>
              )}
            </div>

            <h2
              className={`mt-5 text-lg font-semibold ${theme.displayFontClass} ${palette.textPrimary}`}
            >
              {state.profile.name}
            </h2>
            <p className={`mt-1 text-xs ${palette.textSecondary}`}>
              {state.profile.role} · {state.profile.location}
            </p>
            <p className={`mt-2 break-all font-mono text-xs ${palette.accentText}`}>
              {qrTargetUrl}
            </p>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handleDownloadPng}
              className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium ${theme.radiusClass} ${palette.accentBg} ${palette.accentSolidText}`}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Download PNG</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadSvg}
              className={`inline-flex items-center justify-center gap-2 border px-4 py-2.5 text-xs font-medium ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Download SVG</span>
            </button>
          </div>
        </div>

        {/* Right: QR Configuration + Social Share Preview */}
        <div className="lg:col-span-7 space-y-6">
          <div
            className={`border p-6 ${palette.surface} ${palette.border} ${theme.radiusClass}`}
          >
            <h2 className={`text-base font-semibold ${palette.textPrimary}`}>
              QR Routing &amp; Palette Options
            </h2>

            <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <p className={`mb-2 text-xs font-medium ${palette.textSecondary}`}>
                  Channel URL on Site Domain
                </p>
                <div
                  className={`flex h-[38px] items-center justify-between border px-3 font-mono text-xs ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                >
                  <span className="truncate">{channelRoutePath}</span>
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
                    onClick={() => setColorStyle('theme')}
                    className={`flex-1 px-3 py-1.5 text-xs font-medium ${theme.radiusClass} ${
                      colorStyle === 'theme'
                        ? `${palette.surface} ${palette.textPrimary}`
                        : palette.textSecondary
                    }`}
                  >
                    Match Theme
                  </button>
                  <button
                    type="button"
                    onClick={() => setColorStyle('classic')}
                    className={`flex-1 px-3 py-1.5 text-xs font-medium ${theme.radiusClass} ${
                      colorStyle === 'classic'
                        ? `${palette.surface} ${palette.textPrimary}`
                        : palette.textSecondary
                    }`}
                  >
                    Classic Print
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t pt-5 border-inherit">
              <label className="flex items-center gap-2.5 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeTracking}
                  onChange={(e) => setIncludeTracking(e.target.checked)}
                  className="h-4 w-4 rounded"
                />
                <span className={palette.textPrimary}>
                  Append <code className="font-mono">?src=qr</code> scan attribution
                </span>
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                >
                  {copiedUrl ? (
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
                {isOwner && (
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
          </div>

          {/* OpenGraph Social Share Card Preview */}
          <div
            className={`border p-6 ${palette.surface} ${palette.border} ${theme.radiusClass}`}
          >
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className={`text-base font-semibold ${palette.textPrimary}`}>
                  OpenGraph Social Preview
                </h2>
                <p className={`text-xs ${palette.textSecondary}`}>
                  How your link renders when shared on YouTube, X, Threads, and iMessage
                </p>
              </div>
              {isOwner && (
                <span className={`font-mono text-xs tabular-nums ${palette.textSecondary}`}>
                  {state.analytics.qrScans.toLocaleString()} QR scans
                </span>
              )}
            </div>

            <div
              className={`mt-4 overflow-hidden border ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}
            >
              <div className="grid grid-cols-1 sm:grid-cols-12">
                <div className="sm:col-span-5 aspect-[16/9] sm:aspect-auto overflow-hidden">
                  <img
                    src={
                      state.links.find((l) => l.featured && l.thumbnail)?.thumbnail ||
                      '/src/assets/images/coco_banner_happy_1796801797278.jpg'
                    }
                    alt="Social share preview card"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="sm:col-span-7 p-4 sm:p-5 flex flex-col justify-between">
                  <div>
                    <p className={`font-mono text-[11px] ${palette.textSecondary}`}>
                      {buildShareUrl(state.customDomain).replace(/^https?:\/\//, '')}
                    </p>
                    <h3 className={`mt-1 text-sm font-semibold ${palette.textPrimary}`}>
                      {state.seo.title}
                    </h3>
                    <p className={`mt-1.5 line-clamp-2 text-xs leading-relaxed ${palette.textSecondary}`}>
                      {state.seo.description}
                    </p>
                  </div>
                  <div className={`mt-3 flex items-center gap-1.5 text-xs font-medium ${palette.accentText}`}>
                    <span>{state.seo.ogSiteName}</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
