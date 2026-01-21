# Decisions Log

Record of significant architectural and implementation decisions.

---

### [2026-01-20] Use declarativeNetRequest for CDN Referer Headers

**Context:** Service worker fetch requests to image CDNs (pstatic.net for Webtoon) were returning 403 Forbidden because the CDN checks the Referer header to prevent hotlinking.

**Options:**
1. Set Referer header in fetch() — Chrome ignores this as a "forbidden header"
2. Fetch in content script — CORS blocks due to wildcard Allow-Origin + credentials
3. Use declarativeNetRequest — Browser adds headers at network level

**Decision:** Use `declarativeNetRequest` with static rules in `public/rules/referer-rules.json`

**Reasoning:** declarativeNetRequest modifies requests at the browser network layer before they're sent, unlike fetch() headers which Chrome may ignore. This is the only reliable way to add Referer headers from a service worker.

**Outcome:** 403 errors resolved, images now fetch successfully with 200 status.

---

### [2026-01-20] Fetch Images in Service Worker, Not Content Script

**Context:** Need to get manga panel images to send to vision LLM. Content scripts can see images but have CORS restrictions.

**Options:**
1. Canvas capture in content script — Blocked by "tainted canvas" CORS error
2. Fetch in content script — Blocked by CORS (CDN returns `Access-Control-Allow-Origin: *` which conflicts with credentials)
3. Fetch in service worker — Has host_permissions, not subject to same CORS rules

**Decision:** Fetch images in background service worker, content script sends only the URL.

**Reasoning:** Service workers with proper `host_permissions` can make cross-origin requests without CORS restrictions. The content script sends the image URL to background, which fetches and converts to base64.

**Outcome:** Successfully bypasses CORS for all supported CDNs.

---

### [2026-01-20] Use Vercel AI SDK with Zod Structured Output

**Context:** Need to extract dialog from manga panels in a structured format for playback.

**Options:**
1. Raw API calls with manual JSON parsing
2. Vercel AI SDK with `generateText` + manual parsing
3. Vercel AI SDK with `generateObject` + Zod schema

**Decision:** Use `generateObject` with Zod schema (`DialogExtractionSchema`)

**Reasoning:**
- Automatic schema validation ensures LLM output matches expected format
- Type safety with TypeScript inference from Zod
- OpenRouter provider supports structured output via @openrouter/ai-sdk-provider

**Outcome:** Reliable structured extraction with full type safety.

---

### [2026-01-20] Turborepo Monorepo with Shared Package

**Context:** Need to share types and core logic between extension components.

**Options:**
1. Single package with all code
2. Separate repos with npm publishing
3. Monorepo with workspace package

**Decision:** Turborepo with pnpm workspaces, `@bubbdub/shared` internal package

**Reasoning:**
- Types shared between content scripts, background, popup, options
- Core modules (VoiceManager, TTSEngine, PlaybackController) reusable
- tsup builds shared package, extension imports via `workspace:*`

**Outcome:** Clean separation of concerns with full type sharing.

---

### [2026-01-20] Default to Ministral 14B Model

**Context:** Need a vision model for dialog extraction via OpenRouter.

**Options:**
1. Gemini Flash — Fast but model IDs were incorrect initially
2. GPT-4o — High quality but expensive
3. Ministral 14B — User preference, good balance

**Decision:** Default to `mistralai/ministral-14b-2512`, configurable in options

**Reasoning:** User specified this model. Options page allows switching to other vision models (Gemini, Claude, GPT-4o).

**Outcome:** Configurable with sensible default.
