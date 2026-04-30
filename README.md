# SkyMu

SkyMu is a personal music Agent PWA built with Next.js, TypeScript, and Tailwind.
DeepSeek is the default brain provider. Set `SKYMU_BRAIN_PROVIDER=deepseek` with
`DEEPSEEK_API_KEY` to route LLM calls through DeepSeek; missing credentials fall
back to the mock provider so the app remains runnable.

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
- `pnpm smoke:lx` checks LX Music local `/status`, `/lyric`, `/volume`, and `lxmusic://music/searchPlay`.
- `pnpm smoke:netease` manually checks real Netease search and stream URL playability.
- `pnpm netease:auth` checks `NETEASE_COOKIE`, refreshes it when still valid, or starts QR login and writes the new cookie to `.env.local`.
- `pnpm analyze:playlist` refreshes `data/seed-playlist-analysis.json` when `data/seed-playlist.json` changes.

## MiMo VoiceDesign TTS

SkyMu renders DJ narration through Xiaomi MiMo Speech Synthesis v2.5. Set
`VOICE_PROVIDER=mimo` to use `mimo-v2.5-tts-voicedesign`, where the voice is
designed from a natural-language prompt.

Configure `.env.local`:

```bash
VOICE_PROVIDER=mimo
MIMO_API_KEY=your_mimo_api_key
MIMO_TTS_BASE_URL=https://token-plan-cn.xiaomimimo.com/v1
MIMO_TTS_MODEL=mimo-v2.5-tts-voicedesign
MIMO_TTS_OUTPUT_DIR=public/audio/tts
MIMO_TTS_DEFAULT_VOICE_PRESET=luoli
MIMO_TTS_YUJIE_PROMPT=成熟、克制、温柔但有距离感的中文女性电台音色。声音低饱和，语速偏慢，吐字清晰，像深夜节目主持人，不夸张、不甜腻。
MIMO_TTS_LUOLI_PROMPT=年轻、清亮、轻柔的中文少女音色。语气自然亲近，音量不高，带一点明亮感，但不要撒娇、不要过度动漫化，适合安静电台播报。
TTS_CACHE_MAX_AGE_MS=1209600000
TTS_CACHE_CLEANUP_INTERVAL_MS=86400000
```

The Now Playing radio panel exposes two initial voice prompts: `御姐音色` and
`萝莉音色`. Selecting a prompt changes the next generated narration audio while
keeping the radio script cache separate. Set `VOICE_PROVIDER=mock` for offline
development. The previous Edge TTS provider is still available with
`VOICE_PROVIDER=edge`.

## Environment

Copy `.env.example` to `.env.local` when connecting a real brain provider.
`SKYMU_DB_PATH` can point to a local SQLite file. By default SkyMu writes to
`data/skymu.sqlite`.
Set `SKYMU_BRAIN_PROVIDER=deepseek` and `DEEPSEEK_API_KEY` to use the default
DeepSeek v4-compatible provider. Set `SKYMU_BRAIN_PROVIDER=glm` only when you explicitly want GLM.

## Current MVP Loop

- Agent chat posts to `/api/agent/chat`.
- Brain output is schema-checked before actions run.
- Missing selected brain credentials use the mock brain provider.
- Music actions run through the mock music provider.
- `data/seed-playlist.json` stores the user-provided initial playlist. Agent context injects this as `seedPlaylist`, so the brain provider can recommend from the user's real taste anchors instead of generic moods.
- `data/recommended-playlist.json` is generated on demand from `data/seed-playlist.json` through the selected brain provider. Now Playing can switch between the seed playlist and this generated recommendation playlist, and the `刷新推荐歌单` maintenance button calls `loadPlaylist("recommended", { forceRefresh: true })` to rebuild it after seed playlist edits. Set `RECOMMENDED_PLAYLIST_PATH` to move the cache.
- Clicking `推荐歌单` first reads the local `data/recommended-playlist.json` cache and only generates a recommendation playlist when the cache does not exist. The `刷新推荐歌单` button is the only path that forces a new brain generation, and refresh excludes both the seed playlist and the previous recommended playlist to keep the next list fresh.
- The Now Playing focus card includes a heart-shaped seed favorite control. An outlined heart means the current track is not in `seed-playlist`; clicking it asks the brain provider to analyze mood/source/vocal/energy metadata, then saves the track into `data/seed-playlist.json`. A filled heart means the track already exists in the seed playlist.
- Playlist maintenance is non-destructive to the current listening session: adding/removing seed tracks and switching between `种子歌单` / `推荐歌单` updates the queue view without forcing the currently playing song, radio narration, progress, or external player handoff to restart.
- `data/seed-playlist-analysis.json` caches the seed playlist taste analysis. When the playlist hash changes, the server tries to refresh it through the selected brain provider with the prompt `根据以下歌曲内容{歌单文件}，分析用户的听歌品味与喜好`; `{歌单文件}` is filled with the actual `data/seed-playlist.json` content before the request is sent. If the selected brain provider is unavailable, SkyMu writes a deterministic fallback analysis.
- After editing `data/seed-playlist.json`, run `pnpm analyze:playlist` to explicitly refresh the cached analysis. Add `-- --force` to regenerate even when the hash is unchanged.
- Agent recommendation context includes `seedPlaylistAnalysis` and a recommendation prompt that forbids same-title/different-artist recommendations, limits repeated artists, and asks the brain provider to search hot songs matching the analyzed taste direction.
- Set `SKYMU_MUSIC_PROVIDER=lx` to use the LX Music local Open API at `LX_MUSIC_API_BASE_URL` (default `http://127.0.0.1:23330`). SkyMu opens `lxmusic://music/searchPlay` for search-and-play and uses the local HTTP API for status, lyrics, and playback controls.
- Run `pnpm smoke:lx` to verify the LX Music desktop app, local Open API, volume endpoint, lyric endpoint, and scheme URL handoff. `LX_SMOKE_QUERY`, `LX_SMOKE_VOLUME`, and `LX_SMOKE_TIMEOUT_MS` can tune the smoke check.
- Set `SKYMU_MUSIC_PROVIDER=netease` only if you still want the legacy `NeteaseCloudMusicApi` provider.
- Set `NETEASE_COOKIE` to use your own Netease account permissions for member/copyright-limited tracks. Keep it private and out of git.
- Run `pnpm netease:auth` when the cookie is missing or expired. The script checks `/login/status`, calls `/login/refresh` when possible, and falls back to QR login. It writes the refreshed cookie to `.env.local` by default.
- Run `pnpm smoke:netease` with optional `NETEASE_SMOKE_QUERY` to verify external API reachability, login status, and whether returned songs expose playable stream URLs.
- Playback state is exposed through `/api/music/current` and controlled through `/api/music/control`.
- Preferences are persisted in SQLite through `/api/preferences`.
- Recent behavior is stored in `memory_events` and exposed at `/api/memory/recent`.
- Today context remains available through `/api/today` for Agent context, but the standalone Today page has been removed from navigation.
- Manual schedule triggers are exposed through `/api/schedule/run`.
- TTS is exposed through `/api/voice/speak` and `/api/voice/stop`; `VOICE_PROVIDER=mimo` enables MiMo VoiceDesign with cached wav files and generated sentence-level subtitles.
- Radio DJ narration is rendered through `/api/radio/render`.
- Agent actions can call `radio.render` to render the current track into a DJ narration.
- The real recommendation loop is: user asks in Chat -> the brain provider reads `seedPlaylist` and emits `music.recommend`, or the user switches Now Playing to `推荐歌单` -> music provider builds an LX Music queue from the selected playlist -> SkyMu opens LX Music search-and-play locally -> Now Playing renders radio narration and lyrics from the local status/lyric APIs.
- The `tts-cache-cleanup` schedule slot removes expired cached TTS wav/mp3/SRT files; `instrumentation.ts` also starts a once-per-process cleanup loop in the Node runtime.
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
