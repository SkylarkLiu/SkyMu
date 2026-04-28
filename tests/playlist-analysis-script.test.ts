import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

const execFileAsync = promisify(execFile);

describe("playlist analysis maintenance script", () => {
  it("refreshes analysis json when the playlist hash changes", async () => {
    const tempDir = join(process.cwd(), "tests/.tmp-playlist-analysis-script");
    const playlistPath = join(tempDir, "seed-playlist.json");
    const analysisPath = join(tempDir, "seed-playlist-analysis.json");

    await rm(tempDir, { recursive: true, force: true });
    await mkdir(tempDir, { recursive: true });
    await writeFile(
      playlistPath,
      JSON.stringify({
        name: "临时歌单",
        source: "test",
        tracks: [
          {
            title: "测试歌曲",
            artist: "测试歌手",
            album: "测试专辑",
            moodTags: ["安静", "怀旧"],
            sourceTags: ["华语流行"],
            vocalType: "女声",
            energy: 2,
          },
        ],
      }),
      "utf8",
    );

    const first = await runAnalyzePlaylist(playlistPath, analysisPath);
    const analysis = JSON.parse(await readFile(analysisPath, "utf8")) as {
      playlistHash: string;
      source: string;
      recommendationRules: string[];
    };
    const second = await runAnalyzePlaylist(playlistPath, analysisPath);

    expect(first.stdout).toContain("[analyze-playlist] refreshed");
    expect(second.stdout).toContain("[analyze-playlist] up-to-date");
    expect(analysis.source).toBe("fallback-analysis");
    expect(analysis.playlistHash).toHaveLength(16);
    expect(analysis.recommendationRules).toContain("不要推荐同名不同歌手的歌曲");
  });
});

function runAnalyzePlaylist(playlistPath: string, analysisPath: string) {
  return execFileAsync("node", ["scripts/analyze-playlist.mjs"], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      GLM_API_KEY: "",
      DEEPSEEK_API_KEY: "",
      SKYMU_SEED_PLAYLIST_PATH: playlistPath,
      SKYMU_SEED_PLAYLIST_ANALYSIS_PATH: analysisPath,
    },
  });
}
