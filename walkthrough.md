# Security Summary

**Reviewed Files**: 26
**Issues Resolved**: 7

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Unsanitized Callback HTML | `server.ts` | 1083 | Query error descriptions and external Instagram usernames were inserted directly into raw HTML pages. | High | Fixed | Escaped all HTML-interpolated text with `escapeHtml`, escaped inline script payloads via `safeJsonForScript`, and replaced wildcard `postMessage` targets with `window.location.origin`. |
| Hardcoded Default Sign-In | `server.ts` | 926 | Posting `2026` to `/api/owner/login` before initial setup silently claimed the owner password and issued an admin token. | High | Fixed | Removed the hardcoded fallback auto-claim and returned HTTP `409` directing users to the first-run **Claim Owner Studio** setup flow (`/api/owner/claim`). |
| Unverified OAuth Popup State & Origin | `server.ts` / `src/components/InstagramGraphModal.tsx` | 1034 / 106 | The OAuth start route was public with a static `state` value, the callback never verified `state`, and the modal accepted messages from any `.run.app` or `*localhost*` origin. | High | Fixed | Protected `/api/auth/instagram/url` behind owner sign-in, issued single-use HMAC-signed `state` tokens verified in the callback, and restricted the popup listener to exact `window.location.origin`. |
| Redirect & IPv6-Mapped Address Bypass | `server.ts` / `src/utils/linkExtractor.ts` | 317 / 28 | Outbound fetch helpers followed HTTP redirects before validating the target IP, and IPv6-mapped IPv4 / CGNAT addresses were not decoded in private-IP checks. | High | Fixed | Switched external fetches to manual redirect handling (`safeFetchTextWithRedirects`), validating DNS and IP ranges before every hop, and decoded IPv6-mapped IPv4, CGNAT, credentialed, and local hostnames. |
| Unsafe Link & Asset Schemes | `src/components/LinkActionModal.tsx` / `server.ts` | 53 / 1477 | Dynamic destination links and thumbnails could render or persist non-HTTP(S) schemes such as `javascript:` or `data:`. | Medium | Fixed | Added `sanitizeHrefUrl` and `sanitizeSafeAssetUrl` checks across `PUT /api/owner/portfolio` and UI components (`LinkActionModal`, `PortfolioView`, `AnalyticsView`, `AdminSubPanels`, `CustomizeView`). |
| Unauthenticated Integration Details | `server.ts` | 1358 | `GET /api/instagram/status` returned callback URIs, app configuration flags, and manual override details to unauthenticated callers. | Medium | Fixed | Restricted `GET /api/instagram/status` for unauthenticated visitors to `{ connected, isAuthenticatedOwner: false }`, returning configuration details only to signed-in owners. |
| Unbounded Public Submissions | `server.ts` | 1644 | Public analytics events accepted unknown IDs and `/api/subscribe` lacked rate limits, length limits, and subscriber caps. | Low | Fixed | Verified `linkId`/`socialId` against stored items, added sliding-window rate limits on auth and subscribe endpoints, capped email length at 254 characters, and capped stored subscribers. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `server.ts` / `.env.example` | `GEMINI_API_KEY`, `INSTAGRAM_APP_SECRET`, `INSTAGRAM_ACCESS_TOKEN`, and `OWNER_PASSCODE` are read strictly on the server from `process.env` and never bundled into client code. |
| Owner Session & Password Storage | `server.ts` / `src/App.tsx` | Owner passwords are salted with 16 random bytes and hashed with `scryptSync` using timing-safe comparison; signed Bearer session tokens live strictly in React memory (`ownerToken`), never in `localStorage`. |
| Route Access Control | `server.ts` | All private endpoints (`/api/owner/*`, `/api/analytics`, `/api/instagram/*`, `/api/auth/instagram/url`, `/api/assistant/ask`, `/api/extract-link`) enforce the `requireOwner` Bearer token check. |
| Filesystem Confinement | `server.ts` | Server data writes resolve `STORE_PATH` inside `DATA_DIR` and verify a `DATA_DIR + path.sep` prefix before writing to disk. |
| Dependencies | `package.json` / `bun.lock` | Verified with `bun audit` across all 293 installed packages with zero reported vulnerabilities. |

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
