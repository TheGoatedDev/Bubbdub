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

---

### [2026-01-22] User-Triggered Chapter Preloading for Consistent Panel Indexing

**Context:** Panels detected dynamically during scroll had inconsistent indices based on detection order rather than document position. This caused playback order issues when user started mid-page.

**Options:**
1. Auto-preload on page load — Could be slow/intrusive for users who don't want dubbing
2. Sort panels by Y position on detection — Still has issues with lazy-loaded images not yet in DOM
3. User-triggered preload with loading overlay — User clicks "Start Dubbing", system scrolls page to trigger lazy loading, then detects all panels

**Decision:** User-triggered preloading via "Start Dubbing" button with loading overlay

**Reasoning:**
- Respects user intent (no auto-scroll without consent)
- Guarantees all panels are loaded before indexing
- Panel IDs now use Y-position hash instead of detection order
- Panels sorted by `bounds.y` after detection ensures correct document order
- Binary search insertion in playback queue maintains order for dynamically detected panels

**Outcome:** Panels reliably indexed top-to-bottom regardless of user's initial scroll position.

**Files Changed:**
- `apps/extension/src/content/shared/chapter-preloader.ts` (NEW)
- `apps/extension/src/content/shared/panel-detector.ts` (sort + position-based IDs)
- `packages/shared/src/core/playback-controller.ts` (ordered insertion)
- `apps/extension/src/content/webtoon/index.ts` (preloader integration)
- `apps/extension/src/content/tapas/index.ts` (preloader integration)
- `apps/extension/src/content/mangadex/index.ts` (preloader integration)

---

### [2026-01-22] Parallel Dialog Extraction for Faster Loading

**Context:** Sequential panel processing via `for...await` meant each panel waited for LLM API response before starting the next. With 30+ panels, this created significant wait time.

**Options:**
1. Sequential processing — Simple but slow (N * avg_time)
2. Promise.all — Fast but could overwhelm API with 30+ concurrent requests
3. Concurrency-limited parallel — Balance between speed and API load

**Decision:** Use concurrency-limited parallel processing with default limit of 5 concurrent requests.

**Reasoning:**
- Binary search insertion in `PlaybackController.addToQueue()` already maintains order regardless of completion order
- 5 concurrent requests balances speed improvement vs API rate limits
- Each panel is processed independently — no meaningful "previous dialog" context when processing in parallel

**Outcome:** Loading time reduced from roughly `N * avg_time` to `N/5 * avg_time` for N panels.

**Files Changed:**
- `apps/extension/src/content/shared/parallel-processor.ts` (NEW) — Concurrency-limited executor
- `apps/extension/src/content/webtoon/index.ts` — Use parallel processing, remove context
- `apps/extension/src/content/tapas/index.ts` — Use parallel processing, remove context
- `apps/extension/src/content/mangadex/index.ts` — Use parallel processing, remove context

---

### [2026-01-23] Extension Stability Fixes (Memory Leaks, Race Conditions)

**Context:** Extension was experiencing bricking issues after extended use. Root causes identified: timeout handler memory leaks, double service worker initialization, MutationObserver feedback loops, and PlaybackController race conditions.

**Issues Fixed:**

1. **Timeout Handler Memory Leak** (`llm-service.ts`)
   - `setTimeout` in Promise.race was never cleared when LLM promise resolved first
   - Fix: Wrap in try/finally to always clear timeout

2. **Service Worker Double Initialization** (`index.ts`, `llm-service.ts`)
   - Two paths called `llmService.initialize()`: onInstalled listener AND module-scope call
   - Message handler also called `initialize()` on every request if not ready
   - Fix: Singleton `ensureInitialized()` function + `isInitializing`/`isInitialized` guards

3. **MutationObserver Feedback Loop** (`panel-detector.ts`)
   - Observer → `debouncedDetect()` → scroll events → more DOM changes → loop
   - Fix: Added `pause()`/`resume()` methods to `ObserverControls`
   - Content scripts pause observer during playback, resume when stopped

4. **PlaybackController Race Condition** (`playback-controller.ts`)
   - `addToQueue()` modified `currentPanelIndex` while `playCurrentDialog()` was awaiting
   - Fix: Added `isProcessingPlayback` lock flag
   - `addToQueue()` index adjustment now checks flag before modifying

5. **Premature onPanelChange in play()** (`playback-controller.ts`)
   - `onPanelChange` was called in `play()`, triggering auto-scroller immediately
   - This caused scroll events that could trigger MutationObserver
   - Fix: Removed `onPanelChange` from `play()` — only fires on actual panel transitions via `next()`/`previous()`

**Files Changed:**
- `apps/extension/src/background/llm-service.ts` — Timeout cleanup + init guards
- `apps/extension/src/background/index.ts` — Singleton ensureInitialized()
- `apps/extension/src/background/message-handler.ts` — Use ensureInitialized()
- `apps/extension/src/content/shared/panel-detector.ts` — ObserverControls with pause/resume
- `packages/shared/src/core/playback-controller.ts` — isProcessingPlayback lock, removed onPanelChange from play()
- `apps/extension/src/content/webtoon/index.ts` — Pause observer during playback
- `apps/extension/src/content/tapas/index.ts` — Pause observer during playback
- `apps/extension/src/content/mangadex/index.ts` — Pause observer during playback

---

### [2026-01-23] Fix Cached Initialization Promise and Content Script Multi-Loading

**Context:** Two bugs discovered during browser testing:
1. API key added after first load wasn't recognized until extension reload
2. Content scripts loading 6+ times per page in dev mode

**Bug #1: Cached Initialization Promise**

**Problem:** `ensureInitialized()` cached the initialization promise even when it failed (no API key). Once `false` was cached, all subsequent attempts returned the cached failure.

**Fix:** Clear the cached promise when initialization fails, allowing retries:
```typescript
export async function ensureInitialized(): Promise<boolean> {
  if (initializationPromise) return initializationPromise;
  initializationPromise = llmService.initialize();
  const result = await initializationPromise;
  if (!result) initializationPromise = null; // Allow retry on failure
  return result;
}
```

**Bug #2: Content Script Multiple Loading**

**Problem:** CRXJS HMR in dev mode can re-inject content scripts multiple times. Each injection created new instances, causing duplicate UI elements and resource waste.

**Fix:** Add global window flag guard at module initialization:
```typescript
const INIT_FLAG = '__BUBBDUB_WEBTOON_INITIALIZED__';
if ((window as unknown as Record<string, boolean>)[INIT_FLAG]) {
  console.log('[Bubbdub] Already initialized, skipping');
} else {
  (window as unknown as Record<string, boolean>)[INIT_FLAG] = true;
  // ... initialization code
}
```

**Files Changed:**
- `apps/extension/src/background/llm-service.ts` — Clear promise on failure
- `apps/extension/src/content/webtoon/index.ts` — Init guard
- `apps/extension/src/content/tapas/index.ts` — Init guard
- `apps/extension/src/content/mangadex/index.ts` — Init guard

---

### [2026-01-23] Fix Duplicate Dialog Detection During Playback

**Context:** During playback testing, dialogs were being repeated 3-5 times. Console showed the same text being spoken on consecutive panel indices (e.g., panelIdx 1, 2, 3 all saying the same thing).

**Root Cause:** Panel IDs included an incrementing counter (`panelIdCounter++`) for uniqueness, so the same image would get different IDs each time the MutationObserver detected it:
- First detection: `webtoon-ok0413-1330-261`
- Second detection: `webtoon-ok0413-1330-521` (same image, different counter)

The `processedPanels.has(panel.id)` check never caught duplicates because the ID was always new.

**Fix:** Track processed images by their source URL (without query params) instead of by panel ID:

```typescript
// Before (broken)
private processedPanels = new Set<string>();
// Check: if (this.processedPanels.has(panel.id)) return false;
// Add: this.processedPanels.add(panel.id);

// After (fixed)
private processedPanelUrls = new Set<string>();
// Check:
const urlWithoutQuery = panel.src.split('?')[0];
if (this.processedPanelUrls.has(urlWithoutQuery)) return false;
// Add:
this.processedPanelUrls.add(urlWithoutQuery);
```

**Why URL instead of panel ID:** The image URL uniquely identifies the content. Query params are stripped because CDNs may add cache-busting params. The panel ID includes position and counter which change on re-detection.

**Files Changed:**
- `apps/extension/src/content/webtoon/index.ts`
- `apps/extension/src/content/tapas/index.ts`
- `apps/extension/src/content/mangadex/index.ts`

---

### [2026-01-23] Two-Pass Character Assignment System

**Context:** Each panel was analyzed in isolation. The same character might be called "blonde girl" in panel 1 and "Mia" in panel 5, resulting in fragmented voice assignments (same character gets different voices) and no ability to correlate characters across panels.

**Options:**
1. Single pass with context — Pass previous dialog as context to each panel, but parallel processing makes this ineffective
2. Post-processing heuristics — Try to merge similar names after extraction, but unreliable
3. Two-pass with LLM refinement — Extract all panels first, then use LLM to identify unique characters and create canonical name mappings

**Decision:** Implement two-pass character assignment system.

**Architecture:**
```
[Preload Chapter]
       ↓
[Pass 1: Parallel extract with scene context]
       ↓
[Aggregate all character data]
       ↓
[Pass 2: LLM refines and maps names]
       ↓
[Apply name mapping, rebuild voice assignments]
       ↓
[Playback]
```

**Pass 1 Changes:**
- Enhanced prompt to request scene context (location, mood)
- Request character positions (left/center/right)
- Request gender and age estimation
- Request aliases for characters

**Pass 2 Implementation:**
- New `CharacterRefinementService` sends aggregated character data to LLM
- LLM identifies unique characters, chooses canonical names
- Returns `nameMapping` object: `{ "blonde girl": "Mia", "protagonist": "Mia", ... }`
- DialogParser applies mapping to all stored extractions
- VoiceManager rebuilt with refined character data

**Reasoning:** Same character now gets consistent voice throughout chapter regardless of how they're initially identified in different panels.

**Files Changed:**
- `packages/shared/src/schemas/dialog.schema.ts` — Enhanced with sceneContext, CharacterPosition, Gender, AgeCategory
- `packages/shared/src/schemas/character-refinement.schema.ts` — NEW: Pass 2 schemas
- `packages/shared/src/core/dialog-parser.ts` — Added aggregation methods
- `apps/extension/src/background/llm-service.ts` — Enhanced Pass 1 prompt
- `apps/extension/src/background/character-refinement-service.ts` — NEW: Pass 2 logic
- `apps/extension/src/background/message-handler.ts` — Added REFINE_CHARACTERS handler
- `apps/extension/src/lib/messaging.ts` — Added requestCharacterRefinement
- `packages/shared/src/types/messages.ts` — Added message types
- `packages/shared/src/types/dialog.ts` — Updated types
- `apps/extension/src/content/webtoon/index.ts` — Two-pass flow
- `apps/extension/src/content/tapas/index.ts` — Two-pass flow
- `apps/extension/src/content/mangadex/index.ts` — Two-pass flow

---

### [2026-01-23] Remove Multi-Character Voice System, Use Single Voice

**Context:** The two-pass character assignment system added complexity but provided limited value. Browser TTS voices don't sound different enough to distinguish characters meaningfully, and the Pass 2 LLM call added latency and cost without clear user benefit.

**Options:**
1. Keep multi-character system — Complex, expensive, questionable UX value
2. Simplify to single user-selected voice — Simple, fast, user has control
3. Remove TTS entirely — Defeats the purpose of the extension

**Decision:** Remove multi-character features entirely; use single user-selected voice for all dialog.

**Reasoning:**
- Browser TTS voices are fundamentally similar — pitch/rate modulation doesn't create distinct "characters"
- Pass 2 LLM refinement cost ~5-10s and 1000+ tokens per chapter
- Users prefer simplicity: "just read the dialog to me"
- Speaker names still displayed in playback UI for context
- User can select preferred voice in options page

**Changes:**

**Deleted files:**
- `apps/extension/src/background/character-refinement-service.ts` — Pass 2 LLM refinement
- `packages/shared/src/schemas/character-refinement.schema.ts` — Pass 2 schemas
- `packages/shared/src/core/voice-manager.ts` — Multi-voice assignment logic

**Simplified files:**
- `packages/shared/src/schemas/dialog.schema.ts` — Removed VoiceType, Gender, AgeCategory, CharacterPosition, VisibleCharacter, SceneContext schemas
- `packages/shared/src/types/dialog.ts` — Simplified Character interface (removed suggestedVoiceType, aliases, gender, estimatedAge)
- `packages/shared/src/types/voice.ts` — Removed VoicePreferences interface
- `packages/shared/src/types/messages.ts` — Removed REFINE_CHARACTERS message type
- `packages/shared/src/core/dialog-parser.ts` — Removed aggregateCharacterData() and applyNameMapping()
- `apps/extension/src/background/llm-service.ts` — Simplified prompt (no voiceType, gender, age, positions, sceneContext)
- `apps/extension/src/background/message-handler.ts` — Removed handleRefineCharacters
- `apps/extension/src/lib/messaging.ts` — Removed requestCharacterRefinement
- `apps/extension/src/lib/storage.ts` — Replaced getVoicePreferences/setVoicePreferences with getSelectedVoice/setSelectedVoice

**Content scripts (all three):**
- Removed VoiceManager instantiation
- Removed Pass 2 orchestration (requestCharacterRefinement, applyNameMapping)
- Added getSelectedVoice() helper using storage.getSelectedVoice()
- Added createVoiceAssignment() using single selectedVoice for all speakers

**Options page:**
- Added voice selection dropdown populated from speechSynthesis.getVoices()
- Added Test button to preview selected voice
- Saves selection via storage.setSelectedVoice()

**What was kept:**
- Speaker names in DialogLine for subtitle display ("Mia: Hello!")
- Emotion detection for rate/pitch modulation
- Reading order for playback sequence
- TTSEngine and PlaybackController (simplified voice handling)

**Outcome:** ~1000 lines of code removed. No Pass 2 LLM call. Faster startup, lower cost, simpler mental model for users.
