import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { z } from "zod";
import { getBrainProvider } from "@/lib/glm/client";
import { loadSeedPlaylist, type SeedPlaylist } from "./seed-playlist";

export const playlistAnalysisPrompt =
  "根据以下歌曲内容{歌单文件}，分析用户的听歌品味与喜好";

export const requiredRecommendationRules = [
  "不要推荐同名不同歌手的歌曲",
  "同歌手的歌曲可以推荐，但尽量减少内容",
  "推荐时请根据（llm的分析内容）搜索该方面的热度歌曲进行推荐",
] as const;

const playlistAnalysisSchema = z.object({
  playlistHash: z.string().trim().min(8),
  source: z.enum(["brain-analysis", "glm-analysis", "fallback-analysis"]),
  generatedAt: z.string().trim().min(1),
  analysisPrompt: z.string().trim().min(1),
  tasteSummary: z.string().trim().min(1),
  preferenceAxes: z.array(z.string().trim().min(1)).min(1),
  recommendationRules: z.array(z.string().trim().min(1)).min(3),
  searchDirections: z.array(z.string().trim().min(1)).min(1),
  avoid: z.array(z.string().trim().min(1)).default([]),
});

export type PlaylistAnalysis = z.infer<typeof playlistAnalysisSchema>;

const analysisPath = join(process.cwd(), "data", "seed-playlist-analysis.json");

export async function loadOrCreateSeedPlaylistAnalysis() {
  const playlist = await loadSeedPlaylist().catch(() => null);

  if (!playlist) {
    return buildEmptyAnalysis();
  }

  const playlistHash = hashPlaylist(playlist);
  const cached = await readCachedAnalysis(playlistHash);

  if (cached) {
    return cached;
  }

  const generated = await generatePlaylistAnalysis(playlist, playlistHash);
  await persistAnalysis(generated);
  return generated;
}

export async function summarizeSeedPlaylistAnalysis() {
  const analysis = await loadOrCreateSeedPlaylistAnalysis();

  return [
    `分析来源：${analysis.source}`,
    `分析 prompt：${analysis.analysisPrompt}`,
    `口味总结：${analysis.tasteSummary}`,
    `偏好维度：${analysis.preferenceAxes.join("；")}`,
    `推荐规则：${analysis.recommendationRules.join("；")}`,
    `搜索方向：${analysis.searchDirections.join("；")}`,
    analysis.avoid.length > 0 ? `避免：${analysis.avoid.join("；")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export async function buildSeedRecommendationPrompt() {
  const analysis = await loadOrCreateSeedPlaylistAnalysis();

  return [
    "推荐音乐时请遵循这份歌单分析：",
    analysis.tasteSummary,
    ...analysis.recommendationRules.map((rule, index) => `${index + 1}、${rule}`),
    `优先搜索方向：${analysis.searchDirections.join(" / ")}`,
  ].join("\n");
}

export function fillPlaylistAnalysisPrompt(playlistJson: string) {
  return playlistAnalysisPrompt.replace("{歌单文件}", playlistJson);
}

export function hashPlaylist(playlist: SeedPlaylist) {
  return createHash("sha256")
    .update(JSON.stringify(playlist))
    .digest("hex")
    .slice(0, 16);
}

async function readCachedAnalysis(playlistHash: string) {
  const raw = await readFile(analysisPath, "utf8").catch(() => "");

  if (!raw) {
    return null;
  }

  const parsedJson = safeJsonParse(raw);
  const parsed = playlistAnalysisSchema.safeParse(parsedJson);

  if (!parsed.success || parsed.data.playlistHash !== playlistHash) {
    return null;
  }

  return parsed.data;
}

async function generatePlaylistAnalysis(
  playlist: SeedPlaylist,
  playlistHash: string,
) {
  const provider = getBrainProvider();

  if (provider.kind === "brain") {
    const playlistJson = JSON.stringify(playlist, null, 2);
    const raw = await provider
      .completePlaylistAnalysis({
        analysisPrompt: playlistAnalysisPrompt,
        filledPrompt: fillPlaylistAnalysisPrompt(playlistJson),
        playlistHash,
        requiredRules: [...requiredRecommendationRules],
      })
      .catch(() => null);
    const parsed = playlistAnalysisSchema.safeParse(raw);

    if (parsed.success) {
      return {
        ...parsed.data,
        source: "brain-analysis" as const,
      };
    }
  }

  return buildFallbackAnalysis(playlist, playlistHash);
}

function buildFallbackAnalysis(
  playlist: SeedPlaylist,
  playlistHash: string,
): PlaylistAnalysis {
  const moodTags = collectTags(playlist, "moodTags");
  const sourceTags = collectTags(playlist, "sourceTags");

  return {
    playlistHash,
    source: "fallback-analysis",
    generatedAt: new Date().toISOString(),
    analysisPrompt: playlistAnalysisPrompt,
    tasteSummary: `这份歌单显示用户偏好带叙事感和私人记忆的音乐：${sourceTags
      .slice(0, 5)
      .join("、")} 是主要来源，情绪上集中在 ${moodTags
      .slice(0, 7)
      .join("、")}。整体能量多在低到中等之间，适合推荐有情绪厚度、不过分喧闹、能在前奏里慢慢进入的热度歌曲。`,
    preferenceAxes: [
      `情绪：${moodTags.slice(0, 8).join("、")}`,
      `来源：${sourceTags.slice(0, 8).join("、")}`,
      "人声：女声抒情、男声冷感表达与器乐原声并存",
      "能量：以低速、克制、中低能量为主，允许少量摇滚宣泄",
    ],
    recommendationRules: [...requiredRecommendationRules],
    searchDirections: [
      "华语 情绪流行 热门 克制 女声",
      "影视原声 华语 热门 怀旧",
      "动漫原声 忧伤 器乐 热门",
      "华语摇滚 经典 热门 宣泄",
      "冷感 华语说唱 电子 热门",
    ],
    avoid: [
      "不要只推荐原歌单同名翻唱版本",
      "不要连续推荐同一歌手",
      "避免高饱和舞曲或强刺激电子方向",
    ],
  };
}

function buildEmptyAnalysis(): PlaylistAnalysis {
  return {
    playlistHash: "missing-playlist",
    source: "fallback-analysis",
    generatedAt: new Date().toISOString(),
    analysisPrompt: playlistAnalysisPrompt,
    tasteSummary: "当前还没有可读取的初始歌单，推荐先保持安静、低速、华语情绪流行方向。",
    preferenceAxes: ["安静", "低速", "华语情绪"],
    recommendationRules: [...requiredRecommendationRules],
    searchDirections: ["华语 情绪流行 热门 安静"],
    avoid: ["不要推荐同名不同歌手的歌曲"],
  };
}

function collectTags(
  playlist: SeedPlaylist,
  key: "moodTags" | "sourceTags",
) {
  return Array.from(
    new Set(playlist.tracks.flatMap((track) => track[key])),
  );
}

async function persistAnalysis(analysis: PlaylistAnalysis) {
  await mkdir(dirname(analysisPath), { recursive: true }).catch(() => undefined);
  await writeFile(analysisPath, `${JSON.stringify(analysis, null, 2)}\n`, "utf8").catch(
    () => undefined,
  );
}

function safeJsonParse(raw: string) {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}
