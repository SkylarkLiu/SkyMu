#!/usr/bin/env node
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

const query = process.env.NETEASE_SMOKE_QUERY ?? "ambient";
const limit = Number(process.env.NETEASE_SMOKE_LIMIT ?? 20);
const bitrate = Number(process.env.NETEASE_SMOKE_BITRATE ?? 320000);
const timeoutMs = Number(process.env.NETEASE_SMOKE_TIMEOUT_MS ?? 10000);
const cookie = process.env.NETEASE_COOKIE;

async function main() {
  const api = require("NeteaseCloudMusicApi");
  const loginStatus = cookie ? await readLoginStatus(api, cookie) : null;
  print("auth", {
    cookieProvided: Boolean(cookie),
    loginStatus,
  });

  const search = await api.search({
    keywords: query,
    type: 1,
    limit,
    cookie,
  });
  const songs = search.body?.result?.songs ?? [];

  if (songs.length === 0) {
    fail("NETEASE_SMOKE_NO_RESULTS", `No Netease search results for "${query}".`);
  }

  print("search", {
    query,
    count: songs.length,
    top: songs.slice(0, 3).map((song) => ({
      id: song.id,
      title: song.name,
      artist: readArtists(song),
    })),
  });

  const playable = [];
  const blocked = [];

  for (const song of songs) {
    const urlResponse = await api.song_url({
      id: String(song.id),
      br: bitrate,
      cookie,
    });
    const streamUrl = urlResponse.body?.data?.[0]?.url;
    const record = {
      id: song.id,
      title: song.name,
      artist: readArtists(song),
      streamUrl,
    };

    if (!streamUrl) {
      blocked.push({
        ...record,
        reason: "Netease returned an empty stream URL. This is usually copyright, region, or account availability.",
      });
      continue;
    }

    const probe = await probeAudioUrl(streamUrl);
    if (probe.ok) {
      playable.push({
        ...record,
        probe,
      });
    } else {
      blocked.push({
        ...record,
        reason: probe.message,
      });
    }
  }

  print("playability", {
    playable: playable.length,
    blocked: blocked.length,
    firstPlayable: playable[0] ?? null,
    blocked: blocked.slice(0, 3),
  });

  if (playable.length === 0) {
    fail(
      "NETEASE_SMOKE_NO_PLAYABLE_URL",
      "Search worked, but no returned stream URL could be probed as playable audio.",
    );
  }

  print("ok", {
    message: "Netease search and stream URL smoke check passed.",
    cookieProvided: Boolean(cookie),
  });
}

async function readLoginStatus(api, authCookie) {
  if (typeof api.login_status !== "function") {
    return {
      checked: false,
      reason: "login_status API is not available in this package version.",
    };
  }

  try {
    const result = await api.login_status({ cookie: authCookie });
    const profile = result.body?.data?.profile ?? result.body?.profile;

    return {
      checked: true,
      loggedIn: Boolean(profile),
      nickname: profile?.nickname ?? null,
      userId: profile?.userId ?? null,
    };
  } catch (error) {
    return {
      checked: true,
      loggedIn: false,
      reason: error instanceof Error ? error.message : "login_status failed.",
    };
  }
}

async function probeAudioUrl(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      headers: {
        Range: "bytes=0-1023",
        "User-Agent": "SkyMu smoke check",
      },
      signal: controller.signal,
    });
    const contentType = response.headers.get("content-type") ?? "";

    if (!response.ok && response.status !== 206) {
      return {
        ok: false,
        status: response.status,
        contentType,
        message: `Audio URL responded with HTTP ${response.status}.`,
      };
    }

    await response.arrayBuffer();

    return {
      ok: true,
      status: response.status,
      contentType,
    };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error
          ? error.message
          : "Audio URL probe failed for an unknown reason.",
    };
  } finally {
    clearTimeout(timeout);
  }
}

function readArtists(song) {
  return (
    song.ar?.map((artist) => artist.name).filter(Boolean).join(" / ") ||
    song.artists?.map((artist) => artist.name).filter(Boolean).join(" / ") ||
    "Unknown artist"
  );
}

function print(label, value) {
  console.log(`[netease-smoke] ${label}`);
  console.log(JSON.stringify(value, null, 2));
}

function fail(code, message) {
  console.error(`[netease-smoke] ${code}: ${message}`);
  process.exit(1);
}

main().catch((error) => {
  fail(
    "NETEASE_SMOKE_FAILED",
    error instanceof Error ? error.message : "Unknown Netease smoke failure.",
  );
});
