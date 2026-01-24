# Architecture

**Analysis Date:** 2026-01-24

## Pattern Overview

**Overall:** Multi-layered Chrome extension with shared library pattern

**Key Characteristics:**
- **Monorepo structure** with Turborepo + pnpm workspaces for code sharing and build orchestration
- **Separation of concerns** across extension contexts: background service worker, content scripts, popup/options UI
- **Shared types and core logic** in `@bubbdub/shared` package for consistency across extension components
- **Message-based communication** between service worker and content scripts via Chrome messaging API
- **Event-driven playback controller** with callback hooks for external orchestration (TTS, UI updates, auto-scroll)

## Layers

**Presentation Layer (UI):**
- Purpose: User interaction and feedback for playback controls and settings
- Location: `apps/extension/src/popup/`, `apps/extension/src/options/`, `apps/extension/src/content/shared/playback-ui.ts`
- Contains: React components for popup, options page, and in-page playback UI overlay
- Depends on: Shared types, storage API, messaging layer
- Used by: End users for playback control and configuration

**Content Script Layer:**
- Purpose: Panel detection, image capture, and user interaction on manga/manhwa pages
- Location: `apps/extension/src/content/`
- Contains: Platform-specific implementations (Webtoon, Tapas, MangaDex), shared utilities (panel-detector, chapter-preloader, playback-ui)
- Depends on: Shared types, messaging layer, storage API, dialog parser, playback controller
- Used by: Browser to detect panels and coordinate playback on supported sites

**Background Service Worker Layer:**
- Purpose: API calls to LLM, image fetching, message routing, and state management
- Location: `apps/extension/src/background/`
- Contains: LLM service (OpenRouter integration), message handler, initialization logic
- Depends on: Shared types, storage API
- Used by: Content scripts for dialog extraction and configuration retrieval

**Shared Core Layer:**
- Purpose: Reusable business logic, types, and schemas shared across all extension components
- Location: `packages/shared/src/`
- Contains: PlaybackController, TTSEngine, DialogParser, Zod schemas, TypeScript interfaces
- Depends on: Zod for validation only
- Used by: All extension components (content scripts, background, UI)

## Data Flow

**Panel Detection and Dialog Extraction:**

1. Content script loads on manga site (e.g., `webtoon/index.ts`)
2. User clicks "Start Dubbing" button
3. Chapter preloader auto-scrolls page to trigger lazy-loaded images
4. Panel detector queries DOM and extracts panel info (position, image URL)
5. Panels sent to parallel processor with concurrency limit (default: 5)
6. Each panel's image URL sent to background service worker via `requestDialogExtractionByUrl()`
7. Service worker fetches image blob (with declarativeNetRequest Referer header)
8. Image converted to base64 and sent to OpenRouter vision LLM (Ministral 14B)
9. LLM returns structured dialog extraction, validated by Zod schema
10. DialogParser processes extraction and caches character data
11. Extracted dialogs added to PlaybackController queue via binary search insertion (maintains order)

**Playback Flow:**

1. PlaybackUI created and attached to page DOM
2. User clicks play button, PlaybackUI calls `playbackController.play()`
3. PlaybackController notifies callbacks: `onStateChange('playing')`, `onPanelChange(currentPanel)`
4. Auto-scroller receives `onPanelChange` callback, scrolls current panel into view if enabled
5. MutationObserver paused to prevent feedback loops during scroll
6. PlaybackController retrieves current dialog via `getCurrentDialog()`
7. TTSEngine speaks dialog via Web Speech API
8. When TTS finishes, `playCurrentDialog()` auto-advances via `next()` unless intentionally stopped
9. `next()` triggers MutationObserver resume and `onPanelChange` callback for next panel
10. Progress UI updated via `getProgress()` callback

**State Management:**

- PlaybackController manages playback state (idle, playing, paused)
- Panel and dialog indices tracked for navigation and progress display
- TTSEngine manages TTS state and voice assignment
- Storage API (chrome.storage.local) persists settings: selected voice, API key
- MutationObserver pause/resume state prevents race conditions

## Key Abstractions

**PlaybackController:**
- Purpose: Orchestrates playback sequence across panels and dialogs
- Examples: `packages/shared/src/core/playback-controller.ts`
- Pattern: Callback-based event system with injectable TTS speak/stop functions
- Responsibilities: Queue management, state transitions, progress tracking, binary-search insertion for dynamic panel addition

**TTSEngine:**
- Purpose: Wraps Web Speech API with warmup logic and error handling
- Examples: `packages/shared/src/core/tts-engine.ts`
- Pattern: Callback hooks for start, end, pause, resume, error, boundary events
- Responsibilities: Voice selection, utterance queue, emotion-based rate/pitch modulation, Chrome TTS quirk workarounds

**DialogParser:**
- Purpose: Validates and processes LLM extraction results
- Examples: `packages/shared/src/core/dialog-parser.ts`
- Pattern: Schema validation with Zod, character caching, line sorting
- Responsibilities: Parse raw LLM JSON, validate schema, update character cache, sort dialog by reading order

**PanelDetector:**
- Purpose: Finds panels on supported manga sites via CSS selectors
- Examples: `apps/extension/src/content/shared/panel-detector.ts`
- Pattern: Factory function returns detector object with platform-specific configuration
- Responsibilities: DOM query, bounding box calculation, position-based panel ID generation, visibility checking

**ChapterPreloader:**
- Purpose: Ensures all panels are loaded before extraction by controlled scrolling
- Examples: `apps/extension/src/content/shared/chapter-preloader.ts`
- Pattern: Coroutine with progress callbacks and loading overlay
- Responsibilities: Auto-scroll page, yield for image lazy-loading, detect new panels, show progress UI

**PlaybackUI:**
- Purpose: In-page overlay with playback controls and status display
- Examples: `apps/extension/src/content/shared/playback-ui.ts`
- Pattern: DOM manipulation without framework, event delegation, state synchronization
- Responsibilities: Render controls, handle clicks, update status/speaker/dialog text, toggle auto-scroll, prevent page interaction

## Entry Points

**Content Script Entry (Webtoon):**
- Location: `apps/extension/src/content/webtoon/index.ts`
- Triggers: Page load on `https://www.webtoons.com/*/viewer*`
- Responsibilities:
  1. Initialize guard (check window flag to prevent HMR re-injection)
  2. Create WebtoonContent instance
  3. Set up panel detector and observer
  4. Register message listener for background responses
  5. Create "Start Dubbing" button in page UI
  6. Initialize PlaybackUI and TTSEngine
  7. Handle playback state changes (pause observer during play)

**Background Service Worker Entry:**
- Location: `apps/extension/src/background/index.ts`
- Triggers: Extension install/update, module scope, message receive
- Responsibilities:
  1. Set up message listener (delegates to message-handler.ts)
  2. Initialize LLM service on install/update (singleton pattern)
  3. Initialize LLM on startup if API key configured
  4. Handle extension icon click (currently no-op with popup)

**Options Page Entry:**
- Location: `apps/extension/src/options/index.tsx`
- Triggers: User clicks "Options" on extension management page
- Responsibilities:
  1. Render form for API key input
  2. Render voice selection dropdown (populated from speechSynthesis.getVoices())
  3. Render test button to preview selected voice
  4. Save settings to chrome.storage.local

**Popup Entry:**
- Location: `apps/extension/src/popup/index.tsx`
- Triggers: User clicks extension icon (if popup enabled)
- Responsibilities:
  1. Display extension status and quick actions
  2. Link to options page for configuration

## Error Handling

**Strategy:** Layered error handling with graceful degradation

**Patterns:**

1. **LLM Service Errors** (`llm-service.ts`):
   - Wraps API call in `Promise.race()` with timeout (60s)
   - Caches extractions to serve stale data on repeated failures
   - Returns structured error with `DialogExtractionError` type
   - Message handler sends error response back to content script

2. **Image Fetch Errors** (`llm-service.ts`):
   - Timeout: 30s abort, returns timeout error
   - CORS/403: Returns descriptive error (CDN issue)
   - Size: Validates blob size before encoding (10MB max)
   - FileReader: Validates result type before resolving

3. **Message Handling Errors** (`message-handler.ts`):
   - Validates payload structure before processing
   - Checks API key initialization before attempting extraction
   - Sends `ErrorMessage` type with specific error codes (NOT_CONFIGURED, INVALID_PAYLOAD, etc.)

4. **Panel Detection Errors** (`panel-detector.ts`):
   - Empty selector result: Returns empty array (no panels found)
   - Invalid bounding box: Filters out elements with zero dimensions
   - Platform selector mismatch: Falls back to alternate selectors (e.g., `.viewer_img` if `#_imageList` fails)

5. **Playback Errors** (`playback-controller.ts`):
   - Empty queue: Returns sensible defaults for progress
   - Null panel/dialog: Guard checks before access
   - TTS not available: Falls back to silent mode (no speech)

## Cross-Cutting Concerns

**Logging:** Console-based with `[Bubbdub]` prefix for all log messages. Helps identify extension logs during dev tools inspection. No persistent logging or remote telemetry.

**Validation:** Two-layer validation strategy:
1. TypeScript types for compile-time safety
2. Zod schemas for runtime validation of LLM responses

**Authentication:** Single OpenRouter API key stored in `chrome.storage.local`. No browser-based auth flow. User manually configures in options page.

**Memory Management:**
- LLM extraction cache limited to 100 entries with LRU eviction
- MutationObserver explicitly cleaned up on content script destroy
- PlaybackUI event listeners attached via event delegation where possible
- Timeout handlers in Promise.race always cleared (try/finally pattern)

**Concurrency Control:**
- Parallel panel processing limited to 5 concurrent requests (prevents API rate limiting)
- PlaybackController uses `isProcessingPlayback` flag to prevent concurrent playback operations
- Service worker singleton pattern prevents multiple LLM instances

**Safety Against Feedback Loops:**
- MutationObserver pause/resume prevents observer → scroll → DOM change → observer cycle
- Auto-advance flag (`isIntentionallyStopping`) prevents double-advance when TTS is canceled
- Content script init guard prevents duplicate instances during HMR in dev mode

---

*Architecture analysis: 2026-01-24*
