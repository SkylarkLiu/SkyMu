# SkyMu Architecture

SkyMu uses four boundaries:

1. App UI: Next.js App Router pages and quiet client components.
2. Agent runtime: brain-provider structured output, Zod validation, action execution.
3. Providers: music, memory, context, schedule, and voice are isolated behind small modules.
4. Persistence: SQLite stores preferences and memory events.

The UI calls API routes. API routes call feature modules. Feature modules call providers.
Brain output is never executed directly from natural language; only validated `actions`
are eligible for tool execution.

## Provider Status

- Brain provider: DeepSeek is the default via `SKYMU_BRAIN_PROVIDER=deepseek`. GLM remains available as an explicit fallback with `SKYMU_BRAIN_PROVIDER=glm`; mock is used when the selected provider has no key.
- Music: LX Music local Open API provider by default; mock remains available for tests, and the legacy `NeteaseCloudMusicApi` provider can still be enabled with `SKYMU_MUSIC_PROVIDER=netease`.
- Memory/preferences: SQLite.
- Context weather/calendar: mock providers.
- Schedule: manual and due-slot mock runner.
- Voice: MiMo VoiceDesign TTS provider by default, with mock and legacy Edge TTS providers behind the same interface.
