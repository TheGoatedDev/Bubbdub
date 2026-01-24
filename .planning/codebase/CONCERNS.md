# Codebase Concerns

**Analysis Date:** 2026-01-24

## Tech Debt

**Panel ID Generation with Counter**
- Issue: `generatePanelId()` in `apps/extension/src/content/shared/panel-detector.ts` uses a global `panelIdCounter` that increments on every call. While this ensures uniqueness, it means the same image detected twice gets different IDs.
- Files: `apps/extension/src/content/shared/panel-detector.ts` (line 34-47)
- Impact: Panel IDs are not stable across page reloads or re-detections. Although duplicate tracking uses URL instead of ID (line 91 in content scripts), relying on a global counter is fragile and makes debugging harder.
- Fix approach: Consider using a stable hash of `platform + URL + Y-position` alone, and accept that position-identical duplicates would be rare. If duplicates are needed for uniqueness, add a deterministic suffix (e.g., timestamp of first detection) rather than a global counter.

**Service Worker Initialization Complexity**
- Issue: Service worker initialization uses both a class-level singleton pattern (`isInitializing`/`isInitialized` flags) and a module-level promise pattern. Initialization happens in three places: `chrome.runtime.onInstalled`, module-scope call, and message handler fallback.
- Files: `apps/extension/src/background/llm-service.ts` (line 123-166), `apps/extension/src/background/index.ts`
- Impact: While the guards prevent double initialization, the three entry points are confusing and make it harder to understand startup order.
- Fix approach: Consolidate to single entry point. Remove module-scope initialization call and rely entirely on `onInstalled` listener or explicit `ensureInitialized()` calls in message handler.

**Type Coercion for Window Flags**
- Issue: Content scripts use `as unknown as Record<string, boolean>` to assign initialization flags to window object (e.g., `__BUBBDUB_WEBTOON_INITIALIZED__`).
- Files: `apps/extension/src/content/webtoon/index.ts`, `apps/extension/src/content/tapas/index.ts`, `apps/extension/src/content/mangadex/index.ts`
- Impact: This bypasses TypeScript type safety entirely. While necessary for the feature, it's a code smell that could mask other issues.
- Fix approach: Consider creating a formal globals declaration file with proper TypeScript types, or use a WeakMap keyed by window to track initialization state.

## Known Bugs & Limitations

**Chrome TTS First-Utterance Bug Workaround**
- Issue: Chrome's Web Speech API sometimes fails to play the first utterance after page load. Current workaround speaks a silent space character during TTS warmup.
- Files: `packages/shared/src/core/tts-engine.ts` (line 77-117)
- Trigger: Occurs unpredictably on some Chrome versions; warmup mitigates but doesn't eliminate
- Workaround: TTSEngine already implements warmup in constructor initialization. If issues persist, consider adding a retry mechanism for failed first utterances.

**Voice Not Found Fallback Silent**
- Issue: If a stored voice URI doesn't match any available system voice, the utterance silently fails without user feedback.
- Files: `packages/shared/src/core/tts-engine.ts` (line 136-200, read operation around line 165)
- Trigger: User changes system voices; saved voice URI no longer exists
- Current mitigation: getSelectedVoice() in content scripts has fallback logic (webtoon/index.ts line 39-78), but TTS engine doesn't validate
- Fix approach: Add explicit fallback in TTSEngine.speak() to detect missing voice and either warn user or force default voice selection.

**WebSpeechAPI "canceled" Error Handling**
- Issue: SpeechSynthesis `onerror` fires with `error==="canceled"` when `stop()` is called, which is expected behavior but can confuse error handling.
- Files: `packages/shared/src/core/tts-engine.ts` (read full speak() method to see error handling)
- Impact: Currently handled correctly (LEARNINGS.md confirms proper pattern), but easy to break during refactoring.
- Risk: Medium - pattern is documented but relies on knowing this Chrome quirk.

## Security Considerations

**API Key in Extension Storage (Local)**
- Risk: OpenRouter API key stored in `chrome.storage.local` is accessible to any code running in the extension context. While not exposed to websites, a compromised extension dependency could steal it.
- Files: `apps/extension/src/lib/storage.ts` (line 77-112), manifest permissions
- Current mitigation: No built-in encryption; relies on Chrome's storage isolation
- Recommendations:
  1. Add optional encrypted storage option using Web Crypto API
  2. Document that users should rotate their API key if they uninstall untrusted extensions
  3. Consider rate-limiting API calls to detect abnormal usage

**Image Data Passed Via Chrome Messages**
- Risk: Dialog extraction requests include base64-encoded image data via `chrome.runtime.sendMessage()`. Large images could exceed message size limits (varies by browser, typically 100MB per message).
- Files: `apps/extension/src/lib/messaging.ts` (message sending), `apps/extension/src/background/message-handler.ts` (line 72-83 receives imageData)
- Current mitigation: `fetchImageAsBase64()` resizes images to MAX_DIMENSION (1024px, line 6 in image-capturer.ts)
- Recommendations:
  1. Add validation: reject messages if base64 length > 5MB
  2. Log warning if image data approaches size limits
  3. Consider streaming large images via Blob URLs instead

**Content Script Injection Scope**
- Risk: Content scripts run on all visited pages matching manifest patterns. If the manifest host_permissions are overly broad, the extension gains unusual access.
- Files: Manifest (not included in provided files)
- Recommendations: Review manifest.json permissions to ensure minimal necessary scope (already using specific selectors, but verify host_permissions list)

## Performance Bottlenecks

**LLM Cache LRU With Per-Panel Granularity**
- Problem: Dialog extraction cache uses panelId as key (line 184 in llm-service.ts), which includes URL and position. The same visual content on different pages creates separate cache entries.
- Files: `apps/extension/src/background/llm-service.ts` (line 10-42, cacheGet/cacheSet)
- Current capacity: MAX_CACHE_SIZE = 100 panels
- Bottleneck: If user reads many chapters, panels are evicted frequently. Cache hit rate depends on rereading same chapters.
- Improvement path:
  1. Consider content-based cache key: hash of image data instead of panelId
  2. Add cache statistics logging to measure hit rate
  3. Increase MAX_CACHE_SIZE conservatively (e.g., 200-500) with memory profiling

**Parallel Processing Concurrency Default**
- Problem: `processPanelsParallel()` defaults to concurrency=100 (line 21 in parallel-processor.ts), which could overwhelm the LLM API or local resources.
- Files: `apps/extension/src/content/shared/parallel-processor.ts` (line 21)
- Current impact: 100 concurrent LLM requests could trigger rate limits; actual usage in content scripts should override this default
- Verification needed: Confirm that content scripts pass explicit concurrency (e.g., 5) when calling this function; search for `processPanelsParallel(` calls
- Fix approach: Change default concurrency to 5 to match actual needs, and require explicit override if higher concurrency is needed

**Panel Detection Sorts on Every Call**
- Problem: `detector.detect()` calls `panels.sort()` even when called with same DOM state (line 135 in panel-detector.ts).
- Files: `apps/extension/src/content/shared/panel-detector.ts` (line 101-148)
- Impact: Minimal for typical chapters (<100 panels), but inefficient on infinite-scroll pages with 500+ panels
- Improvement path: Consider caching detection results and only re-sorting if panel count changed

**MutationObserver Debounce Only 150ms**
- Problem: `debouncedDetect()` debounces at 150ms (line 216 in panel-detector.ts), which may be too aggressive during heavy DOM mutations.
- Files: `apps/extension/src/content/shared/panel-detector.ts` (line 209-226)
- Risk: Could cause repeated detection on very active sites; increases CPU usage
- Improvement: Consider making debounce interval configurable, or use exponential backoff

## Fragile Areas

**PlaybackController Index Synchronization**
- Files: `packages/shared/src/core/playback-controller.ts` (line 161-189, addToQueue method)
- Why fragile: Binary search insertion with manual index adjustment (line 186) is error-prone. If `isProcessingPlayback` flag gets out of sync with actual state, indices corrupt.
- Safe modification:
  1. Write comprehensive unit tests for addToQueue scenarios (inserting before/at/after current position in various states)
  2. Add assertions: `console.assert(this.queue.length === expectedLength)` after modifications
  3. Document that `isProcessingPlayback` must be set/cleared in exact pairs
- Test coverage: Likely good for happy path, but edge cases (empty queue, single panel, rapid additions during playback) should be verified

**Content Script Initialization Guards**
- Files: `apps/extension/src/content/webtoon/index.ts`, `tapas/index.ts`, `mangadex/index.ts` (all use INIT_FLAG pattern)
- Why fragile: Guard uses global window property. If extension code path changes (e.g., new initialization, HMR handling in dev), the flag could persist incorrectly or not be checked.
- Safe modification:
  1. Add console.log() confirming guard check: `console.log('[Bubbdub] Init guard check:', INIT_FLAG, hasFlag ? 'skipping' : 'initializing')`
  2. Consider clearing flag on unload event
  3. Test HMR reload cycle thoroughly in dev mode
- Test coverage: Only testable by manually reloading extension in browser

**TTS Engine Voice Assignment Fallback Chain**
- Files: `packages/shared/src/core/tts-engine.ts` (speak method, voice lookup around line 165-175 in full file)
- Why fragile: Multiple fallback layers (saved voice → English voice → default voice → empty voice). If browser has no voices, final fallback returns empty voice object which could confuse downstream code.
- Safe modification:
  1. Add `console.warn()` at each fallback layer so debugging is visible
  2. Add explicit check: `if (!utterance.voice) { utterance.voice = speechSynthesis.getVoices()[0]; }`
  3. Add tests mocking speechSynthesis.getVoices() returning empty array
- Test coverage: Probably untested; voices are system-dependent

**ObserverControls Pause/Resume Logic**
- Files: `apps/extension/src/content/shared/panel-detector.ts` (line 178-182, interface; line 274-279, implementation)
- Why fragile: `isPaused` flag in observePanels closure could get out of sync with actual playback state. If content script crashes before calling `resume()`, observer stays paused forever.
- Safe modification:
  1. Add timeout: auto-resume after 60 seconds max
  2. Log pause/resume calls: `console.log('[PanelDetector] Observer pause/resume:', action)`
  3. Add defensive check: if observer cleanup is called, force resume first
- Test coverage: Should test pause/resume cycle thoroughly

## Scaling Limits

**Cache Growth in Long-Running Service Worker**
- Current capacity: LLM cache (100 panels max, line 10 in llm-service.ts)
- Limit: Service workers can accumulate memory leaks over time. Even with LRU cache, other memory could accumulate (e.g., timeout handlers, listeners).
- Scaling path:
  1. Implement periodic cache clearing (e.g., every 100 extractions or 1 hour)
  2. Add memory profiling to detect accumulation
  3. Consider service worker restart strategy

**Concurrent LLM Requests**
- Current: Parallel processor defaults to 100 concurrent, but content scripts should override to 5
- Limit: OpenRouter has rate limits (varies by account tier); hitting limits returns 429 responses
- Scaling path:
  1. Implement exponential backoff retry for 429 responses
  2. Track request rate per minute and warn if approaching limit
  3. Add configuration option to limit concurrency per user

**Panel Storage in PlaybackController**
- Current: Entire chapter loaded into memory as QueueItems array
- Limit: Large chapters (500+ panels) could cause memory pressure if each panel's extracted dialog is large
- Scaling path:
  1. Implement lazy loading of dialog data (load as user approaches panels)
  2. Stream panels instead of loading all at once

## Dependencies at Risk

**OpenRouter API Service**
- Risk: Extension relies on OpenRouter API for dialog extraction. If service is down or discontinues, extension becomes non-functional for extraction.
- Impact: Core feature completely blocked
- Mitigation currently in place: None (no fallback LLM provider or offline mode)
- Migration plan:
  1. Add support for multiple LLM providers (Anthropic, OpenAI, Azure)
  2. Implement local fallback (e.g., Tesseract.js for text recognition)
  3. Document how users can switch providers in options page

**Web Speech API Browser Support**
- Risk: Web Speech API is non-standard and support varies across browsers. Chrome works well, but Firefox/Safari/Edge have gaps.
- Impact: TTS playback unreliable or missing on non-Chrome browsers
- Current state: Extension built for Chrome only (manifest likely Chrome-specific)
- Fallback: Could use cloud TTS (Google Cloud Speech, Azure Speech Services) as fallback

**Vite + CRXJS Plugin Maturity**
- Risk: @crxjs/vite-plugin for building Chrome extensions is community-maintained. Updates could break build process.
- Files: vite.config.ts and tsconfig configurations
- Impact: Could prevent deployment of new versions
- Mitigation: Pin @crxjs/vite-plugin to verified version; keep eye on GitHub issues

## Missing Critical Features

**API Key Validation Before Processing**
- Problem: Content script waits for TTS warmup before checking if API key exists. If key is missing, user sees "Start Dubbing" button but clicking it will fail.
- Current state: Message handler checks API key and returns error (line 48-59 in message-handler.ts), but error might not be user-friendly
- Impact: Confusing UX - button appears available but fails silently (check if error is shown to user)
- Recommendation: Add early check in content script after TTS warmup to validate API key and show warning badge on button if missing

**Error Recovery for Failed Extractions**
- Problem: If LLM extraction fails for one panel, parallel processing logs error and continues (line 38-40 in parallel-processor.ts). User sees incomplete dialog extraction.
- Files: `apps/extension/src/content/shared/parallel-processor.ts`, content scripts that call this
- Impact: Silent failures; user might not realize some panels have no dialog
- Recommendation:
  1. Track failed panels separately
  2. Show toast notification: "X panels failed to extract dialog"
  3. Allow retry of failed panels after extraction completes

**Image Dimension Validation**
- Problem: If panel image is corrupted or abnormally sized, could cause issues in canvas operations or LLM processing.
- Files: `apps/extension/src/content/shared/image-capturer.ts` (line 98-126 in imageToBase64)
- Current mitigation: MAX_DIMENSION limit and aspect ratio check (likelyHasDialog line 161-174)
- Gap: No validation of canvas.toDataURL output size before passing to LLM
- Recommendation: Add validation after line 122: `if (dataUrl.length > 20MB) throw new Error('Encoded image too large')`

**Multi-Platform Testing Matrix**
- Problem: Extension supports Webtoon, Tapas, MangaDex but each has subtly different selectors and lazy-loading behavior.
- Impact: Bugs in one platform might not be caught until user reports
- Recommendation: Add automated test suite with sample pages from each platform (or carefully crafted mock DOM)

## Test Coverage Gaps

**InitializationGuard Logic**
- What's not tested: Content script INIT_FLAG guard in HMR scenarios
- Files: `apps/extension/src/content/webtoon/index.ts`, `tapas/index.ts`, `mangadex/index.ts` (lines with INIT_FLAG check)
- Risk: High - multiple initializations cause duplicate UI elements and memory leaks
- Priority: **High** - This directly impacts user experience and stability
- How to test: Simulate HMR reload by injecting content script twice and verify guard prevents double initialization

**PlaybackController Edge Cases**
- What's not tested: addToQueue() with rapid panel additions during playback, index boundary conditions
- Files: `packages/shared/src/core/playback-controller.ts` (line 161-189, especially line 186 index adjustment)
- Risk: Medium - could cause playback skipping or crashing
- Priority: **High** - Core playback logic
- Patterns to test:
  1. Insert at beginning, middle, end of queue during playback
  2. Insert multiple panels simultaneously
  3. currentPanelIndex edge cases (0, queue.length-1, queue.length)

**TTS Voice Fallback Chains**
- What's not tested: All fallback scenarios when getVoices() returns different states
- Files: `packages/shared/src/core/tts-engine.ts` (warmup and speak methods)
- Risk: Medium - voice handling is fragile, voice URI mismatches silent-fail
- Priority: **Medium** - Only affects users with unusual voice configurations
- How to test: Mock speechSynthesis.getVoices() to return empty array, single voice, multiple voices

**Concurrent Dialog Extraction**
- What's not tested: Race conditions in parallel extraction + AddToQueue during playback
- Files: `apps/extension/src/content/webtoon/index.ts` (orchestration around startDubbing), `packages/shared/src/core/playback-controller.ts`
- Risk: Medium - parallel processing could interact badly with playback index tracking
- Priority: **Medium** - Affects multi-panel chapters
- How to test: Simulate slow LLM responses (mock delays) and verify queue ordering is maintained

**Panel Detection Sorting**
- What's not tested: detectVisible() with partially visible panels, sorting stability with tied Y positions
- Files: `apps/extension/src/content/shared/panel-detector.ts` (line 101-148)
- Risk: Low - sorting is standard, but panel ID generation is fragile
- Priority: **Low** - Would only manifest with unusual page layouts
- How to test: Create mock panels with identical Y positions and verify sort is stable

---

*Concerns audit: 2026-01-24*
