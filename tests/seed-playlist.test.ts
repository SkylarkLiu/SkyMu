import { describe, expect, it } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  addSeedPlaylistTrack,
  buildSeedRecommendationQuery,
  deleteSeedPlaylistTrack,
  loadSeedPlaylist,
  saveSeedPlaylist,
  summarizeSeedPlaylist,
  updateSeedPlaylistTrack,
} from "@/features/music/seed-playlist";
import {
  buildSeedRecommendationPrompt,
  fillPlaylistAnalysisPrompt,
  loadOrCreateSeedPlaylistAnalysis,
  playlistAnalysisPrompt,
  summarizeSeedPlaylistAnalysis,
} from "@/features/music/playlist-analysis";
import {
  loadOrCreateRecommendedPlaylist,
  saveRecommendedPlaylist,
} from "@/features/music/recommended-playlist";
import { analyzeSeedTrackMetadata } from "@/features/music/track-metadata";
import { mockMusicProvider } from "@/features/music/provider";
import { buildAgentContext } from "@/features/agent/context";

describe("seed playlist", () => {
  it("loads the user screenshot playlist as structured data", async () => {
    const playlist = await loadSeedPlaylist();

    expect(playlist.name).toBe("SkyMu 初始歌单");
    expect(playlist.tracks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          title: "Don't Break My Heart",
          artist: "黑豹乐队",
          album: "黑豹",
        }),
        expect.objectContaining({
          title: "中间人",
          artist: "Ice Paper",
          album: "中间人",
        }),
      ]),
    );
  });

  it("builds scene-aware seed queries for recommendations", async () => {
    const playlist = await loadSeedPlaylist();
    const sadQuery = await buildSeedRecommendationQuery("来点伤感的音乐");

    await expect(buildSeedRecommendationQuery("来点伤感的音乐")).resolves.toContain(
      "Forever Young 艾怡良",
    );
    await expect(buildSeedRecommendationQuery("来点伤感的音乐")).resolves.toContain(
      "最初的记忆 徐佳莹",
    );
    expect(
      playlist.tracks
        .filter((track) =>
          track.moodTags.some((tag) =>
            ["忧伤", "怀旧", "克制", "不舍", "回望", "无奈", "释然"].includes(tag),
          ),
        )
        .some((track) => sadQuery.includes(`${track.title} ${track.artist}`)),
    ).toBe(true);
  });

  it("uses the full seed playlist when no narrow scene is requested", async () => {
    const playlist = await loadSeedPlaylist();
    const query = await buildSeedRecommendationQuery("按我的歌单推荐");

    for (const track of playlist.tracks) {
      expect(query).toContain(`${track.title} ${track.artist}`);
    }
  });

  it("injects the seed playlist into agent context", async () => {
    const context = await buildAgentContext();
    const summary = await summarizeSeedPlaylist();
    const playlist = await loadSeedPlaylist();

    expect(context.seedPlaylist).toBe(summary);
    expect(context.seedPlaylist).toContain(
      `${playlist.tracks[0].title} / ${playlist.tracks[0].artist}`,
    );
    expect(context.seedPlaylistAnalysis).toContain(playlistAnalysisPrompt);
    expect(context.recommendationPrompt).toContain("不要推荐同名不同歌手");
  });

  it("loads persisted playlist analysis and exposes recommendation rules", async () => {
    const analysis = await loadOrCreateSeedPlaylistAnalysis();
    const summary = await summarizeSeedPlaylistAnalysis();
    const prompt = await buildSeedRecommendationPrompt();

    expect(analysis.analysisPrompt).toBe(playlistAnalysisPrompt);
    expect(analysis.recommendationRules).toEqual(
      expect.arrayContaining([
        "不要推荐同名不同歌手的歌曲",
        "同歌手的歌曲可以推荐，但尽量减少内容",
        "推荐时请根据（llm的分析内容）搜索该方面的热度歌曲进行推荐",
      ]),
    );
    expect(summary).toContain("搜索方向");
    expect(prompt).toContain(analysis.tasteSummary);
  });

  it("fills the playlist analysis prompt with the real seed playlist json", async () => {
    const playlist = await loadSeedPlaylist();
    const playlistJson = JSON.stringify(playlist, null, 2);
    const filledPrompt = fillPlaylistAnalysisPrompt(playlistJson);

    expect(filledPrompt).not.toContain("{歌单文件}");
    expect(filledPrompt).toContain("根据以下歌曲内容");
    expect(filledPrompt).toContain("\"title\": \"Forever Young\"");
    expect(filledPrompt).toContain("\"artist\": \"艾怡良\"");
  });

  it("adds and deletes seed tracks from the configured playlist file", async () => {
    const directory = await mkdtemp(join(tmpdir(), "skymu-seed-playlist-"));
    const previousPath = process.env.SEED_PLAYLIST_PATH;
    process.env.SEED_PLAYLIST_PATH = join(directory, "seed-playlist.json");

    try {
      await saveSeedPlaylist({
        name: "测试歌单",
        source: "test",
        tracks: [
          {
            title: "原来的歌",
            artist: "测试歌手",
            album: "测试专辑",
            notes: "测试备注",
            moodTags: ["安静"],
            sourceTags: ["华语流行"],
            vocalType: "男声",
            energy: 2,
          },
        ],
      });

      await addSeedPlaylistTrack({
        title: "新歌",
        artist: "新歌手",
        album: "新专辑",
        notes: "通过网易云音乐搜索添加",
        moodTags: [],
        sourceTags: [],
        vocalType: "器乐",
        energy: 2,
      });

      await expect(buildSeedRecommendationQuery("按我的歌单推荐")).resolves.toContain(
        "新歌 新歌手",
      );

      await deleteSeedPlaylistTrack(0);
      await updateSeedPlaylistTrack(0, {
        title: "新歌",
        artist: "新歌手",
        album: "新专辑",
        notes: "更新后的备注",
        moodTags: ["冷感", "夜晚"],
        sourceTags: ["华语流行"],
        vocalType: "女声",
        energy: 4,
      });
      const playlist = await loadSeedPlaylist();

      expect(playlist.tracks.map((track) => track.title)).toEqual(["新歌"]);
      expect(playlist.tracks[0]).toMatchObject({
        notes: "更新后的备注",
        moodTags: ["冷感", "夜晚"],
        vocalType: "女声",
        energy: 4,
      });
    } finally {
      if (previousPath === undefined) {
        delete process.env.SEED_PLAYLIST_PATH;
      } else {
        process.env.SEED_PLAYLIST_PATH = previousPath;
      }
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("falls back to deterministic track metadata when the brain provider is unavailable", async () => {
    const previousKey = process.env.GLM_API_KEY;
    const previousProvider = process.env.SKYMU_BRAIN_PROVIDER;
    delete process.env.GLM_API_KEY;
    process.env.SKYMU_BRAIN_PROVIDER = "glm";

    try {
      const metadata = await analyzeSeedTrackMetadata({
        title: "Don't Break My Heart",
        artist: "黑豹乐队",
        album: "黑豹",
      });

      expect(metadata).toMatchObject({
        vocalType: "男声",
        energy: 4,
      });
      expect(metadata.moodTags).toEqual(
        expect.arrayContaining(["激昂", "宣泄"]),
      );
    } finally {
      if (previousKey === undefined) {
        delete process.env.GLM_API_KEY;
      } else {
        process.env.GLM_API_KEY = previousKey;
      }

      if (previousProvider === undefined) {
        delete process.env.SKYMU_BRAIN_PROVIDER;
      } else {
        process.env.SKYMU_BRAIN_PROVIDER = previousProvider;
      }
    }
  });

  it("loads the playback queue from the seed playlist as a playlist unit", async () => {
    const directory = await mkdtemp(join(tmpdir(), "skymu-seed-playback-"));
    const previousPath = process.env.SEED_PLAYLIST_PATH;
    process.env.SEED_PLAYLIST_PATH = join(directory, "seed-playlist.json");

    try {
      await saveSeedPlaylist({
        name: "播放测试歌单",
        source: "test-playlist",
        tracks: [
          {
            title: "队列里的第一首",
            artist: "测试歌手 A",
            album: "测试专辑",
            notes: "第一首备注",
            moodTags: ["安静"],
            sourceTags: ["测试"],
            vocalType: "女声",
            energy: 2,
          },
          {
            title: "队列里的第二首",
            artist: "测试歌手 B",
            album: "测试专辑",
            notes: "第二首备注",
            moodTags: ["夜晚"],
            sourceTags: ["测试"],
            vocalType: "男声",
            energy: 3,
          },
        ],
      });

      const result = await mockMusicProvider.loadPlaylist("seed");

      expect(result.ok).toBe(true);
      expect(result.data?.playlist).toMatchObject({
        id: "seed",
        name: "播放测试歌单",
        source: "test-playlist",
      });
      expect(result.data?.queue.map((track) => track.title)).toEqual([
        "队列里的第一首",
        "队列里的第二首",
      ]);
    } finally {
      if (previousPath === undefined) {
        delete process.env.SEED_PLAYLIST_PATH;
      } else {
        process.env.SEED_PLAYLIST_PATH = previousPath;
      }
      await rm(directory, { recursive: true, force: true });
      await mockMusicProvider.loadPlaylist("seed");
    }
  });

  it("creates and loads the recommended playlist as a playlist unit", async () => {
    const directory = await mkdtemp(join(tmpdir(), "skymu-recommended-playback-"));
    const previousSeedPath = process.env.SEED_PLAYLIST_PATH;
    const previousRecommendedPath = process.env.RECOMMENDED_PLAYLIST_PATH;
    const previousKey = process.env.GLM_API_KEY;
    const previousProvider = process.env.SKYMU_BRAIN_PROVIDER;
    process.env.SEED_PLAYLIST_PATH = join(directory, "seed-playlist.json");
    process.env.RECOMMENDED_PLAYLIST_PATH = join(
      directory,
      "recommended-playlist.json",
    );
    delete process.env.GLM_API_KEY;
    process.env.SKYMU_BRAIN_PROVIDER = "glm";

    try {
      await saveSeedPlaylist({
        name: "播放测试种子歌单",
        source: "test-seed-playlist",
        tracks: [
          {
            title: "推荐来源 A",
            artist: "测试歌手 A",
            album: "测试专辑",
            notes: "第一首备注",
            moodTags: ["安静"],
            sourceTags: ["测试"],
            vocalType: "女声",
            energy: 2,
          },
          {
            title: "推荐来源 B",
            artist: "测试歌手 B",
            album: "测试专辑",
            notes: "第二首备注",
            moodTags: ["夜晚"],
            sourceTags: ["测试"],
            vocalType: "男声",
            energy: 3,
          },
        ],
      });

      const playlist = await loadOrCreateRecommendedPlaylist();
      const result = await mockMusicProvider.loadPlaylist("recommended");

      expect(playlist.seedPlaylistHash).toHaveLength(16);
      expect(playlist.source).toBe("fallback-recommended-playlist");
      expect(result.ok).toBe(true);
      expect(result.data?.playlist).toMatchObject({
        id: "recommended",
        name: "SkyMu 推荐歌单",
        source: "fallback-recommended-playlist",
      });
      expect(result.data?.queue.map((track) => track.title)).not.toEqual([
        "推荐来源 A",
        "推荐来源 B",
      ]);
      expect(result.data?.queue.map((track) => track.title)).toEqual(
        expect.arrayContaining(["暗涌", "小半"]),
      );
    } finally {
      if (previousSeedPath === undefined) {
        delete process.env.SEED_PLAYLIST_PATH;
      } else {
        process.env.SEED_PLAYLIST_PATH = previousSeedPath;
      }

      if (previousRecommendedPath === undefined) {
        delete process.env.RECOMMENDED_PLAYLIST_PATH;
      } else {
        process.env.RECOMMENDED_PLAYLIST_PATH = previousRecommendedPath;
      }

      if (previousKey === undefined) {
        delete process.env.GLM_API_KEY;
      } else {
        process.env.GLM_API_KEY = previousKey;
      }

      if (previousProvider === undefined) {
        delete process.env.SKYMU_BRAIN_PROVIDER;
      } else {
        process.env.SKYMU_BRAIN_PROVIDER = previousProvider;
      }

      await rm(directory, { recursive: true, force: true });
      await mockMusicProvider.loadPlaylist("seed");
    }
  });

  it("uses cached recommended playlist until force refresh is requested", async () => {
    const directory = await mkdtemp(join(tmpdir(), "skymu-recommended-cache-"));
    const previousSeedPath = process.env.SEED_PLAYLIST_PATH;
    const previousRecommendedPath = process.env.RECOMMENDED_PLAYLIST_PATH;
    const previousKey = process.env.GLM_API_KEY;
    const previousProvider = process.env.SKYMU_BRAIN_PROVIDER;
    process.env.SEED_PLAYLIST_PATH = join(directory, "seed-playlist.json");
    process.env.RECOMMENDED_PLAYLIST_PATH = join(
      directory,
      "recommended-playlist.json",
    );
    delete process.env.GLM_API_KEY;
    process.env.SKYMU_BRAIN_PROVIDER = "glm";

    try {
      await saveSeedPlaylist({
        name: "缓存测试种子歌单",
        source: "test-seed-playlist",
        tracks: [
          {
            title: "种子 A",
            artist: "测试歌手 A",
            album: "测试专辑",
            notes: "种子备注",
            moodTags: ["安静"],
            sourceTags: ["测试"],
            vocalType: "女声",
            energy: 2,
          },
        ],
      });
      await saveRecommendedPlaylist({
        name: "本地缓存推荐",
        source: "fallback-recommended-playlist",
        generatedAt: new Date().toISOString(),
        seedPlaylistHash: "oldhash00",
        tracks: [
          {
            title: "本地缓存歌",
            artist: "缓存歌手",
            album: "缓存专辑",
            notes: "本地缓存应优先使用",
            moodTags: ["安静"],
            sourceTags: ["测试"],
            vocalType: "女声",
            energy: 2,
          },
        ],
      });
      await saveSeedPlaylist({
        name: "缓存测试种子歌单",
        source: "test-seed-playlist",
        tracks: [
          {
            title: "种子 B",
            artist: "测试歌手 B",
            album: "测试专辑",
            notes: "修改后不应自动刷新推荐",
            moodTags: ["夜晚"],
            sourceTags: ["测试"],
            vocalType: "男声",
            energy: 3,
          },
        ],
      });

      const cached = await loadOrCreateRecommendedPlaylist();

      expect(cached.name).toBe("本地缓存推荐");
      expect(cached.tracks.map((track) => track.title)).toEqual(["本地缓存歌"]);
    } finally {
      if (previousSeedPath === undefined) {
        delete process.env.SEED_PLAYLIST_PATH;
      } else {
        process.env.SEED_PLAYLIST_PATH = previousSeedPath;
      }

      if (previousRecommendedPath === undefined) {
        delete process.env.RECOMMENDED_PLAYLIST_PATH;
      } else {
        process.env.RECOMMENDED_PLAYLIST_PATH = previousRecommendedPath;
      }

      if (previousKey === undefined) {
        delete process.env.GLM_API_KEY;
      } else {
        process.env.GLM_API_KEY = previousKey;
      }

      if (previousProvider === undefined) {
        delete process.env.SKYMU_BRAIN_PROVIDER;
      } else {
        process.env.SKYMU_BRAIN_PROVIDER = previousProvider;
      }

      await rm(directory, { recursive: true, force: true });
    }
  });

  it("force refresh avoids seed tracks and the previous recommended playlist", async () => {
    const directory = await mkdtemp(join(tmpdir(), "skymu-recommended-refresh-"));
    const previousSeedPath = process.env.SEED_PLAYLIST_PATH;
    const previousRecommendedPath = process.env.RECOMMENDED_PLAYLIST_PATH;
    const previousKey = process.env.GLM_API_KEY;
    const previousProvider = process.env.SKYMU_BRAIN_PROVIDER;
    process.env.SEED_PLAYLIST_PATH = join(directory, "seed-playlist.json");
    process.env.RECOMMENDED_PLAYLIST_PATH = join(
      directory,
      "recommended-playlist.json",
    );
    delete process.env.GLM_API_KEY;
    process.env.SKYMU_BRAIN_PROVIDER = "glm";

    try {
      await saveSeedPlaylist({
        name: "刷新测试种子歌单",
        source: "test-seed-playlist",
        tracks: [
          {
            title: "暗涌",
            artist: "王菲",
            album: "玩具",
            notes: "种子里已有的歌需要排除",
            moodTags: ["克制"],
            sourceTags: ["华语流行"],
            vocalType: "女声",
            energy: 2,
          },
        ],
      });
      await saveRecommendedPlaylist({
        name: "上一期推荐",
        source: "fallback-recommended-playlist",
        generatedAt: new Date().toISOString(),
        seedPlaylistHash: "oldhash00",
        tracks: [
          {
            title: "山海",
            artist: "草东没有派对",
            album: "丑奴儿",
            notes: "上一期推荐需要排除",
            moodTags: ["宣泄"],
            sourceTags: ["华语摇滚"],
            vocalType: "男声",
            energy: 4,
          },
          {
            title: "小半",
            artist: "陈粒",
            album: "小梦大半",
            notes: "上一期推荐需要排除",
            moodTags: ["温柔"],
            sourceTags: ["华语独立"],
            vocalType: "女声",
            energy: 2,
          },
        ],
      });

      const refreshed = await loadOrCreateRecommendedPlaylist({
        forceRefresh: true,
      });
      const titles = refreshed.tracks.map((track) => track.title);

      expect(titles).not.toContain("暗涌");
      expect(titles).not.toContain("山海");
      expect(titles).not.toContain("小半");
      expect(titles.length).toBeGreaterThan(0);
    } finally {
      if (previousSeedPath === undefined) {
        delete process.env.SEED_PLAYLIST_PATH;
      } else {
        process.env.SEED_PLAYLIST_PATH = previousSeedPath;
      }

      if (previousRecommendedPath === undefined) {
        delete process.env.RECOMMENDED_PLAYLIST_PATH;
      } else {
        process.env.RECOMMENDED_PLAYLIST_PATH = previousRecommendedPath;
      }

      if (previousKey === undefined) {
        delete process.env.GLM_API_KEY;
      } else {
        process.env.GLM_API_KEY = previousKey;
      }

      if (previousProvider === undefined) {
        delete process.env.SKYMU_BRAIN_PROVIDER;
      } else {
        process.env.SKYMU_BRAIN_PROVIDER = previousProvider;
      }

      await rm(directory, { recursive: true, force: true });
    }
  });
});
