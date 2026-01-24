# Phase 5: Extension Auth Integration - Context

**Gathered:** 2026-01-24
**Status:** Ready for planning

<domain>
## Phase Boundary

Extension can authenticate users with the Bubbdub server. This includes obtaining tokens, storing credentials, syncing auth state with the web app, and providing appropriate UX for different auth states. Creating the web app itself (login page, settings page) is Phase 7.

</domain>

<decisions>
## Implementation Decisions

### Auth Flow UX
- Login initiates by opening web app login page in new tab
- Minimal feedback during auth — just opens the tab, no loading states in extension
- If user closes tab without logging in, extension stays logged out silently (no error shown)
- Single account only — no multi-account support
- Different destinations by auth state:
  - Logged out → login page
  - Logged in → dashboard/home page

### Visual Indicators
- Logged in: default icon colors (logo will be provided later)
- Logged out: greyed-out icon
- No badge text, just icon appearance difference

### Token Handling
- Store auth token in chrome.storage.local (persists across browser restarts)
- Silent refresh in background when token expires
- If refresh fails (revoked, deleted account):
  - Grey out icon
  - Clear stored token
  - Show error notification to user

### State Sync
- Web app notifies extension on both login AND logout (same mechanism)
- Verify stored token on browser startup
- All browser windows/instances sync immediately when auth state changes

### Icon Click Behavior
- Left-click behavior by state:
  - Logged out → opens login page in new tab
  - Logged in → opens dashboard/home in new tab
- Always opens new tab (doesn't try to focus existing web app tabs)
- Right-click context menu with: Logout, Settings, Account

### Claude's Discretion
- Exact mechanism for web app → extension communication (messaging vs polling vs content script)
- Token refresh implementation details
- How to implement cross-window sync (chrome.storage events likely)

</decisions>

<specifics>
## Specific Ideas

- Icon should use "default colors" when logged in, "greyed out" when logged out — actual logo assets coming later
- User wants both visual feedback (greyed icon) AND notification when refresh fails — don't make them guess why it stopped working

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope

</deferred>

---

*Phase: 05-extension-auth-integration*
*Context gathered: 2026-01-24*
