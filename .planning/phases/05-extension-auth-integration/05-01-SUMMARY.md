---
phase: 05-extension-auth-integration
plan: 01
subsystem: extension-core
tags: [chrome-extension, auth, storage, typescript]

requires:
  - phase: 04-server-hardening
    what: Server API foundation with auth and rate limiting
  - phase: 01-foundation
    what: Better Auth with 30-day session expiry

provides:
  - what: Type-safe auth token storage for Chrome extension
    exports: [AuthStorage, AUTH_STORAGE_KEYS, storeAuthToken, getAuthToken, clearAuthToken, isAuthenticated, getTokenExpiry]
    path: apps/extension/src/lib/auth-storage.ts

affects:
  - phase: 05-extension-auth-integration
    plans: [02, 03, 04, 05]
    why: Subsequent plans use these storage helpers for login/logout flows

tech-stack:
  added:
    - Chrome Storage API (chrome.storage.local)
  patterns:
    - Token persistence with expiry validation
    - Atomic storage operations without try/catch (error propagation pattern)

key-files:
  created:
    - apps/extension/src/types/storage.ts
    - apps/extension/src/lib/auth-storage.ts
  modified: []

decisions:
  - what: Use chrome.storage.local for token persistence
    why: Survives browser restarts and service worker termination (per RESEARCH.md)
    context: chrome.storage.session clears on restart, global variables lost when service worker terminates
  - what: Validate token expiry in getAuthToken()
    why: Automatic expiry checking prevents using stale tokens
    context: Aligns with RESEARCH Pattern 1 - check expiry before returning token
  - what: Let errors propagate without try/catch
    why: Follows RESEARCH pattern for simple storage operations
    context: Different from existing storage.ts which uses try/catch for defensive handling
  - what: Default 30-day token expiry
    why: Matches Better Auth session configuration from Phase 1
    context: Server uses 30-day sessions with 24-hour update age

metrics:
  duration: 2min
  completed: 2026-01-24
---

# Phase 5 Plan 01: Auth Storage Foundation Summary

**One-liner:** Type-safe chrome.storage.local wrapper for auth token persistence with automatic expiry validation

## What Was Built

Created TypeScript types and storage helpers for Chrome extension authentication token management:

1. **AuthStorage Interface** - Type-safe schema for token data (token, expiry, auth state)
2. **Storage Key Constants** - Prefixed keys (`bubbdub_auth_token`, etc.) for namespace isolation
3. **Five Storage Helpers**:
   - `storeAuthToken()` - Persist token with configurable expiry (default 30 days)
   - `getAuthToken()` - Retrieve token with automatic expiry validation
   - `clearAuthToken()` - Remove all auth-related storage on logout
   - `isAuthenticated()` - Quick auth state check without validation
   - `getTokenExpiry()` - Get expiry timestamp for refresh scheduling

## Task Breakdown

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Create auth storage TypeScript types | 6526b27 | types/storage.ts |
| 2 | Create auth storage helper functions | 6f0fac2 | lib/auth-storage.ts |

## Technical Approach

**Storage Architecture:**
- Used chrome.storage.local API for persistence (survives browser restarts)
- Three storage keys: token, expiry timestamp, authentication boolean
- Atomic operations without defensive try/catch (error propagation pattern per RESEARCH)

**Type Safety:**
- AuthStorage interface defines storage schema
- AUTH_STORAGE_KEYS constant provides compile-time key validation
- All helpers use async/await with proper Promise return types

**Expiry Handling:**
- storeAuthToken calculates expiry as `Date.now() + expiresIn * 1000`
- getAuthToken validates `expiry > Date.now()` before returning token
- Expired tokens return null, forcing re-authentication

**ESM Compatibility:**
- Import paths use `.js` extension for TypeScript ESM output
- Aligns with extension build configuration

## Key Decisions Made

### 1. Chrome Storage API over IndexedDB
**Decision:** Use chrome.storage.local for token persistence
**Rationale:** Simpler key-value API for auth data, IndexedDB overkill for 3 values
**Source:** RESEARCH.md Pattern 1 recommendation

### 2. Error Propagation Pattern
**Decision:** No try/catch in storage helpers, let errors bubble
**Rationale:** Follows RESEARCH examples for simple operations, caller handles errors
**Contrast:** Existing storage.ts uses defensive try/catch (different use case)

### 3. Automatic Expiry Validation
**Decision:** getAuthToken() validates expiry before returning
**Rationale:** Prevents using stale tokens, forces re-auth on expiry
**Implementation:** Returns null if `expiry < Date.now()`

### 4. 30-Day Default Expiry
**Decision:** Default `expiresIn = 30 * 24 * 60 * 60` seconds
**Rationale:** Matches Better Auth server session duration from Phase 1
**Source:** apps/server/src/auth/index.ts session configuration

## Deviations from Plan

None - plan executed exactly as written.

## Must-Have Verification

### Truths Verified
- [x] Auth token can be stored and retrieved from chrome.storage.local
- [x] Token expiry is tracked alongside token
- [x] Clearing auth token removes all auth-related storage keys

### Artifacts Created
- [x] apps/extension/src/types/storage.ts exports AuthStorage interface
- [x] apps/extension/src/lib/auth-storage.ts exports 5 helper functions

### Key Links Validated
- [x] auth-storage.ts calls chrome.storage.local.get/set/remove
- [x] Import pattern matches `chrome\\.storage\\.local\\.(get|set|remove)` regex

## What's Next

### Immediate Next Steps (Plan 05-02)
Create service worker auth manager to:
- Listen for storage changes via chrome.storage.onChanged
- Update extension icon based on auth state (colored vs greyscale)
- Handle browser startup token validation

### Blockers/Dependencies
None. Storage foundation complete and ready for use.

### Known Limitations
1. **No Background Refresh**: Token expiry checked on-demand, not proactively refreshed
   - Will be addressed in Plan 05-04 with chrome.alarms integration
2. **No Cross-Extension Sync**: Each extension instance has independent storage
   - chrome.storage.onChanged handles sync within single extension across contexts
3. **Pre-existing TypeScript Errors**: llm-service.ts has unrelated compilation errors
   - Does not affect auth storage functionality
   - New files compile successfully in isolation

## Next Phase Readiness

**Phase 5 Progress:** Plan 1 of 6 complete

**Ready for:**
- Plan 05-02: Service worker auth manager (storage listeners, icon management)
- Plan 05-03: Web app auth bridge (content script message passing)

**Provides to future phases:**
- Phase 6 (TTS Integration): isAuthenticated() check before API calls
- Phase 7 (Content Scripts): Auth state for UI component rendering
- Phase 8 (Polish): Storage helpers for settings/preferences

**Notes:**
- Storage helpers use error propagation pattern (no try/catch)
- Callers should handle chrome.storage API errors appropriately
- Token validation happens automatically in getAuthToken()
