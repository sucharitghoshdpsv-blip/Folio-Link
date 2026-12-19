import { useState } from 'react';
import {
  Activity,
  BarChart3,
  Check,
  CheckCircle2,
  Circle,
  Download,
  Edit3,
  ExternalLink,
  EyeOff,
  Globe,
  Link2,
  Mail,
  MessageSquarePlus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  Users,
} from 'lucide-react';
import type { ThemeTokens } from '../data/themes';
import {
  type AdminSectionTab,
  type CreatorInsightsConfig,
  DeviceViewport,
  type InsightsSubView,
  type InsightsTimeframe,
  type PortfolioState,
  WorkspaceTab,
} from '../types/portfolio';
import { exportAnalyticsCsv } from '../utils/analytics';
import {
  deleteCloudCollabInquiry,
  updateCloudCollabStatus,
} from '../utils/cloudSync';
import { COLLAB_TYPE_OPTIONS } from '../utils/collabKit';
import { sanitizeHrefUrl } from '../utils/linkExtractor';
import {
  ALL_SAMPLE_ON_FLAGS,
  buildInsightsSnapshot,
  computeSetupProgress,
  DEFAULT_SAMPLE_FLAGS,
  type SampleCardKey,
  type SampleDataFlags,
} from '../utils/insightsData';
import { EarnPanel, MessagingPanel } from './AdminSubPanels';
import { AskAssistantDrawer } from './AskAssistantDrawer';
import { FeedbackModal, ShareHubModal } from './InsightsModals';
import { InstagramGraphModal, type InstagramModalTab } from './InstagramGraphModal';

interface AnalyticsViewProps {
  state: PortfolioState;
  theme: ThemeTokens;
  ownerToken: string;
  onUpdateState: (updater: (prev: PortfolioState) => PortfolioState) => void;
  onNavigateTab: (tab: WorkspaceTab) => void;
  onSimulateQrVisit: () => void;
  onResetAnalytics: () => void;
  onRecordDemoVisit: (device: DeviceViewport) => void;
}

interface SampleToggleButtonProps {
  label: string;
  checked: boolean;
  palette: ThemeTokens['light'];
  radiusClass: string;
  onToggle: () => void;
}

function SampleToggleButton({
  label,
  checked,
  palette,
  radiusClass,
  onToggle,
}: SampleToggleButtonProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className={`inline-flex items-center gap-2 border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
        checked ? palette.surfaceSubtle : palette.surface
      } ${palette.border} ${checked ? palette.textPrimary : palette.textSecondary} ${radiusClass}`}
    >
      <span>Show sample data</span>
      <span
        className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
          checked ? palette.accentBg : 'bg-black/15 dark:bg-white/20'
        }`}
        aria-hidden="true"
      >
        <span
          className={`inline-block h-3 w-3 rounded-full bg-white transition-transform ${
            checked ? 'translate-x-3.5' : 'translate-x-0.5'
          }`}
        />
      </span>
    </button>
  );
}

interface GuidedPromptChipProps {
  prompt: string;
  palette: ThemeTokens['light'];
  radiusClass: string;
  onAsk: (question: string) => void;
}

function GuidedPromptChip({
  prompt,
  palette,
  radiusClass,
  onAsk,
}: GuidedPromptChipProps) {
  return (
    <button
      type="button"
      onClick={() => onAsk(prompt)}
      className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-[11px] font-medium text-left transition-colors hover:opacity-90 ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${radiusClass}`}
    >
      <Sparkles className={`h-3 w-3 shrink-0 ${palette.accentText}`} aria-hidden="true" />
      <span>{prompt}</span>
    </button>
  );
}

export function AnalyticsView({
  state,
  theme,
  ownerToken,
  onUpdateState,
  onNavigateTab,
  onSimulateQrVisit,
  onResetAnalytics,
  onRecordDemoVisit,
}: AnalyticsViewProps) {
  const [adminSection, setAdminSection] = useState<AdminSectionTab>('insights');
  const [subView, setSubView] = useState<InsightsSubView>('overview');
  const [timeframe, setTimeframe] = useState<InsightsTimeframe>('7d');
  const [sampleFlags, setSampleFlags] = useState<SampleDataFlags>(DEFAULT_SAMPLE_FLAGS);
  const [emptyPreview, setEmptyPreview] = useState(false);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const [shareOpen, setShareOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [instagramModalOpen, setInstagramModalOpen] = useState(false);
  const [instagramModalTab, setInstagramModalTab] = useState<InstagramModalTab>('oauth');
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [queuedPrompt, setQueuedPrompt] = useState<{ id: number; text: string } | null>(null);
  const [syncingSocials, setSyncingSocials] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const palette = state.darkMode ? theme.dark : theme.light;
  const insightsConfig: CreatorInsightsConfig = state.insightsConfig ?? {
    planStatus: 'free-unlimited',
    connectedSocialIds: [],
    completedChecklistIds: ['setup-bio-hub'],
    feedbackSubmissions: [],
  };

  const allSampleEnabled = Object.values(sampleFlags).every(Boolean);
  const snapshot = buildInsightsSnapshot(state, timeframe, sampleFlags, emptyPreview);
  const setupProgress = computeSetupProgress(insightsConfig.completedChecklistIds);

  const chartPoints = snapshot.activityPoints;
  const maxChartVal = Math.max(
    10,
    ...chartPoints.map((pt) => Math.max(pt.views, pt.clicks)),
  );

  function toggleGlobalSample() {
    if (allSampleEnabled) {
      setSampleFlags(DEFAULT_SAMPLE_FLAGS);
    } else {
      setSampleFlags(ALL_SAMPLE_ON_FLAGS);
      setEmptyPreview(false);
    }
  }

  function toggleCardSample(key: SampleCardKey) {
    setSampleFlags((prev) => {
      const nextVal = !prev[key];
      if (nextVal) setEmptyPreview(false);
      return { ...prev, [key]: nextVal };
    });
  }

  function handleAskPrompt(prompt: string) {
    setQueuedPrompt({ id: Date.now(), text: prompt });
    setAssistantOpen(true);
  }

  async function handleSyncLiveSocials() {
    if (syncingSocials) return;
    setSyncingSocials(true);
    setSyncError(null);
    try {
      const res = await fetch('/api/owner/social-sync', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${ownerToken}`,
        },
      });
      const data = (await res.json()) as {
        error?: string;
        insightsConfig?: CreatorInsightsConfig;
      };
      if (!res.ok) {
        setSyncError(data.error || 'Unable to sync social media sites right now.');
        return;
      }
      if (data.insightsConfig) {
        onUpdateState((prev) => ({
          ...prev,
          insightsConfig: data.insightsConfig,
          publicSocialStats:
            data.insightsConfig?.liveSocialMetrics?.platforms ?? prev.publicSocialStats,
        }));
      }
    } catch {
      setSyncError('Network error syncing social media sites.');
    } finally {
      setSyncingSocials(false);
    }
  }

  function handleToggleConnectSocial(socialId: string) {
    onUpdateState((prev) => {
      const curr = prev.insightsConfig ?? insightsConfig;
      const exists = curr.connectedSocialIds.includes(socialId);
      const nextConnected = exists
        ? curr.connectedSocialIds.filter((id) => id !== socialId)
        : [...curr.connectedSocialIds, socialId];

      const nextChecklist =
        nextConnected.length > 0 &&
        !curr.completedChecklistIds.includes('setup-connect-socials')
          ? [...curr.completedChecklistIds, 'setup-connect-socials']
          : curr.completedChecklistIds;

      return {
        ...prev,
        insightsConfig: {
          ...curr,
          planStatus: 'free-unlimited',
          connectedSocialIds: nextConnected,
          completedChecklistIds: nextChecklist,
        },
      };
    });
  }

  function handleToggleChecklistStep(stepId: string) {
    onUpdateState((prev) => {
      const curr = prev.insightsConfig ?? insightsConfig;
      const exists = curr.completedChecklistIds.includes(stepId);
      const nextIds = exists
        ? curr.completedChecklistIds.filter((id) => id !== stepId)
        : [...curr.completedChecklistIds, stepId];
      return {
        ...prev,
        insightsConfig: {
          ...curr,
          planStatus: 'free-unlimited',
          completedChecklistIds: nextIds,
        },
      };
    });
  }

  function handleDownloadCsv() {
    const csv = exportAnalyticsCsv(state);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'coco-the-birb-insights.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function handleDownloadContactsCsv() {
    const header = 'Email,Source,Subscribed Date';
    const rows = snapshot.contacts.map(
      (c) => `${c.email},"${c.source}",${c.subscribedAt}`,
    );
    const csv = [header, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'coco-the-birb-contacts.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  const adminNavItems: Array<{
    id: AdminSectionTab;
    label: string;
    onClick: () => void;
  }> = [
    {
      id: 'my-hub',
      label: 'My Bio Hub',
      onClick: () => onNavigateTab(WorkspaceTab.Portfolio),
    },
    {
      id: 'earn',
      label: 'Earn',
      onClick: () => setAdminSection('earn'),
    },
    {
      id: 'messaging',
      label: 'Messaging',
      onClick: () => setAdminSection('messaging'),
    },
    {
      id: 'insights',
      label: 'Insights',
      onClick: () => setAdminSection('insights'),
    },
    {
      id: 'more',
      label: 'More',
      onClick: () => onNavigateTab(WorkspaceTab.Customize),
    },
  ];

  const subViewTabs: Array<{ id: InsightsSubView; label: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'activity', label: 'Activity' },
    { id: 'traffic-sources', label: 'Traffic Sources' },
    { id: 'content', label: 'Content' },
    { id: 'visitors', label: 'Visitors' },
    { id: 'contacts', label: 'Contacts' },
  ];

  const showCard = (target: InsightsSubView) =>
    subView === 'overview' || subView === target;

  return (
    <div className={`w-full px-5 py-6 sm:px-6 sm:py-8 ${theme.bodyFontClass}`}>
      {/* Owner Admin Navigation */}
      <nav
        aria-label="Creator Admin Sections"
        className={`mb-5 flex flex-wrap items-center justify-between gap-3 border px-3 py-2 ${palette.surface} ${palette.border} ${theme.radiusClass}`}
      >
        <div className="flex flex-wrap items-center gap-1">
          {adminNavItems.map((item) => {
            const active = adminSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${theme.radiusClass} ${
                  active
                    ? `${palette.accentBg} ${palette.accentSolidText}`
                    : `${palette.textSecondary} hover:${palette.textPrimary}`
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <span className={`text-[11px] font-medium ${palette.accentText}`}>
          Private Owner Admin · {state.profile.handle}
        </span>
      </nav>

      {/* Free Forever & Self-Hosted Status Banner */}
      <div
        className={`mb-6 flex flex-wrap items-center justify-between gap-3 border px-4 py-3 ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}
      >
        <div className="flex items-center gap-2.5 text-xs">
          <ShieldCheck className={`h-4 w-4 shrink-0 ${palette.accentText}`} aria-hidden="true" />
          <span className={`font-medium ${palette.textPrimary}`}>
            100% Free Forever · Private self-hosted Coco the Birb hub with all Insights &amp; creator tools unlocked
          </span>
        </div>

        <button
          type="button"
          onClick={() => setShareOpen(true)}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium whitespace-nowrap ${theme.radiusClass} ${palette.accentBg} ${palette.accentSolidText}`}
        >
          <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Share Your Hub</span>
        </button>
      </div>

      {adminSection === 'earn' && (
        <EarnPanel
          state={state}
          theme={theme}
          onNavigateTab={onNavigateTab}
        />
      )}

      {adminSection === 'messaging' && (
        <MessagingPanel
          state={state}
          theme={theme}
          ownerToken={ownerToken}
          onOpenContactsInsights={() => {
            setAdminSection('insights');
            setSubView('contacts');
          }}
        />
      )}

      {adminSection === 'insights' && (
        <>
          {/* Header & Global Controls */}
          <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className={`text-xs font-medium ${palette.accentText}`}>
                Owner-Only Creator Insights
              </p>
              <h1
                className={`mt-1 text-2xl sm:text-3xl font-semibold tracking-tight ${theme.displayFontClass} ${palette.textPrimary}`}
              >
                Insights &amp; Creator Analytics
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2">
                <label
                  htmlFor="insights-timeframe-select"
                  className={`text-xs font-medium ${palette.textSecondary}`}
                >
                  Range
                </label>
                <select
                  id="insights-timeframe-select"
                  value={timeframe}
                  onChange={(e) => setTimeframe(e.target.value as InsightsTimeframe)}
                  className={`border px-3 py-2 text-xs font-medium ${palette.surface} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                >
                  <option value="7d">Last 7 days</option>
                  <option value="30d">Last 30 days</option>
                  <option value="all">All time</option>
                </select>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={allSampleEnabled}
                onClick={toggleGlobalSample}
                className={`inline-flex items-center gap-2 border px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  allSampleEnabled
                    ? `${palette.accentBg} ${palette.accentSolidText} border-transparent`
                    : `${palette.surface} ${palette.border} ${palette.textPrimary}`
                } ${theme.radiusClass}`}
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Show sample data</span>
              </button>

              <button
                type="button"
                aria-pressed={emptyPreview}
                onClick={() => {
                  const next = !emptyPreview;
                  setEmptyPreview(next);
                  if (next) {
                    setSampleFlags(DEFAULT_SAMPLE_FLAGS);
                  }
                }}
                className={`inline-flex items-center gap-1.5 border px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  emptyPreview
                    ? `${palette.surfaceSubtle} ${palette.textPrimary}`
                    : `${palette.surface} ${palette.textSecondary}`
                } ${palette.border} ${theme.radiusClass}`}
              >
                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Empty state preview</span>
              </button>

              <button
                type="button"
                onClick={onSimulateQrVisit}
                className={`inline-flex items-center gap-1.5 border px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 ${palette.surface} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
              >
                <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Log QR Scan</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadCsv}
                className={`inline-flex items-center gap-1.5 border px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 ${palette.surface} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>CSV</span>
              </button>

              {confirmReset ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onResetAnalytics();
                      setConfirmReset(false);
                    }}
                    className={`px-3 py-2 text-xs font-medium bg-rose-600 text-white whitespace-nowrap shrink-0 ${theme.radiusClass}`}
                  >
                    Confirm Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className={`border px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 ${palette.surface} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className={`inline-flex items-center gap-1.5 border px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 ${palette.surface} ${palette.border} ${palette.textSecondary} ${theme.radiusClass}`}
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>

          {/* Insights Sub-Views Navigation */}
          <div
            role="tablist"
            aria-label="Insights Views"
            className="mb-6 flex flex-wrap items-center gap-1.5"
          >
            {subViewTabs.map((tab) => {
              const selected = subView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setSubView(tab.id)}
                  className={`border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${theme.radiusClass} ${
                    selected
                      ? `${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary}`
                      : `${palette.surface} ${palette.border} ${palette.textSecondary}`
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Core 3-Card KPI Strip */}
          <div
            className={`grid grid-cols-1 sm:grid-cols-3 border divide-y sm:divide-y-0 sm:divide-x ${palette.surface} ${palette.border} ${theme.radiusClass}`}
          >
            <div className={`p-5 ${palette.border}`}>
              <p className={`text-xs font-medium ${palette.textSecondary}`}>
                Views
              </p>
              <p
                className={`mt-2 text-2xl sm:text-3xl font-semibold tabular-nums font-mono ${palette.textPrimary}`}
              >
                {snapshot.kpi.views.toLocaleString()}
              </p>
              <p className={`mt-1 text-xs ${palette.textSecondary}`}>
                {timeframe === '7d'
                  ? 'Last 7 days'
                  : timeframe === '30d'
                    ? 'Last 30 days'
                    : 'All time'}
              </p>
            </div>

            <div className={`p-5 ${palette.border}`}>
              <p className={`text-xs font-medium ${palette.textSecondary}`}>
                Clicks
              </p>
              <p
                className={`mt-2 text-2xl sm:text-3xl font-semibold tabular-nums font-mono ${palette.accentText}`}
              >
                {snapshot.kpi.clicks.toLocaleString()}
              </p>
              <p className={`mt-1 text-xs ${palette.textSecondary}`}>
                Link &amp; social interactions
              </p>
            </div>

            <div className={`p-5 ${palette.border}`}>
              <p className={`text-xs font-medium ${palette.textSecondary}`}>
                New contacts
              </p>
              <p
                className={`mt-2 text-2xl sm:text-3xl font-semibold tabular-nums font-mono ${palette.textPrimary}`}
              >
                {snapshot.kpi.newContacts.toLocaleString()}
              </p>
              <p className={`mt-1 text-xs ${palette.textSecondary}`}>
                Captured Flock subscribers
              </p>
            </div>
          </div>

          {/* Lifetime Totals Strip + Feedback + Setup Progress Row */}
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Lifetime Totals */}
            <div
              className={`lg:col-span-5 border p-5 ${palette.surface} ${palette.border} ${theme.radiusClass}`}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className={`text-sm font-semibold ${palette.textPrimary}`}>
                  Lifetime Totals
                </h2>
                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setSubView('activity')}
                    className={`font-medium hover:underline ${palette.accentText}`}
                  >
                    Activity
                  </button>
                  <span className={palette.textSecondary}>·</span>
                  <button
                    type="button"
                    onClick={() => setSubView('contacts')}
                    className={`font-medium hover:underline ${palette.accentText}`}
                  >
                    Contacts
                  </button>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className={`border p-3 ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}>
                  <p className={`text-[11px] ${palette.textSecondary}`}>Views</p>
                  <p className={`mt-1 font-mono text-lg font-semibold tabular-nums ${palette.textPrimary}`}>
                    {snapshot.lifetime.views.toLocaleString()}
                  </p>
                </div>
                <div className={`border p-3 ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}>
                  <p className={`text-[11px] ${palette.textSecondary}`}>Clicks</p>
                  <p className={`mt-1 font-mono text-lg font-semibold tabular-nums ${palette.textPrimary}`}>
                    {snapshot.lifetime.clicks.toLocaleString()}
                  </p>
                </div>
                <div className={`border p-3 ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}>
                  <p className={`text-[11px] ${palette.textSecondary}`}>Click rate</p>
                  <p className={`mt-1 font-mono text-lg font-semibold tabular-nums ${palette.accentText}`}>
                    {snapshot.lifetime.clickRatePercent}%
                  </p>
                </div>
                <div className={`border p-3 ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}>
                  <p className={`text-[11px] ${palette.textSecondary}`}>Contacts</p>
                  <p className={`mt-1 font-mono text-lg font-semibold tabular-nums ${palette.textPrimary}`}>
                    {snapshot.lifetime.contacts.toLocaleString()}
                  </p>
                </div>
              </div>

              {/* Feedback CTA */}
              <div
                className={`mt-4 flex flex-wrap items-center justify-between gap-2 border p-3.5 ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}
              >
                <div className="flex items-center gap-2 text-xs">
                  <MessageSquarePlus className={`h-4 w-4 shrink-0 ${palette.accentText}`} aria-hidden="true" />
                  <span className={`font-medium ${palette.textPrimary}`}>
                    Got ideas? We&apos;re listening!
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setFeedbackOpen(true)}
                  className={`border px-3 py-1.5 text-xs font-medium ${palette.surface} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                >
                  Share feedback
                </button>
              </div>
            </div>

            {/* Setup Completion Progress */}
            <div
              className={`lg:col-span-7 border p-5 ${palette.surface} ${palette.border} ${theme.radiusClass}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className={`text-sm font-semibold ${palette.textPrimary}`}>
                    Creator Hub Setup Progress
                  </h2>
                  <p className={`mt-0.5 text-xs ${palette.textSecondary}`}>
                    Complete recommended milestones to maximize @Coco_the_birb conversions
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 border px-3 py-1 text-xs font-semibold font-mono ${palette.surfaceSubtle} ${palette.border} ${palette.accentText} ${theme.radiusClass}`}
                >
                  {setupProgress.percent}% set up
                </span>
              </div>

              <div className={`mt-3 h-2 w-full overflow-hidden rounded-full ${palette.surfaceSubtle}`}>
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${setupProgress.percent}%`,
                    backgroundColor: theme.accentHex,
                  }}
                />
              </div>

              <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {setupProgress.steps.map((step) => (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => handleToggleChecklistStep(step.id)}
                    className={`flex items-start gap-2.5 border p-2.5 text-left transition-colors ${
                      step.completed ? palette.surfaceSubtle : palette.surface
                    } ${palette.border} ${theme.radiusClass}`}
                  >
                    {step.completed ? (
                      <CheckCircle2 className={`mt-0.5 h-4 w-4 shrink-0 ${palette.accentText}`} aria-hidden="true" />
                    ) : (
                      <Circle className={`mt-0.5 h-4 w-4 shrink-0 ${palette.textSecondary}`} aria-hidden="true" />
                    )}
                    <div>
                      <p className={`text-xs font-medium ${palette.textPrimary}`}>
                        {step.label}
                      </p>
                      <p className={`mt-0.5 text-[11px] ${palette.textSecondary}`}>
                        {step.description}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Card 1: Hub Activity */}
          {showCard('activity') && (
            <div
              className={`mt-6 border p-5 sm:p-6 ${palette.surface} ${palette.border} ${theme.radiusClass}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Activity className={`h-4 w-4 ${palette.accentText}`} aria-hidden="true" />
                    <h2 className={`text-base font-semibold ${palette.textPrimary}`}>
                      Hub Activity
                    </h2>
                  </div>
                  <p className={`mt-1 text-xs ${palette.textSecondary}`}>
                    {hoveredIdx !== null && chartPoints[hoveredIdx]
                      ? `${chartPoints[hoveredIdx].label}: ${chartPoints[hoveredIdx].views} views, ${chartPoints[hoveredIdx].clicks} clicks, ${chartPoints[hoveredIdx].qrScans} QR scans`
                      : 'Views and clicks across your selected timeframe'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <SampleToggleButton
                    label="Show sample data for Hub Activity"
                    checked={sampleFlags.activity}
                    palette={palette}
                    radiusClass={theme.radiusClass}
                    onToggle={() => toggleCardSample('activity')}
                  />
                  <button
                    type="button"
                    onClick={() => setShareOpen(true)}
                    className={`inline-flex items-center gap-1.5 border px-3 py-1 text-xs font-medium ${palette.surface} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                  >
                    <Share2 className="h-3 w-3" aria-hidden="true" />
                    <span>Share Your Hub</span>
                  </button>
                </div>
              </div>

              {chartPoints.length === 0 ? (
                <div
                  className={`mt-5 border border-dashed p-8 text-center ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}
                >
                  <BarChart3 className={`mx-auto h-6 w-6 ${palette.accentText}`} aria-hidden="true" />
                  <p className={`mt-2.5 text-sm font-semibold ${palette.textPrimary}`}>
                    No hub activity during this time
                  </p>
                  <p className={`mx-auto mt-1 max-w-md text-xs ${palette.textSecondary}`}>
                    Share your Coco the Birb hub link or trigger a demo foldable visit to watch activity roll in.
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShareOpen(true)}
                      className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium ${theme.radiusClass} ${palette.accentBg} ${palette.accentSolidText}`}
                    >
                      <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Share Your Hub</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEmptyPreview(false);
                        onRecordDemoVisit(DeviceViewport.Foldable);
                      }}
                      className={`border px-3.5 py-2 text-xs font-medium ${palette.surface} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                    >
                      Log Foldable Visit
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="mt-5 flex items-end gap-1.5 h-44 pt-4 overflow-x-auto pb-1">
                    {chartPoints.map((pt, idx) => {
                      const viewHeight = Math.max(8, Math.round((pt.views / maxChartVal) * 100));
                      const clickHeight = Math.max(4, Math.round((pt.clicks / maxChartVal) * 100));
                      return (
                        <button
                          key={pt.date}
                          type="button"
                          onMouseEnter={() => setHoveredIdx(idx)}
                          onFocus={() => setHoveredIdx(idx)}
                          onMouseLeave={() => setHoveredIdx(null)}
                          aria-label={`${pt.label}: ${pt.views} views, ${pt.clicks} clicks`}
                          className="group flex h-full min-w-[20px] flex-1 flex-col items-center justify-end gap-1.5 focus-visible:outline-2"
                        >
                          <div className="flex w-full items-end justify-center gap-0.5 h-32">
                            <div
                              style={{ height: `${viewHeight}%` }}
                              className={`w-2 sm:w-2.5 rounded-t transition-opacity ${
                                state.darkMode ? 'bg-slate-600' : 'bg-slate-300'
                              } group-hover:opacity-80`}
                            />
                            <div
                              style={{
                                height: `${clickHeight}%`,
                                backgroundColor: theme.accentHex,
                              }}
                              className="w-2 sm:w-2.5 rounded-t transition-opacity group-hover:opacity-85"
                            />
                          </div>
                          <span className={`text-[10px] tabular-nums ${palette.textSecondary}`}>
                            {pt.label.split(' ')[1]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <div className={`mt-3 flex items-center gap-6 border-t pt-3 text-xs ${palette.border} ${palette.textSecondary}`}>
                    <span className="inline-flex items-center gap-2">
                      <span
                        className={`inline-block h-2.5 w-2.5 rounded-xs ${
                          state.darkMode ? 'bg-slate-600' : 'bg-slate-300'
                        }`}
                        aria-hidden="true"
                      />
                      Views
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <span
                        className="inline-block h-2.5 w-2.5 rounded-xs"
                        style={{ backgroundColor: theme.accentHex }}
                        aria-hidden="true"
                      />
                      Clicks
                    </span>
                  </div>
                </>
              )}

              <div className={`mt-4 border-t pt-3 ${palette.border}`}>
                <GuidedPromptChip
                  prompt="How can I get more visitors to my Bio Hub?"
                  palette={palette}
                  radiusClass={theme.radiusClass}
                  onAsk={handleAskPrompt}
                />
              </div>
            </div>
          )}

          {/* Row 2: Social Follower Growth & Most Engaging Posts */}
          {subView === 'overview' && (
            <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Social Follower Growth */}
              <div
                className={`lg:col-span-6 flex flex-col justify-between border p-5 ${palette.surface} ${palette.border} ${theme.radiusClass}`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <TrendingUp className={`h-4 w-4 ${palette.accentText}`} aria-hidden="true" />
                      <h2 className={`text-base font-semibold ${palette.textPrimary}`}>
                        Social Follower Growth
                      </h2>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleSyncLiveSocials}
                        disabled={syncingSocials}
                        className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${palette.surface} ${palette.border} ${palette.textPrimary} ${theme.radiusClass} disabled:opacity-60`}
                      >
                        <RefreshCw
                          className={`h-3 w-3 ${syncingSocials ? 'animate-spin' : ''}`}
                          aria-hidden="true"
                        />
                        <span>{syncingSocials ? 'Syncing...' : 'Sync Live Sites'}</span>
                      </button>
                      <SampleToggleButton
                        label="Show sample data for Social Follower Growth"
                        checked={sampleFlags.growth}
                        palette={palette}
                        radiusClass={theme.radiusClass}
                        onToggle={() => toggleCardSample('growth')}
                      />
                    </div>
                  </div>
                  <p className={`mt-1 text-xs ${palette.textSecondary}`}>
                    {sampleFlags.growth
                      ? 'Sample growth preview enabled for this card'
                      : snapshot.liveLastFetchedAt
                        ? `Real public follower data fetched from Coco's sites · Updated ${new Date(snapshot.liveLastFetchedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                        : 'Click Sync Live Sites to fetch real public numbers from YouTube, Threads & Facebook'}
                  </p>
                  {syncError && (
                    <p className="mt-2 border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-[11px] text-rose-500">
                      {syncError}
                    </p>
                  )}

                  <div className={`mt-4 divide-y ${palette.border}`}>
                    {snapshot.followerGrowth.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <div>
                            <div className="flex items-center gap-1.5">
                              <p className={`font-semibold ${palette.textPrimary}`}>
                                {item.label}
                              </p>
                              <a
                                href={sanitizeHrefUrl(item.profileUrl) ?? '#'}
                                target="_blank"
                                rel="noreferrer"
                                aria-label={`Open ${item.label} profile`}
                                className={`inline-flex items-center p-0.5 ${palette.accentText}`}
                              >
                                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                              </a>
                            </div>
                            <p className={`font-mono text-[11px] ${palette.textSecondary}`}>
                              {item.handle}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          {item.followers !== null ? (
                            <div className="text-right">
                              <p className={`font-mono font-semibold tabular-nums ${palette.textPrimary}`}>
                                {item.followers.toLocaleString()}
                              </p>
                              {item.netChange !== null && item.growthPercent !== null ? (
                                <p className={`font-mono text-[11px] tabular-nums ${palette.accentText}`}>
                                  +{item.netChange.toLocaleString()} ({item.growthPercent}%)
                                </p>
                              ) : item.secondaryStatLabel ? (
                                <p className={`text-[11px] ${palette.textSecondary}`}>
                                  {item.secondaryStatLabel}
                                </p>
                              ) : null}
                            </div>
                          ) : (
                            <span className={`max-w-[190px] text-right text-[11px] ${palette.textSecondary}`}>
                              {item.statusNote || 'Not synced'}
                            </span>
                          )}

                          <div className="flex flex-wrap items-center gap-2">
                            {item.id === 'instagram' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setInstagramModalTab('manual');
                                  setInstagramModalOpen(true);
                                }}
                                className={`inline-flex items-center gap-1 border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${palette.surface} ${palette.border} ${palette.textPrimary} hover:opacity-85 ${theme.radiusClass}`}
                              >
                                <Edit3 className="h-3 w-3" aria-hidden="true" />
                                <span>Manual Edit</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                if (item.id === 'instagram') {
                                  setInstagramModalTab('oauth');
                                  setInstagramModalOpen(true);
                                } else {
                                  handleToggleConnectSocial(item.id);
                                }
                              }}
                              className={`inline-flex items-center gap-1 border px-3 py-1.5 text-xs font-medium whitespace-nowrap ${theme.radiusClass} ${
                                item.connected
                                  ? `${palette.surfaceSubtle} ${palette.border} ${palette.accentText}`
                                  : `${palette.accentBg} ${palette.accentSolidText} border-transparent`
                              }`}
                            >
                              {item.connected && <Check className="h-3 w-3" aria-hidden="true" />}
                              <span>
                                {item.id === 'instagram'
                                  ? item.connected
                                    ? insightsConfig.instagramGraphConfig?.tokenType === 'manual_count'
                                      ? 'Manual Count'
                                      : 'Graph API Connected'
                                    : 'Connect Graph API'
                                  : item.connected
                                    ? 'Connected'
                                    : 'Connect'}
                              </span>
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className={`mt-4 border-t pt-3 ${palette.border}`}>
                  <GuidedPromptChip
                    prompt="How do I grow my followers?"
                    palette={palette}
                    radiusClass={theme.radiusClass}
                    onAsk={handleAskPrompt}
                  />
                </div>
              </div>

              {/* Most Engaging Posts */}
              <div
                className={`lg:col-span-6 flex flex-col justify-between border p-5 ${palette.surface} ${palette.border} ${theme.radiusClass}`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Sparkles className={`h-4 w-4 ${palette.accentText}`} aria-hidden="true" />
                      <h2 className={`text-base font-semibold ${palette.textPrimary}`}>
                        Most Engaging Posts
                      </h2>
                    </div>
                    <SampleToggleButton
                      label="Show sample data for Most Engaging Posts"
                      checked={sampleFlags.posts}
                      palette={palette}
                      radiusClass={theme.radiusClass}
                      onToggle={() => toggleCardSample('posts')}
                    />
                  </div>
                  <p className={`mt-1 text-xs ${palette.textSecondary}`}>
                    {sampleFlags.posts
                      ? 'Sample post metrics preview for @Coco_the_birb'
                      : 'Live views & likes from @Coco_the_birb YouTube Shorts and videos'}
                  </p>

                  {snapshot.engagingPosts.length === 0 ? (
                    <div
                      className={`mt-4 border border-dashed p-6 text-center ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}
                    >
                      <p className={`text-xs font-semibold ${palette.textPrimary}`}>
                        No active social posts synced yet
                      </p>
                      <p className={`mt-1 text-xs ${palette.textSecondary}`}>
                        Sync live YouTube feed metrics or toggle Show sample data to preview top-engaging Shorts &amp; videos.
                      </p>
                      <button
                        type="button"
                        onClick={handleSyncLiveSocials}
                        disabled={syncingSocials}
                        className={`mt-3 inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium ${theme.radiusClass} ${palette.accentBg} ${palette.accentSolidText} disabled:opacity-60`}
                      >
                        <RefreshCw
                          className={`h-3 w-3 ${syncingSocials ? 'animate-spin' : ''}`}
                          aria-hidden="true"
                        />
                        <span>{syncingSocials ? 'Syncing...' : 'Sync Live Posts'}</span>
                      </button>
                    </div>
                  ) : (
                    <div className={`mt-4 divide-y ${palette.border}`}>
                      {snapshot.engagingPosts.map((post) => (
                        <div key={post.id} className="py-3 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className={`font-semibold ${palette.textPrimary}`}>
                                {post.title}
                              </p>
                              <p className={`mt-0.5 text-[11px] ${palette.textSecondary}`}>
                                {post.publishedLabel}
                              </p>
                            </div>
                            <a
                              href={sanitizeHrefUrl(post.url) ?? '#'}
                              target="_blank"
                              rel="noreferrer"
                              aria-label={`Open ${post.title}`}
                              className={`shrink-0 p-1 ${palette.accentText}`}
                            >
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            </a>
                          </div>
                          <div className={`mt-2 flex flex-wrap items-center gap-4 font-mono text-[11px] tabular-nums ${palette.textSecondary}`}>
                            <span>{post.views.toLocaleString()} views</span>
                            <span>{post.likes.toLocaleString()} likes</span>
                            {post.comments !== null && (
                              <span>{post.comments.toLocaleString()} comments</span>
                            )}
                            <span className={palette.accentText}>
                              {post.likeRatioPercent}% like ratio
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className={`mt-4 border-t pt-3 ${palette.border}`}>
                  <GuidedPromptChip
                    prompt="What should I post next?"
                    palette={palette}
                    radiusClass={theme.radiusClass}
                    onAsk={handleAskPrompt}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Row 3: Top Traffic Sources & Most Clicked Links */}
          {(showCard('traffic-sources') || showCard('content')) && (
            <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
              {showCard('traffic-sources') && (
                <div
                  className={`${
                    subView === 'traffic-sources' ? 'lg:col-span-12' : 'lg:col-span-5'
                  } flex flex-col justify-between border p-5 ${palette.surface} ${palette.border} ${theme.radiusClass}`}
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Globe className={`h-4 w-4 ${palette.accentText}`} aria-hidden="true" />
                        <h2 className={`text-base font-semibold ${palette.textPrimary}`}>
                          Top Traffic Sources
                        </h2>
                      </div>
                      <SampleToggleButton
                        label="Show sample data for Top Traffic Sources"
                        checked={sampleFlags.traffic}
                        palette={palette}
                        radiusClass={theme.radiusClass}
                        onToggle={() => toggleCardSample('traffic')}
                      />
                    </div>

                    {snapshot.trafficSources.length === 0 ? (
                      <div
                        className={`mt-4 border border-dashed p-6 text-center ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}
                      >
                        <p className={`text-xs font-semibold ${palette.textPrimary}`}>
                          No activity during this time
                        </p>
                        <p className={`mt-1 text-xs ${palette.textSecondary}`}>
                          Referrers from YouTube Shorts, Instagram, Threads, and QR scans appear here.
                        </p>
                      </div>
                    ) : (
                      <div className="mt-4 space-y-3">
                        {snapshot.trafficSources.map((src) => (
                          <div key={src.source}>
                            <div className="flex items-center justify-between text-xs">
                              <span className={`font-medium ${palette.textPrimary}`}>
                                {src.source}
                              </span>
                              <span className={`font-mono tabular-nums ${palette.textSecondary}`}>
                                {src.views.toLocaleString()} views · {src.sharePercent}%
                              </span>
                            </div>
                            <div className={`mt-1.5 h-2 w-full overflow-hidden rounded-full ${palette.surfaceSubtle}`}>
                              <div
                                className="h-full rounded-full transition-all duration-300"
                                style={{
                                  width: `${src.sharePercent}%`,
                                  backgroundColor: theme.accentHex,
                                }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className={`mt-4 border-t pt-3 ${palette.border}`}>
                    <GuidedPromptChip
                      prompt="Which sources drive most clicks?"
                      palette={palette}
                      radiusClass={theme.radiusClass}
                      onAsk={handleAskPrompt}
                    />
                  </div>
                </div>
              )}

              {showCard('content') && (
                <div
                  className={`${
                    subView === 'content' ? 'lg:col-span-12' : 'lg:col-span-7'
                  } flex flex-col justify-between border p-5 ${palette.surface} ${palette.border} ${theme.radiusClass}`}
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Link2 className={`h-4 w-4 ${palette.accentText}`} aria-hidden="true" />
                        <h2 className={`text-base font-semibold ${palette.textPrimary}`}>
                          Most Clicked Links
                        </h2>
                      </div>
                      <SampleToggleButton
                        label="Show sample data for Most Clicked Links"
                        checked={sampleFlags.links}
                        palette={palette}
                        radiusClass={theme.radiusClass}
                        onToggle={() => toggleCardSample('links')}
                      />
                    </div>

                    {snapshot.clickedLinks.length === 0 ? (
                      <div
                        className={`mt-4 border border-dashed p-6 text-center ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}
                      >
                        <p className={`text-xs font-semibold ${palette.textPrimary}`}>
                          No clicks during this time
                        </p>
                        <p className={`mt-1 text-xs ${palette.textSecondary}`}>
                          Clicks on Coco&apos;s featured videos, Shorts, and social hubs will be ranked here.
                        </p>
                      </div>
                    ) : (
                      <div className="mt-4 overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className={`border-b ${palette.border} ${palette.textSecondary}`}>
                              <th className="py-2.5 pr-3 font-medium">Destination</th>
                              <th className="px-3 py-2.5 font-medium">Category</th>
                              <th className="px-3 py-2.5 text-right font-medium">Clicks</th>
                              <th className="py-2.5 pl-3 text-right font-medium">CTR</th>
                            </tr>
                          </thead>
                          <tbody className={`divide-y ${palette.border}`}>
                            {snapshot.clickedLinks.map((row) => (
                              <tr key={row.id}>
                                <td className={`py-2.5 pr-3 font-medium ${palette.textPrimary}`}>
                                  {row.title}
                                </td>
                                <td className={`px-3 py-2.5 capitalize ${palette.textSecondary}`}>
                                  {row.category.replace('-', ' ')}
                                </td>
                                <td className={`px-3 py-2.5 text-right font-mono tabular-nums ${palette.textPrimary}`}>
                                  {row.clicks.toLocaleString()}
                                </td>
                                <td className={`py-2.5 pl-3 text-right font-mono tabular-nums ${palette.accentText}`}>
                                  {row.ctrPercent}%
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  <div className={`mt-4 border-t pt-3 ${palette.border}`}>
                    <GuidedPromptChip
                      prompt="How can I optimize my links?"
                      palette={palette}
                      radiusClass={theme.radiusClass}
                      onAsk={handleAskPrompt}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Row 4: Hub Visitors & Contacts */}
          {(showCard('visitors') || showCard('contacts')) && (
            <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
              {showCard('visitors') && (
                <div
                  className={`${
                    subView === 'visitors' ? 'lg:col-span-12' : 'lg:col-span-6'
                  } flex flex-col justify-between border p-5 ${palette.surface} ${palette.border} ${theme.radiusClass}`}
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Users className={`h-4 w-4 ${palette.accentText}`} aria-hidden="true" />
                        <h2 className={`text-base font-semibold ${palette.textPrimary}`}>
                          Hub Visitors
                        </h2>
                      </div>
                      <SampleToggleButton
                        label="Show sample data for Hub Visitors"
                        checked={sampleFlags.visitors}
                        palette={palette}
                        radiusClass={theme.radiusClass}
                        onToggle={() => toggleCardSample('visitors')}
                      />
                    </div>

                    {snapshot.deviceBreakdown.length === 0 ? (
                      <div
                        className={`mt-4 border border-dashed p-6 text-center ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}
                      >
                        <p className={`text-xs font-semibold ${palette.textPrimary}`}>
                          No activity during this time
                        </p>
                        <p className={`mt-1 text-xs ${palette.textSecondary}`}>
                          Screen form factors (Mobile, Foldable, Tablet, Laptop) and audience regions appear once traffic arrives.
                        </p>
                      </div>
                    ) : (
                      <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2">
                        <div className="space-y-3">
                          <p className={`text-[11px] font-semibold uppercase tracking-wider ${palette.textSecondary}`}>
                            Devices
                          </p>
                          {snapshot.deviceBreakdown.map((dev) => (
                            <div key={dev.label}>
                              <div className="flex items-center justify-between text-xs">
                                <span className={`font-medium ${palette.textPrimary}`}>
                                  {dev.label}
                                </span>
                                <span className={`font-mono tabular-nums ${palette.textSecondary}`}>
                                  {dev.percent}%
                                </span>
                              </div>
                              <div className={`mt-1 h-2 w-full overflow-hidden rounded-full ${palette.surfaceSubtle}`}>
                                <div
                                  className="h-full rounded-full"
                                  style={{
                                    width: `${dev.percent}%`,
                                    backgroundColor: theme.accentHex,
                                  }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="space-y-2.5">
                          <p className={`text-[11px] font-semibold uppercase tracking-wider ${palette.textSecondary}`}>
                            Top Locations
                          </p>
                          {snapshot.visitorRegions.map((reg) => (
                            <div
                              key={reg.region}
                              className={`flex items-center justify-between border-b pb-1.5 text-xs ${palette.border}`}
                            >
                              <span className={palette.textPrimary}>{reg.region}</span>
                              <span className={`font-mono tabular-nums ${palette.textSecondary}`}>
                                {reg.visitors.toLocaleString()} ({reg.sharePercent}%)
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className={`mt-4 border-t pt-3 ${palette.border}`}>
                    <GuidedPromptChip
                      prompt="What do my visitors care about?"
                      palette={palette}
                      radiusClass={theme.radiusClass}
                      onAsk={handleAskPrompt}
                    />
                  </div>
                </div>
              )}

              {showCard('contacts') && (
                <div
                  className={`${
                    subView === 'contacts' ? 'lg:col-span-12' : 'lg:col-span-6'
                  } flex flex-col justify-between border p-5 ${palette.surface} ${palette.border} ${theme.radiusClass}`}
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Mail className={`h-4 w-4 ${palette.accentText}`} aria-hidden="true" />
                        <h2 className={`text-base font-semibold ${palette.textPrimary}`}>
                          Contacts
                        </h2>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <SampleToggleButton
                          label="Show sample data for Contacts"
                          checked={sampleFlags.contacts}
                          palette={palette}
                          radiusClass={theme.radiusClass}
                          onToggle={() => toggleCardSample('contacts')}
                        />
                        {snapshot.contacts.length > 0 && (
                          <button
                            type="button"
                            onClick={handleDownloadContactsCsv}
                            className={`border px-2.5 py-1 text-[11px] font-medium ${palette.surface} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                          >
                            Export Contacts
                          </button>
                        )}
                      </div>
                    </div>

                    {snapshot.contacts.length === 0 ? (
                      <div
                        className={`mt-4 border border-dashed p-6 text-center ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}
                      >
                        <p className={`text-xs font-semibold ${palette.textPrimary}`}>
                          No new contacts during this time
                        </p>
                        <p className={`mt-1 text-xs ${palette.textSecondary}`}>
                          Fans and collab partners joining the Flock updates list appear here privately.
                        </p>
                      </div>
                    ) : (
                      <div className={`mt-4 divide-y text-xs ${palette.border}`}>
                        {snapshot.contacts.map((contact) => (
                          <div
                            key={contact.id}
                            className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                          >
                            <div>
                              <p className={`font-mono font-medium ${palette.textPrimary}`}>
                                {contact.email}
                              </p>
                              <p className={`text-[11px] ${palette.textSecondary}`}>
                                {contact.source}
                              </p>
                            </div>
                            <span className={`font-mono text-[11px] tabular-nums ${palette.textSecondary}`}>
                              {contact.subscribedAt}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className={`mt-4 border-t pt-3 ${palette.border}`}>
                    <GuidedPromptChip
                      prompt="How can I grow my audience?"
                      palette={palette}
                      radiusClass={theme.radiusClass}
                      onAsk={handleAskPrompt}
                    />
                  </div>
                </div>
              )}

              {showCard('contacts') && (
                <div
                  className={`lg:col-span-12 border p-5 ${palette.surface} ${palette.border} ${theme.radiusClass}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <MessageSquarePlus className={`h-4 w-4 ${palette.accentText}`} aria-hidden="true" />
                      <h2 className={`text-base font-semibold ${palette.textPrimary}`}>
                        Collab Inquiries
                      </h2>
                    </div>
                    <span className={`text-xs tabular-nums ${palette.textSecondary}`}>
                      {(state.analytics.collabInquiries ?? []).length} total
                    </span>
                  </div>

                  {(state.analytics.collabInquiries ?? []).length === 0 ? (
                    <div
                      className={`mt-4 border border-dashed p-6 text-center ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}
                    >
                      <p className={`text-xs font-semibold ${palette.textPrimary}`}>
                        No collab pitches yet
                      </p>
                      <p className={`mt-1 text-xs ${palette.textSecondary}`}>
                        Submissions from the Bio Hub Collab Kit inquiry form appear here privately.
                      </p>
                    </div>
                  ) : (
                    <div className={`mt-4 divide-y text-xs ${palette.border}`}>
                      {(state.analytics.collabInquiries ?? []).map((inq) => {
                        const formatLabel =
                          COLLAB_TYPE_OPTIONS.find((o) => o.id === inq.collabType)?.label ??
                          inq.collabType;
                        return (
                          <div key={inq.id} className="py-3.5 first:pt-1 last:pb-1 space-y-2">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <p className={`text-sm font-semibold ${palette.textPrimary}`}>
                                  {inq.brandName}
                                </p>
                                <p className={`mt-0.5 text-[11px] ${palette.textSecondary}`}>
                                  <a
                                    href={`mailto:${inq.contactEmail}`}
                                    className="font-mono hover:underline"
                                  >
                                    {inq.contactEmail}
                                  </a>
                                  {' · '}
                                  <span>{formatLabel}</span>
                                  {' · '}
                                  <span>{inq.budgetRange}</span>
                                  {' · '}
                                  <span className={inq.status === 'new' ? palette.accentText : palette.textSecondary}>
                                    {inq.status === 'new' ? 'New' : 'Reviewed'}
                                  </span>
                                </p>
                              </div>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const nextStatus = inq.status === 'new' ? 'reviewed' : 'new';
                                    onUpdateState((prev) => ({
                                      ...prev,
                                      analytics: {
                                        ...prev.analytics,
                                        collabInquiries: (prev.analytics.collabInquiries ?? []).map((item) =>
                                          item.id === inq.id ? { ...item, status: nextStatus } : item,
                                        ),
                                      },
                                    }));
                                    void updateCloudCollabStatus(inq.id, nextStatus).catch(() => {});
                                    if (ownerToken) {
                                      const res = await fetch(`/api/owner/collab-inquiries/${encodeURIComponent(inq.id)}`, {
                                        method: 'PATCH',
                                        headers: {
                                          'Content-Type': 'application/json',
                                          Authorization: `Bearer ${ownerToken}`,
                                        },
                                        body: JSON.stringify({ status: nextStatus }),
                                      }).catch(() => null);
                                      if (res?.ok) {
                                        const data = (await res.json()) as {
                                          collabInquiries: PortfolioState['analytics']['collabInquiries'];
                                        };
                                        onUpdateState((prev) => ({
                                          ...prev,
                                          analytics: {
                                            ...prev.analytics,
                                            collabInquiries: data.collabInquiries,
                                          },
                                        }));
                                      }
                                    }
                                  }}
                                  className={`border px-2.5 py-1 text-[11px] font-medium ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                                >
                                  {inq.status === 'new' ? 'Mark Reviewed' : 'Reopen'}
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Delete inquiry from ${inq.brandName}`}
                                  onClick={async () => {
                                    onUpdateState((prev) => ({
                                      ...prev,
                                      analytics: {
                                        ...prev.analytics,
                                        collabInquiries: (prev.analytics.collabInquiries ?? []).filter(
                                          (item) => item.id !== inq.id,
                                        ),
                                      },
                                    }));
                                    void deleteCloudCollabInquiry(inq.id).catch(() => {});
                                    if (ownerToken) {
                                      const res = await fetch(`/api/owner/collab-inquiries/${encodeURIComponent(inq.id)}`, {
                                        method: 'DELETE',
                                        headers: { Authorization: `Bearer ${ownerToken}` },
                                      }).catch(() => null);
                                      if (res?.ok) {
                                        const data = (await res.json()) as {
                                          collabInquiries: PortfolioState['analytics']['collabInquiries'];
                                        };
                                        onUpdateState((prev) => ({
                                          ...prev,
                                          analytics: {
                                            ...prev.analytics,
                                            collabInquiries: data.collabInquiries,
                                          },
                                        }));
                                      }
                                    }
                                  }}
                                  className={`flex h-7 w-7 items-center justify-center border text-rose-600 dark:text-rose-400 ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            </div>
                            <p className={`text-xs leading-relaxed whitespace-pre-wrap ${palette.textPrimary}`}>
                              {inq.message}
                            </p>
                            <p className={`font-mono text-[10px] ${palette.textSecondary}`}>
                              Submitted {new Date(inq.submittedAt).toLocaleString()}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Modals & Floating Ask Insights Assistant */}
      <ShareHubModal
        open={shareOpen}
        state={state}
        theme={theme}
        onOpenShareQrTab={() => onNavigateTab(WorkspaceTab.Customize)}
        onClose={() => setShareOpen(false)}
      />

      <FeedbackModal
        open={feedbackOpen}
        ownerToken={ownerToken}
        submissions={insightsConfig.feedbackSubmissions}
        theme={theme}
        darkMode={state.darkMode}
        onFeedbackSaved={(nextConfig) => {
          onUpdateState((prev) => ({
            ...prev,
            insightsConfig: nextConfig,
          }));
        }}
        onClose={() => setFeedbackOpen(false)}
      />

      <AskAssistantDrawer
        open={assistantOpen}
        ownerToken={ownerToken}
        queuedPrompt={queuedPrompt}
        theme={theme}
        darkMode={state.darkMode}
        onOpen={() => setAssistantOpen(true)}
        onClose={() => setAssistantOpen(false)}
      />

      <InstagramGraphModal
        open={instagramModalOpen}
        initialTab={instagramModalTab}
        state={state}
        theme={theme}
        ownerToken={ownerToken}
        onClose={() => setInstagramModalOpen(false)}
        onConnectedSuccess={async (updatedInsights) => {
          if (updatedInsights) {
            onUpdateState((prev) => ({
              ...prev,
              insightsConfig: updatedInsights,
              publicSocialStats:
                updatedInsights.liveSocialMetrics?.platforms ?? prev.publicSocialStats,
            }));
          } else {
            await handleSyncLiveSocials();
          }
        }}
      />
    </div>
  );
}
