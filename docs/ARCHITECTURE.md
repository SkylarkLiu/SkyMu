# SkyMu Architecture

SkyMu uses four boundaries:

1. App UI: Next.js App Router pages and quiet client components.
2. Agent runtime: GLM structured output, Zod validation, action execution.
3. Providers: music, memory, context, schedule, and voice are isolated behind small modules.
4. Persistence: SQLite stores preferences and memory events.

The UI calls API routes. API routes call feature modules. Feature modules call providers.
GLM output is never executed directly from natural language; only validated `actions`
are eligible for tool execution.

## Provider Status

- Brain provider: GLM is the default. DeepSeek v4-compatible HTTP can be enabled with `SKYMU_BRAIN_PROVIDER=deepseek`; mock is used when the selected provider has no key.
- Music: stateful mock provider by default; `NeteaseCloudMusicApi` provider can be enabled with `SKYMU_MUSIC_PROVIDER=netease`.
- Memory/preferences: SQLite.
- Context weather/calendar: mock providers.
- Schedule: manual and due-slot mock runner.
- Voice: mock TTS state with cache keys.
