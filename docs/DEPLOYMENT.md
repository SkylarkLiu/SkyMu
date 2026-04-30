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

- `SKYMU_BRAIN_PROVIDER`: defaults to `deepseek`; set to `glm` only when explicitly using BigModel/GLM.
- `DEEPSEEK_API_KEY`: enables the default DeepSeek brain provider.
- `DEEPSEEK_API_BASE_URL`: defaults to `https://api.deepseek.com`.
- `DEEPSEEK_MODEL`: defaults to `deepseek-v4-pro`.
- `DEEPSEEK_REASONING_EFFORT`: defaults to `high`.
- `GLM_API_KEY`: enables the optional GLM HTTP provider when `SKYMU_BRAIN_PROVIDER=glm`.
- `GLM_API_BASE_URL`: defaults to BigModel's OpenAI-compatible endpoint.
- `GLM_MODEL`: defaults to `glm-4-flash`.
- `SKYMU_DB_PATH`: defaults to `data/skymu.sqlite`.
- `SKYMU_TIMEZONE`: defaults to `Asia/Shanghai`.
- `SKYMU_MUSIC_PROVIDER`: defaults to `lx`; set to `mock` for offline tests or `netease` for the legacy Netease provider.
- `LX_MUSIC_API_BASE_URL`: defaults to `http://127.0.0.1:23330`; requires LX Music Desktop Open API to be enabled locally.
- `LX_SMOKE_QUERY`: defaults to `最初的记忆 - 徐佳莹` for `pnpm smoke:lx`.
- `LX_SMOKE_VOLUME`: defaults to `50` for `pnpm smoke:lx`.
- `LX_SMOKE_TIMEOUT_MS`: defaults to `8000` for `pnpm smoke:lx`.
- `NETEASE_COOKIE`: optional Netease account cookie for account-permission playback. Treat it as a secret.
- `NETEASE_BITRATE`: defaults to `320000`.
- `NETEASE_SMOKE_QUERY`: optional query for `pnpm smoke:netease`.
- `NETEASE_SMOKE_LIMIT`: defaults to `5`.
- `NETEASE_SMOKE_BITRATE`: defaults to `320000`.
- `NETEASE_SMOKE_TIMEOUT_MS`: defaults to `10000`.
- `SKYMU_MOCK_STREAM_URL`: optional deterministic stream URL for local/E2E playback path checks.
- `VOICE_PROVIDER`: defaults to `mimo`; set to `mock` for offline tests or `edge` for the legacy Edge TTS provider.
- `MIMO_API_KEY`: enables Xiaomi MiMo Speech Synthesis v2.5.
- `MIMO_TTS_BASE_URL`: defaults to `https://token-plan-cn.xiaomimimo.com/v1`.
- `MIMO_TTS_MODEL`: defaults to `mimo-v2.5-tts-voicedesign`.
- `MIMO_TTS_OUTPUT_DIR`: defaults to `public/audio/tts`.
- `MIMO_TTS_DEFAULT_VOICE_PRESET`: defaults to `luoli`; `yujie` is also available.
- `TTS_CACHE_MAX_AGE_MS`: defaults to 14 days.
- `TTS_CACHE_CLEANUP_INTERVAL_MS`: defaults to 24 hours for the Node runtime maintenance loop.
- `EDGE_TTS_OUTPUT_DIR`: legacy Edge TTS output directory.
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
