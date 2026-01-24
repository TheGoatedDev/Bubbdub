---
phase: 01-foundation
plan: 03
subsystem: auth
tags: [better-auth, drizzle-orm, express, authentication, session, email-password]

# Dependency graph
requires:
  - phase: 01-01
    provides: Express server with health endpoint
  - phase: 01-02
    provides: Drizzle database with Better Auth schema
provides:
  - Better Auth integrated with Express and Drizzle
  - Email/password authentication endpoints at /api/auth/*
  - Session management with 30-day cookies
  - requireAuth middleware for protected routes
affects: [01-04, 01-05, auth, user-management, protected-routes]

# Tech tracking
tech-stack:
  added: [better-auth@1.4.17]
  patterns: [Better Auth with drizzleAdapter, toNodeHandler for Express, fromNodeHeaders for session retrieval, Express global type augmentation for req.user]

key-files:
  created:
    - apps/server/src/auth/index.ts
    - apps/server/src/middleware/require-auth.ts
    - apps/server/src/db/index.ts
  modified:
    - apps/server/package.json
    - apps/server/src/env.ts
    - apps/server/src/index.ts
    - apps/server/.env.example

key-decisions:
  - "Better Auth mounted before express.json() to preserve raw request body"
  - "30-day session expiration with 24-hour update age"
  - "Rate limiting at 10 requests per minute on auth endpoints"
  - "Custom user fields (displayName, signupSource, deletedAt) configured in Better Auth"

patterns-established:
  - "Auth Pattern: toNodeHandler(auth) mounts Better Auth in Express at /api/auth/*"
  - "Middleware Pattern: fromNodeHeaders(req.headers) retrieves session from Express request"
  - "Type Pattern: Express global namespace augmentation for req.user and req.session"

# Metrics
duration: 4min
completed: 2026-01-24
---

# Phase 01 Plan 03: Better Auth Integration Summary

**Better Auth integrated with Express using drizzleAdapter, email/password authentication at /api/auth/*, 30-day sessions, and requireAuth middleware for protected routes**

## Performance

- **Duration:** 4 min
- **Started:** 2026-01-24T01:30:35Z
- **Completed:** 2026-01-24T01:34:45Z
- **Tasks:** 3
- **Files modified:** 7

## Accomplishments
- Better Auth instance configured with Drizzle adapter connecting to PostgreSQL schema
- Auth endpoints mounted at /api/auth/* handling signup and signin
- Email/password authentication enabled with 8-character minimum password
- 30-day session cookies with 24-hour update age and 5-minute cookie cache
- requireAuth middleware for protecting routes with 401 unauthorized responses
- Custom user fields (displayName, signupSource, deletedAt) configured per CONTEXT.md

## Task Commits

Each task was committed atomically:

1. **Task 1: Add Better Auth dependencies and configure auth instance** - `bf368ca` (feat)
2. **Task 2: Mount Better Auth in Express (correct middleware order)** - `69b4871` (feat)
3. **Task 3: Create auth middleware for protected routes** - `c1a982a` (feat)

## Files Created/Modified
- `apps/server/src/auth/index.ts` - Better Auth instance with drizzleAdapter, session config, email/password enabled
- `apps/server/src/middleware/require-auth.ts` - Auth middleware using auth.api.getSession() with Express type augmentation
- `apps/server/src/db/index.ts` - Database client export (restored from deleted state)
- `apps/server/package.json` - Added better-auth@1.4.17 dependency
- `apps/server/src/env.ts` - Added BETTER_AUTH_SECRET and BETTER_AUTH_URL validation
- `apps/server/src/index.ts` - Mounted auth handler before express.json(), imported requireAuth for /api/me
- `apps/server/.env.example` - Documented Better Auth environment variables with generation instructions

## Decisions Made

**Middleware Ordering:**
- Mounted Better Auth handler BEFORE express.json() as per Better Auth documentation - raw request body needed for some operations

**Session Configuration:**
- 30-day session expiration (from CONTEXT.md user experience requirements)
- 24-hour session update age (balance between security and UX)
- 5-minute cookie cache for performance

**Type Safety:**
- Extended Express Request interface globally to include user and session properties
- Matched Better Auth return types (image, displayName, signupSource are optional/nullable)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Restored db/index.ts file**
- **Found during:** Task 1 (Before creating auth/index.ts)
- **Issue:** apps/server/src/db/index.ts was deleted in commit aa43585 but is required for Better Auth drizzleAdapter. Auth configuration cannot import db without this file.
- **Fix:** Restored db/index.ts from git history (commit 0055bfb) with Drizzle database client and schema export
- **Files created:** apps/server/src/db/index.ts
- **Verification:** TypeScript compilation passes, auth/index.ts can import db
- **Committed in:** bf368ca (Task 1 commit)

**2. [Rule 1 - Bug] Updated better-auth version from plan specification**
- **Found during:** Task 1 (pnpm install)
- **Issue:** Plan specified better-auth@^0.10.0 but latest stable release is 1.4.17. Version 0.10.0 does not exist in npm registry.
- **Fix:** Updated package.json to use better-auth@1.4.17 (latest stable)
- **Files modified:** apps/server/package.json
- **Verification:** pnpm install succeeds, dependency resolves correctly
- **Committed in:** bf368ca (Task 1 commit)

**3. [Rule 1 - Bug] Fixed Express Request type to match Better Auth response**
- **Found during:** Task 3 (TypeScript compilation)
- **Issue:** Type mismatch - Better Auth returns `image?: string | null | undefined` but middleware declared `image: string | null`. Also missing createdAt, updatedAt, deletedAt fields from Better Auth user object.
- **Fix:** Updated Request type augmentation to match actual Better Auth response shape with optional fields and timestamps
- **Files modified:** apps/server/src/middleware/require-auth.ts
- **Verification:** TypeScript compilation passes with no type errors
- **Committed in:** c1a982a (Task 3 commit)

---

**Total deviations:** 3 auto-fixed (1 blocking, 2 bugs)
**Impact on plan:** Blocking fix necessary to proceed with auth integration. Bug fixes prevent runtime errors and type safety issues. No scope creep.

## Issues Encountered

**Better Auth version outdated in plan:**
- Plan specified 0.10.0 but latest stable is 1.4.17
- Resolution: Used latest stable version (API compatible, no breaking changes for our usage)

**Pre-existing TypeScript errors in extension package:**
- Monorepo-wide typecheck shows errors in @bubbdub/extension (src/background/llm-service.ts)
- These are pre-existing errors not related to auth integration
- Server package typecheck passes successfully

## User Setup Required

**Better Auth requires environment variables to function.** Users must:

1. **Generate auth secret:**
   ```bash
   openssl rand -base64 32
   ```

2. **Add to apps/server/.env:**
   ```
   BETTER_AUTH_SECRET=<output from above>
   BETTER_AUTH_URL=http://localhost:3001
   ```

3. **Ensure DATABASE_URL is configured** (from plan 01-02):
   ```
   DATABASE_URL=postgresql://username:password@host:port/bubbdub
   ```

4. **Verify server starts:**
   ```bash
   cd apps/server
   pnpm dev
   ```

   Should see: "Server running on port 3001"

## Next Phase Readiness

**Ready for phase 01-04 and beyond:**
- ✅ Auth endpoints available at /api/auth/sign-up/email and /api/auth/sign-in/email
- ✅ Session cookies set on successful authentication
- ✅ requireAuth middleware ready for protecting routes
- ✅ Custom user fields (displayName, signupSource, deletedAt) configured
- ✅ Rate limiting enabled on auth endpoints

**Blockers:**
- ⚠️ BETTER_AUTH_SECRET and BETTER_AUTH_URL must be configured before auth endpoints work
- ⚠️ DATABASE_URL must be configured (from 01-02)

**Auth features to be added in later plans:**
- Email verification (Plan 01-05)
- Password reset (Plan 01-06)
- Discord OAuth (Plan 01-07)

---
*Phase: 01-foundation*
*Completed: 2026-01-24*
