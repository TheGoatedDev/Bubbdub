# Roadmap: Bubbdub

## Overview

Transform Bubbdub from a client-side Chrome extension into a full SaaS platform. The journey moves AI processing server-side, adds authentication and credit management, builds a React web app for account management, and integrates extension-server communication. The result: users can read manga on Webtoon, Tapas, and MangaDex while hearing dialog dubbed automatically, with shared caching reducing costs for subsequent readers of the same content.

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [x] **Phase 1: Foundation** - Database schema and authentication system
- [x] **Phase 2: Credit System** - Credit tracking and transaction management
- [x] **Phase 3: Server API Core** - Dialog extraction and content caching
- [x] **Phase 4: Server Hardening** - Rate limiting and request validation
- [ ] **Phase 5: Extension Auth Integration** - Extension-server authentication flow
- [ ] **Phase 6: Extension Server Migration** - Replace client-side LLM with server calls
- [ ] **Phase 7: Web App Foundation** - Landing page and settings UI
- [ ] **Phase 8: Web App Account Management** - Account page with credits and history

## Phase Details

### Phase 1: Foundation
**Goal**: Authentication system and database infrastructure are operational
**Depends on**: Nothing (first phase)
**Requirements**: AUTH-01, AUTH-02, AUTH-03, AUTH-04, AUTH-05
**Success Criteria** (what must be TRUE):
  1. User can create account with email and password
  2. User receives verification email after signup and can verify their account
  3. User can reset forgotten password via email link
  4. User can sign in with Discord OAuth
  5. User session persists across browser refresh
**Plans**: 7 plans in 3 waves

Plans:
- [x] 01-01-PLAN.md — Server package setup with ESM and Express
- [x] 01-02-PLAN.md — Database schema with Drizzle ORM
- [x] 01-03-PLAN.md — Better Auth integration with email/password
- [x] 01-04-PLAN.md — Email infrastructure with Resend and React Email
- [x] 01-05-PLAN.md — Email verification flow
- [x] 01-06-PLAN.md — Password reset flow
- [x] 01-07-PLAN.md — Discord OAuth with profile import

### Phase 2: Credit System
**Goal**: Credit tracking and transaction history are working
**Depends on**: Phase 1 (requires user authentication)
**Requirements**: CRED-01, CRED-02, CRED-03, CRED-04
**Success Criteria** (what must be TRUE):
  1. User can view current credit balance in account page
  2. User sees credit cost (4 new / 2 cached) before extraction starts
  3. User can view transaction history showing all credit deductions with timestamps
  4. New user receives free starter credits automatically on signup
**Plans**: 4 plans in 2 waves

Plans:
- [x] 02-01-PLAN.md — Database schema and credit service with atomic operations
- [x] 02-02-PLAN.md — Signup bonus integration with Better Auth hooks
- [x] 02-03-PLAN.md — API endpoints for balance and transaction history
- [x] 02-04-PLAN.md — Cost preview and extraction integration

### Phase 3: Server API Core
**Goal**: Server can extract dialog from images and cache results
**Depends on**: Phase 2 (requires credit deduction)
**Requirements**: SERV-01, SERV-02
**Success Criteria** (what must be TRUE):
  1. Server receives image from client and returns extracted dialog text
  2. Server checks cache before calling OpenRouter API
  3. Second user reading same manga panel pays 2 credits instead of 4 (cache hit)
  4. Server stores extraction results keyed by platform + chapter + panel identifier
**Plans**: 5 plans in 3 waves

Plans:
- [x] 03-01-PLAN.md — Cache schema and service for extraction results
- [x] 03-02-PLAN.md — Session store, validation, and upload middleware
- [x] 03-03-PLAN.md — Extraction API routes (sessions, upload, status)
- [x] 03-04-PLAN.md — OpenRouter vision API integration
- [x] 03-05-PLAN.md — Complete extraction flow with processing trigger

### Phase 4: Server Hardening
**Goal**: Server protects against abuse and invalid requests
**Depends on**: Phase 3 (requires working API)
**Requirements**: SERV-03, SERV-04
**Success Criteria** (what must be TRUE):
  1. User hitting rate limit receives clear error message with retry timing
  2. Server rejects images larger than 5MB with validation error
  3. Unauthenticated requests are blocked with 401 (auth required for extraction endpoints)
  4. Rate limit resets correctly after cooldown period expires
**Plans**: 3 plans in 1 wave

Plans:
- [x] 04-01-PLAN.md — Rate limiting middleware with per-endpoint limits
- [x] 04-02-PLAN.md — File validation with magic bytes and dimension checks
- [x] 04-03-PLAN.md — Enhanced Zod schemas with strict whitespace handling

### Phase 5: Extension Auth Integration
**Goal**: Extension can authenticate users with server
**Depends on**: Phase 1 (requires auth system)
**Requirements**: EXT-01, EXT-03
**Success Criteria** (what must be TRUE):
  1. Extension stores auth token in chrome.storage and persists across service worker restarts
  2. Extension includes valid auth token in all server requests
  3. Clicking extension icon redirects to web app instead of showing popup
  4. User can log out from web app and extension reflects logged-out state
**Plans**: 6 plans in 3 waves

Plans:
- [ ] 05-01-PLAN.md — Auth storage types and helpers for chrome.storage.local
- [ ] 05-02-PLAN.md — Server bearer token support and CORS for extensions
- [ ] 05-03-PLAN.md — Icon state management (greyscale for logged out)
- [ ] 05-04-PLAN.md — Auth manager with token refresh via chrome.alarms
- [ ] 05-05-PLAN.md — Content script auth bridge for web app communication
- [ ] 05-06-PLAN.md — Context menu with Logout, Settings, Account

### Phase 6: Extension Server Migration
**Goal**: Extension uses server-side AI instead of client-side processing
**Depends on**: Phase 3 (requires server API), Phase 5 (requires auth)
**Requirements**: EXT-02, EXT-04
**Success Criteria** (what must be TRUE):
  1. Extension sends images to server instead of calling OpenRouter directly
  2. Extension receives extracted dialog from server and plays via TTS
  3. User sees "insufficient credits" message when balance is too low
  4. User can complete full dubbing flow end-to-end without client-side LLM
**Plans**: TBD

Plans:
- [ ] TBD after planning

### Phase 7: Web App Foundation
**Goal**: Users can access landing page and manage settings
**Depends on**: Phase 1 (requires auth), Phase 2 (settings may show credits)
**Requirements**: WEB-01, WEB-02
**Success Criteria** (what must be TRUE):
  1. Landing page displays product information and pricing explanation
  2. User can sign up or log in from landing page
  3. Settings page allows user to configure voice preferences
  4. Settings page allows user to configure playback speed and auto-scroll behavior
**Plans**: TBD

Plans:
- [ ] TBD after planning

### Phase 8: Web App Account Management
**Goal**: Users can view account details, credits, and history
**Depends on**: Phase 2 (requires credit system), Phase 7 (requires web app foundation)
**Requirements**: WEB-03
**Success Criteria** (what must be TRUE):
  1. Account page displays user profile information
  2. Account page shows current credit balance prominently
  3. Account page displays transaction history with date, action, and credit change
  4. User can navigate between landing, settings, and account pages
**Plans**: TBD

Plans:
- [ ] TBD after planning

## Progress

**Execution Order:**
Phases execute in numeric order: 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Foundation | 7/7 | ✅ Complete | 2026-01-24 |
| 2. Credit System | 4/4 | ✅ Complete | 2026-01-24 |
| 3. Server API Core | 5/5 | ✅ Complete | 2026-01-24 |
| 4. Server Hardening | 3/3 | ✅ Complete | 2026-01-24 |
| 5. Extension Auth Integration | 0/6 | Not started | - |
| 6. Extension Server Migration | 0/TBD | Not started | - |
| 7. Web App Foundation | 0/TBD | Not started | - |
| 8. Web App Account Management | 0/TBD | Not started | - |

---
*Roadmap created: 2026-01-24*
*Last updated: 2026-01-24*
