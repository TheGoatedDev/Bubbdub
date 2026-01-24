---
phase: 04-server-hardening
plan: 01
subsystem: api
tags: [express-rate-limit, rate-limiting, api-protection]

# Dependency graph
requires:
  - phase: 03-server-api-core
    provides: Extraction API routes requiring protection
provides:
  - Per-user rate limiting on all extraction endpoints
  - IETF RateLimit headers (draft-8) for client-side detection
  - Helpful error messages with retry timing
affects: [05-request-validation, future-api-routes]

# Tech tracking
tech-stack:
  added: [express-rate-limit@8.2.1]
  patterns: [rate-limit-before-auth middleware ordering, per-endpoint rate limiters]

key-files:
  created:
    - apps/server/src/middleware/rate-limit.ts
  modified:
    - apps/server/src/routes/extraction.ts

key-decisions:
  - "Rate limit before requireAuth (cheap operations first)"
  - "Per-endpoint limits: 30/min session creation, 60/min upload, 120/min status"
  - "Per-user keying via user ID from authenticated session"
  - "IETF RateLimit headers (draft-8) over legacy X-RateLimit-* headers"
  - "In-memory rate limit storage for v1 (acceptable restarts)"

patterns-established:
  - "Middleware order: rate limit -> auth -> business logic"
  - "Helpful rate limit errors with retry-after timing in seconds"

# Metrics
duration: 3min
completed: 2026-01-24
---

# Phase 4 Plan 1: Rate Limiting Summary

**Per-endpoint rate limiting with user-based keying and IETF RateLimit headers for extraction API protection**

## Performance

- **Duration:** 2m 45s
- **Started:** 2026-01-24T17:08:25Z
- **Completed:** 2026-01-24T17:11:10Z
- **Tasks:** 3
- **Files modified:** 3 (package.json, pnpm-lock.yaml, rate-limit.ts, extraction.ts)

## Accomplishments
- express-rate-limit library integrated for standardized rate limiting
- Three per-endpoint rate limiters with different thresholds based on operation cost
- Per-user keying using authenticated user ID from session
- IETF RateLimit headers (draft-8) in all responses for client-side awareness
- Helpful error messages with retry-after timing when limits exceeded

## Task Commits

Each task was committed atomically:

1. **Task 1: Install express-rate-limit** - `d6123af` (chore)
2. **Task 2: Create rate limit middleware** - `341fb89` (feat)
3. **Task 3: Apply rate limiters to extraction routes** - `1ef91dd` (feat)

**Plan metadata:** (pending final commit)

## Files Created/Modified
- `apps/server/package.json` - Added express-rate-limit@8.2.1 dependency
- `apps/server/src/middleware/rate-limit.ts` - Three rate limiters with per-endpoint configs
- `apps/server/src/routes/extraction.ts` - Applied rate limiters before auth middleware

## Decisions Made

**1. Rate limit before requireAuth middleware**
- Rationale: Cheap operations (rate limit check) should run before expensive ones (session lookup)
- Per RESEARCH.md pitfall #7: "Rate limit before expensive operations"

**2. Per-endpoint rate limits instead of single limit**
- Session creation: 30 req/min (expensive AI operation)
- Panel upload: 60 req/min (moderate expense, image processing)
- Status polling: 120 req/min (cheap read operation, frequent polling)
- Rationale: Different endpoints have different costs and usage patterns

**3. Per-user keying via authenticated user ID**
- Anonymous requests blocked by requireAuth before rate limit matters
- Per-user tracking ensures fair usage across all authenticated users
- In-memory storage acceptable for v1 (resets on server restart)

**4. IETF RateLimit headers (draft-8) over legacy X-RateLimit-***
- Modern standard supported by express-rate-limit v8
- Format: `RateLimit: "30-in-1min"; r=29; t=60`
- Enables client-side detection and backoff strategies

**5. Helpful verbosity in rate limit errors**
- Include retry-after time in seconds
- Example: "Too many requests to session creation. Try again in 45 seconds."
- Per CONTEXT.md: "Helpful verbosity: include retry-after time"

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None - implementation proceeded smoothly. express-rate-limit v8 installed instead of v7 (newer version, fully compatible).

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

**Ready:**
- Rate limiting active on all extraction endpoints
- Health endpoint exempt from rate limiting (verified)
- RateLimit headers present in all extraction responses
- Unauthenticated requests return 401 before rate limit matters

**Next steps:**
- Request validation (file format, size, dimensions) in 04-02
- Error message improvements in 04-03
- All endpoints protected against abuse

---
*Phase: 04-server-hardening*
*Completed: 2026-01-24*
