# Security Summary

**Reviewed Files**: 32
**Issues Resolved**: 13

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Unsanitized Callback HTML | `server.ts` | 1753 | Query error descriptions and external Instagram usernames were inserted directly into raw HTML pages. | High | Fixed | Escaped all HTML-interpolated text with `escapeHtml`, escaped inline script payloads via `safeJsonForScript`, and replaced wildcard `postMessage` targets with `window.location.origin`. |
| Hardcoded Default Sign-In | `server.ts` | 1425 | Posting `2026` to `/api/owner/login` before initial setup silently claimed the owner password and issued an admin token. | High | Fixed | Removed the hardcoded fallback auto-claim and returned HTTP `409` directing users to the first-run **Claim Owner Studio** setup flow (`/api/owner/claim`). |
| Unverified OAuth Popup State & Origin | `server.ts` / `src/components/InstagramGraphModal.tsx` | 1767 / 106 | The OAuth start route was public with a static `state` value, the callback never verified `state`, and the modal accepted messages from any `.run.app` or `*localhost*` origin. | High | Fixed | Protected `/api/auth/instagram/url` behind owner sign-in, issued single-use HMAC-signed `state` tokens verified in the callback, and restricted the popup listener to exact `window.location.origin`. |
| Redirect & IPv6-Mapped Address Bypass | `server.ts` / `src/utils/linkExtractor.ts` | 443 / 28 | Outbound fetch helpers followed HTTP redirects before validating the target IP, and IPv6-mapped IPv4 / CGNAT addresses were not decoded in private-IP checks. | High | Fixed | Switched external fetches to manual redirect handling (`safeFetchTextWithRedirects`), validating DNS and IP ranges before every hop, and decoded IPv6-mapped IPv4, CGNAT, credentialed, and local hostnames. |
| Untrusted Host Header in Redirect & Email Links | `server.ts` | 1072 | When `APP_URL` was unset, `resolveHubBaseUrl` and OAuth redirect builders accepted raw `req.get('host')` headers without validating characters. | Medium | Fixed | Updated `resolveHubBaseUrl` to enforce strict hostname/port matching across digest email links and OAuth `redirectUri` generation. |
| Unbounded Public Fetch & Analytics Loops | `server.ts` | 1651 / 2816 | `POST /api/youtube/refresh` and `POST /api/analytics/event` lacked sliding-window rate limits, allowing repeated external fetches or synchronous disk writes. | Medium | Fixed | Added sliding-window rate limits on both endpoints plus a 60-second anonymous cooldown on `/api/youtube/refresh`. |
| Unsanitized Email Sender & Contact Mailto | `server.ts` / `src/components/PortfolioView.tsx` | 1270 / 638 | Resend email `from` headers didn't strip `<>` / control characters from `senderName`, and `mailto:` contact links did not pass through `sanitizeHrefUrl`. | Medium | Fixed | Sanitized `safeSenderName` for both Gmail and Resend headers, stripped control characters on save, and wrapped `mailto:` links in `sanitizeHrefUrl`. |
| Permissive Gallery Base64 Rule Pattern | `firestore.rules` / `firebase-blueprint.json` | 128 / 102 | The Firestore `gallery_photos.imageUrl` pattern used `.+` after `data:image/...;base64,`, allowing non-base64 characters in the rule regex. | Medium | Fixed | Tightened the pattern to require strict `[A-Za-z0-9+/=]+` base64 data and disallow whitespace in asset URLs. |
| Unvalidated Portfolio Enum Fields | `server.ts` | 2166 | `PUT /api/owner/portfolio` copied link `category`, `sourceTag`, and social `platform` without checking against allowed values, and Instagram manual `username` had no character/length cap. | Low | Fixed | Added explicit allowlist checks for link/social enums and capped/cleaned manual Instagram usernames. |
| Unsafe Link & Asset Schemes | `src/components/LinkActionModal.tsx` / `server.ts` | 53 / 2154 | Dynamic destination links and thumbnails could render or persist non-HTTP(S) schemes such as `javascript:` or `data:`. | Medium | Fixed | Added `sanitizeHrefUrl` and `sanitizeSafeAssetUrl` checks across `PUT /api/owner/portfolio` and UI components (`LinkActionModal`, `PortfolioView`, `AnalyticsView`, `AdminSubPanels`, `CustomizeView`). |
| Unauthenticated Integration Details | `server.ts` | 2038 | `GET /api/instagram/status` returned callback URIs, app configuration flags, and manual override details to unauthenticated callers. | Medium | Fixed | Restricted `GET /api/instagram/status` for unauthenticated visitors to `{ connected, isAuthenticatedOwner: false }`, returning configuration details only to signed-in owners. |
| Unbounded Public Submissions | `server.ts` | 2847 | Public analytics events accepted unknown IDs and `/api/subscribe` lacked rate limits, length limits, and subscriber caps. | Low | Fixed | Verified `linkId`/`socialId` against stored items, added sliding-window rate limits on auth and subscribe endpoints, capped email length at 254 characters, and capped stored subscribers. |
| Missing Cross-Origin Opener Policy Header | `server.ts` | 1046 | Express omitted an explicit `Cross-Origin-Opener-Policy` header alongside `nosniff` and `Referrer-Policy`. | Low | Fixed | Added `Cross-Origin-Opener-Policy: same-origin-allow-popups` to isolate top-level browsing context while preserving Firebase/Instagram OAuth popups. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `server.ts` / `.env.example` | `GEMINI_API_KEY`, `INSTAGRAM_APP_SECRET`, `INSTAGRAM_ACCESS_TOKEN`, `GMAIL_APP_PASSWORD`, `RESEND_API_KEY`, and `OWNER_PASSCODE` are read strictly on the server from `process.env` and never bundled into client code. |
| Owner Session & Password Storage | `server.ts` / `src/App.tsx` | Owner passwords are salted with 16 random bytes and hashed with `scryptSync` using timing-safe comparison; signed Bearer session tokens live strictly in React memory (`ownerToken`), never in `localStorage`. Firebase Google ID tokens are cryptographically verified via RS256 Google certs. |
| Firestore Rules & PII Isolation | `firestore.rules` / `firebase-blueprint.json` | Default-deny catch-all, strict field allowlists (`hasAll`/`hasOnly`), verified owner identity checks (`isOwnerAdmin()`), and PII isolation on `subscribers`, `collab_inquiries`, `owner_private`, and `owner_digest`. |
| Route Access Control | `server.ts` | All private endpoints (`/api/owner/*`, `/api/analytics`, `/api/instagram/*`, `/api/auth/instagram/url`, `/api/assistant/ask`, `/api/extract-link`) enforce the `requireOwner` Bearer token check. |
| Filesystem Confinement | `server.ts` | Server data writes and gallery uploads resolve paths inside `DATA_DIR` / `GALLERY_UPLOADS_DIR` and verify trailing `path.sep` boundaries plus strict UUID filename regexes. |
| Dependencies | `package.json` / `bun.lock` | Verified with `bun audit` across all 446 installed packages with zero reported vulnerabilities. |

## PoC Verification

### 1. Unsanitized HTML in OAuth Callback Response

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsanitized HTML Rendering & Wildcard `postMessage` |
| Impact | High |
| Affected File | `server.ts:1083` |
| Test Scenario | `GET /auth/instagram/callback?error=access_denied&error_description=<img src=x onerror=alert(1)>` |

#### How It Was Fixed
All dynamic text interpolated into the callback HTML response (`errNote`, `stateErr`, `profile.username`, and `msg`) is passed through `escapeHtml(...)` in `src/utils/linkExtractor.ts:127`, JSON embedded inside `<script>` tags escapes `<`, `>`, and `&` via `safeJsonForScript(...)`, and `window.opener.postMessage` targets `window.location.origin` instead of `'*'`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request hits `instagramCallbackHandler` at `server.ts:1066` with `error_description=<img src=x onerror=alert(1)>`. | Query string enters handler |
| 2 | Error branch (`server.ts:1075`) passes `errNote` into `escapeHtml(errNote)` at `server.ts:1083` and `safeJsonForScript(errNote)` at `server.ts:1089`. | `<` and `>` become `&lt;` / `&gt;` in HTML and `\u003c` / `\u003e` in JS; `postMessage` targets `window.location.origin` |
| 3 | Browser renders literal text instead of executing any element or script tag. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Untrusted query parameters and external profile strings are escaped in both HTML and inline script contexts and cannot execute scripts in the popup or opener window.

---

### 2. Hardcoded Default Owner Login Bypass

#### Summary
| Field | Value |
|---|---|
| Issue Type | Hardcoded Default Credential Fallback |
| Impact | High |
| Affected File | `server.ts:926` |
| Test Scenario | `POST /api/owner/login` with `{"passcode": "2026"}` on an unclaimed instance where `OWNER_PASSCODE` is unset |

#### How It Was Fixed
Removed the silent `'2026'` auto-claim branch from `/api/owner/login` so unclaimed studios only accept initial password creation via the explicit **Claim Owner Studio** setup route (`POST /api/owner/claim` at `server.ts:874`) and reject unconfigured login attempts with HTTP `409`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `POST /api/owner/login` receives `{"passcode": "2026"}` at `server.ts:901`. | Passes rate-limit check at `server.ts:903` |
| 2 | `OWNER_PASSCODE` is unset and `db.ownerAuth.passcodeHash` is `null` at `server.ts:926`. | Auto-claim branch no longer exists |
| 3 | Server responds with HTTP `409` prompting first-run setup via `/api/owner/claim`. | **Handled Safely** |

#### Conclusion
**Fix Verified** - No hardcoded passcode can claim or authenticate an owner session via `/api/owner/login`, while first-run setup remains usable through **Claim Owner Studio**.

---

### 3. OAuth State Forgery & Permissive Popup Listener

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing OAuth State Verification & Weak Origin Check |
| Impact | High |
| Affected File | `server.ts:1097`, `src/components/InstagramGraphModal.tsx:106` |
| Test Scenario | `GET /auth/instagram/callback?code=fake_code&state=folio-ig-auth` and a cross-origin `postMessage` from `https://localhost.attacker.example` |

#### How It Was Fixed
`GET /api/auth/instagram/url` (`server.ts:1034`) now requires `requireOwner` and generates a single-use HMAC-signed `state` token (`src/utils/oauthState.ts:3`). The callback verifies signature, expiration, and single-use nonce consumption via `verifySignedOAuthState` (`server.ts:1097`) before exchanging tokens, and `InstagramGraphModal.tsx:106` verifies `event.origin === window.location.origin`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Forged callback request with static `state=folio-ig-auth` enters `instagramCallbackHandler` (`server.ts:1066`). | State fails signature check at `server.ts:1097` |
| 2 | Server returns HTTP `403` without calling Instagram token exchange or modifying `db.instagramAuth`. | Request blocked before token exchange |
| 3 | Any spoofed message sent from `https://localhost.attacker.example` is dropped at `src/components/InstagramGraphModal.tsx:106` (`event.origin !== window.location.origin`). | **Handled Safely** |

#### Conclusion
**Fix Verified** - Forged or replayed OAuth states are rejected with `403` before mutating server credentials, and cross-origin popup messages are ignored.

---

### 4. Redirect & IPv6-Mapped Internal Network Bypass

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unvalidated Outbound Redirects & Private IP Encoding Bypass |
| Impact | High |
| Affected File | `server.ts:317`, `src/utils/linkExtractor.ts:28` |
| Test Scenario | `POST /api/extract-link` with `{"url": "http://[::ffff:127.0.0.1]/admin"}` or an external URL returning `302 Location: http://169.254.169.254/latest/meta-data/` |

#### How It Was Fixed
`isPrivateOrLoopbackIp` (`src/utils/linkExtractor.ts:28`) now decodes both dotted (`::ffff:127.0.0.1`) and normalized hex (`::ffff:7f00:1`) IPv6-mapped IPv4 addresses as well as CGNAT (`100.64.0.0/10`) and multicast/reserved ranges. `validateExternalDropUrl` (`src/utils/linkExtractor.ts:74`) blocks credentialed URLs and single-label/local suffixes, and `safeFetchTextWithRedirects` (`server.ts:317`) uses `redirect: 'manual'` to validate DNS and IP ranges before every hop.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `http://[::ffff:127.0.0.1]/admin` reaches `validateExternalDropUrl` (`src/utils/linkExtractor.ts:74`). | `isPrivateOrLoopbackIp` decodes `::ffff:7f00:1` to `127.0.0.1` and returns `true` (blocked with HTTP `400`) |
| 2 | If a public URL responds with `302 Location: http://169.254.169.254/latest/meta-data/`, `safeFetchTextWithRedirects` (`server.ts:327`) intercepts the `302` (`redirect: 'manual'`). | Next hop resolves `169.254.169.254` in `assertSafeOutboundUrl` (`server.ts:299`) and throws before sending any request |
| 3 | Neither direct encoded internal IPs nor redirect targets can be fetched by the server. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Both encoded private IPv4/IPv6 addresses and multi-hop redirects to internal network addresses are blocked prior to network dispatch.

---

### 5. Unsafe Link & Thumbnail URL Schemes

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsafe Dynamic URL Schemes |
| Impact | Medium |
| Affected File | `server.ts:1477`, `src/components/LinkActionModal.tsx:53` |
| Test Scenario | Saving or rendering a link with `url: "javascript:alert(1)"` or `thumbnail: "data:text/html,<script>alert(1)</script>"` |

#### How It Was Fixed
Added `sanitizeHrefUrl` (allowing only `http:`, `https:`, `mailto:`) and `sanitizeSafeAssetUrl` (allowing only `http:`, `https:`, or relative `/assets/` and `/src/assets/` paths) across `PUT /api/owner/portfolio` (`server.ts:1416`), `CustomizeView.tsx:319`, `LinkActionModal.tsx:53`, `PortfolioView.tsx:236`, `AnalyticsView.tsx:957`, and `AdminSubPanels.tsx:109`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Payload containing `javascript:alert(1)` is sent to `PUT /api/owner/portfolio` (`server.ts:1416`) or passed to `LinkActionModal`. | `sanitizeHrefUrl` (`src/utils/linkExtractor.ts:104`) returns `null` |
| 2 | Server refuses to persist the unsafe URL, and `LinkActionModal.tsx:199` omits the `<a href>` anchor (`Unsafe URL blocked`). | Script scheme never enters `href` or `src` |
| 3 | Clicking or rendering the item cannot trigger script execution. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Non-HTTP(S) executable link and asset schemes are rejected before persistence and blocked at render time.

---

### 6. Unauthenticated Integration Metadata Exposure

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unauthenticated Configuration Exposure |
| Impact | Medium |
| Affected File | `server.ts:1358` |
| Test Scenario | Unauthenticated `GET /api/instagram/status` without an `Authorization` header |

#### How It Was Fixed
Updated `GET /api/instagram/status` (`server.ts:1367`) to return only `{ connected, isAuthenticatedOwner: false }` when the caller lacks a valid owner session token.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unauthenticated `GET /api/instagram/status` enters handler at `server.ts:1358`. | `verifyOwnerToken(token)` returns `false` |
| 2 | Guard at `server.ts:1367` returns `{ connected, isAuthenticatedOwner: false }` and exits early. | Redirect URIs, app configuration flags, and manual overrides omitted |
| 3 | Only signed-in owners receive detailed integration settings. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Integration configuration details and callback metadata are no longer exposed to unauthenticated visitors.

---

### 7. Unbounded Analytics & Subscription Inputs

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unvalidated Public Input & Missing Rate Limits |
| Impact | Low |
| Affected File | `server.ts:1644` |
| Test Scenario | `POST /api/analytics/event` with unknown `linkId` or repeated `POST /api/subscribe` requests with oversized/newline email values |

#### How It Was Fixed
Restricted `POST /api/analytics/event` (`server.ts:1656`) to existing `linkId` and `socialId` records, added sliding-window rate limits on auth and subscribe endpoints (`server.ts:860`), stripped control/newline characters from emails, enforced a 254-character email limit, and capped stored subscribers at 5,000 (`server.ts:1693`).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `POST /api/analytics/event` receives `{"type": "link_click", "linkId": "unknown-id"}`. | `.some((l) => l.id === req.body.linkId)` evaluates `false` at `server.ts:1659` |
| 2 | Handler rejects unknown target with HTTP `400`; oversized or burst subscribe requests hit validation/rate limits at `server.ts:1682`. | Database state remains untouched |
| 3 | Public endpoints ignore invalid IDs and enforce rate and size bounds. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Public event and subscription endpoints validate target records, sanitize emails, and limit abuse volume.

---

### 8. Untrusted `Host` Header in Redirect & Digest Links

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unvalidated Host Header Interpolation |
| Impact | Medium |
| Affected File | `server.ts:1075` |
| Test Scenario | `GET /api/auth/instagram/url` or `GET /api/owner/digest` with `APP_URL` unset and spoofed header `Host: evil.example\r\n@attacker.com` |

#### How It Was Fixed
`resolveHubBaseUrl(req)` (`server.ts:1075`) validates both `APP_URL` and any fallback `req.get('host')` header against `/^[a-zA-Z0-9.-]+(:\d{1,5})?$/` before building links or OAuth `redirectUri` values across `server.ts:1736`, `server.ts:1818`, `server.ts:2073`, and `server.ts:2793`, falling back to `http://localhost:${PORT}` if malformed.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Signed-in owner request with malformed `Host` reaches `resolveHubBaseUrl(req)` at `server.ts:1080`. | `rawHost` extracted and trimmed |
| 2 | Host validation regex `/^[a-zA-Z0-9.-]+(:\d{1,5})?$/` evaluates `false` at `server.ts:1082`. | Spoofed host rejected |
| 3 | Function returns safe fallback `http://localhost:3000` (`server.ts:1088`). | **Handled Safely** |

#### Conclusion
**Fix Verified** - Malformed or injected `Host` headers cannot corrupt OAuth `redirect_uri` values or newsletter unsubscribe links.

---

### 9. Unbounded Public YouTube Refresh & Analytics Loops

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Rate Limits on Public Endpoints |
| Impact | Medium |
| Affected File | `server.ts:1672`, `server.ts:2854` |
| Test Scenario | Repeated `POST /api/youtube/refresh` bursts (>12 requests in 5 minutes) or high-frequency `POST /api/analytics/event` bursts (>120 requests in 5 minutes) from an unauthenticated IP |

#### How It Was Fixed
Added `checkYoutubeRefreshRateLimit` (12 req / 5 min) plus a 60-second anonymous fetch cooldown (`lastAnonYoutubeRefreshAt` at `server.ts:1682`) on `POST /api/youtube/refresh`, and added `checkAnalyticsEventRateLimit` (120 req / 5 min at `server.ts:2856`) on `POST /api/analytics/event`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Burst of unauthenticated `POST /api/youtube/refresh` requests arrives at `server.ts:1672`. | Second request within 60s skips outbound YouTube fetch (`canFetchNow === false` at `server.ts:1682`) |
| 2 | 13th request from the same IP hits `checkYoutubeRefreshRateLimit(clientIp)` (`server.ts:1676`). | Returns HTTP `429` immediately |
| 3 | Over 120 analytics events in 5 minutes hit `checkAnalyticsEventRateLimit(clientIp)` (`server.ts:2856`). | Returns HTTP `429` before touching DB or disk |

#### Conclusion
**Fix Verified** - Public refresh and event routes throttle repeated requests and prevent unnecessary outbound fetches or synchronous disk writes.

---

### 10. Unsanitized Email Sender Name & Contact Mailto Link

#### Summary
| Field | Value |
|---|---|
| Issue Type | Email Header & Attribute Sanitization |
| Impact | Medium |
| Affected File | `server.ts:1275`, `src/components/PortfolioView.tsx:638` |
| Test Scenario | Saving `contactEmail: "coco@example.com\r\nbcc:evil@example.com"` or `senderName: "Coco\" <spoof@evil.com>\r\n"` before sending via Resend/Gmail or rendering the visitor contact link |

#### How It Was Fixed
`sendDigestEmails` (`server.ts:1275`) strips `"`, `<`, `>`, `\r`, `\n`, and `\0` and caps `safeSenderName` to 80 chars for both Gmail (`server.ts:1281`) and Resend (`server.ts:1298`). `PUT /api/owner/portfolio` (`server.ts:2160`) strips control/`<>` chars from `contactEmail`, and `PortfolioView.tsx:638` passes `mailto:${state.profile.contactEmail}` through `sanitizeHrefUrl(...)`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Control chars or angle brackets in `senderName` enter `sendDigestEmails` (`server.ts:1275`). | `replace(/["<>\r\n\0]/g, '')` strips header-splitting tokens |
| 2 | If `contactEmail` contains `\r` or `\n` at render time, `sanitizeHrefUrl('mailto:...')` (`src/utils/linkExtractor.ts:116`) runs in `PortfolioView.tsx:638`. | Control characters trigger `null`, falling back safely to `'#'` |
| 3 | Email headers remain single-line and `mailto:` anchors reject control characters. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Both server-side email sender headers and client-side `mailto:` links block header injection and control characters.

---

### 11. Permissive Gallery Base64 Regex in Firestore Rules

#### Summary
| Field | Value |
|---|---|
| Issue Type | Overly Broad Database Rule Validation |
| Impact | Medium |
| Affected File | `firestore.rules:128`, `firebase-blueprint.json:102` |
| Test Scenario | Writing a `gallery_photos/{photoId}` document with `imageUrl: "data:image/png;base64,abc<script>alert(1)</script>"` |

#### How It Was Fixed
Replaced `.+` in `firestore.rules:128` and `firebase-blueprint.json:102` with strict `[A-Za-z0-9+/=]+` for `data:image/(jpeg|jpg|png|webp);base64,` URLs and `[^\s]+` for path/HTTP(S) URLs, matching `sanitizeSafeAssetUrl` (`src/utils/linkExtractor.ts:140`).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Write payload supplies `data:image/png;base64,abc<script>alert(1)</script>` to `gallery_photos/{id}`. | Evaluated by `validGalleryPhotoCreate` in `firestore.rules:128` |
| 2 | `imageUrl.matches(...)` requires strict `[A-Za-z0-9+/=]+$` after `;base64,`. | `<`, `>`, `(`, `)` and whitespace fail regex |
| 3 | Firestore rejects the write; `sanitizeSafeAssetUrl` also returns `null`. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Both Firestore security rules and client/server asset sanitizers enforce strict base64 character sets on inline gallery images.

---

### 12. Unvalidated Portfolio Enum Fields & Manual Instagram Handle

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unvalidated Categorical & Handle Inputs |
| Impact | Low |
| Affected File | `server.ts:1947`, `server.ts:2172` |
| Test Scenario | Sending `PUT /api/owner/portfolio` with `category: "<bad>"` or `POST /api/instagram/manual` with an oversized `username` |

#### How It Was Fixed
Added explicit `allowedCategories`, `allowedSourceTags`, and `allowedPlatforms` allowlists in `PUT /api/owner/portfolio` (`server.ts:2172`), falling back to safe defaults or dropping invalid values, and sanitized/capped `POST /api/instagram/manual` `username` (`server.ts:1947`) to `[a-zA-Z0-9._-]` and 60 characters.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `PUT /api/owner/portfolio` receives unapproved `category` or `sourceTag` at `server.ts:2208`. | `allowedCategories.has(...)` returns `false` |
| 2 | Invalid `category` falls back to `'work'` and unknown `sourceTag` becomes `undefined`; invalid `social.platform` entry is omitted. | Only known values persist |
| 3 | Oversized manual Instagram `username` is stripped to `[a-zA-Z0-9._-]` up to 60 chars. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Portfolio link categories, source tags, social platforms, and manual Instagram handles conform strictly to expected schemas.

---

### 13. Missing `Cross-Origin-Opener-Policy` Header

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Browser Context Isolation Header |
| Impact | Low |
| Affected File | `server.ts:1046` |
| Test Scenario | Inspecting HTTP response headers on `GET /` and `/api/*` |

#### How It Was Fixed
Added `res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups')` in Express global middleware (`server.ts:1046`), isolating the window from cross-origin openers while keeping Firebase Google Sign-In and Instagram OAuth popups functional inside the iframe environment.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Any HTTP request reaches the Express security header middleware at `server.ts:1043`. | Middleware executes before route handlers |
| 2 | Response sets `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Cross-Origin-Opener-Policy: same-origin-allow-popups`. | Headers applied consistently |
| 3 | Browsers isolate top-level browsing context without breaking OAuth popups. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Every Express response includes `Cross-Origin-Opener-Policy: same-origin-allow-popups` alongside content-type and referrer protections.

