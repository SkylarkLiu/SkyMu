# Deployment Notes

## Local

```bash
pnpm install
pnpm dev
```

## Production Check

```bash
pnpm lint
pnpm test
pnpm build
pnpm e2e
```

Real Netease API and playback availability can be checked manually:

```bash
NETEASE_SMOKE_QUERY="ambient" pnpm smoke:netease
```

This smoke check is intentionally not part of regular CI because it depends on
external network reachability, regional availability, and music copyright
status.

Playwright uses an isolated SQLite file at `tests/e2e/.tmp/skymu-e2e.sqlite`
and runs against `next start` on port `3100`, so it does not reuse the local
development server on port `3000`. That SQLite file is ignored by git and can
be deleted between runs.

## Environment

- `GLM_API_KEY`: enables the real GLM HTTP provider.
- `GLM_API_BASE_URL`: defaults to BigModel's OpenAI-compatible endpoint.
- `GLM_MODEL`: defaults to `glm-4-flash`.
- `SKYMU_BRAIN_PROVIDER`: defaults to `glm`; set to `deepseek` for the optional DeepSeek provider.
- `DEEPSEEK_API_KEY`: enables DeepSeek when selected.
- `DEEPSEEK_API_BASE_URL`: defaults to `https://api.deepseek.com`.
- `DEEPSEEK_MODEL`: defaults to `deepseek-v4-pro`.
- `DEEPSEEK_REASONING_EFFORT`: defaults to `high`.
- `SKYMU_DB_PATH`: defaults to `data/skymu.sqlite`.
- `SKYMU_TIMEZONE`: defaults to `Asia/Shanghai`.
- `SKYMU_MUSIC_PROVIDER`: defaults to `mock`; set to `netease` to use `NeteaseCloudMusicApi`.
- `NETEASE_COOKIE`: optional Netease account cookie for account-permission playback. Treat it as a secret.
- `NETEASE_BITRATE`: defaults to `320000`.
- `NETEASE_SMOKE_QUERY`: optional query for `pnpm smoke:netease`.
- `NETEASE_SMOKE_LIMIT`: defaults to `5`.
- `NETEASE_SMOKE_BITRATE`: defaults to `320000`.
- `NETEASE_SMOKE_TIMEOUT_MS`: defaults to `10000`.
- `SKYMU_MOCK_STREAM_URL`: optional deterministic stream URL for local/E2E playback path checks.
- `VOICE_PROVIDER`: defaults to `mock`; set to `edge` to use Edge TTS.
- `EDGE_TTS_OUTPUT_DIR`: defaults to `public/audio/tts`.
- `EDGE_TTS_CACHE_MAX_AGE_MS`: defaults to 14 days.
- `EDGE_TTS_CACHE_CLEANUP_INTERVAL_MS`: defaults to 24 hours for the Node runtime maintenance loop.
- `CRON_SECRET`: optional bearer token for `/api/cron/tts-cache-cleanup`.
- `NeteaseCloudMusicApi` is configured as a Next `serverExternalPackages` entry because it dynamically loads route modules at runtime.

## Cron

`vercel.json` registers a daily Vercel Cron call:

```json
{
  "path": "/api/cron/tts-cache-cleanup",
  "schedule": "0 4 * * *"
}
```

For other deployment platforms, schedule a daily GET request to
`/api/cron/tts-cache-cleanup`. If `CRON_SECRET` is set, include
`Authorization: Bearer <CRON_SECRET>`.

## Current Caveats

- `node:sqlite` is experimental in Node 24 and prints a warning.
- Weather, calendar, scheduler, and TTS are mock/provider implementations.
- Netease playback metadata depends on upstream song URL availability and may require valid regional/copyright access.
- The SQLite file should be placed on persistent storage in production.
- TTS cache cleanup requires the TTS output directory to be writable on the deployment target.
