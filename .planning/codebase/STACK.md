# Technology Stack

**Analysis Date:** 2026-01-24

## Languages

**Primary:**
- TypeScript 5.5.0 - All source code (ES2022 target)

**Secondary:**
- JavaScript - Build artifacts and configuration files
- JSON - Manifest, configuration, schemas

## Runtime

**Environment:**
- Chrome Extensions (Manifest V3)
- Node.js (development and build time only)

**Package Manager:**
- pnpm 9.0.0
- Lockfile: `pnpm-lock.yaml` (present)

## Frameworks

**Core:**
- Vite 5.4.0 - Build tool and dev server
- CRXJS Vite Plugin 2.0.0-beta.28 - Chrome extension bundling and HMR support
- React 18.3.0 - UI components (popup and options pages only)

**AI/LLM:**
- Vercel AI SDK 4.0.0 - LLM API integration (generateObject for structured outputs)
- OpenRouter AI SDK Provider 0.7.5 - OpenRouter API client

**Data Validation:**
- Zod 3.23.0 - Schema validation and parsing (used for dialog extraction responses)

**Build/Dev:**
- Turbo 2.3.0 - Monorepo task orchestration
- TypeScript 5.5.0 - Type checking and compilation
- Vite React Plugin 4.3.0 - React Fast Refresh support

## Key Dependencies

**Critical:**
- `ai` (Vercel AI SDK) - 4.0.0 - Core LLM integration, provides `generateObject()` for structured dialog extraction
- `@openrouter/ai-sdk-provider` - 0.7.5 - OpenRouter integration, enables multi-model vision LLM access
- `zod` - 3.23.0 - Dialog extraction schema validation, prevents malformed data from LLM

**Chrome Extension APIs:**
- `@types/chrome` - 0.0.270 - Chrome API type definitions for service workers and content scripts

**UI:**
- `react` - 18.3.0 - Options page and popup components
- `react-dom` - 18.3.0 - React DOM rendering

## Configuration

**Environment:**
- Environment variables loaded via Chrome's `chrome.storage.local` API (not .env files)
- Required runtime configs stored in extension storage:
  - `bubbdub_api_key` - OpenRouter API key (user-provided)
  - `bubbdub_model` - Selected vision model (default: `mistralai/ministral-14b-2512`)
  - `bubbdub_selected_voice` - User's preferred TTS voice URI
  - `bubbdub_playback` - Playback settings (autoPlay, volume, rate)

**Build:**
- `vite.config.ts` - Vite configuration with CRXJS plugin, HMR on port 5173
- `tsconfig.base.json` - Base TypeScript configuration (strict mode enabled)
- `turbo.json` - Turbo task definitions and caching
- `manifest.json` - Chrome extension manifest (Manifest V3)

**Declarative Net Request:**
- `apps/extension/public/rules/referer-rules.json` - Network request header modification rules to bypass CORS by setting Referer headers for CDN requests

## Platform Requirements

**Development:**
- Node.js (version manager: pnpm 9.0.0)
- Chrome browser with extension loading capability
- Port 5173 available for Vite dev server HMR

**Production:**
- Chrome browser (any recent version supporting Manifest V3)
- Internet connection for OpenRouter API calls
- User-provided OpenRouter API key

## Project Structure

**Monorepo Layout:**
```
apps/extension/          # Chrome extension application
packages/shared/         # Shared types, schemas, and core logic
```

**Build System:**
- Turborepo manages dependency graph across packages
- `pnpm workspaces` links packages with `workspace:*` protocol
- CRXJS handles extension-specific bundling (service worker, content scripts, popups)
- tsup builds the shared package (`packages/shared`)

## Notable Technical Decisions

**No Express/Backend Server:**
- All processing happens in Chrome extension contexts (content scripts and service worker)
- No backend database — extension uses Chrome's local storage only

**Vision LLM Only:**
- Uses only vision-capable models (currently Ministral 14B via OpenRouter)
- Models must support image inputs for panel image analysis

**Web Speech API for TTS:**
- Browser-native text-to-speech (no external TTS API)
- Cross-browser voice selection and audio output

**Content Script Architecture:**
- Separate content script per platform (Webtoon, Tapas, MangaDex)
- Service worker handles cross-origin requests and LLM calls
- Content scripts detect panels, fetch via service worker, queue for playback

---

*Stack analysis: 2026-01-24*
