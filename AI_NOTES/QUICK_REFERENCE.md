# Quick Reference

Fast lookup for frequently needed information.

---

## Commands

| Task | Command | Notes |
|------|---------|-------|
| Install dependencies | `pnpm install` | Run from root |
| Dev mode | `pnpm dev` | Starts Vite + builds shared |
| Build all | `pnpm build` | Production build |
| Build shared only | `pnpm --filter @bubbdub/shared build` | |
| Build extension only | `pnpm --filter @bubbdub/extension build` | |
| Type check | `pnpm typecheck` | All packages |

## File Locations

| What | Path |
|------|------|
| Extension manifest | `apps/extension/manifest.json` |
| Vite config | `apps/extension/vite.config.ts` |
| LLM service | `apps/extension/src/background/llm-service.ts` |
| Message handler | `apps/extension/src/background/message-handler.ts` |
| Panel detector | `apps/extension/src/content/shared/panel-detector.ts` |
| Chapter preloader | `apps/extension/src/content/shared/chapter-preloader.ts` |
| Parallel processor | `apps/extension/src/content/shared/parallel-processor.ts` |
| Auto-scroller | `apps/extension/src/content/shared/auto-scroller.ts` |
| Playback UI | `apps/extension/src/content/shared/playback-ui.ts` |
| Playback controller | `packages/shared/src/core/playback-controller.ts` |
| Storage utilities | `apps/extension/src/lib/storage.ts` |
| Zod schemas | `packages/shared/src/schemas/dialog.schema.ts` |
| Type definitions | `packages/shared/src/types/` |
| Referer rules | `apps/extension/public/rules/referer-rules.json` |
| Options page | `apps/extension/src/options/App.tsx` |
| Popup | `apps/extension/src/popup/App.tsx` |

## URLs & Resources

| Resource | URL | Purpose |
|----------|-----|---------|
| OpenRouter | https://openrouter.ai/keys | API key management |
| OpenRouter models | https://openrouter.ai/models | Model ID lookup |
| CRXJS docs | https://crxjs.dev/vite-plugin | Extension build docs |
| Vercel AI SDK | https://sdk.vercel.ai/docs | LLM integration |

## Troubleshooting

| Symptom | Fix |
|---------|-----|
| 403 from CDN | Check `declarativeNetRequest` rules, verify host_permissions |
| 404 from OpenRouter | Verify model ID format on openrouter.ai/models |
| "Tainted canvas" error | Use service worker fetch, not content script canvas |
| Extension not updating | Remove and re-add extension for permission changes |
| Vite HMR not connecting | Add `localhost:5173` to host_permissions |
| "No dialog in panel" | Expected for title cards, credits, art-only panels |
| Content script not loading | Check manifest `matches` patterns |
| TTS `onstart` never fires | Call `ttsEngine.warmup()` during init; check voice fallback |
| TTS voices empty | Wait for `voiceschanged` event before using voices |

## Default Model

Current default: `mistralai/ministral-14b-2512`

Change in: `apps/extension/src/lib/storage.ts` (DEFAULT_MODEL constant)

## Supported Sites

| Site | URL Pattern | Panel Selector |
|------|-------------|----------------|
| Webtoon | `webtoons.com/*/viewer*` | `#_imageList img` |
| Tapas | `tapas.io/episode/*` | `.js-episode-article img` |
| MangaDex | `mangadex.org/chapter/*` | `.reader-main img` |

## Extension Storage Keys

| Key | Purpose |
|-----|---------|
| `bubbdub_api_key` | OpenRouter API key |
| `bubbdub_model` | Selected vision model |
| `bubbdub_playback` | Playback settings (volume, rate, autoplay) |
| `bubbdub_selected_voice` | User's preferred TTS voice (voiceURI) |
