import { getNeteaseMusicProvider } from "./netease-provider";
import { getLxMusicProvider } from "./lx-provider";
import {
  loadOrCreateRecommendedPlaylist,
  type RecommendedPlaylist,
} from "./recommended-playlist";
import {
  loadSeedPlaylist,
  type SeedPlaylist,
  type SeedPlaylistTrack,
} from "./seed-playlist";

export type ToolResult<T> = {
  ok: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
  };
};

export type MusicPlaylistId = "seed" | "recommended";

export type MusicPlaylistLoadOptions = {
  forceRefresh?: boolean;
};

export type Track = {
  id: string;
  title: string;
  artist: string;
  reason?: string;
  mood: string;
  scene: string;
  durationSeconds: number;
  source?: "mock" | "netease" | "lx";
  streamUrl?: string;
  albumArtUrl?: string;
  moodTags?: string[];
  sourceTags?: string[];
  vocalType?: "女声" | "男声" | "男女合唱" | "器乐";
  energy?: number;
  playbackIssue?: {
    code: "COPYRIGHT_RESTRICTED" | "LOGIN_REQUIRED" | "NO_STREAM_URL" | "UNKNOWN";
    message: string;
  };
};

export type RecommendationDebugStatus =
  | "queued"
  | "no_result"
  | "deduped_title"
  | "artist_limited"
  | "error";

export type RecommendationDebugEntry = {
  query: string;
  status: RecommendationDebugStatus;
  reason: string;
  candidate?: {
    id: string;
    title: string;
    artist: string;
  };
};

export type RecommendationDebug = {
  source: "mock" | "netease" | "lx";
  totalQueries: number;
  queued: number;
  filtered: number;
  noResult: number;
  entries: RecommendationDebugEntry[];
  updatedAt: string;
};

export type PlaybackState = {
  current: Track;
  queue: Track[];
  isPlaying: boolean;
  playlist?: {
    id: string;
    name: string;
    source: string;
  };
  recommendationDebug?: RecommendationDebug;
  updatedAt: string;
};

export type LyricLine = {
  startMs: number;
  text: string;
};

export type MusicProvider = {
  loadPlaylist(
    playlistId: MusicPlaylistId,
    options?: MusicPlaylistLoadOptions,
  ): Promise<ToolResult<PlaybackState>>;
  search(query: string): Promise<ToolResult<Track[]>>;
  recommend(seed: string, mood?: string, scene?: string): Promise<ToolResult<Track[]>>;
  play(trackId: string): Promise<ToolResult<PlaybackState>>;
  pause(): Promise<ToolResult<{ paused: true }>>;
  resume(): Promise<ToolResult<PlaybackState>>;
  previous(): Promise<ToolResult<PlaybackState>>;
  next(): Promise<ToolResult<PlaybackState>>;
  current(): Promise<ToolResult<PlaybackState>>;
  setVolume?(volume: number): Promise<ToolResult<{ volume: number }>>;
  lyrics(trackId: string): Promise<ToolResult<{ trackId: string; lines: LyricLine[] }>>;
};

const mockTracks: Track[] = [
  {
    id: "forever-young-aiyiliang",
    title: "Forever Young",
    artist: "艾怡良",
    reason: "克制的华语女声，像一束回头看的光，温柔里有一点不舍。",
    mood: "reflective",
    scene: "seed playlist",
    durationSeconds: 263,
    source: "mock",
    moodTags: ["克制", "回望", "不舍"],
    sourceTags: ["华语流行", "女声抒情", "金马原声"],
    vocalType: "女声",
    energy: 2,
  },
  {
    id: "ai-to-hi-musashi",
    title: "哀と悲",
    artist: "六三四Musashi",
    reason: "动漫原声里偏忧伤的器乐线索，适合让情绪慢慢落地。",
    mood: "quiet",
    scene: "seed playlist",
    durationSeconds: 173,
    source: "mock",
    moodTags: ["忧伤", "空寂", "沉思"],
    sourceTags: ["动漫原声", "器乐", "日系"],
    vocalType: "器乐",
    energy: 1,
  },
  {
    id: "middleman-ice-paper",
    title: "中间人",
    artist: "Ice Paper",
    reason: "冷感华语表达，像站在关系中间保留一点距离。",
    mood: "cool",
    scene: "seed playlist",
    durationSeconds: 220,
    source: "mock",
    moodTags: ["冷感", "诚实", "疏离"],
    sourceTags: ["华语流行", "说唱", "电子"],
    vocalType: "男声",
    energy: 3,
  },
  {
    id: "dont-break-my-heart-black-panther",
    title: "Don't Break My Heart",
    artist: "黑豹乐队",
    reason: "旧式华语摇滚的硬边，适合把钝痛推到远一点的位置。",
    mood: "rock",
    scene: "seed playlist",
    durationSeconds: 301,
    source: "mock",
    moodTags: ["激昂", "宣泄", "硬朗"],
    sourceTags: ["华语摇滚", "经典老歌"],
    vocalType: "男声",
    energy: 4,
  },
];

let mockQueue: Track[] = [];
let mockPlaylist: PlaybackState["playlist"] = {
  id: "seed",
  name: "SkyMu mock seed",
  source: "mock",
};
let currentIndex = 0;
let isPlaying = false;

function playbackState(): PlaybackState {
  const queue = (mockQueue.length > 0 ? mockQueue : mockTracks).map(
    withMockStreamUrl,
  );

  return {
    current: queue[currentIndex],
    queue,
    isPlaying,
    playlist: mockPlaylist,
    updatedAt: new Date().toISOString(),
  };
}

function withMockStreamUrl(track: Track): Track {
  const streamUrl = process.env.SKYMU_MOCK_STREAM_URL;
  return streamUrl
    ? {
        ...track,
        streamUrl,
      }
    : track;
}

function matchTrack(query: string) {
  const normalized = query.toLowerCase();
  return mockTracks.filter((track) =>
    [track.title, track.artist, track.mood, track.scene, track.reason ?? ""]
      .join(" ")
      .toLowerCase()
      .includes(normalized),
  );
}

export const mockMusicProvider: MusicProvider = {
  async loadPlaylist(playlistId, options) {
    if (playlistId === "recommended") {
      await loadMockRecommendedPlaylist(options);
      return { ok: true, data: playbackState() };
    }

    await loadMockSeedPlaylist();
    return { ok: true, data: playbackState() };
  },
  async search(query) {
    const results = matchTrack(query);
    mockQueue = results.length > 0 ? results : mockTracks;
    currentIndex = 0;
    return { ok: true, data: mockQueue };
  },
  async recommend(seed, mood, scene) {
    const query = [seed, mood, scene].filter(Boolean).join(" ");
    const results = matchTrack(query);
    mockQueue = results.length > 0 ? results : mockTracks;
    currentIndex = 0;
    return { ok: true, data: mockQueue };
  },
  async play(trackId) {
    if (mockQueue.length === 0) {
      await loadMockSeedPlaylist();
    }
    const nextIndex = mockQueue.findIndex((item) => item.id === trackId);
    currentIndex = nextIndex >= 0 ? nextIndex : currentIndex;
    isPlaying = true;
    return { ok: true, data: playbackState() };
  },
  async pause() {
    isPlaying = false;
    return { ok: true, data: { paused: true } };
  },
  async resume() {
    if (mockQueue.length === 0) {
      await loadMockSeedPlaylist();
    }
    isPlaying = true;
    return { ok: true, data: playbackState() };
  },
  async previous() {
    if (mockQueue.length === 0) {
      await loadMockSeedPlaylist();
    }
    currentIndex = (currentIndex - 1 + mockQueue.length) % mockQueue.length;
    isPlaying = true;
    return { ok: true, data: playbackState() };
  },
  async next() {
    if (mockQueue.length === 0) {
      await loadMockSeedPlaylist();
    }
    currentIndex = (currentIndex + 1) % mockQueue.length;
    isPlaying = true;
    return { ok: true, data: playbackState() };
  },
  async current() {
    if (mockQueue.length === 0) {
      await loadMockSeedPlaylist();
    }
    return { ok: true, data: playbackState() };
  },
  async lyrics(trackId) {
    return {
      ok: true,
      data: {
        trackId,
        lines: buildMockLyrics(trackId),
      },
    };
  },
};

export function getMusicProvider(): MusicProvider {
  if (process.env.SKYMU_MUSIC_PROVIDER === "lx") {
    return getLxMusicProvider();
  }

  if (process.env.SKYMU_MUSIC_PROVIDER === "netease") {
    return getNeteaseMusicProvider();
  }

  return mockMusicProvider;
}

function buildMockLyrics(trackId: string): LyricLine[] {
  const track = mockQueue.find((item) => item.id === trackId) ?? mockQueue[0];
  return [
    { startMs: 0, text: `这里是《${track.title}》。` },
    { startMs: 12_000, text: "歌词会在真实音乐源可用时显示。" },
    { startMs: 24_000, text: "现在先保留一层安静的占位。" },
  ];
}

async function loadMockSeedPlaylist() {
  const playlist = await loadSeedPlaylist().catch(() => null);
  if (!playlist) {
    mockQueue = mockTracks;
    mockPlaylist = {
      id: "seed",
      name: "SkyMu mock seed",
      source: "mock",
    };
    currentIndex = 0;
    return;
  }

  mockQueue = playlist.tracks.map((track, index) =>
    mapSeedTrackToMockTrack(track, index),
  );
  mockPlaylist = toPlaybackPlaylist(playlist);
  currentIndex = 0;
}

async function loadMockRecommendedPlaylist(options?: MusicPlaylistLoadOptions) {
  const playlist = await loadOrCreateRecommendedPlaylist(options).catch(() => null);
  if (!playlist) {
    await loadMockSeedPlaylist();
    mockPlaylist = {
      id: "recommended",
      name: "SkyMu 推荐歌单",
      source: "mock",
    };
    return;
  }

  mockQueue = playlist.tracks.map((track, index) =>
    mapSeedTrackToMockTrack(track, index, "recommended"),
  );
  mockPlaylist = toRecommendedPlaybackPlaylist(playlist);
  currentIndex = 0;
}

function mapSeedTrackToMockTrack(
  track: SeedPlaylistTrack,
  index: number,
  playlistId: MusicPlaylistId = "seed",
): Track {
  return {
    id: `${playlistId}-${index}-${slugify(`${track.title}-${track.artist}`)}`,
    title: track.title,
    artist: track.artist,
    reason:
      track.notes ||
      "这首歌来自你的歌单，会作为推荐和电台文案的口味线索。",
    mood: `${playlistId}-playlist`,
    scene: `${playlistId} playlist`,
    durationSeconds: 0,
    source: "mock",
    moodTags: track.moodTags,
    sourceTags: track.sourceTags,
    vocalType: track.vocalType,
    energy: track.energy,
  };
}

function toPlaybackPlaylist(playlist: SeedPlaylist): PlaybackState["playlist"] {
  return {
    id: "seed",
    name: playlist.name,
    source: playlist.source,
  };
}

function toRecommendedPlaybackPlaylist(
  playlist: RecommendedPlaylist,
): PlaybackState["playlist"] {
  return {
    id: "recommended",
    name: playlist.name,
    source: playlist.source,
  };
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}
