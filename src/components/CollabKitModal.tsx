import React, { useEffect, useState } from 'react';
import { Check, Copy, Mail, Send, X } from 'lucide-react';
import { ThemeTokens } from '../data/themes';
import {
  CollabInquiryType,
  LiveSocialPlatformMetric,
  PortfolioProfile,
} from '../types/portfolio';
import {
  COLLAB_BUDGET_OPTIONS,
  COLLAB_TYPE_OPTIONS,
  computeTotalCrossPlatformReach,
} from '../utils/collabKit';
import { SocialPlatformIcon } from './SocialIcons';

interface CollabKitModalProps {
  open: boolean;
  profile: PortfolioProfile;
  socialMetrics: LiveSocialPlatformMetric[] | undefined;
  theme: ThemeTokens;
  darkMode: boolean;
  onClose: () => void;
  onSubmitInquiry: (payload: {
    brandName: string;
    contactEmail: string;
    collabType: CollabInquiryType;
    budgetRange: string;
    message: string;
  }) => Promise<{ ok: boolean; message: string }>;
}

export function CollabKitModal({
  open,
  profile,
  socialMetrics,
  theme,
  darkMode,
  onClose,
  onSubmitInquiry,
}: CollabKitModalProps) {
  const [activeSection, setActiveSection] = useState<'overview' | 'inquire'>('overview');
  const [brandName, setBrandName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [collabType, setCollabType] = useState<CollabInquiryType>('short-reel');
  const [budgetRange, setBudgetRange] = useState('Open to Discuss');
  const [message, setMessage] = useState('');
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [submitState, setSubmitState] = useState<{
    status: 'idle' | 'submitting' | 'sent' | 'error';
    message: string;
  }>({ status: 'idle', message: '' });

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (open) {
      setSubmitState({ status: 'idle', message: '' });
    }
  }, [open]);

  if (!open) return null;

  const palette = darkMode ? theme.dark : theme.light;
  const metrics = socialMetrics ?? [];
  const totalReach = computeTotalCrossPlatformReach(metrics);

  async function handleCopyEmail() {
    if (!profile.contactEmail) return;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(profile.contactEmail);
      } else {
        throw new Error('Clipboard API unavailable');
      }
    } catch {
      if (typeof document !== 'undefined') {
        const el = document.createElement('textarea');
        el.value = profile.contactEmail;
        el.setAttribute('readonly', '');
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        try {
          document.execCommand('copy');
        } catch {
          // Ignore restricted clipboard fallback errors
        }
        document.body.removeChild(el);
      }
    }
    setCopiedEmail(true);
    setTimeout(() => setCopiedEmail(false), 1600);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitState.status === 'submitting') return;
    setSubmitState({ status: 'submitting', message: '' });

    const res = await onSubmitInquiry({
      brandName: brandName.trim(),
      contactEmail: contactEmail.trim(),
      collabType,
      budgetRange,
      message: message.trim(),
    });

    if (res.ok) {
      setBrandName('');
      setContactEmail('');
      setMessage('');
      setSubmitState({ status: 'sent', message: res.message });
    } else {
      setSubmitState({ status: 'error', message: res.message });
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/65 p-3 sm:p-5 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="collab-kit-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative my-auto w-full max-w-2xl max-h-[92svh] overflow-y-auto ${theme.cardBorderWidthClass} p-5 sm:p-6 ${palette.surface} ${palette.border} ${theme.radiusClass} ${theme.cardShadowClass}`}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Collab Kit"
          className={`absolute right-4 top-4 flex h-9 w-9 items-center justify-center border transition-colors hover:opacity-80 ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="pr-11">
          <p className={`text-xs font-medium ${palette.textSecondary}`}>
            Sponsor &amp; Brand Partnerships · {profile.handle}
          </p>
          <h2
            id="collab-kit-title"
            className={`mt-0.5 text-xl sm:text-2xl font-semibold tracking-tight ${theme.displayFontClass} ${palette.textPrimary}`}
          >
            {profile.name} Media Kit
          </h2>
          <p className={`mt-1 text-xs sm:text-sm leading-relaxed ${palette.textSecondary}`}>
            Family-friendly cockatiel comedy, daily Shorts, and cozy pet-lifestyle stories featuring Coco &amp; Mico.
          </p>
        </div>

        {/* Interactive view switcher */}
        <div
          role="tablist"
          aria-label="Collab Kit sections"
          className={`mt-4 inline-flex items-center gap-1 border p-1 ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeSection === 'overview'}
            onClick={() => setActiveSection('overview')}
            className={`min-h-[36px] px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${theme.radiusClass} ${
              activeSection === 'overview'
                ? `${palette.surface} ${palette.textPrimary}`
                : `${palette.textSecondary} hover:opacity-80`
            }`}
          >
            Audience &amp; Formats
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSection === 'inquire'}
            onClick={() => setActiveSection('inquire')}
            className={`min-h-[36px] px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${theme.radiusClass} ${
              activeSection === 'inquire'
                ? `${palette.surface} ${palette.textPrimary}`
                : `${palette.textSecondary} hover:opacity-80`
            }`}
          >
            Send Collab Inquiry
          </button>
        </div>

        {activeSection === 'overview' ? (
          <div className="mt-4 space-y-4">
            {/* Live Cross-Platform Audience Snapshot */}
            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className={`text-sm font-semibold ${palette.textPrimary}`}>
                  Live Audience Reach
                </h3>
                {totalReach.totalFollowers > 0 && (
                  <p className={`text-xs font-medium tabular-nums ${palette.accentText}`}>
                    {totalReach.formatted} combined followers across {totalReach.activeCount} channels
                  </p>
                )}
              </div>

              <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {metrics.length > 0 ? (
                  metrics.map((metric) => (
                    <div
                      key={metric.id}
                      className={`flex items-start gap-2.5 border px-3 py-2.5 ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}
                    >
                      <SocialPlatformIcon
                        platform={metric.platform}
                        className={`mt-0.5 h-4 w-4 shrink-0 ${palette.accentText}`}
                      />
                      <div className="min-w-0">
                        <p className={`text-xs font-semibold ${palette.textPrimary}`}>
                          {metric.label} · <span className={`font-normal ${palette.textSecondary}`}>{metric.handle}</span>
                        </p>
                        <p className={`mt-0.5 text-sm font-semibold tabular-nums ${palette.textPrimary}`}>
                          {metric.followersText ||
                            (metric.followers !== null
                              ? `${metric.followers.toLocaleString()} followers`
                              : 'Active profile')}
                        </p>
                        {metric.secondaryStatLabel && (
                          <p className={`text-[11px] ${palette.textSecondary}`}>
                            {metric.secondaryStatLabel}
                          </p>
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className={`col-span-full border p-4 text-xs ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass} ${palette.textSecondary}`}>
                    Audience metrics are syncing. Use the inquiry form for the latest analytics screenshot.
                  </div>
                )}
              </div>
            </div>

            {/* Collaboration Formats */}
            <div className={`border-t pt-3.5 ${palette.border}`}>
              <h3 className={`text-sm font-semibold ${palette.textPrimary}`}>
                Partnership Formats
              </h3>
              <div className="mt-2 divide-y divide-black/10 dark:divide-white/10">
                {COLLAB_TYPE_OPTIONS.map((opt) => (
                  <div
                    key={opt.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-1 last:pb-1"
                  >
                    <div className="min-w-0 flex-1">
                      <p className={`text-xs sm:text-sm font-medium ${palette.textPrimary}`}>{opt.label}</p>
                      <p className={`text-[11px] sm:text-xs ${palette.textSecondary}`}>{opt.description}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setCollabType(opt.id);
                        setActiveSection('inquire');
                      }}
                      className={`min-h-[34px] shrink-0 text-xs font-medium hover:underline ${palette.accentText}`}
                    >
                      Inquire
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Footer actions */}
            <div className={`flex flex-wrap items-center justify-between gap-3 border-t pt-4 ${palette.border}`}>
              {profile.contactEmail ? (
                <button
                  type="button"
                  onClick={handleCopyEmail}
                  className={`inline-flex min-h-[40px] items-center gap-2 border px-3.5 py-2 text-xs font-medium ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                >
                  {copiedEmail ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copied Email</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="font-mono">{profile.contactEmail}</span>
                    </>
                  )}
                </button>
              ) : (
                <span />
              )}

              <button
                type="button"
                onClick={() => setActiveSection('inquire')}
                className={`inline-flex min-h-[44px] items-center gap-2 px-5 py-2.5 text-xs font-medium ${theme.radiusClass} ${palette.accentBg} ${palette.accentSolidText}`}
              >
                <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Request a Collaboration</span>
              </button>
            </div>
          </div>
        ) : submitState.status === 'sent' ? (
          <div className={`mt-6 border p-6 text-center ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}>
            <div className={`mx-auto flex h-11 w-11 items-center justify-center rounded-full ${palette.accentBg} ${palette.accentSolidText}`}>
              <Check className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className={`mt-3 text-base font-semibold ${palette.textPrimary}`}>
              Inquiry Received
            </h3>
            <p className={`mt-1.5 text-xs leading-relaxed ${palette.textSecondary}`}>
              {submitState.message}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setSubmitState({ status: 'idle', message: '' });
                  setActiveSection('overview');
                }}
                className={`min-h-[40px] border px-4 py-2 text-xs font-medium ${palette.surface} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
              >
                Back to Media Kit
              </button>
              <button
                type="button"
                onClick={onClose}
                className={`min-h-[40px] px-4 py-2 text-xs font-medium ${theme.radiusClass} ${palette.accentBg} ${palette.accentSolidText}`}
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="collab-brand-name"
                  className={`mb-1.5 block text-xs font-medium ${palette.textPrimary}`}
                >
                  Your Name or Brand
                </label>
                <input
                  id="collab-brand-name"
                  type="text"
                  required
                  maxLength={120}
                  value={brandName}
                  onChange={(e) => setBrandName(e.target.value)}
                  placeholder="FeatherCo Toys"
                  className={`min-h-[44px] w-full border px-3 py-2 text-sm focus:outline-none focus:ring-2 ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                />
              </div>

              <div>
                <label
                  htmlFor="collab-contact-email"
                  className={`mb-1.5 block text-xs font-medium ${palette.textPrimary}`}
                >
                  Work Email
                </label>
                <input
                  id="collab-contact-email"
                  type="email"
                  required
                  maxLength={254}
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="partners@brand.com"
                  className={`min-h-[44px] w-full border px-3 py-2 text-sm focus:outline-none focus:ring-2 ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="collab-type"
                  className={`mb-1.5 block text-xs font-medium ${palette.textPrimary}`}
                >
                  Collaboration Format
                </label>
                <select
                  id="collab-type"
                  value={collabType}
                  onChange={(e) => setCollabType(e.target.value as CollabInquiryType)}
                  className={`min-h-[44px] w-full border px-3 py-2 text-sm focus:outline-none focus:ring-2 ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                >
                  {COLLAB_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="collab-budget"
                  className={`mb-1.5 block text-xs font-medium ${palette.textPrimary}`}
                >
                  Estimated Budget
                </label>
                <select
                  id="collab-budget"
                  value={budgetRange}
                  onChange={(e) => setBudgetRange(e.target.value)}
                  className={`min-h-[44px] w-full border px-3 py-2 text-sm focus:outline-none focus:ring-2 ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                >
                  {COLLAB_BUDGET_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="collab-message"
                className={`mb-1.5 block text-xs font-medium ${palette.textPrimary}`}
              >
                Campaign Details or Gift Note
              </label>
              <textarea
                id="collab-message"
                rows={4}
                required
                minLength={10}
                maxLength={1500}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tell us about your product, timeline, and what you'd love Coco & Mico to feature..."
                className={`w-full border px-3 py-2.5 text-sm leading-relaxed focus:outline-none focus:ring-2 ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
              />
            </div>

            {submitState.status === 'error' && (
              <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                {submitState.message}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={() => setActiveSection('overview')}
                className={`min-h-[40px] border px-4 py-2 text-xs font-medium ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
              >
                View Audience Stats
              </button>
              <button
                type="submit"
                disabled={submitState.status === 'submitting'}
                className={`inline-flex min-h-[44px] items-center gap-2 px-5 py-2.5 text-xs font-medium disabled:opacity-60 ${theme.radiusClass} ${palette.accentBg} ${palette.accentSolidText}`}
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{submitState.status === 'submitting' ? 'Sending...' : 'Send Collab Inquiry'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
