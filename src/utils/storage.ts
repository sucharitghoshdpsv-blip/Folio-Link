import { SEED_PORTFOLIO_STATE } from '../data/seedPortfolio';
import { PortfolioState } from '../types/portfolio';

const STORAGE_KEY = 'foliolink.portfolio.v1';

export function loadPortfolioState(): PortfolioState {
  if (typeof window === 'undefined') {
    return SEED_PORTFOLIO_STATE;
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return SEED_PORTFOLIO_STATE;
    }
    const parsed = JSON.parse(raw) as Partial<PortfolioState>;
    if (!parsed || parsed.version !== SEED_PORTFOLIO_STATE.version) {
      return SEED_PORTFOLIO_STATE;
    }

    return {
      ...SEED_PORTFOLIO_STATE,
      ...parsed,
      profile: {
        ...SEED_PORTFOLIO_STATE.profile,
        ...(parsed.profile ?? {}),
      },
      customDomain: {
        ...SEED_PORTFOLIO_STATE.customDomain,
        ...(parsed.customDomain ?? {}),
        domain: '',
        slug:
          parsed.customDomain?.slug?.trim() ||
          SEED_PORTFOLIO_STATE.customDomain.slug,
      },
      security: {
        ...SEED_PORTFOLIO_STATE.security,
        ...(parsed.security ?? {}),
      },
      seo: {
        ...SEED_PORTFOLIO_STATE.seo,
        ...(parsed.seo ?? {}),
      },
      analytics: {
        ...SEED_PORTFOLIO_STATE.analytics,
        ...(parsed.analytics ?? {}),
      },
    };
  } catch {
    return SEED_PORTFOLIO_STATE;
  }
}

export function savePortfolioState(state: PortfolioState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues cleanly
  }
}

export function clearPortfolioStorage(): PortfolioState {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }
  return SEED_PORTFOLIO_STATE;
}
