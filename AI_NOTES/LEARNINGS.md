# Learnings

Technical insights and discoveries worth preserving.

---

### [2026-01-20] Full Pipeline Verified End-to-End

**What:** The complete Bubbdub pipeline works: panel detection → image fetch → LLM extraction → dialog queue.

**Context:** Tested on Webtoon's "Killer Peter" chapter 1.

**Why it matters:** Confirms all the CORS workarounds, model configuration, and messaging between extension contexts work together correctly.

**Verified flow:**
1. Content script detects visible panels via `#_imageList img` selector
2. Panel URLs sent to service worker via Chrome messaging
3. Service worker fetches images (declarativeNetRequest adds Referer header)
4. Images converted to base64 and sent to OpenRouter (Ministral 14B)
5. Zod-validated dialog extraction returned
6. Dialogs added to playback queue
7. TTS ready to speak extracted dialog

**Key metrics observed:**
- Image fetch: 200 OK, ~90-120KB per panel
- Blob conversion successful
- LLM returns structured dialog extraction

---

### [2026-01-20] Chrome Service Workers Can't Set Referer Header via Fetch

**What:** The `Referer` header is a "forbidden header name" that Chrome ignores when set via `fetch()` headers or the `referrer` option in certain contexts.

**Context:** Attempting to fetch images from Webtoon's CDN (pstatic.net) from the extension service worker.

**Why it matters:** CDNs commonly check Referer to prevent hotlinking. Without it, requests return 403 Forbidden.

**Application:** Use `declarativeNetRequest` instead — it modifies requests at the network level before Chrome's header restrictions apply.

**Example:**
```json
// rules/referer-rules.json
{
  "id": 1,
  "action": {
    "type": "modifyHeaders",
    "requestHeaders": [{
      "header": "Referer",
      "operation": "set",
      "value": "https://www.webtoons.com/"
    }]
  },
  "condition": {
    "urlFilter": "*://*.pstatic.net/*",
    "resourceTypes": ["xmlhttprequest", "image"]
  }
}
```

---

### [2026-01-20] Content Script Fetch vs Service Worker Fetch

**What:** Content scripts and service workers have different CORS behaviors even in the same extension.

**Context:** Trying to fetch CDN images for LLM processing.

**Why it matters:** Content scripts inherit some page context but still face CORS restrictions. Service workers with `host_permissions` bypass CORS entirely.

**Application:**
- Content script: Subject to CORS, can't use credentials with wildcard Allow-Origin
- Service worker: With host_permissions, makes requests without CORS preflight
- Canvas capture: Blocked by "tainted canvas" if image is cross-origin

**Best approach:** Always fetch cross-origin resources in the service worker with proper host_permissions.

---

### [2026-01-20] OpenRouter Model ID Format

**What:** OpenRouter model IDs follow a specific format that differs from the provider's native format.

**Context:** Initial model ID `google/gemini-flash-1.5` returned 404.

**Why it matters:** Wrong model IDs cause silent failures with unhelpful error messages.

**Application:** Always verify model IDs on OpenRouter's model list. Common patterns:
- `google/gemini-2.0-flash-001` (not `gemini-flash-2.0`)
- `anthropic/claude-3-5-sonnet-20241022` (includes date)
- `mistralai/ministral-14b-2512`

---

### [2026-01-20] CRXJS Vite Plugin Dev Mode Setup

**What:** CRXJS requires specific Vite server configuration for HMR to work with Chrome extensions.

**Context:** Dev server connection errors when loading extension.

**Why it matters:** Without proper config, extension won't connect to Vite's HMR server.

**Application:**
```typescript
// vite.config.ts
server: {
  port: 5173,
  strictPort: true,
  hmr: {
    port: 5173,
  },
}
```

Also add `http://localhost:5173/*` to `host_permissions` in manifest.

---

### [2026-01-20] Manifest V3 Permission Changes Require Extension Reload

**What:** Changing `permissions` or `host_permissions` in manifest.json requires removing and re-adding the extension, not just clicking "Update".

**Context:** Added `declarativeNetRequest` permission but changes didn't take effect.

**Why it matters:** Permission changes are security-sensitive and don't auto-update.

**Application:** When adding new permissions during development:
1. Go to `chrome://extensions`
2. Remove the extension
3. Load unpacked again

Or toggle off and on in development.
