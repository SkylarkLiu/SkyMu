import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { loadOrCreateRecommendedPlaylist } from "./recommended-playlist";
import {
  buildSeedRecommendationQuery,
  loadSeedPlaylist,
  type SeedPlaylistTrack,
} from "./seed-playlist";
import type {
  LyricLine,
  MusicPlaylistId,
  MusicPlaylistLoadOptions,
  MusicProvider,
  PlaybackState,
  RecommendationDebug,
  RecommendationDebugEntry,
  ToolResult,
  Track,
} from "./provider";

const execFileAsync = promisify(execFile);

type LxStatusResponse = {
  status?: "playing" | "paused" | "stoped" | "error";
  name?: string;
  singer?: string;
  albumName?: string;
  picUrl?: string;
  duration?: number;
  progress?: number;
  lyric?: string;
};

let singleton: LxMusicProvider | undefined;

export function getLxMusicProvider() {
  singleton ??= new LxMusicProvider();
  return singleton;
}

export class LxMusicProvider implements MusicProvider {
  private queue: Track[] = [];
  private currentIndex = 0;
  private isPlaying = false;
  private activePlaylist: PlaybackState["playlist"] | undefined;
  private recommendationDebug: RecommendationDebug | undefined;

  constructor(
    private readonly baseUrl =
      process.env.LX_MUSIC_API_BASE_URL ?? "http://127.0.0.1:23330",
  ) {}

  async loadPlaylist(
    playlistId: MusicPlaylistId,
    options?: MusicPlaylistLoadOptions,
  ): Promise<ToolResult<PlaybackState>> {
    try {
      if (playlistId === "recommended") {
        const playlist = await loadOrCreateRecommendedPlaylist(options);
        this.queue = playlist.tracks.map((track, index) =>
          mapPlaylistTrackToLxTrack(track, index, "recommended"),
        );
        this.activePlaylist = {
          id: "recommended",
          name: playlist.name,
          source: playlist.source,
        };
      } else {
        const playlist = await loadSeedPlaylist();
        this.queue = playlist.tracks.map((track, index) =>
          mapPlaylistTrackToLxTrack(track, index, "seed"),
        );
        this.activePlaylist = {
          id: "seed",
          name: playlist.name,
          source: playlist.source,
        };
      }

      this.currentIndex = 0;
      this.recommendationDebug = buildLxDebug(this.queue);
      await this.mergeStatusIntoCurrent();
      return { ok: true, data: this.playbackState() };
    } catch (error) {
      return toLxError(error, "LX_PLAYLIST_LOAD_FAILED");
    }
  }

  async search(query: string): Promise<ToolResult<Track[]>> {
    const track = mapQueryToLxTrack(query, 0, "search");
    this.queue = [track];
    this.currentIndex = 0;
    this.activePlaylist = undefined;
    this.recommendationDebug = buildLxDebug(this.queue);
    return { ok: true, data: this.queue };
  }

  async recommend(
    seed: string,
    mood?: string,
    scene?: string,
  ): Promise<ToolResult<Track[]>> {
    const queries = buildRecommendationQueries(seed, mood, scene);
    this.queue = queries.map((query, index) =>
      mapQueryToLxTrack(query, index, "recommendation"),
    );
    this.currentIndex = 0;
    this.activePlaylist = {
      id: "recommended",
      name: "LX Music 推荐队列",
      source: scene ?? mood ?? "music.recommend",
    };
    this.recommendationDebug = buildLxDebug(this.queue);
    return { ok: true, data: this.queue };
  }

  async play(trackId: string): Promise<ToolResult<PlaybackState>> {
    try {
      await this.ensureQueue(trackId);
      const nextIndex = this.queue.findIndex((track) => track.id === trackId);
      this.currentIndex = nextIndex >= 0 ? nextIndex : this.currentIndex;
      const track = this.queue[this.currentIndex];
      await openLxSearchPlay(track);
      this.isPlaying = true;
      await wait(700);
      await this.mergeStatusIntoCurrent();
      return { ok: true, data: this.playbackState() };
    } catch (error) {
      return toLxError(error, "LX_PLAY_FAILED");
    }
  }

  async pause(): Promise<ToolResult<{ paused: true }>> {
    await this.call("/pause").catch(() => undefined);
    this.isPlaying = false;
    return { ok: true, data: { paused: true } };
  }

  async resume(): Promise<ToolResult<PlaybackState>> {
    try {
      await this.call("/play");
      this.isPlaying = true;
      await this.mergeStatusIntoCurrent();
      return { ok: true, data: this.playbackState() };
    } catch (error) {
      return toLxError(error, "LX_RESUME_FAILED");
    }
  }

  async previous(): Promise<ToolResult<PlaybackState>> {
    try {
      await this.ensureQueue();
      this.currentIndex =
        (this.currentIndex - 1 + this.queue.length) % this.queue.length;
      await this.call("/skip-prev").catch(() => undefined);
      await openLxSearchPlay(this.queue[this.currentIndex]);
      this.isPlaying = true;
      await wait(500);
      await this.mergeStatusIntoCurrent();
      return { ok: true, data: this.playbackState() };
    } catch (error) {
      return toLxError(error, "LX_PREVIOUS_FAILED");
    }
  }

  async next(): Promise<ToolResult<PlaybackState>> {
    try {
      await this.ensureQueue();
      this.currentIndex = (this.currentIndex + 1) % this.queue.length;
      await this.call("/skip-next").catch(() => undefined);
      await openLxSearchPlay(this.queue[this.currentIndex]);
      this.isPlaying = true;
      await wait(500);
      await this.mergeStatusIntoCurrent();
      return { ok: true, data: this.playbackState() };
    } catch (error) {
      return toLxError(error, "LX_NEXT_FAILED");
    }
  }

  async current(): Promise<ToolResult<PlaybackState>> {
    try {
      await this.ensureQueue();
      await this.mergeStatusIntoCurrent();
      return { ok: true, data: this.playbackState() };
    } catch (error) {
      return toLxError(error, "LX_CURRENT_FAILED");
    }
  }

  async setVolume(volume: number): Promise<ToolResult<{ volume: number }>> {
    try {
      const nextVolume = Math.min(100, Math.max(0, Math.round(volume * 100)));
      await this.call(`/volume?volume=${nextVolume}`);
      return { ok: true, data: { volume: nextVolume / 100 } };
    } catch (error) {
      return toLxError(error, "LX_VOLUME_FAILED");
    }
  }

  async lyrics(trackId: string): Promise<ToolResult<{ trackId: string; lines: LyricLine[] }>> {
    try {
      const lyric = await this.callText("/lyric");
      return {
        ok: true,
        data: {
          trackId,
          lines: parseLrc(lyric),
        },
      };
    } catch {
      const status = await this.readStatus().catch(() => null);
      return {
        ok: true,
        data: {
          trackId,
          lines: parseLrc(status?.lyric ?? ""),
        },
      };
    }
  }

  private async ensureQueue(trackId?: string) {
    if (this.queue.length > 0) {
      return;
    }

    if (trackId) {
      this.queue = [mapQueryToLxTrack(trackId, 0, "direct")];
      this.currentIndex = 0;
      return;
    }

    const seed = await buildSeedRecommendationQuery("按我的歌单推荐");
    this.queue = buildRecommendationQueries(seed, "calm", "种子歌单").map(
      (query, index) => mapQueryToLxTrack(query, index, "seed"),
    );
    this.currentIndex = 0;
    this.activePlaylist = {
      id: "seed",
      name: "SkyMu 种子歌单",
      source: "seed-playlist",
    };
  }

  private playbackState(): PlaybackState {
    const queue = this.queue.length > 0 ? this.queue : [fallbackLxTrack];
    return {
      current: queue[this.currentIndex] ?? queue[0],
      queue,
      isPlaying: this.isPlaying,
      playlist: this.activePlaylist,
      recommendationDebug: this.recommendationDebug,
      updatedAt: new Date().toISOString(),
    };
  }

  private async mergeStatusIntoCurrent() {
    const status = await this.readStatus().catch(() => null);
    if (!status || this.queue.length === 0) {
      return;
    }

    this.isPlaying = status.status === "playing";
    const current = this.queue[this.currentIndex];
    this.queue[this.currentIndex] = {
      ...current,
      title: status.name || current.title,
      artist: status.singer || current.artist,
      durationSeconds: toSeconds(status.duration) || current.durationSeconds,
      albumArtUrl: status.picUrl || current.albumArtUrl,
    };
  }

  private async readStatus() {
    return this.callJson<LxStatusResponse>("/status");
  }

  private async call(path: string) {
    await fetch(`${this.baseUrl}${path}`, { method: "GET" });
  }

  private async callText(path: string) {
    const response = await fetch(`${this.baseUrl}${path}`, { method: "GET" });
    if (!response.ok) {
      throw new Error(`LX Music returned ${response.status}`);
    }
    return response.text();
  }

  private async callJson<T>(path: string) {
    const response = await fetch(`${this.baseUrl}${path}`, { method: "GET" });
    if (!response.ok) {
      throw new Error(`LX Music returned ${response.status}`);
    }
    return (await response.json()) as T;
  }
}

async function openLxSearchPlay(track: Track) {
  const keyword = [track.title, track.artist].filter(Boolean).join(" - ");
  const url = `lxmusic://music/searchPlay/${encodeURIComponent(keyword)}`;
  const command = process.platform === "darwin" ? "open" : "xdg-open";
  await execFileAsync(command, [url], { timeout: 5_000 });
}

function buildRecommendationQueries(seed: string, mood?: string, scene?: string) {
  const firstLine = seed.split("\n")[0] ?? seed;
  const queries = firstLine
    .split("|")
    .map((item) => item.trim())
    .filter(Boolean);
  const contextual = [scene, mood].filter(Boolean).join(" ").trim();
  return [...queries, contextual].filter(Boolean).slice(0, 12);
}

function mapPlaylistTrackToLxTrack(
  track: SeedPlaylistTrack,
  index: number,
  playlistId: MusicPlaylistId,
): Track {
  return {
    id: `lx-${playlistId}-${index}-${slugify(`${track.title}-${track.artist}`)}`,
    title: track.title,
    artist: track.artist,
    reason: track.notes || "这首歌来自 SkyMu 歌单，将交给 LX Music 本地播放器播放。",
    mood: `${playlistId}-playlist`,
    scene: `${playlistId} playlist`,
    durationSeconds: 0,
    source: "lx",
    moodTags: track.moodTags,
    sourceTags: track.sourceTags,
    vocalType: track.vocalType,
    energy: track.energy,
  };
}

function mapQueryToLxTrack(query: string, index: number, scene: string): Track {
  const [title, ...artistParts] = query.trim().split(/\s+/);
  const artist = artistParts.join(" ").trim() || "LX Music";
  return {
    id: `lx-query-${index}-${slugify(query)}`,
    title: title || query,
    artist,
    reason: `将通过 LX Music 本地搜索播放「${query}」。`,
    mood: "lx-search",
    scene,
    durationSeconds: 0,
    source: "lx",
  };
}

function buildLxDebug(queue: Track[]): RecommendationDebug {
  const entries: RecommendationDebugEntry[] = queue.map((track) => ({
    query: `${track.title} ${track.artist}`,
    status: "queued",
    reason: "已交给 LX Music 本地搜索播放；实际可播性由 LX Music 本地服务决定。",
    candidate: {
      id: track.id,
      title: track.title,
      artist: track.artist,
    },
  }));

  return {
    source: "lx",
    totalQueries: entries.length,
    queued: entries.length,
    filtered: 0,
    noResult: 0,
    entries,
    updatedAt: new Date().toISOString(),
  };
}

function parseLrc(value: string): LyricLine[] {
  return value
    .split(/\r?\n/)
    .flatMap((line) => {
      const timestamps = Array.from(
        line.matchAll(/\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?]/g),
      );
      const text = line.replace(/\[[^\]]+]/g, "").trim();
      if (!text || timestamps.length === 0) {
        return [];
      }

      return timestamps.map((match) => ({
        startMs: toLrcTimeMs(match[1], match[2], match[3]),
        text,
      }));
    })
    .sort((a, b) => a.startMs - b.startMs);
}

function toLrcTimeMs(minutes: string, seconds: string, fraction = "0") {
  return (
    Number(minutes) * 60_000 +
    Number(seconds) * 1_000 +
    Number(fraction.padEnd(3, "0").slice(0, 3))
  );
}

function toSeconds(value: number | undefined) {
  if (!value || value <= 0) {
    return 0;
  }
  return value > 10_000 ? Math.round(value / 1_000) : Math.round(value);
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

const fallbackLxTrack: Track = {
  id: "lx-fallback",
  title: "等待 LX Music",
  artist: "SkyMu",
  reason: "请确认 LX Music 已开启开放 API 服务。",
  mood: "local-player",
  scene: "lx music",
  durationSeconds: 0,
  source: "lx",
};

function toLxError<T>(error: unknown, code: string): ToolResult<T> {
  return {
    ok: false,
    error: {
      code,
      message:
        error instanceof Error
          ? error.message
          : "LX Music local API request failed.",
    },
  };
}
