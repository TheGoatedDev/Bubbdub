# Phase 1: Foundation - Context

**Gathered:** 2026-01-24
**Status:** Ready for planning

<domain>
## Phase Boundary

Database schema and authentication system — the server-side infrastructure that all other phases build on. Includes PostgreSQL setup, Better Auth integration with Express, email/password auth, Discord OAuth, email verification, and password reset flows. Auth UI comes in Phase 7 (Web App).

</domain>

<decisions>
## Implementation Decisions

### Email Delivery
- Service: Resend for transactional emails
- Templates: Branded HTML matching Bubbdub identity
- Sender: hello@bubbdub.com (friendlier, invites replies)
- Tone: Playful ("You're in! Time to hear your manga" style)

### Session Behavior
- Duration: 30 days by default
- Multi-device: Allow unlimited concurrent sessions
- "Remember me" checkbox: Yes — checked = 30 days, unchecked = browser session only
- Storage: Cookies (server-managed, automatic with requests)

### User Profile Fields
- Signup collection: Email only (minimal friction)
- Avatars: Default placeholder for email signups, auto-import from Discord if OAuth
- Display name: Optional, can set in account settings later; auto-import from Discord if OAuth
- Email change: Allowed with verification of new email
- Account deletion: Soft delete (mark as deleted, keep data for recovery period)
- Password requirements: Minimum 8 characters + complexity (uppercase, number, or symbol)
- Account linking: Allow linking OAuth to existing email account
- Track signup source: Yes (record whether user signed up via email or Discord)

### Discord OAuth
- Scopes: Email + username + avatar (full profile info)
- Avatar handling: Auto-import Discord avatar as Bubbdub profile picture
- Display name handling: Auto-import Discord username as Bubbdub display name
- OAuth flow: Full page redirect (not popup)

### Claude's Discretion
- Database schema details beyond user fields
- Better Auth configuration specifics
- Email template HTML/CSS design
- Error message wording
- Rate limiting on auth endpoints

</decisions>

<specifics>
## Specific Ideas

- Emails should have personality — match the playful, manga-community vibe
- Discord users get richer profiles automatically (avatar + display name imported)
- Email-only signups can enhance their profile later but aren't blocked by friction at signup

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope

</deferred>

---

*Phase: 01-foundation*
*Context gathered: 2026-01-24*
