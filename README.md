# SkyMu

SkyMu is a personal music Agent PWA built with Next.js, TypeScript, and Tailwind.
GLM is the only brain model. When `GLM_API_KEY` is missing, the Agent uses a
mock GLM provider so the app remains runnable.

## Product Mood

SkyMu is shaped as a quiet edge-space rather than a loud player: misty off-white
surfaces, gray-blue text, weak borders, generous blank space, slow transitions,
and soft shadows. The primary screen is Now Playing, where the cover, queue,
radio narration, lyrics, and playlist maintenance controls stay low-contrast and
calm.

## Scripts

- `pnpm dev` starts the app.
- `pnpm lint` runs ESLint.
- `pnpm test` runs Vitest.
- `pnpm build` builds the PWA.
- `pnpm e2e` runs the Playwright smoke test.
- `pnpm smoke:netease` manually checks real Netease search and stream URL playability.
- `pnpm netease:auth` checks `NETEASE_COOKIE`, refreshes it when still valid, or starts QR login and writes the new cookie to `.env.local`.
- `pnpm analyze:playlist` refreshes `data/seed-playlist-analysis.json` when `data/seed-playlist.json` changes.

## Edge TTS

SkyMu can render low-cost local/cloud DJ narration through the `edge-tts` CLI.
Install the Python package before setting `VOICE_PROVIDER=edge`:

```bash
pip install edge-tts
```

Then configure `.env.local`:

```bash
VOICE_PROVIDER=edge
EDGE_TTS_VOICE=zh-CN-YunxiNeural
EDGE_TTS_RATE=-8%
EDGE_TTS_VOLUME=+0%
EDGE_TTS_PITCH=-2Hz
EDGE_TTS_OUTPUT_DIR=public/audio/tts
RADIO_SCRIPT_CACHE_PATH=data/radio-scripts.json
EDGE_TTS_CACHE_MAX_AGE_MS=1209600000
EDGE_TTS_CACHE_CLEANUP_INTERVAL_MS=86400000
CRON_SECRET=
```

You can test the CLI directly:

```bash
edge-tts --voice zh-CN-YunxiNeural --text "这里是 SkyMu。" --write-media public/audio/tts/test.mp3 --write-subtitles public/audio/tts/test.srt
```

Edge TTS is suitable for this MVP and personal use. For commercial production
use, confirm service stability and terms. Set `VOICE_PROVIDER=mock` to return to
the built-in mock provider.

## Environment

Copy `.env.example` to `.env.local` when connecting a real GLM service.
`SKYMU_DB_PATH` can point to a local SQLite file. By default SkyMu writes to
`data/skymu.sqlite`.
Set `SKYMU_BRAIN_PROVIDER=deepseek` and `DEEPSEEK_API_KEY` to use the optional
DeepSeek v4-compatible provider. The default remains `glm`.

## Current MVP Loop

- Agent chat posts to `/api/agent/chat`.
- GLM output is schema-checked before actions run.
- Missing GLM credentials use the mock GLM provider.
- Music actions run through the mock music provider.
- `data/seed-playlist.json` stores the user-provided initial playlist. Agent context injects this as `seedPlaylist`, so GLM can recommend from the user's real taste anchors instead of generic moods.
- `data/recommended-playlist.json` is generated on demand from `data/seed-playlist.json` through GLM. Now Playing can switch between the seed playlist and this generated recommendation playlist, and the `刷新推荐歌单` maintenance button calls `loadPlaylist("recommended", { forceRefresh: true })` to rebuild it after seed playlist edits. Set `RECOMMENDED_PLAYLIST_PATH` to move the cache.
- `data/seed-playlist-analysis.json` caches the seed playlist taste analysis. When the playlist hash changes, the server tries to refresh it through GLM with the prompt `根据以下歌曲内容{歌单文件}，分析用户的听歌品味与喜好`; `{歌单文件}` is filled with the actual `data/seed-playlist.json` content before the request is sent. If GLM is unavailable, SkyMu writes a deterministic fallback analysis.
- After editing `data/seed-playlist.json`, run `pnpm analyze:playlist` to explicitly refresh the cached analysis. Add `-- --force` to regenerate even when the hash is unchanged.
- Agent recommendation context includes `seedPlaylistAnalysis` and a recommendation prompt that forbids same-title/different-artist recommendations, limits repeated artists, and asks GLM to search hot songs matching the analyzed taste direction.
- Set `SKYMU_MUSIC_PROVIDER=netease` to use `NeteaseCloudMusicApi` for search/recommend/playback metadata.
- Set `NETEASE_COOKIE` to use your own Netease account permissions for member/copyright-limited tracks. Keep it private and out of git.
- Run `pnpm netease:auth` when the cookie is missing or expired. The script checks `/login/status`, calls `/login/refresh` when possible, and falls back to QR login. It writes the refreshed cookie to `.env.local` by default.
- Run `pnpm smoke:netease` with optional `NETEASE_SMOKE_QUERY` to verify external API reachability, login status, and whether returned songs expose playable stream URLs.
- Playback state is exposed through `/api/music/current` and controlled through `/api/music/control`.
- Preferences are persisted in SQLite through `/api/preferences`.
- Recent behavior is stored in `memory_events` and exposed at `/api/memory/recent`.
- Today context remains available through `/api/today` for Agent context, but the standalone Today page has been removed from navigation.
- Manual schedule triggers are exposed through `/api/schedule/run`.
- TTS is exposed through `/api/voice/speak` and `/api/voice/stop`; `VOICE_PROVIDER=edge` enables Edge TTS with cached mp3 and SRT files.
- Radio DJ narration is rendered through `/api/radio/render`.
- Agent actions can call `radio.render` to render the current track into a DJ narration.
- The real recommendation loop is: user asks in Chat -> GLM reads `seedPlaylist` and emits `music.recommend`, or the user switches Now Playing to `推荐歌单` -> music provider builds a Netease queue from the selected playlist -> Now Playing renders radio narration from the current queue -> Netease stream URL is bound into the player.
- The `tts-cache-cleanup` schedule slot removes expired cached TTS mp3/SRT files; `instrumentation.ts` also starts a once-per-process cleanup loop in the Node runtime.
- Vercel Cron is configured in `vercel.json` to call `/api/cron/tts-cache-cleanup` at 04:00 UTC daily. Set `CRON_SECRET` to require `Authorization: Bearer <secret>` for manual cron calls.
- Radio render responses include a non-destructive ducking plan for future music volume automation.
- Radio render responses also include `scriptSource`; fallback/system DJ copy is surfaced in UI as `当前文案为系统生成`, and browser autoplay refusal is surfaced as `当前文案未被播放`.
- Brain-generated radio scripts are cached locally in `RADIO_SCRIPT_CACHE_PATH` and keyed by track identity plus tone. Now Playing reads the cached copy first; clicking `重新生成电台播报` forces a new brain generation and refreshes the local script when successful.
- E2E now covers root redirect to Now Playing, Chat recommendation to player state, Chat memory save, Preferences loading, Preferences CRUD, radio render preview, and stream URL binding.

## Docs

- [Architecture](docs/ARCHITECTURE.md)
- [Deployment](docs/DEPLOYMENT.md)

## SQLite Tables

- `preferences`: `id`, `type`, `label`, `weight`, `source`, `created_at`, `updated_at`.
- `memory_events`: `id`, `type`, `topic`, `value_json`, `created_at`.

## Test Data

`pnpm e2e` runs against `tests/e2e/.tmp/skymu-e2e.sqlite`, so browser tests can
create, update, and delete preferences without touching the local development
database.
