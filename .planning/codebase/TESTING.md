# Testing Patterns

**Analysis Date:** 2026-01-24

## Test Framework

**Runner:**
- None configured - Project currently has no test infrastructure
- Jest, Vitest, or similar would be needed to implement testing

**Assertion Library:**
- None currently in use

**Run Commands:**
```bash
# Currently available commands (no test runner configured)
pnpm typecheck              # Type checking only
pnpm build                  # Build validation
```

## Test File Organization

**Status:**
- No test files exist in the codebase
- No test directories (e.g., `__tests__`, `tests/`) present
- No `.test.ts`, `.spec.ts` files found in source tree

**Recommended structure** (if tests were to be added):
```
packages/shared/
├── src/
│   ├── core/
│   │   ├── playback-controller.ts
│   │   └── playback-controller.test.ts
│   └── schemas/
│       ├── dialog.schema.ts
│       └── dialog.schema.test.ts
└── __tests__/
    └── integration/

apps/extension/
├── src/
│   ├── background/
│   │   ├── llm-service.ts
│   │   └── llm-service.test.ts
│   └── lib/
│       ├── storage.ts
│       └── storage.test.ts
```

## Test Structure

**Would follow these patterns** (based on existing code patterns):

### Unit Test Suite Organization
```typescript
describe('PlaybackController', () => {
  let controller: PlaybackController;

  beforeEach(() => {
    controller = new PlaybackController();
  });

  afterEach(() => {
    // Cleanup if needed
  });

  describe('initialization', () => {
    it('should start in idle state', () => {
      expect(controller.getState()).toBe('idle');
    });
  });

  describe('queue management', () => {
    it('should add panels to queue in document order', () => {
      // Test binary search insertion via addToQueue
    });
  });
});
```

### Setup/Teardown Pattern
- `beforeEach()` for test isolation
- `afterEach()` for cleanup of resources
- Constructor-based setup preferred (matches codebase pattern)
- Mock objects passed to constructors via callbacks

### Assertion Pattern
- Straightforward assertions: `expect(value).toBe(expected)`
- For callbacks: Verify they were called with correct arguments
- For async: Use `.resolves`, `.rejects` or `await`

## Mocking

**Framework Recommendation:** Jest, Vitest, or Sinon for mocking

**Patterns** (inferred from codebase design):

### What to Mock:
- Chrome APIs (`chrome.storage`, `chrome.runtime`, `chrome.tabs`)
- Web Speech API (`speechSynthesis`, `SpeechSynthesisUtterance`)
- Fetch API (for image loading tests)
- OpenRouter API client
- External callbacks in constructors

### What NOT to Mock:
- Core classes that are being tested (`PlaybackController`, `TTSEngine`)
- Zod schemas and validation logic
- Pure utility functions
- Internal helper functions

### Mocking Pattern Example:
```typescript
// Mock Web Speech API
const mockUtterance = {
  onstart: null as any,
  onend: null as any,
  onerror: null as any,
  voice: null,
  rate: 1,
  pitch: 1,
  volume: 1,
};

global.SpeechSynthesisUtterance = jest.fn(() => mockUtterance);
global.speechSynthesis = {
  speak: jest.fn(),
  cancel: jest.fn(),
  getVoices: jest.fn(() => []),
};
```

### Callback Mocking:
```typescript
// Classes accept callbacks in constructor
const callbacks = {
  onStateChange: jest.fn(),
  onDialogChange: jest.fn(),
  onError: jest.fn(),
};
const controller = new PlaybackController(callbacks);
// Test that callbacks fire at appropriate times
```

### Async Mocking:
```typescript
// Functions that fetch/call APIs should be mockable
jest.mock('../lib/messaging', () => ({
  requestDialogExtractionByUrl: jest.fn().mockResolvedValue({
    type: 'EXTRACT_DIALOG_RESULT',
    payload: { /* mock extraction */ }
  })
}));
```

## Fixtures and Factories

**Test Data:**
No factory utilities currently exist, but codebase patterns suggest:

```typescript
// Recommended test helper for consistent panel data
function createMockPanel(overrides?: Partial<PanelInfo>): PanelInfo {
  return {
    id: 'webtoon-abc123-100-0',
    platform: 'webtoon',
    index: 0,
    src: 'https://example.com/image.jpg',
    bounds: { x: 0, y: 0, width: 800, height: 600 },
    processed: false,
    element: document.createElement('img'),
    ...overrides,
  };
}

// Mock dialog extraction
function createMockExtraction(overrides?: Partial<DialogExtraction>): DialogExtraction {
  return {
    dialogLines: [
      {
        text: 'Test dialog',
        speaker: 'Character',
        order: 0,
        emotion: 'neutral',
      }
    ],
    characters: [
      {
        name: 'Character',
        description: 'A test character',
      }
    ],
    ...overrides,
  };
}
```

**Location:**
- Would belong in `packages/shared/src/__tests__/fixtures/` or `__tests__/helpers/`
- Or inline in test files if used by single test suite

## Coverage

**Requirements:** Not enforced (no test infrastructure)

**Recommended targets** (if implementing):
- Core classes: PlaybackController, TTSEngine, DialogParser → 80%+
- Utilities: storage, messaging helpers → 70%+
- Schemas: Zod validation → 90%+ (critical for data integrity)
- Content scripts: Integration tests preferred (hard to unit test)

**View Coverage** (when implemented):
```bash
# With Jest
jest --coverage

# With Vitest
vitest --coverage
```

## Test Types

**Unit Tests:**
- Scope: Individual classes and utility functions
- Approach: Test with mocked dependencies
- Examples:
  - PlaybackController state transitions
  - DialogParser error handling
  - Storage with-lock pattern
  - Zod schema validation and refinement rules

**Integration Tests:**
- Scope: Multiple modules interacting
- Approach: Test with real implementations where possible
- Examples:
  - PlaybackController → TTSEngine → Web Speech API (with mocked API)
  - LLMService → OpenRouter client → Zod schema validation
  - Content script initialization flow
  - Panel detection → LLM extraction → Playback queue

**E2E Tests:**
- Framework: Not used
- Could use extension testing tools (e.g., `webextension-polyfill-mv3` for testing)
- Would test full flow: Page load → Panel detection → Extraction → Playback

## Common Patterns

**Async Testing:**
```typescript
// Option 1: async/await with proper error handling
it('should extract dialog from image', async () => {
  const mockImage = 'data:image/png;base64,...';
  const result = await service.extractDialog(mockImage);
  expect(result).toBeDefined();
});

// Option 2: Jest done callback (less common)
it('should complete playback', (done) => {
  controller.on('complete', () => {
    expect(controller.getState()).toBe('idle');
    done();
  });
});

// Option 3: Return Promise
it('should process panels', () => {
  return processPanelsParallel(panels, handler)
    .then(() => expect(handler).toHaveBeenCalledTimes(5));
});
```

**Error Testing:**
```typescript
// Test error handling
it('should reject on invalid dialog data', async () => {
  const badData = { dialogLines: 'not an array' };
  const result = parser.parse(badData);
  expect(result.success).toBe(false);
  expect(result.error).toBeDefined();
});

// Test promise rejection
it('should fail if API key is missing', async () => {
  await expect(service.initialize()).rejects.toThrow('API key required');
});

// Test error callback
it('should emit error on TTS failure', (done) => {
  const engine = new TTSEngine({
    onError: (error) => {
      expect(error.message).toContain('No voices');
      done();
    }
  });
  // Trigger error condition
});
```

**Callback Testing:**
```typescript
// Verify callbacks are invoked
it('should fire onStateChange when state updates', () => {
  const onStateChange = jest.fn();
  const controller = new PlaybackController({ onStateChange });

  controller.play();
  expect(onStateChange).toHaveBeenCalledWith('playing');
  expect(onStateChange).toHaveBeenCalledTimes(1);
});

// Verify callback arguments
it('should pass dialog and index to onDialogChange', () => {
  const onDialogChange = jest.fn();
  const controller = new PlaybackController({ onDialogChange });

  const mockDialog = { text: 'Hello', speaker: 'Alice' };
  // Trigger dialog change through queue
  expect(onDialogChange).toHaveBeenCalledWith(mockDialog, 0);
});
```

**State Machine Testing:**
```typescript
// Test state transitions
describe('PlaybackController state machine', () => {
  it('should follow correct state sequence', async () => {
    const states: PlaybackState[] = [];
    controller.setCallbacks({
      onStateChange: (state) => states.push(state),
    });

    await controller.play();
    controller.pause();
    controller.stop();

    expect(states).toEqual(['playing', 'paused', 'idle']);
  });
});
```

## Testing Challenges & Notes

**Chrome Extension Testing:**
- Content scripts run in page context (hard to test without browser)
- Service worker context is isolated (mocks needed for Chrome APIs)
- Recommendation: Use `webextension-polyfill` or mock Chrome namespace

**Web Speech API:**
- Browser-specific behavior (Chrome TTS quirks documented in LEARNINGS.md)
- Must mock `speechSynthesis` for tests
- Test warmup behavior separately

**Async Resource Cleanup:**
- Tests for `Promise.race` with timeouts need explicit cleanup verification
- Recommend testing `clearTimeout` is always called
- Use Jest `clearAllTimers()` after tests

**Observable/Callback Patterns:**
- Observer controls (`pause()`, `resume()`, `cleanup()`) need integration testing
- Mock DOM mutations to test panel detection

---

*Testing analysis: 2026-01-24*
