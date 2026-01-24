# Pitfalls Research

**Domain:** Chrome Extension + SaaS Backend + React Web App
**Researched:** 2026-01-24
**Confidence:** MEDIUM-HIGH

## Critical Pitfalls

### Pitfall 1: Service Worker State Loss Leading to Authentication Failures

**What goes wrong:**
Extension service workers terminate when not in use in Manifest V3, causing all in-memory state (including auth tokens) to be lost. When the service worker re-initializes, the extension loses its authentication state, forcing users to re-authenticate frequently or causing API requests to fail silently.

**Why it happens:**
Developers treat service workers like persistent background pages, storing auth tokens in global variables. The service worker terminates after ~30 seconds of inactivity, and all variables are reset on restart.

**How to avoid:**
- Store auth tokens in `chrome.storage.local`, not global variables
- Never use `window.localStorage` (not available in service workers)
- Register event listeners synchronously during initial script execution
- Use `chrome.alarms` for periodic token refresh checks
- Implement token refresh logic that runs before making API calls

**Warning signs:**
- Users report being "logged out" randomly
- API requests fail after extension has been idle
- "Unauthorized" errors appearing inconsistently
- Auth state works immediately after install but fails later

**Phase to address:**
Phase 1 (Auth Setup) - Implement persistent token storage and refresh mechanism from day one. This is not fixable as a patch later without breaking existing users.

---

### Pitfall 2: Race Conditions in LLM Cache Causing Cost Explosions

**What goes wrong:**
When multiple users request the same manga panel simultaneously before a cache entry exists, each request creates its own cache and makes a separate LLM API call. This defeats the purpose of caching and multiplies costs by the number of concurrent users instead of reducing them.

**Why it happens:**
Cache creation takes 2-4 seconds. Parallel requests fired off immediately can't benefit from caches created by their siblings because those caches don't exist yet. This is a classic race condition where "check if exists → create if not" happens concurrently.

**How to avoid:**
- Implement cache warming: Create cache entries with dedicated calls before allowing user requests
- Use PostgreSQL row-level locking with `SELECT ... FOR UPDATE` when checking/creating cache entries
- Add a "pending" state to cache entries so concurrent requests can wait for in-flight processing
- Implement request coalescing: queue duplicate requests and resolve them with a single API call
- Use a distributed lock (Redis) for cross-instance coordination if running multiple servers

**Warning signs:**
- Multiple cache entries for identical image hashes
- OpenRouter bills showing unexpected parallel requests to same content
- Database shows cache entries created within milliseconds of each other
- Cost per user higher than expected despite caching

**Phase to address:**
Phase 2 (Caching System) - This must be built into the caching logic from the start. Retrofitting proper locking is extremely difficult with existing data.

---

### Pitfall 3: Double-Spending in Credit Ledger from Missing Idempotency

**What goes wrong:**
Network retries, payment processor timeouts, or user resubmissions cause duplicate credit deductions. A user with 10 credits requests a dub, the server deducts 4 credits but times out before responding, the client retries, and now the user has only 2 credits instead of 6.

**Why it happens:**
Credit deduction logic doesn't track request idempotency keys. Each retry is treated as a new transaction. Concurrent requests to the same account can also cause race conditions where both transactions read the same balance before either writes.

**How to avoid:**
- Add idempotency_key column to credit_transactions table with unique constraint
- Generate idempotency keys client-side (UUID) and send with every request
- Use PostgreSQL row-level locking (`SELECT ... FOR UPDATE`) when reading balance
- Implement double-entry bookkeeping: every transaction creates two rows (debit + credit)
- Make ledger append-only: never UPDATE or DELETE, only INSERT
- Add database constraint to verify debits and credits sum to zero before commit
- Return cached responses for duplicate idempotency keys

**Warning signs:**
- Users reporting credit balance discrepancies
- Database logs showing concurrent UPDATE queries to same user balance
- Credit transactions without corresponding cache hits or API calls
- Support tickets about "lost credits"

**Phase to address:**
Phase 2 (Credit System) - Idempotency must be built into the schema from the start. Adding it later requires data migration and cannot retroactively fix historical double-charges.

---

### Pitfall 4: CORS/Cookie Configuration Breaking Authentication in Production

**What goes wrong:**
Authentication works perfectly in local development but completely fails in production. Users can't log in, sessions don't persist, or cookies aren't sent with requests. This is one of the most common deployment failures for separated frontend/backend architectures.

**Why it happens:**
Local development uses `localhost` for both frontend and backend, bypassing cross-origin restrictions. Production has separate domains (web.bubbdub.com vs api.bubbdub.com), triggering strict CORS and cookie policies that weren't tested locally.

**How to avoid:**
- **Never use `Access-Control-Allow-Origin: *` with credentials** - browsers block this
- Set `Access-Control-Allow-Origin` to specific frontend domain
- Enable `credentials: true` in CORS middleware (server) AND `credentials: 'include'` in fetch (client)
- For cookies: set `sameSite: 'none'` and `secure: true` for cross-domain (requires HTTPS)
- For same-site deployment: use `sameSite: 'lax'` and `secure: true`
- On Coolify, enable `trust proxy` in Express to handle internal HTTP-to-HTTPS routing
- Test with actual separate domains in staging, not just localhost with different ports

**Warning signs:**
- "Preflight request failed" errors in browser console
- Cookies appear in Set-Cookie response header but don't show in browser storage
- API returns 200 OK for login but subsequent requests return 401 Unauthorized
- Works in Postman but fails in browser

**Phase to address:**
Phase 1 (Auth Setup) - Configure CORS correctly from the start. Also add Phase 4 (Deployment) verification with staging environment using real domains before production.

---

### Pitfall 5: Extension Content Script Security Blocking Image Upload

**What goes wrong:**
Content scripts can't directly send images to the backend due to Content Security Policy (CSP) violations. Attempts to encode images as base64 or create blobs fail with "Refused to connect" errors. The extension appears broken even though the server is working.

**Why it happens:**
Manifest V3 enforces strict CSP for content scripts. Images from web pages are considered cross-origin resources. Content scripts run in an isolated world separate from both the page and the extension background context.

**How to avoid:**
- Content scripts should send image URLs to background service worker via `chrome.runtime.sendMessage`
- Background service worker fetches the image with full extension permissions
- Background service worker forwards image data to API with authentication headers
- Never try to directly fetch from content script to external API
- Add web-accessible resources declaration for any assets content scripts need to reference
- Use `chrome.storage` to pass auth tokens from background to content script if needed

**Warning signs:**
- CSP errors in console: "Refused to connect to [API]"
- Network requests from content script showing as "blocked"
- Images successfully captured but API never receives them
- Works in background service worker but fails in content script

**Phase to address:**
Phase 3 (Extension Integration) - The messaging architecture between content script and background must be designed correctly from the start.

---

### Pitfall 6: Asynchronous Event Listeners Causing Missed Events

**What goes wrong:**
Chrome events (like `chrome.runtime.onMessage`) are missed or never fire. The extension appears to stop responding to user actions after the service worker restarts.

**Why it happens:**
In Manifest V3, event listeners registered asynchronously (inside promises, callbacks, or after async initialization) won't exist when the service worker restarts. When an event fires, the service worker re-initializes, but your async listener registration code hasn't run yet.

**How to avoid:**
- Register ALL event listeners synchronously at the top level of your service worker script
- Move async initialization logic inside event handlers, not before them
- Never register listeners inside `.then()` or `async` function bodies that run after initialization
- Use top-level await (supported in Manifest V3) carefully - only for module imports, not listener setup

**Warning signs:**
- Events work immediately after installing extension but stop working later
- Reloading the extension temporarily fixes the issue
- Event listeners work in development but fail in production
- Chrome DevTools shows service worker restarting but not receiving events

**Phase to address:**
Phase 3 (Extension Integration) - Set up proper event listener architecture from the start. This is a structural issue that's very difficult to refactor later.

---

### Pitfall 7: Better Auth 404 Errors from Incorrect Express Routing

**What goes wrong:**
All Better Auth routes return 404 NOT_FOUND errors despite correct configuration. Login, signup, and OAuth flows completely fail. The Express server appears to be running correctly but Better Auth is completely non-functional.

**Why it happens:**
Common causes include: using `express.json()` middleware before Better Auth handler (causes client to hang on "pending"), using `app.all('*')` with wildcards in Express v5 (changed route matching syntax), or mounting Better Auth in a subrouter incorrectly.

**How to avoid:**
- Mount Better Auth with `app.use("/api/auth", toNodeHandler(auth))` - it manages sub-routes internally
- Do NOT use `express.json()` before Better Auth routes (only apply to other routes)
- Do NOT use `app.all('/api/auth/*')` - Better Auth handler expects `app.use()`
- Set `"type": "module"` in package.json - Better Auth doesn't support CommonJS
- If using Express v5, use `/{*any}` syntax for wildcards, not `*`
- Test auth endpoints immediately after setup with curl/Postman before integrating frontend

**Warning signs:**
- All Better Auth routes return 404
- Express logs show requests reaching server but Better Auth never responding
- Updating Better Auth version breaks previously working auth
- Auth works with standalone Express app but fails when integrated with other routes

**Phase to address:**
Phase 1 (Auth Setup) - Critical to test Better Auth integration in isolation before building on top of it.

---

### Pitfall 8: OpenRouter Rate Limits Causing Silent Failures

**What goes wrong:**
Dialog extraction requests fail silently with 429 errors during peak usage. Users see infinite loading states or "Try again" messages without understanding why. Free tier users hit daily limits faster than expected.

**Why it happens:**
OpenRouter has different rate limits for free vs paid models (20 RPM for free models). Free tier users without purchased credits only get 50 requests/day. Failed attempts still count toward quotas. Without proper error handling and retry logic, temporary rate limits become permanent failures.

**How to avoid:**
- Implement exponential backoff for 429 errors (start with 1s, double each retry, max 5 retries)
- Display user-friendly messages: "High demand detected, retrying..." for 429s
- Monitor rate limit headers in responses and proactively slow down before hitting limits
- Track failed attempts separately from successful API calls in analytics
- Consider implementing request queuing during peak times
- For production, ensure adequate credit balance to maintain higher RPS quotas
- Set up automatic fallback to alternative models/providers for 5xx errors

**Warning signs:**
- Clusters of failed extractions during specific times of day
- 429 errors in server logs without corresponding user notifications
- Users reporting "stuck" loading states that never resolve
- Sudden drops in successful extraction rate without code changes

**Phase to address:**
Phase 2 (Server AI Integration) - Build robust error handling and retry logic from the start. This prevents poor user experience during initial testing.

---

## Technical Debt Patterns

Shortcuts that seem reasonable but create long-term problems.

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| Storing tokens in service worker globals | Simpler code, no async storage calls | Users lose auth state, must re-login frequently | Never - breaks core UX |
| Skipping idempotency keys | Faster initial development | Double-spending, user trust issues, manual refunds | Never - financial correctness is non-negotiable |
| Using `*` for CORS origin | Works locally without configuration | Complete auth failure in production | Development only, never commit to main |
| Manual credit balance updates (no ledger) | Simple integer field, easy queries | No audit trail, impossible to debug discrepancies | Only for MVP prototype, must migrate before beta |
| Polling for cache status | Simple to implement | Database load scales with concurrent users | Acceptable for <100 concurrent users |
| Base64 encoding images in JSON | Works with standard fetch API | 33% larger payloads, slower processing | Acceptable if images are <100KB |
| Single-environment testing (localhost only) | Faster development cycle | Production failures undetected until launch | Never - must test staging with real domains |
| Hardcoded retry delays | No external dependencies | Cascading failures during outages | Acceptable for MVP, implement exponential backoff for v1.0 |

## Integration Gotchas

Common mistakes when connecting to external services.

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| Better Auth + Express | Using `express.json()` before Better Auth handler | Apply `express.json()` only to non-auth routes, or mount Better Auth before global middleware |
| Better Auth + Express | Using `app.all('/api/auth/*')` | Use `app.use('/api/auth', toNodeHandler(auth))` - Better Auth manages sub-routes |
| Better Auth + React | Separate domains without CORS config | Enable `credentials: true` in CORS, use `sameSite: 'none'` and `secure: true` for cookies |
| OpenRouter API | No retry logic for 429 errors | Implement exponential backoff, failed attempts still count toward quota |
| OpenRouter API | Using free models in production | Free models have 20 RPM limit, purchase credits for 1000 RPM |
| Chrome Extension Auth | Storing tokens in content script context | Content scripts are isolated - pass tokens from background via messaging |
| Chrome Extension Messages | Registering listeners in async initialization | Register all listeners synchronously at top level of service worker |
| Coolify PostgreSQL | Using default backup settings | Critical security vulnerabilities in backup functionality (CVE-2025-66209), implement custom backup scripts |
| shadcn/ui + React 19 | Running `npx shadcn@latest` | Use `npx shadcn@0.8.0` or later - latest has framework detection bugs |
| TanStack Router | Returning entire search object in loaderDeps | Only return specific search params used by loader to avoid unnecessary cache invalidation |

## Performance Traps

Patterns that work at small scale but fail as usage grows.

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| No cache request coalescing | Multiple identical API calls in logs | Queue duplicate requests, resolve with single call | >10 concurrent users on same manga |
| Polling for cache status | High database CPU usage | Use WebSocket or Server-Sent Events for real-time updates | >50 concurrent users |
| Synchronous image processing | Request timeouts, high p99 latency | Process images asynchronously with job queue | Images >500KB or >5 concurrent requests |
| No database connection pooling | "Too many connections" errors | Configure pg pool with max connections (default: 10) | >20 concurrent API requests |
| Loading full manga chapter in single query | Slow page loads, high memory usage | Implement pagination, load 10 panels at a time | Chapters with >50 panels |
| No CDN for static web app | Slow initial load from single Coolify server | Use Cloudflare or similar CDN in front of Coolify | Users outside server's geographic region |
| Missing database indexes | Slow queries as data grows | Add indexes on: user_id, image_hash, created_at | >10,000 cache entries |
| No rate limiting on API | Potential abuse, cost overruns | Implement rate limiting per user (100 req/hour) | Public launch |

## Security Mistakes

Domain-specific security issues beyond general web security.

| Mistake | Risk | Prevention |
|---------|------|------------|
| Sending auth tokens to content script | Token exposure to page JavaScript via DOM | Keep tokens in background service worker only, use message passing |
| Using `secure: false` for cookies in production | Session hijacking via man-in-the-middle | Always use `secure: true` in production (requires HTTPS) |
| Storing user credits in client-side state | Users can manipulate credit balance | Credits are server-side only, never trust client-reported balance |
| No rate limiting on credit-consuming endpoints | Abuse causing cost overruns | Rate limit by user ID and IP address |
| Exposing image hashes in URLs | Privacy leak - anyone with hash can access cached content | Use UUIDs for cache lookups, store hash mapping server-side only |
| Coolify default backup settings | Critical vulnerabilities allowing server compromise (CVE-2025-66209) | Disable built-in backup, implement custom backup scripts, update immediately |
| No request size limits | DoS via large image uploads | Limit request body size to 5MB max (Express middleware) |
| Trusting client-reported image URLs | SSRF vulnerability | Validate URLs, whitelist allowed domains (webtoon.com, tapas.io, mangadex.org) |
| Storing Discord OAuth tokens without encryption | Token theft enables account takeover | Encrypt OAuth refresh tokens at rest with database-level encryption |

## UX Pitfalls

Common user experience mistakes in this domain.

| Pitfall | User Impact | Better Approach |
|---------|-------------|-----------------|
| No loading state during extraction | Users think extension is broken | Show "Analyzing panel..." with progress indicator |
| Silent auth token expiration | Sudden "Please login" without context | Detect expiration proactively, refresh before API calls, or show "Session expired" message |
| No error differentiation | "Something went wrong" for all errors | Different messages: out of credits vs rate limit vs network error |
| Extension popup for settings | Extra clicks, breaks tab focus | Redirect to web app settings page, no popup needed |
| No cache hit indication | Users don't understand why some panels are instant | Show "Previously dubbed" badge for cached content |
| Autoplay without user consent | Violates user expectations, accessibility issues | Require explicit play button click, respect user's playback preferences |
| No credit balance visibility in extension | Users run out of credits unexpectedly | Show credit balance in extension UI with "Low credits" warning |
| No offline state handling | Extension appears broken when offline | Detect offline state, show "Connect to internet" message |
| No panel skip for non-dialog panels | Users forced to hear "..." for action panels | Auto-skip panels with no dialog, or very short pause |

## "Looks Done But Isn't" Checklist

Things that appear complete but are missing critical pieces.

- [ ] **Auth Flow:** Often missing token refresh logic - verify tokens auto-refresh before expiration without user intervention
- [ ] **Credit System:** Often missing transaction history - verify users can view full ledger of credit changes with timestamps
- [ ] **Caching:** Often missing cache invalidation - verify stale cache entries are cleared (e.g., after 30 days)
- [ ] **Error Handling:** Often missing user-visible errors - verify all error paths show meaningful messages, not just console.log
- [ ] **Extension Permissions:** Often missing host permissions - verify manifest.json includes all manga site domains
- [ ] **CORS Configuration:** Often missing preflight handling - verify OPTIONS requests return correct headers
- [ ] **Database Migrations:** Often missing rollback scripts - verify every migration has corresponding down migration
- [ ] **Rate Limiting:** Often missing per-user tracking - verify limits are per user, not global
- [ ] **Backup/Restore:** Often missing restore testing - verify backups can actually be restored successfully
- [ ] **Service Worker Lifecycle:** Often missing event listener synchronous registration - verify listeners registered at top level
- [ ] **Credit Deduction:** Often missing idempotency - verify duplicate requests don't double-charge
- [ ] **Image Upload Size:** Often missing file size validation - verify requests are rejected if images exceed 5MB
- [ ] **OAuth Token Storage:** Often missing encryption at rest - verify sensitive tokens are encrypted in database
- [ ] **Cache Race Conditions:** Often missing locking mechanism - verify concurrent requests for same panel don't create duplicate cache entries

## Recovery Strategies

When pitfalls occur despite prevention, how to recover.

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| Lost auth state in service worker | LOW | 1. Implement `chrome.storage` token persistence<br>2. Add token refresh on service worker startup<br>3. Gracefully re-authenticate on 401 errors |
| Race condition in cache creation | MEDIUM | 1. Add `processing` boolean column to cache table<br>2. Implement `SELECT ... FOR UPDATE` locking<br>3. Deduplicate existing cache entries by image_hash |
| Double-spending from missing idempotency | HIGH | 1. Add idempotency_key column with migration<br>2. Manually audit credit_transactions for duplicates<br>3. Issue credit refunds to affected users<br>4. Cannot recover historical data |
| CORS/cookie config breaking production | LOW | 1. Update CORS middleware with correct domain<br>2. Update cookie settings (sameSite, secure)<br>3. Clear browser cookies and re-test<br>4. Deploy fix immediately |
| CSP blocking image uploads | MEDIUM | 1. Refactor to use message passing architecture<br>2. Move image fetching to background service worker<br>3. Update content script to send URLs not images |
| Missed events from async listeners | MEDIUM | 1. Move all event listener registration to top level<br>2. Move async initialization inside event handlers<br>3. Test with service worker stop/start cycle |
| Better Auth 404 errors | LOW | 1. Remove `express.json()` from before auth routes<br>2. Change `app.all()` to `app.use()`<br>3. Verify `"type": "module"` in package.json |
| OpenRouter rate limit failures | LOW | 1. Implement exponential backoff retry logic<br>2. Add rate limit monitoring dashboard<br>3. Queue requests during peak times<br>4. Purchase credits to increase limits |
| Coolify backup vulnerability | HIGH | 1. Update Coolify to latest patched version immediately<br>2. Disable built-in backup functionality<br>3. Implement custom pg_dump backup scripts<br>4. Audit server logs for potential compromise |
| Cache not invalidating | LOW | 1. Add created_at timestamp to cache entries<br>2. Implement background job to delete entries >30 days old<br>3. Manually clear stale entries from database |

## Pitfall-to-Phase Mapping

How roadmap phases should address these pitfalls.

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| Service worker state loss | Phase 1: Auth Setup | After service worker terminates (30s idle), verify auth tokens persist and API calls still work |
| LLM cache race conditions | Phase 2: Caching System | Simulate 10 concurrent requests for same panel, verify only 1 API call made and 1 cache entry created |
| Double-spending credits | Phase 2: Credit System | Send duplicate requests with same idempotency key, verify only one deduction occurs |
| CORS/cookie auth failure | Phase 1: Auth Setup + Phase 4: Deployment | Deploy to staging with separate domains, verify login/session persistence works |
| CSP blocking image upload | Phase 3: Extension Integration | Test content script on all supported manga sites, verify images reach backend |
| Async event listeners | Phase 3: Extension Integration | Restart service worker (chrome://serviceworker-internals), trigger events, verify all handled |
| Better Auth 404 errors | Phase 1: Auth Setup | Test all auth endpoints immediately after integration with curl/Postman |
| OpenRouter rate limits | Phase 2: Server AI Integration | Trigger 429 error with rapid requests, verify retry logic and user messaging work |
| Coolify vulnerabilities | Phase 4: Deployment | Update Coolify before deployment, disable vulnerable backup feature, implement custom backups |
| No database indexes | Phase 2: Database Schema | Run EXPLAIN ANALYZE on common queries with 10k+ rows, verify indexes are used |
| No request size limits | Phase 2: API Development | Send 10MB image, verify request is rejected with appropriate error |
| Missing transaction history | Phase 2: Credit System | Verify credit_transactions table exists and UI displays full history |
| No cache invalidation | Phase 2: Caching System | Create cache entry with past timestamp, verify cleanup job removes it |
| Monorepo dependency conflicts | Phase 0: Project Setup | Run `pnpm install` in clean checkout, verify no peer dependency errors |

## Sources

**Chrome Extension Authentication:**
- [Chrome Extension with Backend Auth - Medium](https://marian-caikovski.medium.com/authenticate-a-chrome-extension-with-a-backend-server-using-google-identity-fa0f049942fe)
- [Manifest V3 Auth0 Security - Auth0 Community](https://community.auth0.com/t/chrome-extension-manifest-v3-using-auth0-in-a-secure-manner/125433)
- [Migrate to Service Workers - Chrome for Developers](https://developer.chrome.com/docs/extensions/develop/migrate/to-service-workers)
- [Extension Service Worker Lifecycle - Chrome for Developers](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle)

**Better Auth Integration:**
- [Express Integration - Better Auth Docs](https://www.better-auth.com/docs/integrations/express)
- [Better Auth 404 in Express - GitHub Issue #2975](https://github.com/better-auth/better-auth/issues/2975)
- [ExpressJS v5 404 Errors - GitHub Issue #6636](https://github.com/better-auth/better-auth/issues/6636)
- [Express.json() Issue - GitHub Issue #3887](https://github.com/better-auth/better-auth/issues/3887)

**TanStack Router:**
- [Debug Common Router Issues - TanStack Docs](https://tanstack.com/router/latest/docs/framework/react/how-to/debug-router-issues)
- [Tips from 8 months in Production - Swizec Teller](https://swizec.com/blog/tips-from-8-months-of-tan-stack-router-in-production/)

**Credit Systems & Caching:**
- [SaaS Credits System Guide 2026 - ColorWhistle](https://colorwhistle.com/saas-credits-system-guide/)
- [Mastering LLM Caching - Medium](https://masteringllm.medium.com/mastering-caching-methods-in-large-language-models-llms-f00ed6c6cc9e)
- [LLM Caching Guide - Latitude](https://latitude-blog.ghost.io/blog/ultimate-guide-to-llm-caching-for-low-latency-ai/)

**PostgreSQL Ledgers:**
- [Double-Entry Ledger in PostgreSQL - Medium](https://medium.com/@altuntasfatih42/how-to-build-a-double-entry-ledger-f69edcea825d)
- [Ledgers with Optimistic Locking - Modern Treasury](https://www.moderntreasury.com/journal/designing-ledgers-with-optimistic-locking)
- [pgledger Implementation - Paul Gross](https://www.pgrs.net/2025/03/24/pgledger-ledger-implementation-in-postgresql/)
- [Five Common Pitfalls - Slope Stories](https://medium.com/slope-stories/solving-the-five-most-common-pitfalls-from-building-a-payments-ledger-0afe1a6eceae)

**CORS & Sessions:**
- [Token Authentication Issues - Medium](https://medium.com/@prashantkr006/token-authentication-and-cookie-issues-in-react-and-node-express-d021c91f0cd7)
- [Avoiding CORS Issues - PropelAuth](https://www.propelauth.com/post/avoiding-cors-issues-in-react-next-js)
- [Cross-Origin Cookies - DEV Community](https://dev.to/alexmercedcoder/expressjs-handling-cross-origin-cookies-38l9)

**OpenRouter:**
- [API Rate Limits - OpenRouter Docs](https://openrouter.ai/docs/api/reference/limits)
- [Error Handling - OpenRouter Docs](https://openrouter.ai/docs/api/reference/errors-and-debugging)
- [Rate Limit 429 Issues - GitHub](https://github.com/BerriAI/litellm/issues/9035)

**Coolify:**
- [Coolify Security Flaws - The Hacker News](https://thehackernews.com/2026/01/coolify-discloses-11-critical-flaws.html)
- [PostgreSQL Backups - Coolify Docs](https://coolify.io/docs/databases/postgresql)
- [Backup Restore Bugs - GitHub Issues](https://github.com/coollabsio/coolify/issues/7987)

**Monorepo Management:**
- [Managing Dependencies - Turborepo Docs](https://turborepo.dev/docs/crafting-your-repository/managing-dependencies)
- [Versioning and Publishing - Turborepo](https://romellem.github.io/turbo-v1-docs/repo/docs/handbook/publishing-packages/versioning-and-publishing)
- [Dealing with Monorepo Hell - fgbyte](https://www.fgbyte.com/blog/02-bun-turborepo-hell)

**shadcn/ui:**
- [React 19 Support - shadcn/ui](https://ui.shadcn.com/docs/react-19)
- [Installation Guide - shadcn/ui](https://ui.shadcn.com/docs/installation)

---
*Pitfalls research for: Bubbdub Chrome Extension + SaaS Backend + React Web App*
*Researched: 2026-01-24*
