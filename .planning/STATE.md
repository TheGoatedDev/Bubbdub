# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-01-24)

**Core value:** Users can read manga and hear dialog spoken aloud without manual effort — the system extracts text from panels and dubs it automatically.
**Current focus:** Phase 5 - Extension Auth Integration

## Current Position

Phase: 5 of 8 (Extension Auth Integration)
Plan: 2 of 6
Status: In progress
Last activity: 2026-01-24 — Completed 05-02-PLAN.md

Progress: [█████████░] 85%

## Performance Metrics

**Velocity:**
- Total plans completed: 19
- Average duration: 2min
- Total execution time: 0.75 hours

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| 01-foundation | 5/7 | 16min | 3min |
| 02-credit-system | 4/4 | 8min | 2min |
| 03-server-api-core | 5/5 | 9min | 2min |
| 04-server-hardening | 3/3 | 7min | 2min |
| 05-extension-auth-integration | 2/6 | 4min | 2min |

**Recent Trend:**
- Last 5 plans: 2min, 3min, 2min, 2min, 2min
- Trend: Consistent high efficiency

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

**From 02-01 (Credit Schema and Service):**
- Integer type for credit amounts (10-100x faster than numeric for whole numbers)
- Cached creditBalance on user table for fast reads, transactions table as source of truth
- Compound index on (user_id, created_at DESC) for efficient transaction queries
- Immutable ledger pattern: transactions are append-only, never modified
- Atomic updates using sql template literal for UPDATE...SET balance = balance - cost
- Rollback pattern: check balance after update, rollback if negative

**From 02-02 (Signup Bonus Integration):**
- Use databaseHooks.user.create.after for signup bonus (user.id required after creation)
- Error isolation: try/catch prevents credit failure from blocking signup
- Auth side effects in after hooks pattern established

**From 02-04 (Cost Preview and Pre-Check):**
- Pre-check balance before starting expensive AI extraction operations
- Post-deduct pattern: credits only deducted after successful extraction
- InsufficientCreditsError includes balance, cost, shortfall for helpful UI messages

**From 03-01 (Chapter Cache Schema):**
- Cache key format: platform:series:chapter (all lowercase) for consistent lookups
- Chapter-level caching (not per-panel) for atomic storage
- JSONB column for extractions array enables flexible nested data storage
- Access tracking (accessCount, lastAccessed) for future analytics
- No GIN index for this phase since only doing primary key lookups

**From 03-02 (Session Infrastructure):**
- 30-minute session auto-expiration balances UX (enough time for large chapters) and memory management
- Store panel buffers in session Map for faster processing than disk writes
- Single file per request aligns with parallel upload workflow
- 10MB file size limit accommodates high-resolution manga panels

**From 03-03 (Extraction API Routes):**
- Cached chapters return results immediately on session creation (no upload needed)
- 402 Payment Required for insufficient credits with balance details
- Panel buffers stored in session via storePanelData for later processing
- File cleanup in finally block to prevent orphaned files

**From 03-04 (OpenRouter Integration):**
- Use Claude 3.5 Sonnet for vision capability (Mistral 14B lacks vision support)
- Sequential panel extraction respects OpenRouter's 20 req/min rate limit
- Post-deduct credits only after successful extraction (never charge for failed operations)
- Optional OPENROUTER_API_KEY for development flexibility - server starts without it
- SHA-256 image hashing enables cache validation without storing images

**From 03-05 (Complete Extraction Flow):**
- Trigger extraction asynchronously when all panels uploaded (don't block response)
- Deduct 2 credits for cached chapter access immediately on session creation
- Clear panel buffers after extraction completes to free memory
- Extraction errors update session status to 'failed' with error message

**From 04-01 (Rate Limiting):**
- Rate limit before requireAuth middleware (cheap operations first)
- Per-endpoint limits: 30/min session creation, 60/min upload, 120/min status
- Per-user keying via user ID from authenticated session
- IETF RateLimit headers (draft-8) over legacy X-RateLimit-* headers
- In-memory rate limit storage for v1 (acceptable restarts)
- Helpful verbosity in rate limit errors with retry-after timing

**From 04-02 (File Upload Validation):**
- Magic byte validation via file-type prevents MIME spoofing attacks
- Dimension check (4000px max) prevents memory exhaustion during processing
- Reduced file size limit from 10MB to 5MB per roadmap criteria
- HTTP status code mapping: 413 for size, 415 for type, 400 for dimensions
- Defense-in-depth: multer stream rejection + magic bytes + dimension check
- Error messages include actual detected values for helpful debugging

**From 05-01 (Auth Storage Foundation):**
- Use chrome.storage.local for token persistence (survives browser restarts and service worker termination)
- Validate token expiry in getAuthToken() for automatic staleness detection
- Let errors propagate without try/catch for simple storage operations (follows RESEARCH pattern)
- Default 30-day token expiry matches Better Auth server session configuration
- bubbdub_ key prefix for storage namespace isolation

**From 05-02 (Server Bearer Token Support):**
- Better Auth bearer plugin enables Authorization header authentication automatically
- Environment-aware CORS: any chrome-extension:// in development, specific EXTENSION_ID in production
- Keep credentials: true in CORS for cookie-based web app auth to continue working
- Debug logging in development tracks whether auth came from Bearer token or Cookie
- requireAuth middleware works transparently with both auth methods via fromNodeHeaders

### Pending Todos

None yet.

### Blockers/Concerns

**From 01-02:**
- DATABASE_URL must be configured before auth can function (user setup required)

**From 01-03:**
- BETTER_AUTH_SECRET and BETTER_AUTH_URL must be configured before auth endpoints work (user setup required)
  - Generate secret with: openssl rand -base64 32
  - Set BETTER_AUTH_URL to server URL (e.g., http://localhost:3001)

**From 01-04:**
- RESEND_API_KEY must be configured before email sending works (user setup required)
  - Sign up at resend.com, create API key, verify domain bubbdub.com

**From 01-07:**
- DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET must be configured before Discord OAuth works (user setup required)
  - Create Discord app at https://discord.com/developers/applications
  - Add redirect URI: http://localhost:3001/api/auth/callback/discord

**From 03-04:**
- OPENROUTER_API_KEY must be configured before dialog extraction works (user setup required)
  - Sign up at https://openrouter.ai/keys, create API key
  - Server starts without key, but extraction endpoints fail with clear error

**Resolved:**
- Server package from 01-01 Express app and health endpoint complete (01-01 done)
- Credit schema and service from 02-01 complete (migration ready for application)
- Signup bonus integration from 02-02 complete (awards 50 credits on signup)
- Phase 2 Credit System complete (all 4 plans done)
- Phase 3 Server API Core complete (all 5 plans done)
  - Cache schema with JSONB storage
  - Session infrastructure with auto-expiration
  - Three extraction API endpoints
  - OpenRouter vision integration
  - Complete extraction flow with automatic triggers
- Phase 4 Server Hardening complete (all 3 plans done)
  - Rate limiting with per-endpoint limits (30/60/120 req/min)
  - File validation with magic bytes and dimensions
  - Strict Zod schemas with whitespace rejection
  - Enhanced error middleware with correct HTTP status codes
- 05-01 Auth Storage Foundation complete
  - TypeScript types for auth storage schema
  - Five storage helper functions with automatic expiry validation
  - chrome.storage.local integration with error propagation pattern
- 05-02 Server Bearer Token Support complete
  - Better Auth bearer plugin for Authorization header support
  - CORS configured for chrome-extension:// origins
  - Dual authentication support (cookies for web, Bearer tokens for extension)
  - Debug logging to track auth source

## Session Continuity

Last session: 2026-01-24T18:21:47Z
Stopped at: Completed 05-02-PLAN.md
Resume file: None
