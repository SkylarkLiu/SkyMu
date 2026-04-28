import { createRequire } from "node:module";
import {
  buildRecommendedRecommendationQuery,
  loadOrCreateRecommendedPlaylist,
  type RecommendedPlaylist,
} from "./recommended-playlist";
import {
  buildSeedRecommendationQuery,
  loadSeedPlaylist,
  type SeedPlaylist,
  type SeedPlaylistTrack,
} from "./seed-playlist";
import type {
  MusicProvider,
  MusicPlaylistId,
  MusicPlaylistLoadOptions,
  PlaybackState,
  RecommendationDebug,
  RecommendationDebugEntry,
  ToolResult,
  Track,
} from "./provider";
import type { LyricLine } from "./provider";

type NeteaseApiResult<T> = {
  status?: number;
  body?: T;
  cookie?: string[];
};

type NeteaseSong = {
  id: number;
  name: string;
  dt?: number;
  duration?: number;
  ar?: Array<{ name?: string }>;
  artists?: Array<{ name?: string }>;
  al?: {
    picUrl?: string;
  };
  album?: {
    picUrl?: string;
  };
};

type NeteaseSearchBody = {
  result?: {
    songs?: NeteaseSong[];
  };
};

type NeteaseSongDetailBody = {
  songs?: NeteaseSong[];
};

type NeteaseSongUrlData = {
  id: number;
  url?: string;
  time?: number;
  code?: number;
  freeTrialInfo?: unknown;
  fee?: number;
  level?: string;
  type?: string;
};

type NeteaseSongUrlBody = {
  data?: NeteaseSongUrlData[];
};

type NeteaseLyricBody = {
  lrc?: {
    lyric?: string;
  };
  klyric?: {
    lyric?: string;
  };
  tlyric?: {
    lyric?: string;
  };
};

type NeteaseLoginStatusBody = {
  data?: {
    profile?: {
      nickname?: string;
      userId?: number;
    } | null;
  };
  profile?: {
    nickname?: string;
    userId?: number;
  } | null;
};

type NeteaseLoginRefreshBody = {
  code?: number;
  cookie?: string;
};

type NeteaseClient = {
  search(query: {
    keywords: string;
    type?: number;
    limit?: number;
    cookie?: string;
  }): Promise<NeteaseApiResult<NeteaseSearchBody>>;
  song_url(query: {
    id: string;
    br?: number;
    cookie?: string;
  }): Promise<NeteaseApiResult<NeteaseSongUrlBody>>;
  song_detail?: (query: {
    ids: string;
    cookie?: string;
  }) => Promise<NeteaseApiResult<NeteaseSongDetailBody>>;
  login_status?: (query: {
    cookie?: string;
    timestamp?: number;
  }) => Promise<NeteaseApiResult<NeteaseLoginStatusBody>>;
  login_refresh?: (query: {
    cookie?: string;
    timestamp?: number;
  }) => Promise<NeteaseApiResult<NeteaseLoginRefreshBody>>;
  lyric?: (query: {
    id: string;
    cookie?: string;
  }) => Promise<NeteaseApiResult<NeteaseLyricBody>>;
};

let singleton: NeteaseMusicProvider | undefined;

export function getNeteaseMusicProvider() {
  singleton ??= new NeteaseMusicProvider(loadNeteaseClient());
  return singleton;
}

export class NeteaseMusicProvider implements MusicProvider {
  private queue: Track[] = [];
  private currentIndex = 0;
  private isPlaying = false;
  private authChecked = false;
  private authIssue: string | undefined;
  private recommendationDebug: RecommendationDebug | undefined;
  private activePlaylist: PlaybackState["playlist"] | undefined;

  constructor(
    private readonly client: NeteaseClient,
    private cookie = process.env.NETEASE_COOKIE,
  ) {}

  async loadPlaylist(
    playlistId: MusicPlaylistId,
    options?: MusicPlaylistLoadOptions,
  ): Promise<ToolResult<PlaybackState>> {
    const playlist = await loadPlaybackPlaylist(playlistId, options).catch(() => null);
    const seed = playlist
      ? playlist.tracks.map((track) => `${track.title} ${track.artist}`).join(" | ")
      : await buildPlaylistRecommendationQuery(playlistId, options);
    const scene = playlistId === "recommended" ? "推荐歌单" : "种子歌单";
    const recommendation = await this.recommend(seed, "calm", scene);

    if (!recommendation.ok || !recommendation.data?.length) {
      this.queue = await buildUnavailablePlaylistQueue(
        playlistId,
        playlist?.tracks,
        recommendation.error?.message ?? "Unable to load seed playlist.",
      );
      this.currentIndex = 0;
      this.activePlaylist = toPlaybackPlaylistMetadata(playlistId, playlist);
      return { ok: true, data: this.playbackState() };
    }

    this.activePlaylist = toPlaybackPlaylistMetadata(playlistId, playlist);
    return { ok: true, data: this.playbackState() };
  }

  async search(query: string): Promise<ToolResult<Track[]>> {
    try {
      const tracks = await this.searchTracks(query, 10);

      if (tracks.length === 0) {
        return {
          ok: false,
          error: {
            code: "NETEASE_NO_RESULTS",
            message: "Netease returned no songs for this query.",
          },
        };
      }

      this.queue = tracks;
      this.currentIndex = 0;
      this.activePlaylist = undefined;
      this.recommendationDebug = undefined;
      return { ok: true, data: tracks };
    } catch (error) {
      return toNeteaseError(error, "NETEASE_SEARCH_FAILED");
    }
  }

  async recommend(
    seed: string,
    mood?: string,
    scene?: string,
  ): Promise<ToolResult<Track[]>> {
    try {
      const queries = buildRecommendationQueries(seed, mood, scene);
      const tracks: Track[] = [];
      const seenTitles = new Set<string>();
      const artistCounts = new Map<string, number>();
      const debugEntries: RecommendationDebugEntry[] = [];

      for (const query of queries) {
        let track: Track | undefined;

        try {
          [track] = await this.searchTracks(query, 1);
        } catch (error) {
          debugEntries.push({
            query,
            status: "error",
            reason: describeRecommendationError(error),
          });
          continue;
        }

        if (!track) {
          debugEntries.push({
            query,
            status: "no_result",
            reason: "网易云搜索没有返回可用的第一条结果。",
          });
          continue;
        }

        const titleKey = normalizeTitle(track.title);
        const artistKey = normalizeArtist(track.artist);
        const candidate = toRecommendationCandidate(track);

        if (seenTitles.has(titleKey)) {
          debugEntries.push({
            query,
            status: "deduped_title",
            reason: `已过滤：与队列中已有歌曲同名或近似同名（${track.title}）。`,
            candidate,
          });
          continue;
        }

        if ((artistCounts.get(artistKey) ?? 0) >= 2) {
          debugEntries.push({
            query,
            status: "artist_limited",
            reason: `已过滤：歌手 ${track.artist} 在本次队列中出现次数已达到上限。`,
            candidate,
          });
          continue;
        }

        tracks.push(track);
        seenTitles.add(titleKey);
        artistCounts.set(artistKey, (artistCounts.get(artistKey) ?? 0) + 1);
        debugEntries.push({
          query,
          status: "queued",
          reason: "已采用该 seed query 的第一条搜索结果进入推荐队列。",
          candidate,
        });
      }

      this.recommendationDebug = buildRecommendationDebug(debugEntries);

      if (tracks.length === 0) {
        return {
          ok: false,
          error: {
            code: "NETEASE_NO_RECOMMENDATIONS",
            message: "Netease returned no recommendation candidates.",
          },
        };
      }

      this.queue = tracks.slice(0, 12);
      this.currentIndex = 0;
      this.activePlaylist = {
        id: "recommendation",
        name: "当前推荐歌单",
        source: scene ?? mood ?? "music.recommend",
      };
      this.recommendationDebug = buildRecommendationDebug(
        debugEntries,
        this.queue.length,
      );
      return { ok: true, data: this.queue };
    } catch (error) {
      return toNeteaseError(error, "NETEASE_RECOMMEND_FAILED");
    }
  }

  async play(trackId: string): Promise<ToolResult<PlaybackState>> {
    try {
      await this.ensureQueue(trackId);
      const nextIndex = this.queue.findIndex((track) => track.id === trackId);
      this.currentIndex = nextIndex >= 0 ? nextIndex : this.currentIndex;
      await this.attachCurrentStreamUrl();
      this.isPlaying = true;

      return { ok: true, data: this.playbackState() };
    } catch (error) {
      return toNeteaseError(error, "NETEASE_PLAY_FAILED");
    }
  }

  async pause(): Promise<ToolResult<{ paused: true }>> {
    this.isPlaying = false;
    return { ok: true, data: { paused: true } };
  }

  async resume(): Promise<ToolResult<PlaybackState>> {
    try {
      await this.ensureQueue();
      await this.attachCurrentStreamUrl();
      this.isPlaying = true;
      return { ok: true, data: this.playbackState() };
    } catch (error) {
      return toNeteaseError(error, "NETEASE_RESUME_FAILED");
    }
  }

  async previous(): Promise<ToolResult<PlaybackState>> {
    try {
      await this.ensureQueue();
      this.currentIndex =
        (this.currentIndex - 1 + this.queue.length) % this.queue.length;
      await this.attachCurrentStreamUrl();
      this.isPlaying = true;
      return { ok: true, data: this.playbackState() };
    } catch (error) {
      return toNeteaseError(error, "NETEASE_PREVIOUS_FAILED");
    }
  }

  async next(): Promise<ToolResult<PlaybackState>> {
    try {
      await this.ensureQueue();
      this.currentIndex = (this.currentIndex + 1) % this.queue.length;
      await this.attachCurrentStreamUrl();
      this.isPlaying = true;
      return { ok: true, data: this.playbackState() };
    } catch (error) {
      return toNeteaseError(error, "NETEASE_NEXT_FAILED");
    }
  }

  async current(): Promise<ToolResult<PlaybackState>> {
    try {
      await this.ensureQueue();
      if (this.isPlaying) {
        await this.attachCurrentStreamUrl();
      }
      return { ok: true, data: this.playbackState() };
    } catch (error) {
      return toNeteaseError(error, "NETEASE_CURRENT_FAILED");
    }
  }

  async lyrics(trackId: string): Promise<ToolResult<{ trackId: string; lines: LyricLine[] }>> {
    if (!this.client.lyric) {
      return {
        ok: false,
        error: {
          code: "NETEASE_LYRIC_UNAVAILABLE",
          message: "Netease lyric API is not available in this package version.",
        },
      };
    }

    try {
      await this.ensureAuthSession();
      const response = await this.client.lyric({
        id: trackId,
        cookie: this.cookie,
      });
      const lyric = response.body?.lrc?.lyric ?? "";
      const lines = parseLrc(lyric);

      return {
        ok: true,
        data: {
          trackId,
          lines,
        },
      };
    } catch (error) {
      return toNeteaseError(error, "NETEASE_LYRIC_FAILED");
    }
  }

  private async ensureQueue(trackId?: string) {
    if (this.queue.length > 0) {
      return;
    }

    const search = trackId
      ? await this.search(trackId)
      : await this.recommend(
          await buildSeedRecommendationQuery("按我的歌单推荐"),
          "calm",
          "首页推荐",
        );

    if (!search.ok || !search.data?.length) {
      this.queue = await buildUnavailablePlaylistQueue(
        "seed",
        undefined,
        search.error?.message ?? "Netease request failed.",
      );
      this.currentIndex = 0;
      this.activePlaylist = toPlaybackPlaylistMetadata("seed", null);
    }
  }

  private playbackState(): PlaybackState {
    return {
      current: this.queue[this.currentIndex],
      queue: this.queue,
      isPlaying: this.isPlaying,
      playlist: this.activePlaylist,
      recommendationDebug: this.recommendationDebug,
      updatedAt: new Date().toISOString(),
    };
  }

  private async attachCurrentStreamUrl() {
    await this.ensureAuthSession();
    const current = this.queue[this.currentIndex];
    if (!current || current.streamUrl) {
      return;
    }

    try {
      const urlResponse = await this.client.song_url({
        id: current.id,
        br: Number(process.env.NETEASE_BITRATE ?? 320000),
        cookie: this.cookie,
      });
      const streamData = urlResponse.body?.data?.[0];
      const streamUrl = streamData?.url || undefined;
      const durationSeconds =
        toDurationSeconds(streamData?.time) ?? current.durationSeconds;

      this.queue[this.currentIndex] = {
        ...current,
        streamUrl,
        durationSeconds,
        playbackIssue: streamUrl
          ? undefined
          : this.authIssue
            ? {
                code: "LOGIN_REQUIRED",
                message: this.authIssue,
              }
            : getPlaybackIssue(streamData),
      };
    } catch (error) {
      this.queue[this.currentIndex] = {
        ...current,
        playbackIssue: getNeteaseUnavailableIssue(this.authIssue ?? error),
      };
    }
  }

  private async searchTracks(query: string, limit: number) {
    await this.ensureAuthSession();
    const response = await this.client.search({
      keywords: query,
      type: 1,
      limit,
      cookie: this.cookie,
    });
    const songs = response.body?.result?.songs ?? [];
    return this.hydrateTrackDetails(
      songs.map((song) => mapNeteaseSong(song, query)),
      query,
    );
  }

  private async ensureAuthSession() {
    if (this.authChecked) {
      return;
    }

    this.authChecked = true;

    if (!this.cookie || !this.client.login_status) {
      return;
    }

    try {
      const status = await this.client.login_status({
        cookie: this.cookie,
        timestamp: Date.now(),
      });
      const profile = status.body?.data?.profile ?? status.body?.profile;

      if (!profile) {
        this.authIssue =
          "网易云 Cookie 已过期或无效。请运行 pnpm netease:auth 重新扫码登录。";
        return;
      }

      if (!this.client.login_refresh) {
        return;
      }

      const refreshed = await this.client.login_refresh({
        cookie: this.cookie,
        timestamp: Date.now(),
      });
      const refreshedCookie = extractCookie(refreshed);

      if (refreshedCookie) {
        this.cookie = refreshedCookie;
      }
    } catch (error) {
      this.authIssue =
        error instanceof Error
          ? `网易云登录状态检查失败：${error.message}`
          : "网易云登录状态检查失败。";
    }
  }

  private async hydrateTrackDetails(tracks: Track[], query: string) {
    if (tracks.length === 0 || !this.client.song_detail) {
      return tracks;
    }

    try {
      const detailResponse = await this.client.song_detail({
        ids: tracks.map((track) => track.id).join(","),
        cookie: this.cookie,
      });
      const details = new Map(
        (detailResponse.body?.songs ?? []).map((song) => [String(song.id), song]),
      );

      return tracks.map((track) => {
        const detail = details.get(track.id);
        return detail ? mergeNeteaseTrack(track, detail, query) : track;
      });
    } catch {
      return tracks;
    }
  }
}

function buildRecommendationQueries(seed: string, mood?: string, scene?: string) {
  const firstLine = seed.split("\n")[0] ?? seed;
  const seedQueries = firstLine
    .split("|")
    .map((item) => item.trim())
    .filter(Boolean);
  const contextualQuery = [scene, mood].filter(Boolean).join(" ").trim();

  return [...seedQueries, contextualQuery || "华语 情绪 推荐"].slice(0, 12);
}

function buildRecommendationDebug(
  entries: RecommendationDebugEntry[],
  queuedOverride?: number,
): RecommendationDebug {
  const queued =
    queuedOverride ?? entries.filter((entry) => entry.status === "queued").length;
  const noResult = entries.filter((entry) => entry.status === "no_result").length;
  const filtered = entries.filter((entry) =>
    ["deduped_title", "artist_limited", "error"].includes(entry.status),
  ).length;

  return {
    source: "netease",
    totalQueries: entries.length,
    queued,
    filtered,
    noResult,
    entries,
    updatedAt: new Date().toISOString(),
  };
}

function toRecommendationCandidate(track: Track) {
  return {
    id: track.id,
    title: track.title,
    artist: track.artist,
  };
}

function describeRecommendationError(error: unknown) {
  return error instanceof Error
    ? `网易云搜索请求失败：${error.message}`
    : "网易云搜索请求失败。";
}

function mapNeteaseSong(song: NeteaseSong, query: string): Track {
  return {
    id: String(song.id),
    title: song.name,
    artist:
      song.ar?.map((artist) => artist.name).filter(Boolean).join(" / ") ||
      song.artists?.map((artist) => artist.name).filter(Boolean).join(" / ") ||
      "Unknown artist",
    reason: buildNeteaseRecommendationReason(song, query),
    mood: "from-search",
    scene: query,
    durationSeconds: Math.round((song.dt ?? song.duration ?? 0) / 1000),
    source: "netease",
    albumArtUrl: song.al?.picUrl ?? song.album?.picUrl,
    moodTags: inferMoodTagsFromQuery(query),
    sourceTags: inferSourceTagsFromQuery(query),
    vocalType: inferVocalTypeFromQuery(query),
    energy: inferEnergyFromQuery(query),
  };
}

function buildNeteaseRecommendationReason(song: NeteaseSong, query: string) {
  const artist =
    song.ar?.map((item) => item.name).filter(Boolean).join(" / ") ||
    song.artists?.map((item) => item.name).filter(Boolean).join(" / ") ||
    "这位音乐人";
  const text = `${song.name} ${artist} ${query}`.toLowerCase();

  if (text.includes("don't break my heart") || text.includes("黑豹")) {
    return "来自你的初始歌单里偏华语摇滚的一侧，情绪直接，但不会把空间挤满。";
  }

  if (text.includes("forever young") || text.includes("艾怡良")) {
    return "这条推荐接近你歌单里克制的华语女声，适合一点回望和一点不舍。";
  }

  if (text.includes("哀と悲") || text.includes("musashi") || text.includes("naruto")) {
    return "这条推荐沿着动漫原声的忧伤器乐感展开，适合安静地承接情绪。";
  }

  if (text.includes("komm") || text.includes("甘き死") || text.includes("evangelion")) {
    return "这条推荐靠近你歌单里末世感的原声女声，柔软但带一点失重。";
  }

  if (text.includes("中间人") || text.includes("ice paper")) {
    return "这条推荐靠近冷感华语表达，像站在关系中间保留一点距离。";
  }

  return `这首歌是从「${query}」这条歌单线索里延伸出的推荐，保留私人歌单里的情绪轮廓。`;
}

function mergeNeteaseTrack(track: Track, song: NeteaseSong, query: string): Track {
  const detailTrack = mapNeteaseSong(song, query);

  return {
    ...track,
    artist: detailTrack.artist || track.artist,
    durationSeconds: detailTrack.durationSeconds || track.durationSeconds,
    albumArtUrl: detailTrack.albumArtUrl ?? track.albumArtUrl,
  };
}

function toDurationSeconds(durationMs: number | undefined) {
  if (!durationMs || durationMs <= 0) {
    return undefined;
  }

  return Math.round(durationMs / 1_000);
}

function normalizeTitle(value: string) {
  return value
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/[（(].*?[）)]/g, "")
    .trim();
}

function normalizeArtist(value: string) {
  return value
    .toLowerCase()
    .split("/")
    .map((item) => item.trim())
    .filter(Boolean)
    .join("/");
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
  const normalizedFraction = fraction.padEnd(3, "0").slice(0, 3);
  return (
    Number(minutes) * 60_000 +
    Number(seconds) * 1_000 +
    Number(normalizedFraction)
  );
}

function getPlaybackIssue(streamData: NeteaseSongUrlData | undefined): Track["playbackIssue"] {
  if (!streamData) {
    return {
      code: "NO_STREAM_URL",
      message: "暂无可播链接。可能是版权限制，也可能是网易云接口暂时没有返回音频地址。",
    };
  }

  if (streamData.code === 401 || streamData.code === 403) {
    return {
      code: "LOGIN_REQUIRED",
      message: "这首歌可能需要网易云会员或登录 Cookie。请配置 NETEASE_COOKIE 后重试。",
    };
  }

  if (streamData.freeTrialInfo || streamData.fee === 1 || streamData.fee === 4) {
    return {
      code: "COPYRIGHT_RESTRICTED",
      message: "这首歌可能受版权或会员权限限制，当前账号没有拿到完整播放链接。",
    };
  }

  return {
    code: "NO_STREAM_URL",
    message: "暂无可播链接。可以换一首歌，或配置 NETEASE_COOKIE 提升可播权限。",
  };
}

function extractCookie(result: NeteaseApiResult<NeteaseLoginRefreshBody>) {
  if (result.body?.cookie) {
    return result.body.cookie;
  }

  if (result.cookie && result.cookie.length > 0) {
    return result.cookie.join("; ");
  }

  return undefined;
}

async function buildUnavailablePlaylistQueue(
  playlistId: MusicPlaylistId,
  tracks: SeedPlaylistTrack[] | undefined,
  message: string,
): Promise<Track[]> {
  const fallbackTracks =
    tracks ??
    (playlistId === "recommended"
      ? await loadOrCreateRecommendedPlaylist()
          .then((playlist) => playlist.tracks)
          .catch(() => null)
      : await loadSeedPlaylist()
          .then((playlist) => playlist.tracks)
          .catch(() => null)) ??
    fallbackSeedTracks;

  return fallbackTracks.slice(0, 8).map((track, index) =>
    mapSeedTrackToUnavailableTrack(track, index, playlistId, message),
  );
}

const fallbackSeedTracks: SeedPlaylistTrack[] = [
  {
    title: "Forever Young",
    artist: "艾怡良",
    album: "垂直活着，水平留恋着。",
    notes: "华语女声，克制但有情绪张力",
    moodTags: ["克制", "回望", "不舍"],
    sourceTags: ["华语流行", "女声抒情", "金马原声"],
    vocalType: "女声",
    energy: 2,
  },
];

function mapSeedTrackToUnavailableTrack(
  track: SeedPlaylistTrack,
  index: number,
  playlistId: MusicPlaylistId,
  message: string,
): Track {
  return {
    id: `netease-unavailable-${playlistId}-${index}-${slugify(`${track.title}-${track.artist}`)}`,
    title: track.title,
    artist: track.artist,
    reason:
      track.notes ||
      "这首歌来自你的初始歌单；当前先作为本地推荐占位，等待网易云 API 恢复。",
    mood: "seed-playlist",
    scene: "netease unavailable",
    durationSeconds: 0,
    source: "netease",
    moodTags: track.moodTags,
    sourceTags: track.sourceTags,
    vocalType: track.vocalType,
    energy: track.energy,
    playbackIssue: getNeteaseUnavailableIssue(message),
  };
}

async function loadPlaybackPlaylist(
  playlistId: MusicPlaylistId,
  options?: MusicPlaylistLoadOptions,
) {
  if (playlistId === "recommended") {
    return loadOrCreateRecommendedPlaylist(options);
  }

  return loadSeedPlaylist();
}

async function buildPlaylistRecommendationQuery(
  playlistId: MusicPlaylistId,
  options?: MusicPlaylistLoadOptions,
) {
  if (playlistId === "recommended") {
    return buildRecommendedRecommendationQuery(options);
  }

  return buildSeedRecommendationQuery("按我的歌单推荐");
}

function toPlaybackPlaylistMetadata(
  playlistId: MusicPlaylistId,
  playlist: SeedPlaylist | RecommendedPlaylist | null,
): PlaybackState["playlist"] {
  if (playlist) {
    return {
      id: playlistId,
      name: playlist.name,
      source: playlist.source,
    };
  }

  return playlistId === "recommended"
    ? {
        id: "recommended",
        name: "SkyMu 推荐歌单",
        source: "recommended-playlist",
      }
    : {
        id: "seed",
        name: "SkyMu 种子歌单",
        source: "seed-playlist",
      };
}

function getNeteaseUnavailableIssue(error: unknown): Track["playbackIssue"] {
  const message =
    typeof error === "string"
      ? error
      : error instanceof Error
        ? error.message
        : "Netease request failed.";

  return {
    code: "UNKNOWN",
    message: `网易云音乐接口暂时不可用，已切换到本地推荐队列。原始错误：${message}`,
  };
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

function toNeteaseError<T>(error: unknown, code: string): ToolResult<T> {
  return {
    ok: false,
    error: {
      code,
      message: error instanceof Error ? error.message : "Netease request failed.",
    },
  };
}

function loadNeteaseClient(): NeteaseClient {
  const runtimeRequire = createRequire(import.meta.url);

  return runtimeRequire("NeteaseCloudMusicApi") as NeteaseClient;
}

/**
 * 从搜索 query 中推断 moodTags，用于给 Netease 返回的 Track 补元数据。
 * 优先从 query 中的种子歌名匹配，再从关键词推断。
 */
function inferMoodTagsFromQuery(query: string): string[] {
  const q = query.toLowerCase();

  if (q.includes("don't break my heart") || q.includes("黑豹")) {
    return ["激昂", "宣泄", "硬朗"];
  }
  if (q.includes("forever young") || q.includes("艾怡良")) {
    return ["克制", "回望", "不舍"];
  }
  if (q.includes("哀と悲") || q.includes("musashi") || q.includes("naruto")) {
    return ["忧伤", "空寂", "沉思"];
  }
  if (q.includes("komm") || q.includes("甘き死") || q.includes("evangelion")) {
    return ["末世", "失重", "柔软"];
  }
  if (q.includes("中间人") || q.includes("ice paper")) {
    return ["冷感", "诚实", "疏离"];
  }
  if (q.includes("最初的记忆") || q.includes("徐佳莹")) {
    return ["怀旧", "温柔", "忧伤"];
  }
  if (q.includes("勿hear")) {
    return ["疏离", "轻快", "独立"];
  }
  if (q.includes("愈想愈无谓") || q.includes("原始之音")) {
    return ["无奈", "释然", "低沉"];
  }

  // 从通用关键词推断
  if (q.includes("伤感") || q.includes("sad")) return ["忧伤"];
  if (q.includes("安静") || q.includes("calm") || q.includes("quiet")) return ["沉思", "空寂"];
  if (q.includes("摇滚") || q.includes("rock")) return ["激昂", "硬朗"];
  if (q.includes("夜") || q.includes("night")) return ["空寂", "低沉"];

  return [];
}

function inferSourceTagsFromQuery(query: string): string[] {
  const q = query.toLowerCase();

  if (q.includes("don't break my heart") || q.includes("黑豹")) {
    return ["华语摇滚", "经典老歌"];
  }
  if (q.includes("forever young") || q.includes("艾怡良")) {
    return ["华语流行", "女声抒情"];
  }
  if (q.includes("哀と悲") || q.includes("musashi") || q.includes("naruto")) {
    return ["动漫原声", "器乐", "日系"];
  }
  if (q.includes("komm") || q.includes("甘き死") || q.includes("evangelion")) {
    return ["动漫原声", "德语", "末世感"];
  }
  if (q.includes("中间人") || q.includes("ice paper")) {
    return ["华语流行", "说唱", "电子"];
  }
  if (q.includes("最初的记忆") || q.includes("徐佳莹")) {
    return ["影视原声", "华语流行"];
  }
  if (q.includes("勿hear")) {
    return ["华语独立", "翻唱"];
  }
  if (q.includes("愈想愈无谓") || q.includes("原始之音")) {
    return ["华语翻唱", "粤语"];
  }

  return [];
}

function inferVocalTypeFromQuery(query: string): "女声" | "男声" | "男女合唱" | "器乐" | undefined {
  const q = query.toLowerCase();

  if (q.includes("哀と悲") || q.includes("musashi") || q.includes("naruto")) return "器乐";
  if (q.includes("don't break my heart") || q.includes("黑豹")) return "男声";
  if (q.includes("中间人") || q.includes("ice paper")) return "男声";
  if (q.includes("愈想愈无谓") || q.includes("原始之音")) return "男声";
  if (q.includes("forever young") || q.includes("艾怡良")) return "女声";
  if (q.includes("最初的记忆") || q.includes("徐佳莹")) return "女声";
  if (q.includes("komm") || q.includes("甘き死") || q.includes("evangelion")) return "女声";
  if (q.includes("勿hear")) return "男女合唱";

  return undefined;
}

function inferEnergyFromQuery(query: string): number | undefined {
  const q = query.toLowerCase();

  if (q.includes("don't break my heart") || q.includes("黑豹")) return 4;
  if (q.includes("哀と悲") || q.includes("musashi")) return 1;
  if (q.includes("komm") || q.includes("甘き死")) return 3;
  if (q.includes("中间人") || q.includes("ice paper")) return 3;

  return undefined;
}
