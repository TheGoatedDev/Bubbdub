---
phase: 01-foundation
plan: 07
subsystem: auth
tags: [better-auth, discord-oauth, oauth2, authentication]

# Dependency graph
requires:
  - phase: 01-03
    provides: Better Auth integration with email/password authentication
  - phase: 01-02
    provides: Database schema with user table and signupSource field
provides:
  - Discord OAuth provider configured in Better Auth
  - Database hooks to import Discord profile data on signup
  - Automatic signupSource tracking for OAuth vs email signups
  - Account linking enabled for existing email users
affects: [02-ui, account-management, profile-settings]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Database hooks pattern for setting custom fields during user creation"
    - "OAuth signup detection via user.name presence"

key-files:
  created: []
  modified:
    - apps/server/src/auth/index.ts

key-decisions:
  - "Use databaseHooks instead of mapProfileToUser to set custom fields (Better Auth API compatibility)"
  - "Detect OAuth signups by checking user.name presence (set by OAuth, null for email/password)"
  - "Copy Discord username to displayName, set signupSource to 'discord' for OAuth signups"

patterns-established:
  - "databaseHooks.user.create.before pattern for customizing user data on creation"

# Metrics
duration: 2min
completed: 2026-01-24
---

# Phase 1 Plan 7: Discord OAuth Summary

**Discord OAuth configured with automatic profile import (username → displayName, signupSource tracking)**

## Performance

- **Duration:** 2 min
- **Started:** 2026-01-24T12:08:56Z
- **Completed:** 2026-01-24T12:10:55Z
- **Tasks:** 3 (combined into 1 commit)
- **Files modified:** 1

## Accomplishments
- Discord OAuth provider integrated with Better Auth
- User profile data automatically imported (avatar, username)
- signupSource tracked as 'discord' for OAuth signups, 'email' for password signups
- Account linking enabled for existing email users to connect Discord

## Task Commits

All tasks completed in a single implementation commit:

1. **Combined tasks 1-3: Discord OAuth implementation** - `34a8fcf` (feat)
   - Discord provider configuration with client credentials
   - databaseHooks to set displayName from Discord username
   - signupSource detection based on user.name presence

**Plan metadata:** (will be committed separately)

## Files Created/Modified
- `apps/server/src/auth/index.ts` - Added Discord OAuth provider and database hooks for profile import

## Decisions Made

**1. Use databaseHooks instead of mapProfileToUser**
- Better Auth's mapProfileToUser has strict typing that doesn't allow custom fields
- TypeScript error: "Type 'displayName' does not exist in type User"
- Solution: Use databaseHooks.user.create.before to set custom fields after Better Auth processes base user data
- This is the recommended Better Auth pattern for custom user fields

**2. Detect OAuth signups by user.name presence**
- OAuth flows set user.name from provider (Discord username)
- Email/password signups leave user.name as null initially
- Hook checks `!!user.name` to determine if signup is OAuth or email
- Sets signupSource accordingly: 'discord' for OAuth, 'email' for password

**3. Environment variables already configured in 01-05**
- DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET were added to env.ts in plan 01-05
- .env.example also documented in 01-05
- No changes needed for Task 1 (already complete)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed TypeScript error with mapProfileToUser**
- **Found during:** Task 2 (Configure Discord provider)
- **Issue:** Plan suggested using mapProfileToUser to set custom fields (displayName, signupSource), but Better Auth's TypeScript types don't allow custom fields in mapProfileToUser return value. Error: "Property 'displayName' does not exist in type User"
- **Fix:** Removed mapProfileToUser function, implemented databaseHooks.user.create.before instead. This is the correct Better Auth pattern for setting custom fields during user creation.
- **Files modified:** apps/server/src/auth/index.ts
- **Verification:** Server typecheck passes with no errors
- **Committed in:** 34a8fcf (Task 2 commit)

**2. [Rule 1 - Bug] Changed image null to undefined**
- **Found during:** Task 2 (TypeScript validation)
- **Issue:** mapProfileToUser returned `image: null` but Better Auth expects `image: string | undefined`
- **Fix:** Changed to `undefined` to match Better Auth's type signature (before removing mapProfileToUser entirely)
- **Files modified:** apps/server/src/auth/index.ts
- **Verification:** TypeScript error resolved
- **Committed in:** 34a8fcf (combined with main fix)

---

**Total deviations:** 2 auto-fixed (2 bugs from incorrect Better Auth API usage)
**Impact on plan:** Deviations necessary to fix TypeScript errors. Achieved same functionality using correct Better Auth API pattern.

## Issues Encountered

**Better Auth API documentation**
- Plan referenced mapProfileToUser for setting custom fields, but this doesn't work with Better Auth's TypeScript types
- Resolved by using databaseHooks pattern instead, which is the documented approach for custom user fields
- The databaseHooks approach is actually cleaner: separates OAuth provider config from user customization logic

## User Setup Required

**External services require manual configuration.** Discord OAuth will not work until user completes setup:

**Discord Developer Portal:**
1. Go to https://discord.com/developers/applications
2. Create New Application (or select existing)
3. Go to OAuth2 section
4. Copy Client ID → DISCORD_CLIENT_ID in .env
5. Copy Client Secret → DISCORD_CLIENT_SECRET in .env
6. Add redirect URI: `http://localhost:3001/api/auth/callback/discord`

**Environment variables needed:**
- DISCORD_CLIENT_ID (from Discord Developer Portal)
- DISCORD_CLIENT_SECRET (from Discord Developer Portal)

**Verification:**
- Start server with `pnpm dev`
- OAuth flow endpoint: GET `/api/auth/sign-in/social?provider=discord`
- Should redirect to Discord authorization page
- After auth, Discord callback at `/api/auth/callback/discord` creates user account

## Next Phase Readiness

**Ready:**
- Discord OAuth flow configured and type-safe
- Profile import logic in place (avatar, username)
- signupSource tracking functional
- Account linking enabled for existing users

**Blockers:**
- ⚠️ DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET must be configured (user setup required)
- Without credentials, OAuth redirect will fail with "Missing client ID" error

**Concerns:**
- None - implementation follows Better Auth best practices

---
*Phase: 01-foundation*
*Completed: 2026-01-24*
