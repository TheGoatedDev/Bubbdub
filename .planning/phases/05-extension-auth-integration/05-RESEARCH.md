# Phase 5: Extension Auth Integration - Research

**Researched:** 2026-01-24
**Domain:** Chrome Extension Manifest V3 Authentication & Browser API Integration
**Confidence:** HIGH

## Summary

Chrome Extension Manifest V3 provides robust APIs for authentication integration including chrome.storage for token persistence, chrome.action for icon state management, chrome.tabs for navigation, chrome.contextMenus for right-click menus, chrome.alarms for background token refresh, and chrome.notifications for user alerts. The recommended approach uses chrome.storage.local for token persistence (survives browser restarts), chrome.storage.onChanged listeners for cross-window sync, content scripts as a bridge for web app → extension communication, and chrome.alarms API for periodic token refresh tasks.

Better Auth (the project's auth library) uses cookie-based session management by default, but also supports Bearer token authentication via the bearer plugin and JWT tokens via the jwt plugin. For Chrome extensions making API requests to a separate server, the extension cannot rely on HTTP-only cookies in the traditional way due to cross-origin restrictions. The recommended pattern is to store session tokens in chrome.storage.local and include them in Authorization headers for API requests.

**Primary recommendation:** Use chrome.storage.local to persist session/auth tokens, implement web app → content script → service worker communication bridge for login/logout sync, use chrome.alarms for token refresh checks (30-second minimum interval), and dynamically update icon appearance via chrome.action.setIcon() based on stored auth state.

## Standard Stack

### Core Chrome Extension APIs

| API | Version | Purpose | Why Standard |
|-----|---------|---------|--------------|
| chrome.storage | MV3 | Token persistence & cross-window sync | Persists across browser restarts, available to all extension contexts, designed for extension data |
| chrome.action | MV3 | Icon state management & click handling | Replaced browserAction in MV3, supports dynamic icon updates |
| chrome.tabs | MV3 | Opening web app in new tabs | Core tab management API, no special permissions needed |
| chrome.contextMenus | MV3 | Right-click menu on extension icon | Standard pattern for extension action menus |
| chrome.alarms | MV3 | Periodic background tasks | Only reliable timer API for service workers (setTimeout/setInterval unreliable) |
| chrome.runtime | MV3 | Message passing between extension contexts | Foundation for extension communication patterns |
| chrome.notifications | MV3 | User notifications for auth errors | System-level notifications with "notifications" permission |

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| Better Auth Client | Latest | Session management & auth API calls | Already in project stack, provides authClient.getSession() |
| Better Auth Bearer Plugin | Latest | Bearer token authentication | Alternative to cookie-based auth for API requests |
| Better Auth JWT Plugin | Latest | JWT token generation | If explicit JWT tokens needed for server API |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| chrome.storage.local | IndexedDB | IndexedDB more complex, storage.local simpler for key-value pairs |
| chrome.storage.local | chrome.storage.session | session clears on browser restart, local persists |
| chrome.alarms | setInterval/setTimeout | Timers cancelled when service worker terminates (unreliable) |
| Content script bridge | chrome.runtime.sendMessage with externally_connectable | Cannot send FROM extension TO web page, only receives |

**Installation:**
```bash
# Better Auth client already installed in project
# No additional Chrome APIs needed - all built into browser
```

## Architecture Patterns

### Recommended Project Structure
```
apps/extension/src/
├── background/           # Service worker (auth state manager)
│   ├── index.ts         # Main service worker entry
│   ├── auth-manager.ts  # Token storage, refresh, validation
│   └── icon-manager.ts  # Dynamic icon state updates
├── content/             # Content scripts (already exist)
│   └── auth-bridge.ts   # NEW: Web app → extension message bridge
├── lib/
│   └── auth-client.ts   # Better Auth client configuration
└── types/
    └── storage.ts       # TypeScript types for chrome.storage data
```

### Pattern 1: Token Storage & Retrieval

**What:** Store authentication tokens in chrome.storage.local with TypeScript type safety

**When to use:** On login, logout, token refresh, browser startup verification

**Example:**
```typescript
// Source: Chrome Storage API - https://developer.chrome.com/docs/extensions/reference/api/storage

// Define storage schema
interface AuthStorage {
  authToken: string | null;
  tokenExpiry: number | null;
  isAuthenticated: boolean;
}

// Store token on login
async function storeAuthToken(token: string, expiresIn: number): Promise<void> {
  const expiry = Date.now() + (expiresIn * 1000);
  await chrome.storage.local.set({
    authToken: token,
    tokenExpiry: expiry,
    isAuthenticated: true
  });
}

// Retrieve token
async function getAuthToken(): Promise<string | null> {
  const result = await chrome.storage.local.get(['authToken', 'tokenExpiry']);

  // Check if token exists and hasn't expired
  if (result.authToken && result.tokenExpiry > Date.now()) {
    return result.authToken;
  }

  return null;
}

// Clear token on logout
async function clearAuthToken(): Promise<void> {
  await chrome.storage.local.remove(['authToken', 'tokenExpiry', 'isAuthenticated']);
}
```

### Pattern 2: Cross-Window State Synchronization

**What:** Use chrome.storage.onChanged listener to sync auth state across all extension contexts

**When to use:** Service worker, popup (if added later), content scripts all need real-time auth state

**Example:**
```typescript
// Source: Chrome Storage API - https://developer.chrome.com/docs/extensions/reference/api/storage

// Listen for auth state changes in service worker
chrome.storage.onChanged.addListener((changes, namespace) => {
  if (namespace === 'local' && changes.isAuthenticated) {
    const newAuthState = changes.isAuthenticated.newValue;

    // Update icon based on new auth state
    updateIconForAuthState(newAuthState);

    console.log('Auth state changed:', newAuthState);
  }
});

// This fires whenever ANY extension context modifies storage
// Enables seamless synchronization across service worker, content scripts, popup
```

### Pattern 3: Web App to Extension Communication Bridge

**What:** Content script bridges window.postMessage from web app to chrome.runtime.sendMessage to service worker

**When to use:** Web app needs to notify extension of login/logout events

**Example:**
```typescript
// Source: Chrome Message Passing - https://developer.chrome.com/docs/extensions/develop/concepts/messaging

// Content script (auth-bridge.ts) - runs on web app pages
window.addEventListener('message', (event) => {
  // CRITICAL: Validate origin to prevent injection attacks
  if (event.origin !== 'https://yourdomain.com') {
    return;
  }

  // Validate message structure
  if (event.data.type === 'BUBBDUB_AUTH_EVENT') {
    // Forward to service worker
    chrome.runtime.sendMessage({
      type: 'AUTH_STATE_CHANGED',
      isAuthenticated: event.data.isAuthenticated,
      token: event.data.token
    });
  }
});

// Web app sends message
window.postMessage({
  type: 'BUBBDUB_AUTH_EVENT',
  isAuthenticated: true,
  token: 'session_token_here'
}, 'https://yourdomain.com');

// Service worker receives and updates storage
chrome.runtime.onMessage.addListener((message, sender) => {
  if (message.type === 'AUTH_STATE_CHANGED') {
    storeAuthToken(message.token, 30 * 24 * 60 * 60); // 30 days
  }
});
```

**Security Note:** Content scripts cannot send messages TO web pages, only receive FROM them. This is a Chrome security restriction to prevent malicious extensions from manipulating web pages.

### Pattern 4: Dynamic Icon State Management

**What:** Use chrome.action.setIcon() to switch between colored (logged in) and greyscale (logged out) icons

**When to use:** On auth state changes, browser startup, token refresh failure

**Example:**
```typescript
// Source: Chrome Action API - https://developer.chrome.com/docs/extensions/reference/api/action

async function updateIconForAuthState(isAuthenticated: boolean): Promise<void> {
  const iconPath = isAuthenticated
    ? 'icons/icon-colored.png'  // Default colors
    : 'icons/icon-grey.png';     // Greyscale for logged out

  await chrome.action.setIcon({
    path: {
      '16': `${iconPath}`,
      '32': `${iconPath}`,
      '48': `${iconPath}`,
      '128': `${iconPath}`
    }
  });
}

// Alternative: Generate greyscale dynamically using OffscreenCanvas
async function generateGreyscaleIcon(originalPath: string): Promise<void> {
  const canvas = new OffscreenCanvas(128, 128);
  const ctx = canvas.getContext('2d');

  // Load original icon, convert to greyscale, set via imageData
  // (More complex - prefer pre-made icons for simplicity)
}
```

### Pattern 5: Periodic Token Refresh with chrome.alarms

**What:** Use chrome.alarms API (not setTimeout) for background token refresh checks

**When to use:** Token has expiration, need to refresh before expiry

**Example:**
```typescript
// Source: Chrome Alarms API - https://developer.chrome.com/docs/extensions/reference/api/alarms

// Create alarm on service worker startup
chrome.runtime.onStartup.addListener(async () => {
  // Check if alarm exists (prevents duplicates)
  const alarm = await chrome.alarms.get('token-refresh');
  if (!alarm) {
    // Check token every 30 minutes (minimum is 0.5 minutes = 30 seconds)
    await chrome.alarms.create('token-refresh', {
      periodInMinutes: 30
    });
  }
});

// Listen for alarm events
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'token-refresh') {
    await checkAndRefreshToken();
  }
});

async function checkAndRefreshToken(): Promise<void> {
  const token = await getAuthToken();
  const result = await chrome.storage.local.get(['tokenExpiry']);

  // Refresh if expiring within next hour
  if (result.tokenExpiry && result.tokenExpiry < Date.now() + (60 * 60 * 1000)) {
    try {
      // Call Better Auth refresh endpoint
      const response = await fetch('https://yourserver.com/api/auth/refresh', {
        headers: { 'Authorization': `Bearer ${token}` }
      });

      if (response.ok) {
        const data = await response.json();
        await storeAuthToken(data.token, data.expiresIn);
      } else {
        // Refresh failed - clear token and notify user
        await clearAuthToken();
        showRefreshFailedNotification();
      }
    } catch (error) {
      console.error('Token refresh failed:', error);
      await clearAuthToken();
      showRefreshFailedNotification();
    }
  }
}
```

### Pattern 6: Extension Icon Click Handler

**What:** Use chrome.action.onClicked to open web app based on auth state

**When to use:** User clicks extension icon in toolbar

**Example:**
```typescript
// Source: Chrome Tabs API - https://developer.chrome.com/docs/extensions/reference/api/tabs

chrome.action.onClicked.addListener(async () => {
  const result = await chrome.storage.local.get(['isAuthenticated']);
  const isAuthenticated = result.isAuthenticated || false;

  const url = isAuthenticated
    ? 'https://yourdomain.com/dashboard'  // Logged in → dashboard
    : 'https://yourdomain.com/login';      // Logged out → login page

  // Always open new tab (don't try to focus existing)
  await chrome.tabs.create({ url });
});

// Note: Remove or disable default_popup in manifest.json to use onClicked
```

### Pattern 7: Context Menu for Extension Actions

**What:** Create right-click menu on extension icon with Logout, Settings, Account options

**When to use:** Provide additional actions beyond left-click

**Example:**
```typescript
// Source: Chrome Context Menus API - https://developer.chrome.com/docs/extensions/reference/api/contextMenus

// Create menus on extension install
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'logout',
    title: 'Logout',
    contexts: ['action']  // Shows when right-clicking extension icon
  });

  chrome.contextMenus.create({
    id: 'settings',
    title: 'Settings',
    contexts: ['action']
  });

  chrome.contextMenus.create({
    id: 'account',
    title: 'Account',
    contexts: ['action']
  });
});

// Handle menu clicks
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  switch (info.menuItemId) {
    case 'logout':
      await clearAuthToken();
      // Optionally notify web app of logout
      break;
    case 'settings':
      await chrome.tabs.create({ url: 'https://yourdomain.com/settings' });
      break;
    case 'account':
      await chrome.tabs.create({ url: 'https://yourdomain.com/account' });
      break;
  }
});
```

### Pattern 8: User Notifications for Auth Errors

**What:** Use chrome.notifications to alert user when token refresh fails

**When to use:** Background errors that user needs to know about (refresh failure, session expired)

**Example:**
```typescript
// Source: Chrome Notifications API - https://developer.chrome.com/docs/extensions/reference/api/notifications

async function showRefreshFailedNotification(): Promise<void> {
  await chrome.notifications.create('auth-error', {
    type: 'basic',
    iconUrl: 'icons/icon128.png',
    title: 'Bubbdub Authentication',
    message: 'Your session has expired. Please log in again.',
    priority: 2
  });
}

// Note: Requires "notifications" permission in manifest.json
```

### Anti-Patterns to Avoid

- **Using setTimeout/setInterval in service worker:** Service workers terminate after 30 seconds of inactivity, cancelling timers. Use chrome.alarms instead.
- **Storing tokens in global variables:** Service worker contexts are torn down and recreated. Always use chrome.storage as source of truth.
- **Trusting web page messages without origin validation:** Content scripts must validate event.origin to prevent malicious sites from injecting fake auth messages.
- **Attempting extension → web page messaging:** Chrome security model prevents extensions from sending messages TO web pages (only receiving FROM them).
- **Relying on HTTP-only cookies for cross-origin API requests:** Extensions use chrome-extension:// scheme which is cross-origin to https://. Must use Authorization headers instead.
- **Using chrome.storage.session for auth tokens:** Session storage clears on browser restart. Use chrome.storage.local for persistence.

## Don't Hand-Roll

Problems that look simple but have existing solutions:

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Token expiration checking | Custom setTimeout loops | chrome.alarms API | Service workers terminate unpredictably, timers unreliable |
| Cross-context state sync | Custom event emitters | chrome.storage.onChanged | Built-in, fires across all extension contexts automatically |
| Web page communication | Direct DOM manipulation | window.postMessage with origin validation | Secure, standard pattern, prevents injection attacks |
| Icon generation | Canvas manipulation for greyscale | Pre-made icon files | Simpler, faster, no OffscreenCanvas API complexity |
| Session management | Custom cookie parsing | Better Auth client + storage bridge | Better Auth handles refresh logic, just store tokens |

**Key insight:** Chrome Extensions have limited lifetimes (service workers terminate after 30 seconds of inactivity). Any solution relying on persistent in-memory state or timers will fail. Always use Chrome APIs designed for extension architecture (chrome.alarms, chrome.storage).

## Common Pitfalls

### Pitfall 1: Service Worker Termination Breaking Token Refresh

**What goes wrong:** Using setInterval() or setTimeout() for periodic token refresh. Service worker terminates after 30 seconds of inactivity, cancelling all timers. Token never refreshes.

**Why it happens:** Developers assume service workers behave like traditional background pages (always running). In MV3, service workers are ephemeral.

**How to avoid:** Always use chrome.alarms API for periodic tasks. Alarms persist even when service worker terminates - Chrome wakes the service worker when alarm fires.

**Warning signs:** Token refresh works during active testing but fails hours later when extension idle.

### Pitfall 2: Global Variables Lost on Service Worker Restart

**What goes wrong:** Storing auth state in global variables like `let isAuthenticated = false`. Service worker terminates, state lost, extension forgets user is logged in.

**Why it happens:** Developers treat service workers like Node.js servers (persistent process). Service workers tear down context on inactivity.

**How to avoid:** Use chrome.storage as single source of truth. Always read from storage, never cache in memory long-term.

**Warning signs:** Auth state works during testing but resets unexpectedly after inactivity.

### Pitfall 3: Untrusted Web Page Messages Causing Security Vulnerabilities

**What goes wrong:** Content script accepts messages from any origin without validation. Malicious site sends fake auth messages, tricks extension into thinking user is logged in.

**Why it happens:** Forgetting that content scripts run on ALL matching pages, including compromised or malicious ones.

**How to avoid:** ALWAYS validate `event.origin` in message listeners. Only accept messages from your web app domain.

```typescript
// WRONG - accepts messages from any site
window.addEventListener('message', (event) => {
  chrome.runtime.sendMessage(event.data); // DANGEROUS
});

// RIGHT - validates origin
window.addEventListener('message', (event) => {
  if (event.origin !== 'https://yourdomain.com') return;
  chrome.runtime.sendMessage(event.data);
});
```

**Warning signs:** Extension behaves unexpectedly on third-party sites.

### Pitfall 4: Trying to Send Messages FROM Extension TO Web Page

**What goes wrong:** Attempting `chrome.tabs.sendMessage()` to notify web page of extension state changes. Fails silently or throws errors.

**Why it happens:** Chrome security model prevents extensions from injecting code/messages into web pages. Messages only flow web page → extension, not reverse.

**How to avoid:** Web app must poll extension state or listen for its own storage events. Extension cannot push updates to web app.

**Warning signs:** Web app never receives logout events from extension.

### Pitfall 5: Assuming Cookies Work Across Extension and Web App

**What goes wrong:** Expecting Better Auth HTTP-only cookies to be sent from extension API calls. Cookies don't attach because chrome-extension:// is different origin from https://.

**Why it happens:** Traditional web auth uses cookies automatically sent by browser. Extensions have different security context.

**How to avoid:**
- Extract session token from Better Auth client
- Store in chrome.storage.local
- Include in Authorization header for API requests
- Do NOT rely on automatic cookie attachment

**Warning signs:** API requests return 401 Unauthorized despite user being logged in on web app.

### Pitfall 6: Using chrome.storage.session Instead of chrome.storage.local

**What goes wrong:** Storing auth token in chrome.storage.session. Browser restart clears session storage, user logged out unexpectedly.

**Why it happens:** session storage sounds appropriate for "session tokens". But it's designed for temporary runtime state, not persistent auth.

**How to avoid:** Use chrome.storage.local for auth tokens that should persist across browser restarts.

**Warning signs:** Users complain about being logged out every time they restart browser.

## Code Examples

Verified patterns from official sources:

### Checking and Creating Alarms on Service Worker Startup

```typescript
// Source: Chrome Alarms API - https://developer.chrome.com/docs/extensions/reference/api/alarms

async function checkAlarmState() {
  const alarm = await chrome.alarms.get('token-refresh');
  if (!alarm) {
    await chrome.alarms.create('token-refresh', {
      periodInMinutes: 30
    });
  }
}

// Call on startup to ensure alarm exists
chrome.runtime.onStartup.addListener(checkAlarmState);
chrome.runtime.onInstalled.addListener(checkAlarmState);
```

### Making Authenticated API Requests with Stored Token

```typescript
// Based on Better Auth Bearer Token pattern
// Source: Better Auth Documentation - https://www.better-auth.com/docs/plugins/bearer

async function makeAuthenticatedRequest(endpoint: string) {
  const result = await chrome.storage.local.get(['authToken']);
  const token = result.authToken;

  if (!token) {
    throw new Error('No auth token available');
  }

  const response = await fetch(`https://yourserver.com/api/${endpoint}`, {
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    }
  });

  if (response.status === 401) {
    // Token invalid - clear and notify
    await clearAuthToken();
    showRefreshFailedNotification();
    throw new Error('Unauthorized');
  }

  return response.json();
}
```

### Verifying Token on Browser Startup

```typescript
// Verify stored token is still valid on browser startup

chrome.runtime.onStartup.addListener(async () => {
  const result = await chrome.storage.local.get(['authToken', 'tokenExpiry']);

  // Check if token expired
  if (result.tokenExpiry && result.tokenExpiry < Date.now()) {
    // Token expired - clear it
    await clearAuthToken();
    return;
  }

  // Token exists and hasn't expired - verify with server
  if (result.authToken) {
    try {
      const response = await fetch('https://yourserver.com/api/auth/verify', {
        headers: { 'Authorization': `Bearer ${result.authToken}` }
      });

      if (!response.ok) {
        // Token invalid - clear it
        await clearAuthToken();
      }
    } catch (error) {
      // Network error - keep token, will retry later
      console.error('Token verification failed:', error);
    }
  }
});
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Manifest V2 background pages (persistent) | Manifest V3 service workers (ephemeral) | Chrome 127 (June 2024) | Must use chrome.alarms instead of timers, chrome.storage instead of globals |
| browserAction API | action API | Manifest V3 | Unified API for toolbar icons |
| setTimeout for background tasks | chrome.alarms API | Manifest V3 | Alarms survive service worker termination |
| localStorage in background scripts | chrome.storage API | Manifest V3 | Web Storage API unavailable in service workers |
| HTTP-only cookies for auth | Authorization headers with stored tokens | Ongoing (SameSite policy changes) | Extensions are cross-origin to web apps, cookies don't attach automatically |
| Minimum alarm interval: 1 minute | Minimum alarm interval: 30 seconds | Chrome 120 (Nov 2023) | Better granularity for token refresh |

**Deprecated/outdated:**
- **chrome.browserAction**: Replaced by chrome.action in MV3
- **Background pages with "persistent": true**: No longer supported in MV3
- **Remotely hosted code in extensions**: Blocked in MV3 for security
- **Web Storage API (localStorage/sessionStorage) in service workers**: Not available, use chrome.storage

## Open Questions

Things that couldn't be fully resolved:

1. **Better Auth Session Token Extraction for Extensions**
   - What we know: Better Auth client has `getCookie()` method for extracting session cookies
   - What's unclear: Whether Better Auth's session cookie can be reliably extracted and used as Bearer token, or if we need to enable JWT plugin explicitly
   - Recommendation: Test `authClient.getCookie()` extraction first, fall back to JWT plugin if needed. Better Auth Bearer plugin may be cleaner approach for extension context.

2. **Exact Token Refresh Endpoint in Better Auth**
   - What we know: Better Auth handles session refresh automatically in web contexts
   - What's unclear: Exact endpoint to call for manual token refresh from extension service worker
   - Recommendation: Review Better Auth server routes (apps/server/src/auth/index.ts exports auth.handler) to identify refresh endpoint. May be `/api/auth/session/refresh` or similar.

3. **Optimal Alarm Interval for Token Refresh**
   - What we know: Chrome allows minimum 30-second intervals, Better Auth sessions expire in 30 days (from project code)
   - What's unclear: Best balance between battery/performance and refresh reliability
   - Recommendation: Check token every 6-12 hours (refresh when < 1 day remaining). No need for aggressive checking with 30-day sessions.

## Sources

### Primary (HIGH confidence)

- [Chrome Extensions Message Passing API](https://developer.chrome.com/docs/extensions/develop/concepts/messaging) - Official documentation on extension communication patterns
- [Chrome Storage API](https://developer.chrome.com/docs/extensions/reference/api/storage) - Official documentation on chrome.storage.local vs session, persistence, and onChanged listeners
- [Chrome Extension Service Worker Lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle) - Official documentation on termination conditions and keeping workers alive
- [Chrome Alarms API](https://developer.chrome.com/docs/extensions/reference/api/alarms) - Official documentation on periodic background tasks in service workers
- [Chrome Action API](https://developer.chrome.com/docs/extensions/reference/api/action) - Official documentation on setIcon() and extension toolbar interaction
- [Chrome Context Menus API](https://developer.chrome.com/docs/extensions/reference/api/contextMenus) - Official documentation on right-click menus for extension icons
- [Chrome Notifications API](https://developer.chrome.com/docs/extensions/reference/api/notifications) - Official documentation on system notifications
- [Chrome Tabs API](https://developer.chrome.com/docs/extensions/reference/api/tabs) - Official documentation on creating and managing tabs
- Better Auth Documentation (via Context7 /llmstxt/better-auth_llms_txt) - JWT plugin, Bearer plugin, session management, token refresh patterns

### Secondary (MEDIUM confidence)

- [Auth0 Community: Chrome Extension MV3 Auth Patterns](https://community.auth0.com/t/chrome-extension-manifest-v3-using-auth0-in-a-secure-manner/125433) - Community discussion on secure MV3 auth patterns
- [Firebase Auth in Chrome Extensions](https://firebase.google.com/docs/auth/web/chrome-extension) - Official Firebase guidance on extension auth (pattern applicable to other providers)
- [Chrome Message Passing Security (Duo Security)](https://duo.com/labs/tech-notes/message-passing-and-security-considerations-in-chrome-extensions) - Security analysis of message passing vulnerabilities
- [SameSite Cookie FAQ](https://www.chromium.org/updates/same-site/faq/) - Official Chromium explanation of SameSite cookie policy affecting extensions
- [Chrome Extension Cookie Behavior](https://www.chromium.org/updates/same-site/) - Official documentation on chrome-extension:// scheme and cross-origin cookie restrictions

### Tertiary (LOW confidence)

- Various Medium articles and DEV Community posts on Chrome Extension auth - General patterns and community practices, not authoritative but confirm common approaches

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - All APIs from official Chrome documentation, current as of Jan 2026
- Architecture: HIGH - Patterns verified against Chrome official docs and Better Auth Context7 docs
- Pitfalls: HIGH - Based on known MV3 migration issues documented by Chrome team and community

**Research date:** 2026-01-24
**Valid until:** ~60 days (Chrome Extension APIs stable, Better Auth evolving but backwards compatible)
