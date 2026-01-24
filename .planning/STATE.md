# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-01-24)

**Core value:** Users can read manga and hear dialog spoken aloud without manual effort — the system extracts text from panels and dubs it automatically.
**Current focus:** Phase 1 - Foundation

## Current Position

Phase: 1 of 8 (Foundation)
Plan: 7 of 7
Status: Phase complete
Last activity: 2026-01-24 — Completed 01-07-PLAN.md (Discord OAuth)

Progress: [█████░░░░░] 50%

## Performance Metrics

**Velocity:**
- Total plans completed: 5
- Average duration: 3min
- Total execution time: 0.3 hours

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| 01-foundation | 5/7 | 16min | 3min |

**Recent Trend:**
- Last 5 plans: 4min, 5min, 3min, 2min, 2min
- Trend: Accelerating, high efficiency

*Updated after each plan completion*

## Accumulated Context

### Decisions

Decisions are logged in PROJECT.md Key Decisions table.
Recent decisions affecting current work:

- Server-side AI extraction enables credit system and caching for cost sharing
- Better Auth over Passport.js for modern TypeScript-first auth
- TanStack Router over React Router (user preference)
- Discord-only OAuth for v1 (simpler scope)
- Credits tracked but free in v1 (test flow before payments)
- No extension popup (cleaner UX, all settings in web app)

**From 01-01 (Server Foundation):**
- Made DATABASE_URL optional with default to allow server startup without database (will be required in later plans)
- Did not add express.json() middleware yet - Better Auth needs to be mounted first
- Removed premature database setup (db folder) to align with plan phasing

**From 01-02 (Database Setup):**
- Use text UUIDs with crypto.randomUUID() for primary keys (Better Auth requirement)
- Soft delete pattern with deletedAt timestamp for GDPR compliance
- Track signupSource to distinguish email vs Discord registrations
- drizzle-kit push:pg for dev, generate:pg for production migrations

**From 01-03 (Better Auth Integration):**
- Better Auth mounted before express.json() to preserve raw request body
- 30-day session expiration with 24-hour update age
- Rate limiting at 10 requests per minute on auth endpoints
- Custom user fields (displayName, signupSource, deletedAt) configured in Better Auth

**From 01-04 (Email Infrastructure):**
- Configure JSX compilation in server TypeScript config for React Email templates
- Use playful, approachable tone in email copy per Bubbdub brand
- Inline styles in email templates required for email client compatibility

**From 01-05 (Email Verification):**
- Use void keyword before sendVerificationEmail to prevent timing attacks
- Enable auto sign-in after verification for better UX

**From 01-06 (Password Reset):**
- Password reset uses void keyword to prevent timing attacks (same pattern as email verification)
- All auth email callbacks use void keyword for consistent response times

**From 01-07 (Discord OAuth):**
- Use databaseHooks instead of mapProfileToUser to set custom fields (Better Auth API compatibility)
- Detect OAuth signups by checking user.name presence (set by OAuth, null for email/password)
- Copy Discord username to displayName, set signupSource to 'discord' for OAuth signups

### Pending Todos

None yet.

### Blockers/Concerns

**From 01-02:**
- ⚠️ DATABASE_URL must be configured before auth can function (user setup required)

**From 01-03:**
- ⚠️ BETTER_AUTH_SECRET and BETTER_AUTH_URL must be configured before auth endpoints work (user setup required)
  - Generate secret with: openssl rand -base64 32
  - Set BETTER_AUTH_URL to server URL (e.g., http://localhost:3001)

**From 01-04:**
- ⚠️ RESEND_API_KEY must be configured before email sending works (user setup required)
  - Sign up at resend.com, create API key, verify domain bubbdub.com

**From 01-07:**
- ⚠️ DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET must be configured before Discord OAuth works (user setup required)
  - Create Discord app at https://discord.com/developers/applications
  - Add redirect URI: http://localhost:3001/api/auth/callback/discord

**Resolved:**
- ✅ Server package from 01-01 Express app and health endpoint complete (01-01 done)

## Session Continuity

Last session: 2026-01-24T12:10:55Z
Stopped at: Completed 01-07-PLAN.md
Resume file: None
