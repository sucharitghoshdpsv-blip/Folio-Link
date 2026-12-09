import {
  DeviceViewport,
  type AnalyticsState,
  type PortfolioLink,
  type PortfolioState,
  type SocialAccount,
} from '../types/portfolio.ts';

export interface AnalyticsSummary {
  totalViews: number;
  totalLinkClicks: number;
  totalSocialClicks: number;
  totalInteractions: number;
  ctrPercent: number;
  qrScans: number;
  topLinks: Array<{
    id: string;
    title: string;
    category: string;
    clicks: number;
    sharePercent: number;
  }>;
  deviceShares: Array<{
    device: DeviceViewport;
    label: string;
    count: number;
    percent: number;
  }>;
}

export function detectDeviceCategory(viewportWidth: number): DeviceViewport {
  if (viewportWidth < 540) {
    return DeviceViewport.Mobile;
  }
  if (viewportWidth < 768) {
    return DeviceViewport.Foldable;
  }
  if (viewportWidth < 1100) {
    return DeviceViewport.Tablet;
  }
  return DeviceViewport.Laptop;
}

export function computeAnalyticsSummary(
  analytics: AnalyticsState,
  links: PortfolioLink[],
  socials: SocialAccount[],
): AnalyticsSummary {
  const totalLinkClicks = links.reduce((sum, item) => sum + item.clicks, 0);
  const totalSocialClicks = socials.reduce((sum, item) => sum + item.clicks, 0);
  const totalInteractions = totalLinkClicks + totalSocialClicks;
  const ctrPercent =
    analytics.totalViews > 0
      ? Number(((totalInteractions / analytics.totalViews) * 100).toFixed(1))
      : 0;

  const sortedLinks = [...links].sort((a, b) => b.clicks - a.clicks);
  const topLinks = sortedLinks.map((item) => ({
    id: item.id,
    title: item.title,
    category: item.category,
    clicks: item.clicks,
    sharePercent:
      totalLinkClicks > 0
        ? Number(((item.clicks / totalLinkClicks) * 100).toFixed(1))
        : 0,
  }));

  const deviceLabels: Record<DeviceViewport, string> = {
    [DeviceViewport.Mobile]: 'Mobile',
    [DeviceViewport.Foldable]: 'Foldable',
    [DeviceViewport.Tablet]: 'Tablet',
    [DeviceViewport.Laptop]: 'Laptop & Desktop',
  };

  const totalDeviceViews = Object.values(analytics.deviceBreakdown).reduce(
    (sum, n) => sum + n,
    0,
  );

  const deviceShares = (
    [
      DeviceViewport.Mobile,
      DeviceViewport.Laptop,
      DeviceViewport.Tablet,
      DeviceViewport.Foldable,
    ] as DeviceViewport[]
  ).map((device) => {
    const count = analytics.deviceBreakdown[device] ?? 0;
    return {
      device,
      label: deviceLabels[device],
      count,
      percent:
        totalDeviceViews > 0
          ? Number(((count / totalDeviceViews) * 100).toFixed(1))
          : 0,
    };
  });

  return {
    totalViews: analytics.totalViews,
    totalLinkClicks,
    totalSocialClicks,
    totalInteractions,
    ctrPercent,
    qrScans: analytics.qrScans,
    topLinks,
    deviceShares,
  };
}

export function recordPageView(
  state: PortfolioState,
  device: DeviceViewport,
  source: 'direct' | 'qr' = 'direct',
): PortfolioState {
  const nextDaily = [...state.analytics.dailyHistory];
  if (nextDaily.length > 0) {
    const lastIdx = nextDaily.length - 1;
    const last = nextDaily[lastIdx];
    nextDaily[lastIdx] = {
      ...last,
      views: last.views + 1,
      qrScans: source === 'qr' ? last.qrScans + 1 : last.qrScans,
    };
  }

  return {
    ...state,
    analytics: {
      ...state.analytics,
      totalViews: state.analytics.totalViews + 1,
      qrScans: source === 'qr' ? state.analytics.qrScans + 1 : state.analytics.qrScans,
      deviceBreakdown: {
        ...state.analytics.deviceBreakdown,
        [device]: (state.analytics.deviceBreakdown[device] ?? 0) + 1,
      },
      referrers: {
        ...state.analytics.referrers,
        'Direct & QR': (state.analytics.referrers['Direct & QR'] ?? 0) + 1,
      },
      dailyHistory: nextDaily,
    },
  };
}

export function recordLinkClick(state: PortfolioState, linkId: string): PortfolioState {
  const nextLinks = state.links.map((link) =>
    link.id === linkId ? { ...link, clicks: link.clicks + 1 } : link,
  );

  const nextDaily = [...state.analytics.dailyHistory];
  if (nextDaily.length > 0) {
    const lastIdx = nextDaily.length - 1;
    nextDaily[lastIdx] = {
      ...nextDaily[lastIdx],
      clicks: nextDaily[lastIdx].clicks + 1,
    };
  }

  return {
    ...state,
    links: nextLinks,
    analytics: {
      ...state.analytics,
      dailyHistory: nextDaily,
    },
  };
}

export function recordSocialClick(state: PortfolioState, socialId: string): PortfolioState {
  const nextSocials = state.socials.map((soc) =>
    soc.id === socialId ? { ...soc, clicks: soc.clicks + 1 } : soc,
  );

  const nextDaily = [...state.analytics.dailyHistory];
  if (nextDaily.length > 0) {
    const lastIdx = nextDaily.length - 1;
    nextDaily[lastIdx] = {
      ...nextDaily[lastIdx],
      clicks: nextDaily[lastIdx].clicks + 1,
    };
  }

  return {
    ...state,
    socials: nextSocials,
    analytics: {
      ...state.analytics,
      dailyHistory: nextDaily,
    },
  };
}

export function resetAnalyticsCounters(state: PortfolioState): PortfolioState {
  return {
    ...state,
    links: state.links.map((link) => ({ ...link, clicks: 0 })),
    socials: state.socials.map((soc) => ({ ...soc, clicks: 0 })),
    analytics: {
      totalViews: 0,
      qrScans: 0,
      deviceBreakdown: {
        [DeviceViewport.Mobile]: 0,
        [DeviceViewport.Foldable]: 0,
        [DeviceViewport.Tablet]: 0,
        [DeviceViewport.Laptop]: 0,
      },
      referrers: {
        'Direct & QR': 0,
      },
      dailyHistory: state.analytics.dailyHistory.map((pt) => ({
        ...pt,
        views: 0,
        clicks: 0,
        qrScans: 0,
      })),
      subscribers: state.analytics.subscribers,
    },
  };
}

export function exportAnalyticsCsv(state: PortfolioState): string {
  const header = ['Date', 'Label', 'Views', 'Clicks', 'QR Scans'].join(',');
  const rows = state.analytics.dailyHistory.map((pt) =>
    [pt.date, `"${pt.label}"`, pt.views, pt.clicks, pt.qrScans].join(','),
  );
  return [header, ...rows].join('\n');
}
