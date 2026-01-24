---
phase: 02-credit-system
plan: 04
subsystem: api
tags: [credits, extraction, pre-check, post-deduct, error-handling]

# Dependency graph
requires:
  - phase: 02-01
    provides: Credit service with deductCredits, getUserBalance, ChapterMetadata
provides:
  - Credit cost constants (4 new, 2 cached)
  - Balance pre-check before expensive operations
  - Cost preview function for UI display
  - InsufficientCreditsError with helpful message
  - Extraction wrapper with credit integration
affects: [phase-3 server-api-core, chapter dubbing API, extension playback trigger]

# Tech tracking
tech-stack:
  added: []
  patterns: [pre-check before expensive operations, post-deduct after successful extraction]

key-files:
  created:
    - apps/server/src/lib/extraction.ts
  modified:
    - apps/server/src/lib/credits.ts

key-decisions:
  - "Pre-check balance before starting expensive AI extraction"
  - "Post-deduct pattern: credits only deducted after successful extraction"
  - "InsufficientCreditsError includes balance, cost, shortfall for helpful UI messages"

patterns-established:
  - "Pre-check: Use checkBalanceForChapter() before dubChapter() to show cost preview"
  - "Post-deduct: Credits deducted only after successful extraction, not before"
  - "Error handling: InsufficientCreditsError thrown before expensive operation starts"

# Metrics
duration: 2min
completed: 2026-01-24
---

# Phase 2 Plan 4: Cost Preview and Pre-Check Summary

**Credit cost preview and balance pre-check with extraction wrapper using post-deduct pattern**

## Performance

- **Duration:** 2 min
- **Started:** 2026-01-24T13:15:00Z
- **Completed:** 2026-01-24T13:17:00Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments
- CREDIT_COSTS constant with NEW_CHAPTER (4) and CACHED_CHAPTER (2)
- getChapterCost() returns appropriate cost based on cache status
- checkBalanceForChapter() returns detailed BalanceCheck with hasEnough, balance, cost, shortfall
- InsufficientCreditsError class with helpful message including CTA to account page
- getChapterCostPreview() for UI to display cost before user commits
- dubChapter() wrapper integrating credit pre-check and post-deduct

## Task Commits

Each task was committed atomically:

1. **Task 1: Add credit cost constants and preview functions** - `baed413` (feat)
2. **Task 2: Create extraction wrapper with credit integration** - `27d0249` (feat)

## Files Created/Modified
- `apps/server/src/lib/credits.ts` - Added CREDIT_COSTS, getChapterCost, checkBalanceForChapter, InsufficientCreditsError
- `apps/server/src/lib/extraction.ts` - New extraction wrapper with credit integration and Phase 3 stubs

## Decisions Made
- Pre-check balance before starting expensive AI extraction operations
- Post-deduct pattern ensures credits only deducted after successful extraction
- InsufficientCreditsError message includes CTA to account page for user guidance
- Stubs for isChapterCached and extractChapterDialogs ready for Phase 3 implementation

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- Cost preview ready for UI integration
- dubChapter() ready for Phase 3 to implement extraction logic
- Pre-check pattern established for all expensive operations
- Stubs clearly marked with TODO comments for Phase 3 implementation

---
*Phase: 02-credit-system*
*Completed: 2026-01-24*
