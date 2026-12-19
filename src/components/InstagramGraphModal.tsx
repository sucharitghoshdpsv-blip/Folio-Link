import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Edit3,
  ExternalLink,
  KeyRound,
  Link2,
  RefreshCw,
  Trash2,
  Unlink,
  X,
} from 'lucide-react';
import type { ThemeTokens } from '../data/themes';
import type { CreatorInsightsConfig, PortfolioState } from '../types/portfolio';
import { SocialPlatformIcon } from './SocialIcons';

export type InstagramModalTab = 'oauth' | 'token' | 'manual';

interface InstagramGraphModalProps {
  open: boolean;
  initialTab?: InstagramModalTab;
  state: PortfolioState;
  theme: ThemeTokens;
  ownerToken: string;
  onClose: () => void;
  onConnectedSuccess: (updatedInsights?: CreatorInsightsConfig) => void;
}

export function InstagramGraphModal({
  open,
  initialTab = 'oauth',
  state,
  theme,
  ownerToken,
  onClose,
  onConnectedSuccess,
}: InstagramGraphModalProps) {
  const [activeTab, setActiveTab] = useState<InstagramModalTab>(initialTab);
  const [copiedDevUrl, setCopiedDevUrl] = useState(false);
  const [copiedSharedUrl, setCopiedSharedUrl] = useState(false);
  const [tokenInput, setTokenInput] = useState('');
  const [userIdInput, setUserIdInput] = useState('');
  const [manualFollowersInput, setManualFollowersInput] = useState('');
  const [manualMediaInput, setManualMediaInput] = useState('');
  const [manualUsernameInput, setManualUsernameInput] = useState('');
  const [submittingToken, setSubmittingToken] = useState(false);
  const [submittingManual, setSubmittingManual] = useState(false);
  const [launchingOAuth, setLaunchingOAuth] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [disconnecting, setDisconnecting] = useState(false);

  const devCallbackUrl = 'https://ais-dev-ozxat5xzpu55hq26hk7hyd-867490999412.asia-northeast1.run.app/auth/instagram/callback';
  const sharedCallbackUrl = 'https://ais-pre-ozxat5xzpu55hq26hk7hyd-867490999412.asia-northeast1.run.app/auth/instagram/callback';

  const palette = state.darkMode ? theme.dark : theme.light;
  const igConfig = state.insightsConfig?.instagramGraphConfig;
  const igMetric = state.insightsConfig?.liveSocialMetrics?.platforms?.find(
    (p) => p.id === 'instagram',
  );
  const igSocial = state.socials.find((s) => s.platform === 'instagram');
  const isManualActive = igConfig?.tokenType === 'manual_count' || Boolean(igConfig?.manualFollowersCount !== undefined);
  const isConnected = Boolean(igConfig?.connected || igMetric?.status === 'live');

  useEffect(() => {
    if (!open) return;
    setActiveTab(initialTab);
    setErrorMsg('');
    setSuccessMsg('');
    const currentFollowers =
      igConfig?.manualFollowersCount ??
      igMetric?.followers ??
      igConfig?.followersCount;
    setManualFollowersInput(
      currentFollowers !== null && currentFollowers !== undefined
        ? String(currentFollowers)
        : '',
    );
    const currentMedia = igConfig?.manualMediaCount ?? igConfig?.mediaCount;
    setManualMediaInput(
      currentMedia !== null && currentMedia !== undefined
        ? String(currentMedia)
        : '',
    );
    const currentHandle =
      igConfig?.username || igSocial?.handle || '@its_cocothebirb';
    setManualUsernameInput(currentHandle.replace(/^@+/, ''));
  }, [
    open,
    initialTab,
    igConfig?.manualFollowersCount,
    igConfig?.manualMediaCount,
    igConfig?.mediaCount,
    igConfig?.followersCount,
    igConfig?.username,
    igMetric?.followers,
    igSocial?.handle,
  ]);

  // Listen for popup postMessage
  useEffect(() => {
    if (!open) return;

    function handleMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) {
        return;
      }
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS' && event.data?.provider === 'instagram') {
        setSuccessMsg(
          event.data.username
            ? `Successfully connected @${event.data.username} via Instagram Graph API!`
            : 'Instagram Graph API connected successfully!',
        );
        setErrorMsg('');
        onConnectedSuccess();
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        setErrorMsg(event.data.error || 'Instagram authentication failed.');
      }
    }

    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }

    window.addEventListener('message', handleMessage);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('message', handleMessage);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose, onConnectedSuccess]);

  if (!open) return null;

  async function handleCopy(url: string, isShared: boolean) {
    try {
      await navigator.clipboard.writeText(url);
      if (isShared) {
        setCopiedSharedUrl(true);
        setTimeout(() => setCopiedSharedUrl(false), 1600);
      } else {
        setCopiedDevUrl(true);
        setTimeout(() => setCopiedDevUrl(false), 1600);
      }
    } catch {
      // Fallback
    }
  }

  async function handleLaunchOAuthPopup() {
    setLaunchingOAuth(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const res = await fetch('/api/auth/instagram/url', {
        headers: ownerToken ? { Authorization: `Bearer ${ownerToken}` } : undefined,
      });
      if (!res.ok) {
        throw new Error('Failed to retrieve authorization endpoint');
      }
      const data = (await res.json()) as {
        url?: string;
        configured?: boolean;
        error?: string;
      };

      if (!data.configured || !data.url) {
        setErrorMsg(
          data.error ||
            'INSTAGRAM_APP_ID is not configured in environment variables. You can also connect instantly by entering a Graph API Access Token below.',
        );
        setActiveTab('token');
        return;
      }

      // Open OAuth provider URL directly in popup (never container route)
      const popup = window.open(
        data.url,
        'instagram_oauth_popup',
        'width=600,height=720,status=no,toolbar=no,menubar=no',
      );

      if (!popup) {
        setErrorMsg('Popup was blocked by your browser. Please allow popups to connect with Instagram.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error starting Instagram OAuth');
    } finally {
      setLaunchingOAuth(false);
    }
  }

  async function handleSubmitToken(e: React.FormEvent) {
    e.preventDefault();
    if (!tokenInput.trim() || submittingToken) return;

    setSubmittingToken(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const res = await fetch('/api/instagram/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({
          accessToken: tokenInput.trim(),
          userId: userIdInput.trim() || undefined,
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        profile?: { username?: string; followersCount?: number; mediaCount?: number };
        insightsConfig?: CreatorInsightsConfig;
      };

      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || 'Failed to verify Instagram Graph API token.');
        return;
      }

      setSuccessMsg(
        `Connected @${data.profile?.username || 'Instagram account'}! Followers: ${
          data.profile?.followersCount !== null && data.profile?.followersCount !== undefined
            ? data.profile.followersCount.toLocaleString()
            : 'Live'
        }`,
      );
      setTokenInput('');
      onConnectedSuccess(data.insightsConfig);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Network error verifying token.');
    } finally {
      setSubmittingToken(false);
    }
  }

  async function handleSaveManualFollowers(e: React.FormEvent) {
    e.preventDefault();
    if (submittingManual) return;

    const cleanedFollowers = manualFollowersInput.replace(/,/g, '').trim();
    const followersNum = Number(cleanedFollowers);
    if (
      !cleanedFollowers ||
      !Number.isFinite(followersNum) ||
      followersNum < 0
    ) {
      setErrorMsg('Enter a valid non-negative number of Instagram followers.');
      return;
    }

    setSubmittingManual(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const cleanedMedia = manualMediaInput.replace(/,/g, '').trim();
      const res = await fetch('/api/instagram/manual', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({
          followersCount: Math.round(followersNum),
          mediaCount: cleanedMedia ? Math.round(Number(cleanedMedia)) : undefined,
          username: manualUsernameInput.trim() || undefined,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        manualOverride?: { followersCount: number; mediaCount?: number; username?: string };
        insightsConfig?: CreatorInsightsConfig;
      };

      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || 'Failed to save manual Instagram followers count.');
        return;
      }

      setSuccessMsg(
        `Saved ${Math.round(followersNum).toLocaleString()} Instagram followers. Bio Hub & Insights updated!`,
      );
      onConnectedSuccess(data.insightsConfig);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Network error saving Instagram followers.',
      );
    } finally {
      setSubmittingManual(false);
    }
  }

  async function handleClearManualFollowers() {
    if (submittingManual) return;
    setSubmittingManual(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await fetch('/api/instagram/manual', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({ clear: true }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        insightsConfig?: CreatorInsightsConfig;
      };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || 'Failed to clear manual Instagram followers.');
        return;
      }
      setManualFollowersInput('');
      setManualMediaInput('');
      setSuccessMsg('Cleared manual Instagram followers override.');
      onConnectedSuccess(data.insightsConfig);
    } catch {
      setErrorMsg('Network error clearing manual followers.');
    } finally {
      setSubmittingManual(false);
    }
  }

  async function handleDisconnect() {
    setDisconnecting(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/instagram/disconnect', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${ownerToken}`,
        },
      });
      const data = (await res.json()) as {
        ok?: boolean;
        insightsConfig?: CreatorInsightsConfig;
      };
      if (res.ok) {
        setSuccessMsg('Instagram connection disconnected.');
        onConnectedSuccess(data.insightsConfig);
      }
    } catch {
      setErrorMsg('Error disconnecting Instagram.');
    } finally {
      setDisconnecting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Instagram Graph API Connection"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full max-w-xl max-h-[90vh] overflow-y-auto border p-6 shadow-2xl ${palette.surface} ${palette.border} ${theme.radiusClass} ${theme.bodyFontClass}`}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className={`flex h-10 w-10 shrink-0 items-center justify-center border rounded-full ${palette.surfaceSubtle} ${palette.border}`}>
              <SocialPlatformIcon platform="instagram" className={`h-5 w-5 ${palette.accentText}`} />
            </div>
            <div>
              <h2 className={`text-lg sm:text-xl font-semibold tracking-tight ${theme.displayFontClass} ${palette.textPrimary}`}>
                Instagram Graph API Connection
              </h2>
              <p className={`text-xs ${palette.textSecondary}`}>
                Connect real live follower counts, media metrics, and bio data
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className={`flex h-8 w-8 shrink-0 items-center justify-center border text-xs ${palette.surfaceSubtle} ${palette.border} ${palette.textSecondary} hover:opacity-85 ${theme.radiusClass}`}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Status banner */}
        <div
          className={`mt-5 flex items-center justify-between gap-3 border p-3.5 text-xs ${palette.surfaceSubtle} ${palette.border} ${theme.radiusClass}`}
        >
          <div className="flex items-center gap-2">
            <span
              className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                isConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
              }`}
              aria-hidden="true"
            />
            <div>
              <p className={`font-semibold ${palette.textPrimary}`}>
                {isConnected
                  ? isManualActive
                    ? 'Instagram Followers: Manual Count Active'
                    : 'Instagram Graph API: Active & Connected'
                  : 'Instagram Metrics: Not Connected'}
              </p>
              <p className={palette.textSecondary}>
                {isConnected
                  ? igMetric?.followers !== null && igMetric?.followers !== undefined
                    ? `@${igConfig?.username || 'its_cocothebirb'} · ${igMetric.followers.toLocaleString()} followers`
                    : `@${igConfig?.username || 'its_cocothebirb'} connected`
                  : 'Connect via Graph API or set a manual follower count to replace "Login required".'}
              </p>
            </div>
          </div>

          {isConnected && (
            <button
              type="button"
              onClick={handleDisconnect}
              disabled={disconnecting}
              className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 ${palette.border} ${theme.radiusClass}`}
            >
              <Unlink className="h-3 w-3" />
              <span>{disconnecting ? 'Disconnecting...' : 'Disconnect'}</span>
            </button>
          )}
        </div>

        {errorMsg && (
          <p role="alert" className="mt-3 rounded border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-600 dark:text-rose-400">
            {errorMsg}
          </p>
        )}

        {successMsg && (
          <p role="status" className="mt-3 rounded border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs text-emerald-600 dark:text-emerald-400">
            {successMsg}
          </p>
        )}

        {/* Tab Selection */}
        <div className={`mt-5 flex flex-wrap border-b ${palette.border}`}>
          <button
            type="button"
            onClick={() => setActiveTab('oauth')}
            className={`border-b-2 px-3.5 py-2 text-xs font-medium transition-colors ${
              activeTab === 'oauth'
                ? `border-current ${palette.textPrimary} font-semibold`
                : `border-transparent ${palette.textSecondary} hover:opacity-80`
            }`}
          >
            Meta OAuth (Popup)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('token')}
            className={`border-b-2 px-3.5 py-2 text-xs font-medium transition-colors ${
              activeTab === 'token'
                ? `border-current ${palette.textPrimary} font-semibold`
                : `border-transparent ${palette.textSecondary} hover:opacity-80`
            }`}
          >
            Direct Access Token
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('manual')}
            className={`border-b-2 px-3.5 py-2 text-xs font-medium transition-colors ${
              activeTab === 'manual'
                ? `border-current ${palette.textPrimary} font-semibold`
                : `border-transparent ${palette.textSecondary} hover:opacity-80`
            }`}
          >
            Manual Followers
          </button>
        </div>

        {activeTab === 'oauth' && (
          <div className="mt-4 space-y-4 text-xs">
            <p className={palette.textSecondary}>
              Connect through Meta / Instagram login popup. The popup opens directly on Instagram's secure authorization server.
            </p>

            <button
              type="button"
              onClick={handleLaunchOAuthPopup}
              disabled={launchingOAuth}
              className={`inline-flex min-h-[42px] w-full items-center justify-center gap-2 px-4 py-2 text-xs font-medium transition-transform active:scale-[0.99] ${palette.accentBg} ${palette.accentSolidText} ${theme.radiusClass}`}
            >
              {launchingOAuth ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  <span>Preparing OAuth Popup...</span>
                </>
              ) : (
                <>
                  <Link2 className="h-4 w-4" />
                  <span>Connect with Instagram via Popup</span>
                </>
              )}
            </button>

            {/* OAuth Provider Configuration Details */}
            <div className={`rounded border p-3.5 ${palette.surfaceSubtle} ${palette.border}`}>
              <h3 className={`font-semibold ${palette.textPrimary}`}>
                Meta for Developers App Settings
              </h3>
              <p className={`mt-1 text-[11px] leading-relaxed ${palette.textSecondary}`}>
                If you created a Meta App, add these exact Redirect URIs in your Meta App Dashboard under <strong>Instagram / Facebook Login &gt; Settings &gt; Valid OAuth Redirect URIs</strong>:
              </p>

              <div className="mt-3 space-y-2.5 font-mono text-[11px]">
                <div className="flex items-center justify-between gap-2 border bg-black/10 dark:bg-black/30 p-2 rounded">
                  <span className="truncate">{devCallbackUrl}</span>
                  <button
                    type="button"
                    onClick={() => handleCopy(devCallbackUrl, false)}
                    className="shrink-0 flex items-center gap-1 text-[10px] text-emerald-600 dark:text-emerald-400 font-sans"
                  >
                    {copiedDevUrl ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedDevUrl ? 'Copied' : 'Copy Dev'}</span>
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 border bg-black/10 dark:bg-black/30 p-2 rounded">
                  <span className="truncate">{sharedCallbackUrl}</span>
                  <button
                    type="button"
                    onClick={() => handleCopy(sharedCallbackUrl, true)}
                    className="shrink-0 flex items-center gap-1 text-[10px] text-emerald-600 dark:text-emerald-400 font-sans"
                  >
                    {copiedSharedUrl ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedSharedUrl ? 'Copied' : 'Copy Shared'}</span>
                  </button>
                </div>
              </div>

              <p className={`mt-2.5 text-[11px] ${palette.textSecondary}`}>
                Set <code>INSTAGRAM_APP_ID</code> and <code>INSTAGRAM_APP_SECRET</code> in your project environment variables.
              </p>
            </div>
          </div>
        )}

        {activeTab === 'token' && (
          <form onSubmit={handleSubmitToken} className="mt-4 space-y-3.5 text-xs">
            <p className={palette.textSecondary}>
              Have an Instagram User Access Token or Meta Graph API Explorer token? Paste it here to connect your live stats immediately without setting up an OAuth App.
            </p>

            <div>
              <label htmlFor="ig-access-token" className={`block mb-1 font-medium ${palette.textPrimary}`}>
                Instagram / Meta Graph API Access Token
              </label>
              <input
                id="ig-access-token"
                type="password"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="EAA..."
                required
                className={`w-full border px-3 py-2 text-xs font-mono focus:outline-none focus:ring-2 ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
              />
              <p className={`mt-1 text-[11px] ${palette.textSecondary}`}>
                Obtained from <a href="https://developers.facebook.com/tools/explorer/" target="_blank" rel="noopener noreferrer" className="underline inline-flex items-center gap-0.5">Meta Graph API Explorer <ExternalLink className="h-2.5 w-2.5" /></a> or Meta App dashboard.
              </p>
            </div>

            <div>
              <label htmlFor="ig-user-id" className={`block mb-1 font-medium ${palette.textPrimary}`}>
                Instagram Account / User ID (Optional)
              </label>
              <input
                id="ig-user-id"
                type="text"
                value={userIdInput}
                onChange={(e) => setUserIdInput(e.target.value)}
                placeholder="me (default)"
                className={`w-full border px-3 py-2 text-xs font-mono focus:outline-none focus:ring-2 ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
              />
            </div>

            <button
              type="submit"
              disabled={submittingToken || !tokenInput.trim()}
              className={`inline-flex min-h-[40px] w-full items-center justify-center gap-2 px-4 py-2 text-xs font-medium disabled:opacity-50 ${palette.accentBg} ${palette.accentSolidText} ${theme.radiusClass}`}
            >
              {submittingToken ? (
                <>
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  <span>Verifying Token with Graph API...</span>
                </>
              ) : (
                <>
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>Verify &amp; Connect Graph API Token</span>
                </>
              )}
            </button>
          </form>
        )}

        {activeTab === 'manual' && (
          <form onSubmit={handleSaveManualFollowers} className="mt-4 space-y-3.5 text-xs">
            <p className={palette.textSecondary}>
              Enter your current Instagram follower count manually. This displays live on your Bio Hub card and Insights dashboard instead of &ldquo;Login required&rdquo; whenever Graph API is not linked.
            </p>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="ig-manual-followers" className={`block mb-1 font-medium ${palette.textPrimary}`}>
                  Instagram Followers Count
                </label>
                <input
                  id="ig-manual-followers"
                  type="number"
                  min={0}
                  step={1}
                  value={manualFollowersInput}
                  onChange={(e) => setManualFollowersInput(e.target.value)}
                  placeholder="e.g. 1250"
                  required
                  className={`w-full border px-3 py-2 text-xs font-mono tabular-nums focus:outline-none focus:ring-2 ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                />
              </div>

              <div>
                <label htmlFor="ig-manual-media" className={`block mb-1 font-medium ${palette.textPrimary}`}>
                  Posts Count (Optional)
                </label>
                <input
                  id="ig-manual-media"
                  type="number"
                  min={0}
                  step={1}
                  value={manualMediaInput}
                  onChange={(e) => setManualMediaInput(e.target.value)}
                  placeholder="e.g. 88"
                  className={`w-full border px-3 py-2 text-xs font-mono tabular-nums focus:outline-none focus:ring-2 ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                />
              </div>
            </div>

            <div>
              <label htmlFor="ig-manual-username" className={`block mb-1 font-medium ${palette.textPrimary}`}>
                Instagram Handle (Optional)
              </label>
              <input
                id="ig-manual-username"
                type="text"
                value={manualUsernameInput}
                onChange={(e) => setManualUsernameInput(e.target.value)}
                placeholder="its_cocothebirb"
                className={`w-full border px-3 py-2 text-xs font-mono focus:outline-none focus:ring-2 ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={submittingManual || !manualFollowersInput.trim()}
                className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 px-4 py-2 text-xs font-medium disabled:opacity-50 ${palette.accentBg} ${palette.accentSolidText} ${theme.radiusClass}`}
              >
                {submittingManual ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    <span>Saving Count...</span>
                  </>
                ) : (
                  <>
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>Save Followers Count</span>
                  </>
                )}
              </button>

              {isManualActive && (
                <button
                  type="button"
                  onClick={handleClearManualFollowers}
                  disabled={submittingManual}
                  className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 border px-3.5 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 ${palette.border} ${theme.radiusClass}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear</span>
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
