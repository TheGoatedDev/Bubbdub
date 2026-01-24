---
phase: 05-extension-auth-integration
plan: 02
subsystem: auth
tags: [better-auth, bearer-token, cors, chrome-extension, authorization-header]

# Dependency graph
requires:
  - phase: 01-foundation
    provides: Better Auth with cookie-based session authentication
  - phase: 05-01
    provides: Extension manifest and popup structure
provides:
  - Server accepts Authorization: Bearer <token> header for extension authentication
  - CORS configuration allows chrome-extension:// origins
  - requireAuth middleware works with both cookies (web app) and Bearer tokens (extension)
affects: [05-03-extension-auth-ui, 05-04-extension-session-flow]

# Tech tracking
tech-stack:
  added: [better-auth/plugins (bearer)]
  patterns: [dual auth support (cookies + bearer tokens), extension CORS handling]

key-files:
  created: []
  modified:
    - apps/server/src/auth/index.ts
    - apps/server/src/middleware/require-auth.ts
    - apps/server/src/index.ts
    - apps/server/src/env.ts

key-decisions:
  - "Use Better Auth bearer plugin instead of custom JWT implementation"
  - "Allow any chrome-extension:// origin in development, require specific EXTENSION_ID in production"
  - "Keep credentials: true in CORS for cookie-based web app auth to continue working"

patterns-established:
  - "Dual authentication: Bearer tokens for extensions, cookies for web app"
  - "Development flexibility: accept any extension origin, production security: whitelist specific ID"
  - "Debug logging in development to confirm auth source (Bearer vs Cookie)"

# Metrics
duration: 2min
completed: 2026-01-24
---

# Phase 05 Plan 02: Server Bearer Token Support Summary

**Server accepts both cookie-based sessions (web app) and Bearer tokens (extension) via Better Auth bearer plugin**

## Performance

- **Duration:** 2 min
- **Started:** 2026-01-24T18:19:44Z
- **Completed:** 2026-01-24T18:21:47Z
- **Tasks:** 3
- **Files modified:** 4

## Accomplishments
- Better Auth configured with bearer() plugin for Authorization header support
- CORS updated to allow chrome-extension:// origins (any in dev, specific ID in prod)
- requireAuth middleware works transparently with both auth methods
- Debug logging added to track auth source in development

## Task Commits

Each task was committed atomically:

1. **Task 1: Add Better Auth bearer plugin** - `1705167` (feat)
2. **Task 2: Update CORS for extension origins** - `acebe4d` (feat)
3. **Task 3: Verify requireAuth works with bearer tokens** - `3c5f722` (feat)

## Files Created/Modified
- `apps/server/src/auth/index.ts` - Added bearer plugin to Better Auth config
- `apps/server/src/env.ts` - Added optional extensionId config
- `apps/server/src/index.ts` - Updated CORS to allow chrome-extension:// origins with environment-aware logic
- `apps/server/src/middleware/require-auth.ts` - Added debug logging for auth source tracking

## Decisions Made

**1. Better Auth bearer plugin over custom JWT**
- Better Auth bearer plugin handles token extraction automatically via `auth.api.getSession()`
- No custom JWT parsing needed - plugin handles Authorization header reading
- Session tokens can be used directly as Bearer tokens

**2. Environment-aware CORS**
- Development: Accept any chrome-extension:// origin for testing unpacked extensions
- Production: Only accept specific EXTENSION_ID from env var
- Keeps credentials: true for cookie-based web app auth

**3. Debug logging in development**
- Log whether auth came from Bearer token or Cookie
- Only in NODE_ENV=development to avoid production noise
- Helps verify dual auth setup during testing

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None - Better Auth bearer plugin integrated smoothly with existing session infrastructure.

## User Setup Required

**Optional Extension ID Configuration:**

For production deployment, set in `.env`:
```bash
EXTENSION_ID=your-published-extension-id
```

In development, any chrome-extension:// origin is allowed (no EXTENSION_ID needed).

## Next Phase Readiness

**Ready for 05-03 (Extension Auth UI):**
- Server accepts Authorization: Bearer <token> header
- CORS allows extension origins
- requireAuth middleware transparent to auth method

**Blocker for extension:**
- Extension needs to obtain session token (05-03 builds auth UI)
- Extension needs to send token in Authorization header (05-04 builds session flow)

---
*Phase: 05-extension-auth-integration*
*Completed: 2026-01-24*
