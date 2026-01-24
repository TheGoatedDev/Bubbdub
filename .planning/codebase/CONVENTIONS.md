# Coding Conventions

**Analysis Date:** 2026-01-24

## Naming Patterns

**Files:**
- PascalCase for classes: `TTSEngine.ts`, `PlaybackController.ts`, `DialogParser.ts`
- kebab-case for utilities and shared modules: `auto-scroller.ts`, `panel-detector.ts`, `parallel-processor.ts`
- index.ts for barrel exports and module entry points

**Functions:**
- camelCase for all functions: `getState()`, `sendToBackground()`, `createPanelDetector()`, `requestDialogExtraction()`
- Private methods prefixed with underscore or use private visibility modifier: `private adjustRateForEmotion()`
- Factory functions: `createPanelDetector()`, `createMessage()`

**Variables:**
- camelCase for all local variables and properties: `isInitialized`, `currentDialogIndex`, `speakFn`
- UPPER_SNAKE_CASE for constants: `DEFAULT_MODEL`, `CACHE_MAX_SIZE`, `LLM_TIMEOUT_MS`, `FETCH_TIMEOUT_MS`
- Prefix event handlers with handler name: `scrollHandler`, `debouncedDetect`
- Prefix booleans with `is`, `has`, `can`: `isInitialized`, `hasWarmedUp`, `isSpeaking`

**Types:**
- PascalCase for interfaces and types: `PlaybackCallbacks`, `TTSOptions`, `VoiceAssignment`, `PanelDetectionResult`
- Interfaces preferred over type aliases for objects (per TypeScript standards rule)
- Suffix schemas with `Schema`: `DialogLineSchema`, `DialogExtractionSchema`, `EmotionSchema`
- Suffix enums with `enum`: Use `z.enum()` for Zod-based enums

## Code Style

**Formatting:**
- No explicit linter/formatter configured in project (relies on IDE defaults)
- Indentation: 2 spaces (observed in package.json, tsconfig, source files)
- Line length: No strict limit enforced, but keep under 100 characters where practical
- Semicolons: Always present
- Quotes: Single quotes for strings in code, double quotes in JSON

**Linting:**
- TypeScript strict mode enabled: `strict: true`, `strictNullChecks: true`
- Additional strict rules: `noUnusedLocals: true`, `noUnusedParameters: true`, `noFallthroughCasesInSwitch: true`
- No unused imports or variables allowed by TypeScript compiler

## Import Organization

**Order:**
1. Type imports: `import type { ... } from '@bubbdub/shared'`
2. Value imports (shared package): `import { DialogParser } from '@bubbdub/shared'`
3. Relative imports (same workspace): `import { createPanelDetector } from '../shared/panel-detector'`
4. Library imports: `import { z } from 'zod'`, `import { generateObject } from 'ai'`

**Path Aliases:**
- `@bubbdub/shared` resolves to shared package via monorepo workspace
- `@bubbdub/extension` available but not commonly used in imports
- Relative imports used within same package

**Barrel Exports:**
- `packages/shared/src/index.ts` re-exports core modules and types
- `packages/shared/src/types/index.ts` consolidates all type exports
- `packages/shared/src/core/index.ts` exports core classes (TTSEngine, PlaybackController, DialogParser)

## Error Handling

**Patterns:**
- Try-catch blocks for async operations and parsing: `try { ... } catch (error) { ... }`
- Check error instanceof: `error instanceof Error ? error.message : 'Unknown error'`
- Return result objects with success flag: `{ success: boolean, extraction?: T, error?: string }`
- Safe parse functions that return null instead of throwing: `safeParseDialogExtraction()` returns `DialogExtraction | null`
- Guard clauses for null/undefined checks before operations
- Custom Error instances for semantic errors: `new Error('TTS Error: ' + message)`

**Callback errors:**
- Error callbacks in handler objects: `onError?: (error: Error) => void`
- Catch and log errors in event listeners, don't rethrow
- Expected errors documented in comments (e.g., Chrome messaging errors that occur when tabs lack content scripts)

**Resource cleanup:**
- Try-finally blocks for guaranteed cleanup: `try { ... } finally { clearTimeout(...) }`
- Explicit cleanup functions returned from setup functions: `observePanels()` returns `{ cleanup, pause, resume }`
- Flag-based cleanup tracking: `isCleanedUp` flag prevents operations after cleanup

## Logging

**Framework:** console (no logging library)

**Patterns:**
- Prefix all logs with module name in brackets: `console.log('[TTSEngine] Message')`
- Prefixes observed: `[Bubbdub]`, `[TTSEngine]`, `[PlaybackController]`, `[Bubbdub Storage]`, `[Bubbdub Messaging]`
- Log levels used:
  - `console.log()` for normal flow and debug info: step-by-step execution, state changes
  - `console.warn()` for potential issues: missing voices, fallback behavior, unexpected states
  - `console.error()` for failures: initialization failures, unavailable resources
  - `console.debug()` for low-priority messages that don't indicate problems
- Truncate long data in logs: `text.substring(0, 30) + '...'` to avoid bloating console
- Log at decision points and state transitions, not every line
- Include relevant context: voice count, status values, configuration details

## Comments

**When to Comment:**
- Document why, not what: Explain the reasoning behind non-obvious code
- Comment public APIs: JSDoc-style comments for exported functions and classes
- Document workarounds: Explain Chrome quirks, CORS workarounds, browser limitations
- Explain complex algorithms: Binary search insertion, LRU cache logic
- Warn about pitfalls: "DO NOT call cancel() mid-initialization", "Expected error when tab lacks content script"
- Note deferred work: "TODO: Handle X when Y is available"

**JSDoc/TSDoc:**
- Use block comments for function/class documentation:
  ```typescript
  /**
   * Short description
   */
  export function foo(): void { }
  ```
- Parameter descriptions not always provided if self-documenting
- Return type always explicit in signature, not documented in comments
- Use `@param`, `@returns` sparingly, only when parameter names aren't self-evident
- Document complex types and interfaces with inline comments

**Example patterns:**
```typescript
// Warm up Chrome TTS to avoid first-utterance issues
// Chrome sometimes fails to play the first utterance without a warmup

// IMPORTANT: We let the warmup utterance complete naturally instead of
// calling cancel() mid-initialization, which corrupts Chrome's TTS state.

// Move to end (most recently used)
extractionCache.delete(key);
```

## Function Design

**Size:** Generally 30-100 lines, some utility functions < 20 lines

**Parameters:**
- Use object parameter for multiple related options: `playSound(options: { rate: number, pitch: number })`
- Callback functions passed as part of configuration object: `new PlaybackController(callbacks?)`
- Use type-safe Message pattern for inter-context communication
- Avoid variadic args; use arrays or objects instead

**Return Values:**
- Explicit return types on all public functions
- Use union types for conditional returns: `DialogExtraction | null`
- Return objects for multiple related values: `{ current: number, total: number, panelProgress: string }`
- Async functions return Promise<T> or Promise<void>
- Constructor returns instance (implied)

## Module Design

**Exports:**
- Named exports for classes and factories: `export class TTSEngine { }`
- Named exports for utility functions: `export function createPanelDetector() { }`
- Type exports use `export type`: `export type PlaybackCallbacks = { ... }`
- Single-purpose modules typically export one main item plus supporting types

**Barrel Files:**
- `packages/shared/src/index.ts`: Re-exports types and core classes
- Allows `import { TTSEngine } from '@bubbdub/shared'` without path
- Keep barrel simple: just re-exports, no logic

**Class patterns:**
- Private fields: `private isInitialized = false`
- Constructor accepts optional callbacks/config object
- Methods are synchronous or explicitly async
- Initialization pattern: guard against double-initialization
  ```typescript
  if (this.isInitialized) return;
  if (this.isInitializing) { /* wait */ }
  this.isInitializing = true;
  ```

---

*Convention analysis: 2026-01-24*
