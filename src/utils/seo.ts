import { PortfolioState } from '../types/portfolio';
import { buildShareUrl } from './domain';

function upsertMetaTag(
  selector: string,
  attrName: 'name' | 'property',
  attrValue: string,
  content: string,
) {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function syncDocumentSeo(state: PortfolioState): void {
  if (typeof document === 'undefined') return;

  const { seo, profile, customDomain, socials } = state;
  const canonicalUrl = buildShareUrl(customDomain, {
    fallbackOrigin: window.location.origin,
  });

  document.title = seo.title || `${profile.name} — ${profile.role}`;

  upsertMetaTag('meta[name="description"]', 'name', 'description', seo.description);
  upsertMetaTag('meta[name="keywords"]', 'name', 'keywords', seo.keywords);
  upsertMetaTag(
    'meta[name="robots"]',
    'name',
    'robots',
    seo.robotsIndex ? 'index, follow' : 'noindex, nofollow',
  );

  upsertMetaTag('meta[property="og:title"]', 'property', 'og:title', seo.title);
  upsertMetaTag(
    'meta[property="og:description"]',
    'property',
    'og:description',
    seo.description,
  );
  upsertMetaTag('meta[property="og:site_name"]', 'property', 'og:site_name', seo.ogSiteName);
  upsertMetaTag('meta[property="og:url"]', 'property', 'og:url', canonicalUrl);

  upsertMetaTag('meta[name="twitter:title"]', 'name', 'twitter:title', seo.title);
  upsertMetaTag(
    'meta[name="twitter:description"]',
    'name',
    'twitter:description',
    seo.description,
  );

  let canonicalLink = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonicalLink) {
    canonicalLink = document.createElement('link');
    canonicalLink.setAttribute('rel', 'canonical');
    document.head.appendChild(canonicalLink);
  }
  canonicalLink.setAttribute('href', canonicalUrl);

  const sameAs = socials
    .filter((s) => s.enabled && !s.url.startsWith('mailto:'))
    .map((s) => s.url);

  const jsonLdPayload = {
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    mainEntity: {
      '@type': 'Person',
      name: profile.name,
      jobTitle: profile.role,
      description: seo.description,
      url: canonicalUrl,
      sameAs,
    },
  };

  let scriptEl = document.getElementById('portfolio-jsonld') as HTMLScriptElement | null;
  if (!scriptEl) {
    scriptEl = document.createElement('script');
    scriptEl.id = 'portfolio-jsonld';
    scriptEl.type = 'application/ld+json';
    document.head.appendChild(scriptEl);
  }
  scriptEl.textContent = JSON.stringify(jsonLdPayload, null, 2);
}
