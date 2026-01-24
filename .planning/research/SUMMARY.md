# Project Research Summary

**Project:** Bubbdub - Manga Dubbing SaaS Platform
**Domain:** Chrome Extension + Node.js Backend + React Web App (SaaS)
**Researched:** 2026-01-24
**Confidence:** HIGH

## Executive Summary

Bubbdub is a SaaS platform for AI-powered manga dubbing, combining a Chrome extension for in-context reading with a backend for authentication, credit management, and shared content caching. Expert consensus points to a modern TypeScript-first stack: Node.js 24 LTS with Express, PostgreSQL with Drizzle ORM, Better Auth for authentication, React 19 with Vite and TanStack Router for the web app. The extension acts as a thin client, delegating dialog extraction to the backend which orchestrates OpenRouter API calls for AI processing.

The recommended architecture separates concerns cleanly: the extension handles panel detection and TTS playback, the Express backend manages authentication and business logic, and the React web app provides account management and content browsing. The core differentiator is a shared cache system - when multiple users read the same manga, cached extractions cost 2 credits instead of 4 for new content. This requires careful implementation of PostgreSQL content deduplication with row-level locking to avoid race conditions that would multiply costs instead of reducing them.

Key risks center on Manifest V3 service worker lifecycle management (auth tokens must persist in chrome.storage, not globals), credit ledger integrity (requires idempotency keys to prevent double-spending), and CORS/cookie configuration for cross-domain authentication. These are all preventable with proper architecture from day one - retrofitting solutions later requires data migration and cannot recover historical issues. The stack is production-ready and well-documented, with high confidence in technical feasibility.

## Key Findings

### Recommended Stack

The research strongly favors a TypeScript-first monorepo architecture using pnpm and Turborepo (already in place). Node.js 24 LTS provides active support through April 2028, while Express remains the pragmatic choice for traditional server deployments on Coolify despite newer frameworks being faster. PostgreSQL 16 with Drizzle ORM offers the best balance of type safety and SQL control for this use case.

**Core technologies:**
- **Node.js 24 LTS + Express 4.x**: Battle-tested stability for monolithic backend on Coolify, massive middleware ecosystem
- **PostgreSQL 16 + Drizzle ORM**: TypeScript-first ORM with zero code generation overhead, official Better Auth adapter exists
- **Better Auth 1.4.15+**: Framework-agnostic auth with OAuth, email/password, and automatic schema generation via Drizzle adapter
- **React 19 + Vite 6**: Latest stable React with next-generation build tooling (replaces deprecated Create React App)
- **TanStack Router + TanStack Query**: 100% type-safe routing with integrated data loading, de facto standard for server state
- **Tailwind CSS 4.0 + shadcn/ui**: Modern utility-first CSS with component library built on Radix UI for accessibility
- **OpenRouter API**: Access to 300+ AI models through single endpoint, recommended model is Mistral 14B

### Expected Features

Research reveals clear tiers of features based on SaaS best practices and competitive analysis.

**Must have (table stakes):**
- Email/password authentication with password reset and email verification
- Discord OAuth (reduces friction for manga community)
- Session management with persistent login
- Credit balance display and usage tracking (transparent 4 new / 2 cached pricing)
- Credit usage history for transparency
- Account settings page (email, password updates)
- Content library showing personal history and all cached content
- Platform filtering (Webtoon, Tapas, MangaDex)
- Extension authentication with server
- Shared cache system (core differentiator)
- HTTPS and rate limiting (security hygiene)
- Responsive UI (mobile-friendly)

**Should have (competitive advantage):**
- Shared cache reducing costs (2 vs 4 credits)
- Extension integration for seamless in-context dubbing
- Multi-platform support (not siloed to one manga site)
- Client-side TTS (saves bandwidth and latency)
- Transparent credit pricing (builds trust)
- Free credit allowance for trial
- Real-time balance updates
- Auto-scroll during playback

**Defer (v2+):**
- Credit purchase via Stripe (manual grants sufficient for v1)
- Additional OAuth providers (Google, GitHub, Apple)
- Dark mode (launch with light mode, doubles CSS testing)
- Advanced analytics dashboard
- Subscription tiers (credit model simpler to validate)
- Server-side TTS (client-side works, high costs)
- Mobile app (web-first validation)

### Architecture Approach

The system follows a three-tier architecture: extension (thin client), backend (business logic), and web app (account management). The extension's content scripts detect panels and send images to the service worker, which forwards authenticated requests to the Express server. The server checks PostgreSQL for cached extractions by image hash, calls OpenRouter API only on cache misses, deducts credits atomically, and returns dialog. The React web app handles all user-facing pages via file-based routing with TanStack Router.

**Major components:**
1. **Content Script (per manga platform)** — Panel detection, UI injection, playback coordination; captures images and receives dialog
2. **Service Worker (background)** — Message routing between content script and server, auth token management in chrome.storage
3. **Express Server** — Authentication via Better Auth, AI orchestration via OpenRouter, credit tracking, extraction caching with PostgreSQL
4. **React Web App** — Account management, settings, library browsing via TanStack Router; uses Better Auth client for cookie-based sessions
5. **PostgreSQL Database** — Stores users, sessions, credits, and cached extractions for deduplication
6. **Shared Package** — TypeScript types, Zod schemas, core logic shared across extension/server/web

### Critical Pitfalls

1. **Service Worker State Loss** — Manifest V3 service workers terminate after ~30s idle, resetting globals. Auth tokens MUST be stored in chrome.storage.local, never in variables. Failure causes random "logged out" states that break the extension.

2. **LLM Cache Race Conditions** — Multiple concurrent requests for the same uncached panel create duplicate cache entries and multiply costs. Requires PostgreSQL row-level locking (SELECT ... FOR UPDATE) and request coalescing to prevent cost explosions.

3. **Credit Double-Spending** — Network retries or concurrent requests can double-charge users without idempotency keys. Requires idempotency_key column with unique constraint and append-only ledger design. Cannot be retrofitted without data migration.

4. **CORS/Cookie Authentication Failures** — Works on localhost but fails in production with separate domains. Requires Access-Control-Allow-Origin (specific domain, not *), credentials: true, sameSite: 'none', and secure: true. Must test with real domains in staging.

5. **Extension CSP Blocking Image Uploads** — Content scripts can't directly call external APIs due to CSP. Images must be sent to service worker via chrome.runtime.sendMessage, then service worker forwards to server with auth headers.

## Implications for Roadmap

Based on component dependencies and pitfall prevention needs, the recommended phase structure follows a critical path approach.

### Phase 1: Foundation - Database Schema + Authentication
**Rationale:** All components depend on users, sessions, and credits. Auth must be proven working before building on top of it. CORS configuration must be correct from day one to avoid production failures.

**Delivers:**
- PostgreSQL schema (users, sessions, credits, extractions tables)
- Better Auth configured with email/password and Discord OAuth
- Basic Express server with auth routes
- CORS and cookie configuration for cross-domain

**Addresses:**
- Email/password authentication (table stakes)
- Discord OAuth (table stakes)
- Session management (table stakes)

**Avoids:**
- Better Auth 404 errors from incorrect Express routing
- CORS/cookie configuration breaking in production

**Research needs:** SKIP - Better Auth and Express integration is well-documented with clear examples

### Phase 2: Server API + Credit System + Caching
**Rationale:** Extension and web app both depend on working API endpoints. Credit ledger integrity requires idempotency from day one. Cache deduplication prevents cost explosions but needs locking mechanism.

**Delivers:**
- Dialog extraction endpoint (POST /api/dialog/extract)
- OpenRouter API integration with retry logic for 429 errors
- Credit endpoints (balance, transactions, deductions)
- Extraction caching with PostgreSQL row-level locking
- Idempotency key implementation for credit transactions
- Library endpoints (personal history, all cached content)

**Uses:**
- Drizzle ORM for type-safe queries
- Zod for API request/response validation
- OpenRouter API with Mistral 14B model

**Implements:**
- Credit balance display (table stakes)
- Credit usage tracking (table stakes)
- Shared cache system (differentiator)

**Avoids:**
- Race conditions in cache creation (cost explosion)
- Double-spending credits from missing idempotency
- OpenRouter rate limit silent failures

**Research needs:** SKIP for core patterns (well-documented), but CONSIDER research-phase for cache locking implementation patterns if uncertainty arises

### Phase 3: Extension Server Integration
**Rationale:** Requires working auth (Phase 1) and API endpoints (Phase 2). Service worker lifecycle management is critical and cannot be retrofitted.

**Delivers:**
- Auth client in service worker with chrome.storage token persistence
- Message handlers routing to server instead of client-side LLM
- Token refresh logic before API calls
- Error handling for network failures, rate limits, insufficient credits
- Web app integration for login flow (postMessage for token passing)

**Addresses:**
- Extension authentication (table stakes)
- Seamless dubbing without leaving manga reader (differentiator)

**Avoids:**
- Service worker state loss leading to auth failures
- Asynchronous event listeners causing missed events
- CSP blocking image uploads from content script

**Research needs:** CONSIDER research-phase for Manifest V3 messaging patterns and chrome.storage best practices if team is unfamiliar

### Phase 4: React Web App
**Rationale:** Independent of extension, can be built in parallel with Phase 3. Requires working auth (Phase 1) and API endpoints (Phase 2).

**Delivers:**
- TanStack Router file-based routing setup
- Landing page with signup/login flows
- Account settings page (replaces extension popup)
- Credits page (balance + transaction history)
- Library page (personal history + all cached content with platform filters)
- shadcn/ui component integration

**Uses:**
- Vite 6 for build tooling
- TanStack Router for type-safe routing
- TanStack Query for server state management
- Better Auth client for cookie-based sessions

**Addresses:**
- Landing page (table stakes)
- Account settings (table stakes)
- Content library (table stakes)
- Responsive UI (table stakes)

**Avoids:**
- CORS issues already addressed in Phase 1

**Research needs:** SKIP - TanStack Router and shadcn/ui have excellent documentation and examples

### Phase 5: Deployment + Production Hardening
**Rationale:** Requires completed app (Phases 1-4). Critical security and performance issues must be addressed before launch.

**Delivers:**
- Coolify deployment configuration
- PostgreSQL backups (custom scripts, not built-in due to CVE-2025-66209)
- Rate limiting per user and IP
- Request size limits (5MB max for images)
- Database indexes on frequently queried fields
- Monitoring and error tracking setup
- Staging environment with real domains for CORS testing

**Avoids:**
- Coolify backup vulnerabilities
- Database connection exhaustion from missing pooling
- Missing database indexes causing slow queries at scale
- No rate limiting enabling abuse

**Research needs:** CONSIDER research-phase for Coolify-specific deployment patterns and PostgreSQL performance tuning

### Phase Ordering Rationale

- **Sequential (1 → 2 → 3/4 → 5):** Auth and database are foundational. API must exist before clients can call it. Extension and web app can be built in parallel once API exists. Deployment comes last.
- **Critical path for extension functionality:** 1 → 2 → 3 (auth, API, extension integration)
- **Parallel path for web app:** 1 → 2 → 4 (can proceed independently once API exists)
- **Pitfall prevention built into phases:** Each phase explicitly addresses specific pitfalls discovered in research, preventing costly retrofitting later

**Groupings based on architecture:**
- Phase 1 groups database + auth (single source of truth for users)
- Phase 2 groups all server business logic (cohesive API layer)
- Phases 3 and 4 are separate clients consuming the API
- Phase 5 addresses production concerns after app is complete

**Dependency-driven ordering:**
- Extension can't authenticate without server auth (1 before 3)
- Caching can't work without database schema (1 before 2)
- Clients can't call non-existent endpoints (2 before 3/4)
- Can't deploy incomplete app (5 last)

### Research Flags

**Phases likely needing deeper research during planning:**
- **Phase 2 (Caching):** PostgreSQL row-level locking and request coalescing patterns for preventing race conditions are complex and domain-specific. Consider `/gsd:research-phase` if team lacks experience with distributed locking.
- **Phase 5 (Deployment):** Coolify-specific deployment configurations and PostgreSQL performance tuning at scale may benefit from targeted research, especially for backup strategies avoiding known vulnerabilities.

**Phases with standard patterns (skip research-phase):**
- **Phase 1 (Auth):** Better Auth + Express integration is well-documented with official guides
- **Phase 3 (Extension):** Chrome extension messaging and auth patterns are thoroughly covered in official Chrome documentation
- **Phase 4 (Web App):** TanStack Router and React patterns have excellent documentation and community examples

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | All core technologies verified via official docs and package registries. Version compatibility confirmed. Node 24 LTS, React 19, Better Auth 1.4.15 are current production-ready releases. |
| Features | HIGH | SaaS feature tiers based on multiple industry sources and best practice guides. Credit-based billing and authentication patterns are well-established. Anti-features identified from real-world pitfalls. |
| Architecture | HIGH | Chrome extension + backend + web app architecture is proven. Better Auth with separate frontend/backend has official integration guide. TanStack Router file-based routing has production case studies. |
| Pitfalls | MEDIUM-HIGH | Service worker lifecycle, CORS configuration, and credit ledger pitfalls are documented in official sources and community reports. Cache race conditions and security issues are derived from distributed systems best practices. |

**Overall confidence:** HIGH

Research is comprehensive with verification from official documentation, package registries, and community sources. All recommended technologies are production-proven as of 2026. Pitfalls are based on documented real-world issues with clear prevention strategies.

### Gaps to Address

Areas where research was inconclusive or needs validation during implementation:

- **Cache request coalescing patterns:** Multiple approaches exist (PostgreSQL advisory locks, Redis distributed locks, in-memory queues). Choice depends on scale and deployment architecture. Recommend starting with PostgreSQL SELECT ... FOR UPDATE and evaluating need for Redis if concurrent load exceeds 100 users.

- **Extension-to-web-app token passing:** Better Auth documentation covers backend integration but not extension-specific OAuth flow. The recommended postMessage approach is inferred from Chrome identity API patterns. May need experimentation during Phase 3 to find optimal UX.

- **Coolify vs. alternative deployment:** Research assumes Coolify deployment but doesn't compare alternatives like Railway, Render, or Fly.io. If Coolify security concerns persist beyond CVE patches, may need to re-evaluate deployment platform.

- **OpenRouter model selection:** Research recommends Mistral 14B based on cost/performance balance, but optimal model for manga dialog extraction may require A/B testing with real content. Consider testing Claude 3 Haiku or GPT-4o-mini as alternatives.

## Sources

### Primary (HIGH confidence)
- **Better Auth Official Docs** — Authentication setup, Express integration, Drizzle adapter
- **Chrome for Developers** — Extension service worker lifecycle, message passing, real-time updates, identity API
- **TanStack Router Docs** — File-based routing, data loading, type safety
- **TanStack Query Docs** — Server state management patterns
- **PostgreSQL Official Docs** — Row-level locking, indexes, performance tuning
- **OpenRouter API Docs** — Rate limits, error handling, model selection
- **npm Package Registry** — Version verification for better-auth@1.4.15, @tanstack/react-router@1.151.6, react@19.x

### Secondary (MEDIUM confidence)
- **SaaS Authentication Best Practices** — WorkOS, Descope guides on auth flows and security
- **Credit-Based Billing Guides** — ColorWhistle, FlexPrice on usage-based pricing implementation
- **PostgreSQL Ledger Design** — Modern Treasury, Medium articles on double-entry accounting
- **Turborepo Monorepo Patterns** — Official docs and mavro.dev production case studies
- **Chrome Extension Auth Issues** — GitHub discussions, Stack Overflow on Manifest V3 challenges
- **Better Auth GitHub Issues** — Community-reported integration issues (#2975, #3887, #6636)

### Tertiary (LOW confidence)
- **Coolify Security Vulnerabilities** — The Hacker News report on CVE-2025-66209, needs verification with Coolify changelog
- **TanStack Router Production Tips** — Swizec Teller blog on 8 months in production, individual experience but valuable insights

---
*Research completed: 2026-01-24*
*Ready for roadmap: yes*
