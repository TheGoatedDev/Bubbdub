# External Integrations

**Analysis Date:** 2026-01-24

## APIs & External Services

**Vision LLM:**
- OpenRouter - Multi-model LLM API for dialog extraction from manga/manhwa panels
  - SDK/Client: `@openrouter/ai-sdk-provider` 0.7.5
  - API Client: Initialized in `apps/extension/src/background/llm-service.ts`
  - Auth: OpenRouter API key stored in `chrome.storage.local` (`bubbdub_api_key`)
  - Models accessed: Mostly `mistralai/ministral-14b-2512` (default), configurable to any OpenRouter vision model
  - Rate limits: Subject to OpenRouter's per-user rate limits and API quotas
  - Call pattern: HTTP POST with base64-encoded panel images and Zod-validated schema constraints

**Model Details:**
- Default model: `mistralai/ministral-14b-2512` (set in `apps/extension/src/lib/storage.ts`)
- Model must support vision/image input capability
- LLM timeout: 60 seconds per API call (hardcoded in `llm-service.ts`)
- Request headers: Custom `X-Title: Bubbdub` header for API tracking

## Data Storage

**Databases:**
- Not used - No backend database

**Browser Local Storage:**
- Chrome `chrome.storage.local` API
  - Connection: Native Chrome API, no configuration needed
  - Data stored locally on user's machine (not cloud)
  - Keys stored:
    - `bubbdub_api_key` - OpenRouter API key (sensitive)
    - `bubbdub_model` - Selected model ID
    - `bubbdub_selected_voice` - User's TTS voice preference
    - `bubbdub_playback` - Playback settings (autoPlay, volume, rate)
  - Storage access: `apps/extension/src/lib/storage.ts` provides wrapper API
  - Concurrency safety: Uses mutex pattern in `storage.ts` to prevent race conditions

**Cache:**
- In-memory LRU cache in service worker (100 item limit)
- Located: `apps/extension/src/background/llm-service.ts`
- Purpose: Avoid re-processing identical panel images (keys are panel IDs)
- Lifecycle: Cleared on service worker restart

**File Storage:**
- Local filesystem only - Extension publishes to Chrome Web Store (not relevant to runtime)
- Network requests to CDN image servers (managed by content scripts and service worker)
- Image fetch: Bypasses CORS using service worker + declarativeNetRequest

## Authentication & Identity

**Auth Provider:**
- Custom implementation (none)

**API Key Management:**
- OpenRouter API key provided by user in options page
- Stored in `chrome.storage.local` via `apps/extension/src/lib/storage.ts`
- Validation: Must be non-empty string
- Removal: User can clear via options UI
- Fallback: If missing, LLM service initialization fails gracefully, user is prompted to add key

**No User Accounts:**
- Extension is single-user per browser profile
- No authentication/authorization required
- No user tracking or telemetry

## Monitoring & Observability

**Error Tracking:**
- None - Logging only to browser console

**Logs:**
- Browser console (developer tools)
- Prefixed with `[Bubbdub]` for easy filtering
- Logged events:
  - LLM API calls (model, image data length)
  - Image fetch operations (URL, status, blob size)
  - Storage operations (get/set success/failure)
  - Panel detection (count, bounds)
  - TTS playback lifecycle (speaking, paused, stopped)
- Log level: Info and Error only (no debug level filtering)

## CI/CD & Deployment

**Hosting:**
- Chrome Web Store (for public releases)
- Local unpacked loading during development
- No cloud deployment

**CI Pipeline:**
- None - Currently manual builds
- Potential: Turbo build cache and task orchestration set up, but no GitHub Actions/similar

**Build Process:**
1. Run `pnpm build` from root
2. Turbo orchestrates: `@bubbdub/shared` build (tsup) → `@bubbdub/extension` build (Vite)
3. Output: `apps/extension/dist/` contains unpacked extension ready for loading

## Environment Configuration

**Required env vars:**
- None for runtime - All config is in `chrome.storage.local`
- Development: OpenRouter API key must be set via options page before use

**Secrets location:**
- Chrome extension storage (encrypted by browser)
- Not in `.env` files (no backend)
- `apps/extension/src/lib/storage.ts` - Storage wrapper with error handling

**No .env file support:**
- Extension runtime doesn't use environment variables
- Vite build uses only `process.env.NODE_ENV` (standard Vite behavior)

## Webhooks & Callbacks

**Incoming:**
- None - Extension doesn't expose any endpoints

**Outgoing:**
- None - Extension makes only unidirectional API requests to OpenRouter

**Chrome Messaging:**
- Internal communication between content scripts ↔ service worker
- Messages defined in `apps/extension/src/background/message-handler.ts`
- Not webhooks, but internal extension IPC
- Supports: Panel image URLs, dialog extractions, control commands

## Cross-Platform Content Detection

**Supported Sites:**
- Webtoon (`https://www.webtoons.com/*/viewer*`)
  - Panel selector: `#_imageList img`
  - CDN: `*.pstatic.net` (requires Referer header)
  - Content script: `apps/extension/src/content/webtoon/index.ts`

- Tapas (`https://tapas.io/episode/*`)
  - Panel selector: `.js-episode-article img`
  - CDN: `*.tapas.io` (requires Referer header)
  - Content script: `apps/extension/src/content/tapas/index.ts`

- MangaDex (`https://mangadex.org/chapter/*`)
  - Panel selector: `.reader-main img`
  - CDN: `uploads.mangadex.org` (requires Referer header)
  - Content script: `apps/extension/src/content/mangadex/index.ts`

**Network Interception:**
- Manifest V3 `declarativeNetRequest` permission
- Rule set: `apps/extension/public/rules/referer-rules.json`
- Rules inject `Referer` header for each site's CDN to prevent 403 hotlink blocking
- Applied at network level before Chrome's header restrictions (workaround for forbidden header issue)

## API Rate Limiting

**OpenRouter:**
- Subject to user's OpenRouter account limits
- No built-in backoff or retry logic (caller must implement)
- LLM timeout: 60 seconds per request (aborts if exceeded)
- Image fetch timeout: 30 seconds per image
- Concurrent requests: No explicit limit in code (implicit via content script flow)

## Data Flow Security

**Image Processing:**
1. Content script fetches image URLs from page DOM
2. Content script sends URL to service worker via Chrome messaging
3. Service worker fetches image (declarativeNetRequest adds Referer)
4. Service worker converts blob to base64 data URL
5. Service worker sends base64 to OpenRouter API
6. LLM processes image server-side, returns text extraction
7. Extraction cached in-memory and returned to content script
8. Content script queues dialog for playback

**No Sensitive Data in Logs:**
- API key not logged
- Full image data not logged (only length)
- Dialog text logged (expected, user-visible data)

**No Backend Persistence:**
- No data sent to any server except OpenRouter (for LLM processing)
- All results stay in browser storage
- Cache cleared on service worker restart
- User can clear OpenRouter API key anytime

---

*Integration audit: 2026-01-24*
