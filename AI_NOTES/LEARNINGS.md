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

---

### [2026-01-22] Auto-Scroll Uses Existing Panel Bounds and onPanelChange Callback

**What:** Auto-scroll to current panel during playback leverages existing infrastructure without modifying PlaybackController.

**Context:** Needed to keep the currently playing panel visible as playback progresses through a chapter.

**Why it matters:** PlaybackController already had `onPanelChange` callback defined but unused. Panels already have accurate `bounds.y` position from preloading phase.

**Application:**
- The `onPanelChange` callback in PlaybackController fires when moving between panels via `next()` or `previous()`
- Auto-scroller checks if panel is already visible before scrolling (avoids unnecessary scroll for visible panels)
- Uses `window.scrollTo({ behavior: 'smooth' })` for smooth animation
- Centers panel vertically in available viewport (accounting for fixed headers)
- Toggle button on PlaybackUI controls enabled state (purple when active)

**Bug fixes applied (2026-01-23):**
1. **Null check for `panel.bounds`:** Added guard to return early if bounds is undefined
2. **Fixed header detection:** Auto-detects fixed/sticky headers at top of viewport and offsets scroll target
3. **Visibility check accounts for headers:** `isPanelVisible()` now uses header offset to determine true visibility

**Files:**
- `apps/extension/src/content/shared/auto-scroller.ts` — Scroll utility with header detection
- `apps/extension/src/content/shared/playback-ui.ts` — Toggle button UI
- Content scripts — Connect callback and track `autoScrollEnabled` state

---

### [2026-01-22] Panel Index Stability with Lazy-Loaded Images

**What:** Panel indices based on DOM query order are unreliable when images lazy-load as user scrolls.

**Context:** Webtoon and other manga sites use lazy loading - images only load when scrolled into view. If user starts mid-page, panels detected later get indices that don't match document order.

**Why it matters:** Playback order must match reading order (top to bottom) regardless of when panels are detected.

**Application:**
1. Use `bounds.y` (vertical document position) for sorting, not detection order
2. Generate panel IDs using position hash instead of index: `${platform}-${srcHash}-${posHash}`
3. Use binary search insertion to maintain queue order when panels are added dynamically
4. For guaranteed ordering, preload entire chapter by auto-scrolling before detection

**Example:**
```typescript
// Sort by document position (top to bottom)
panels.sort((a, b) => a.bounds.y - b.bounds.y);

// Reassign indices based on sorted order
panels.forEach((panel, sortedIndex) => {
  panel.index = sortedIndex;
});
```

---

### [2026-01-22] Web Speech API "canceled" Error is Expected Behavior

**What:** SpeechSynthesisUtterance's `onerror` fires with `event.error === 'canceled'` when `speechSynthesis.cancel()` is called.

**Context:** TTS error logs appeared in console during normal playback operations like stopping or skipping to next dialog.

**Why it matters:** This is not an actual error - it's the expected result of calling `stop()`. Treating it as an error clutters logs and can cause confusing rejection of promises.

**Application:**
```typescript
utterance.onerror = (event) => {
  // "canceled" is expected when stop() is called - not an actual error
  if (event.error === 'canceled') {
    this.status = 'idle';
    resolve();
    return;
  }
  // Handle actual errors...
};
```

**Important caveat:** When TTS is canceled and the promise resolves, any code awaiting the speak function will continue. If that code auto-advances to the next item, you'll get double-advancement (once from the external cancel trigger, once from the auto-advance). Use a flag like `isIntentionallyStopping` to prevent this.

---

### [2026-01-23] Chrome TTS First-Utterance Bug and Voice Loading

**What:** Chrome's Web Speech API sometimes fails to play the first utterance, and `speechSynthesis.getVoices()` may return empty on first call.

**Context:** TTS showed `speaking: true` after `speak()` but `onstart` never fired and no audio played.

**Why it matters:** Without addressing these Chrome quirks, the first dialog in a chapter won't play, creating a confusing user experience.

**Root causes identified:**
1. **Voice not loaded yet:** `speechSynthesis.getVoices()` returns empty array until `voiceschanged` event fires
2. **First utterance bug:** Chrome sometimes needs a "warmup" utterance before real speech works
3. **Voice URI mismatch:** If the stored voice URI doesn't match any available voice, utterance has no voice set and may fail silently

**Application:**

```typescript
// 1. Warmup the TTS engine early in initialization
async warmup(): Promise<void> {
  // Wait for voices to load
  let voices = speechSynthesis.getVoices();
  if (voices.length === 0) {
    await new Promise<void>((resolve) => {
      speechSynthesis.addEventListener('voiceschanged', () => resolve(), { once: true });
      setTimeout(resolve, 100); // Fallback if already loaded
    });
  }

  // Silent warmup utterance
  const warmup = new SpeechSynthesisUtterance('');
  warmup.volume = 0;
  speechSynthesis.speak(warmup);
  speechSynthesis.cancel();
}

// 2. Fallback to browser default if voice URI not found
const voice = voices.find(v => v.voiceURI === assignment.voice.voiceURI);
if (!voice) {
  const defaultVoice = voices.find(v => v.default) || voices[0];
  if (defaultVoice) utterance.voice = defaultVoice;
}
```

**Files modified:**
- `packages/shared/src/core/tts-engine.ts` — Added `warmup()` method and voice fallback
- `packages/shared/src/core/voice-manager.ts` — Fixed fake default voice issue
- Content scripts — Call `warmup()` during initialization

---

### [2026-01-22] Preventing Double-Advance When Canceling Async Operations

**What:** When an async operation (like TTS) can be externally canceled, auto-advance logic must check whether the cancellation was intentional.

**Context:** PlaybackController was racing through the dialog queue because:
1. `next()` called `stopFn()` to cancel TTS
2. TTS resolved its promise on cancel
3. The awaiting `playCurrentDialog()` saw state as 'playing' and called `next()` again
4. This caused a double-advance that quickly exhausted the queue

**Why it matters:** Any async controller pattern with cancel-and-advance logic needs to distinguish between "completed naturally" vs "canceled externally".

**Application:**
```typescript
private isIntentionallyStopping = false;

async next() {
  this.isIntentionallyStopping = true;  // Signal intentional stop
  this.stopFn?.();
  // ... advance logic ...
  await this.playCurrentDialog();
}

private async playCurrentDialog() {
  this.isIntentionallyStopping = false;  // Reset at start
  // ...
  await this.speakFn(dialog);

  // Only auto-advance if NOT intentionally stopped
  if (this.state === 'playing' && !this.isIntentionallyStopping) {
    await this.next();
  }
}
```

---

### [2026-01-23] Promise.race Timeout Cleanup Pattern

**What:** When using `Promise.race` with a timeout promise, the `setTimeout` must be explicitly cleared regardless of which promise wins.

**Context:** LLM service was leaking timeout handlers because the timeout promise's `setTimeout` was never cleared when the LLM promise resolved first.

**Why it matters:** Orphaned timeout handlers accumulate in the service worker, eventually causing memory pressure and crashes after extended use.

**Application:**
```typescript
// WRONG - timeout leaks when llmPromise wins
const timeoutPromise = new Promise((_, reject) => {
  setTimeout(() => reject(new Error('Timeout')), 60000);
});
const result = await Promise.race([llmPromise, timeoutPromise]);

// CORRECT - always clear timeout
const timeoutState = { id: undefined };
const timeoutPromise = new Promise((_, reject) => {
  timeoutState.id = setTimeout(() => reject(new Error('Timeout')), 60000);
});
try {
  const result = await Promise.race([llmPromise, timeoutPromise]);
  if (timeoutState.id) clearTimeout(timeoutState.id);
  return result;
} catch (error) {
  if (timeoutState.id) clearTimeout(timeoutState.id);
  throw error;
}
```

---

### [2026-01-23] Singleton Initialization for Service Workers

**What:** Service worker initialization functions should use a singleton promise pattern to prevent multiple initialization attempts.

**Context:** Extension service worker had multiple paths that could trigger `initialize()`: `chrome.runtime.onInstalled`, module-scope call, and message handler fallback. This created multiple OpenRouter instances.

**Why it matters:** Multiple initialization creates duplicate resources, inconsistent state, and memory accumulation in long-running service workers.

**Application:**
```typescript
// In index.ts
let initializationPromise: Promise<boolean> | null = null;

export async function ensureInitialized(): Promise<boolean> {
  if (initializationPromise) return initializationPromise;
  initializationPromise = llmService.initialize();
  return initializationPromise;
}

// In LLMService class - belt-and-suspenders
private isInitializing = false;
private isInitialized = false;

async initialize(): Promise<boolean> {
  if (this.isInitialized) return true;
  if (this.isInitializing) {
    while (this.isInitializing) {
      await new Promise(r => setTimeout(r, 50));
    }
    return this.isInitialized;
  }
  // ... initialization logic
}
```

---

### [2026-01-23] MutationObserver Pause During Playback

**What:** MutationObserver callbacks that trigger scroll or DOM changes should be pauseable to prevent feedback loops.

**Context:** Observer detected panel changes → called `debouncedDetect()` → triggered scroll to panel → caused more DOM changes → runaway loop on sites with lazy loading.

**Why it matters:** Feedback loops between observers and DOM manipulation can freeze the page or exhaust memory.

**Application:**
```typescript
// Return controls object instead of just cleanup function
export function observePanels(...): ObserverControls {
  let isPaused = false;

  const debouncedDetect = () => {
    if (isPaused) return;  // Skip if paused
    // ... detection logic
  };

  return {
    cleanup: () => { /* ... */ },
    pause: () => { isPaused = true; },
    resume: () => { isPaused = false; },
  };
}

// In content script
this.playbackController = new PlaybackController({
  onStateChange: (state) => {
    if (state === 'playing') {
      this.observerControls?.pause();
    } else {
      this.observerControls?.resume();
    }
  },
});
```

---

### [2026-01-23] Content Script Initialization Guards for HMR

**What:** Content scripts need global window flags to prevent multiple initializations during development.

**Context:** CRXJS Vite plugin's HMR can re-inject content scripts multiple times per page load in dev mode. Each injection created duplicate class instances, UI elements, and event listeners.

**Why it matters:** Multiple initializations cause:
- Duplicate "Start Dubbing" buttons
- Memory bloat from duplicate instances
- Confusing console logs (6+ "content script loaded" messages)
- Potential race conditions between instances

**Application:**
```typescript
// Use a unique flag per content script
const INIT_FLAG = '__BUBBDUB_WEBTOON_INITIALIZED__';

if ((window as unknown as Record<string, boolean>)[INIT_FLAG]) {
  console.log('[Bubbdub] Already initialized, skipping');
} else {
  (window as unknown as Record<string, boolean>)[INIT_FLAG] = true;

  const content = new WebtoonContent();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => content.initialize());
  } else {
    content.initialize();
  }
  window.addEventListener('unload', () => content.destroy());
}
```

**Notes:**
- Use `as unknown as Record<string, boolean>` to avoid TypeScript errors with window property assignment
- Each platform content script needs its own unique flag name
- This is primarily a dev-mode issue but the guard is harmless in production

---

### [2026-01-23] Two-Pass Pattern for Cross-Panel Data Consistency

**What:** When processing items in parallel but needing cross-item consistency, use a two-pass approach: extract in parallel, then aggregate and refine.

**Context:** Panel dialog extraction runs in parallel for speed, but characters identified in one panel can't reference information from other panels. This caused the same character to get different names and voices.

**Why it matters:** Parallel processing prevents sequential context passing. But waiting for LLM responses sequentially is too slow. Two-pass gives both speed and consistency.

**Application:**
```typescript
// Pass 1: Parallel extraction, store results
await processPanelsParallel(panels, (panel) => {
  const extraction = await extractDialog(panel);
  parser.storeExtraction(panel.index, extraction);
}, { concurrency: 5 });

// Pass 2: Aggregate and refine (single LLM call)
const aggregated = parser.aggregateCharacterData();
const refinement = await refineCharacters(aggregated);

// Apply refinement to stored extractions
parser.applyNameMapping(refinement.nameMapping);

// Build final output with consistent data
for (const panel of panels) {
  const extraction = parser.getPanelExtractions().get(panel.index);
  // extraction now has canonical names applied
}
```

**Key patterns:**
1. Store intermediate results during parallel phase
2. Aggregate after parallel phase completes
3. Single refinement call processes all aggregated data
4. Apply refinement back to stored results
5. Build final output from refined data

**Trade-offs:**
- Additional LLM call for refinement (cost)
- Extra memory for storing all extractions
- Worth it when consistency across items matters more than marginal latency

---

### [2026-01-23] Browser TTS Voices Don't Distinguish Characters

**What:** Browser TTS voices are not different enough to create the illusion of distinct characters speaking.

**Context:** Built elaborate multi-character voice assignment system with gender/age detection and voice mapping. Tested with actual TTS playback.

**Why it matters:** Technical complexity should serve user experience. When the underlying technology can't deliver the intended effect, the complexity becomes pure overhead.

**Observations:**
- Browser TTS voices (especially English ones) sound fundamentally similar
- Pitch/rate modulation creates "same person speaking faster" not "different person"
- Users can't tell which character is speaking from voice alone
- The 5-10s refinement pass added latency with no perceptible UX benefit

**Application:**
1. **Prototype the end experience early:** Don't build elaborate pipelines before testing whether the final output achieves the goal
2. **Question hidden assumptions:** We assumed "different voice parameters = distinguishable characters" — wrong
3. **Measure complexity vs. value:** Multi-character system was ~1000 lines + 1 extra LLM call. Value: near zero.
4. **User control > auto-magic:** Single user-selected voice is simpler and users actually prefer choosing their preferred narrator

**What we kept:** Speaker names still display in the playback UI ("Mia: Hello!"), giving context without relying on voice differentiation.

**Lesson:** When the underlying technology (browser TTS) has fundamental limitations, engineering cleverness can't overcome them. Simplify and provide user control instead.
