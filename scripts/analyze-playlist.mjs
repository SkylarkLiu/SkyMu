#!/usr/bin/env node
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

const playlistPath =
  process.env.SKYMU_SEED_PLAYLIST_PATH ??
  join(process.cwd(), "data", "seed-playlist.json");
const analysisPath =
  process.env.SKYMU_SEED_PLAYLIST_ANALYSIS_PATH ??
  join(process.cwd(), "data", "seed-playlist-analysis.json");
const force = process.argv.includes("--force");

const analysisPrompt = "根据以下歌曲内容{歌单文件}，分析用户的听歌品味与喜好";
const requiredRecommendationRules = [
  "不要推荐同名不同歌手的歌曲",
  "同歌手的歌曲可以推荐，但尽量减少内容",
  "推荐时请根据（llm的分析内容）搜索该方面的热度歌曲进行推荐",
];

async function main() {
  const playlist = await readJson(playlistPath);
  validatePlaylist(playlist);

  const playlistHash = hashPlaylist(playlist);
  const cached = await readJson(analysisPath).catch(() => null);

  if (!force && cached?.playlistHash === playlistHash) {
    print("up-to-date", {
      playlistPath,
      analysisPath,
      playlistHash,
      source: cached.source,
    });
    return;
  }

  const analysis =
    (await generateBrainAnalysis(playlist, playlistHash).catch(() => null)) ??
    buildFallbackAnalysis(playlist, playlistHash);

  await mkdir(dirname(analysisPath), { recursive: true });
  await writeFile(analysisPath, `${JSON.stringify(analysis, null, 2)}\n`, "utf8");

  print("refreshed", {
    playlistPath,
    analysisPath,
    playlistHash,
    source: analysis.source,
  });
}

async function generateBrainAnalysis(playlist, playlistHash) {
  const provider = readProviderConfig();

  if (!provider) {
    return null;
  }

  const playlistJson = JSON.stringify(playlist, null, 2);
  const filledPrompt = fillPlaylistAnalysisPrompt(playlistJson);

  const response = await fetch(`${provider.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${provider.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: provider.model,
      messages: [
        {
          role: "system",
          content: [
            "你是 SkyMu 的歌单分析器，只返回 JSON。",
            `分析 prompt：${analysisPrompt}`,
            "输出必须包含 playlistHash、source、generatedAt、analysisPrompt、tasteSummary、preferenceAxes、recommendationRules、searchDirections、avoid。",
          ].join("\n"),
        },
        {
          role: "user",
          content: [
            filledPrompt,
            "",
            "请在 JSON 中使用以下控制字段：",
            JSON.stringify(
              {
                playlistHash,
                requiredRules: requiredRecommendationRules,
                analysisPrompt,
              },
              null,
              2,
            ),
          ].join("\n"),
        },
      ],
      response_format: provider.responseFormat,
      stream: false,
      temperature: 0.35,
      ...provider.extraBody,
    }),
  });

  if (!response.ok) {
    throw new Error(`Brain analysis request failed with ${response.status}`);
  }

  const payload = await response.json();
  const content = payload.choices?.[0]?.message?.content;
  const parsed = parseStructuredContent(content);
  const normalized = {
    ...parsed,
    playlistHash,
    source: "brain-analysis",
    analysisPrompt,
    recommendationRules: requiredRecommendationRules,
  };

  validateAnalysis(normalized);
  return normalized;
}

function fillPlaylistAnalysisPrompt(playlistJson) {
  return analysisPrompt.replace("{歌单文件}", playlistJson);
}

function readProviderConfig() {
  const selectedProvider = process.env.SKYMU_BRAIN_PROVIDER ?? "deepseek";

  if (selectedProvider === "deepseek") {
    if (!process.env.DEEPSEEK_API_KEY) {
      return null;
    }

    return {
      apiKey: process.env.DEEPSEEK_API_KEY,
      baseUrl: process.env.DEEPSEEK_API_BASE_URL ?? "https://api.deepseek.com",
      model: process.env.DEEPSEEK_MODEL ?? "deepseek-v4-pro",
      responseFormat: undefined,
      extraBody: {
        reasoning_effort: process.env.DEEPSEEK_REASONING_EFFORT ?? "high",
        extra_body: { thinking: { type: "enabled" } },
      },
    };
  }

  if (!process.env.GLM_API_KEY) {
    return null;
  }

  return {
    apiKey: process.env.GLM_API_KEY,
    baseUrl: process.env.GLM_API_BASE_URL ?? "https://open.bigmodel.cn/api/paas/v4",
    model: process.env.GLM_MODEL ?? "glm-4-flash",
    responseFormat: { type: "json_object" },
    extraBody: {},
  };
}

function buildFallbackAnalysis(playlist, playlistHash) {
  const moodTags = collectTags(playlist, "moodTags");
  const sourceTags = collectTags(playlist, "sourceTags");

  return {
    playlistHash,
    source: "fallback-analysis",
    generatedAt: new Date().toISOString(),
    analysisPrompt,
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
    recommendationRules: requiredRecommendationRules,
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

function hashPlaylist(playlist) {
  return createHash("sha256")
    .update(JSON.stringify(playlist))
    .digest("hex")
    .slice(0, 16);
}

function collectTags(playlist, key) {
  return Array.from(new Set(playlist.tracks.flatMap((track) => track[key] ?? [])));
}

async function readJson(path) {
  return JSON.parse(await readFile(path, "utf8"));
}

function parseStructuredContent(content) {
  if (typeof content !== "string" || content.trim().length === 0) {
    throw new Error("Brain returned empty playlist analysis.");
  }

  const trimmed = content.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  return JSON.parse(fenced?.[1] ?? trimmed);
}

function validatePlaylist(value) {
  if (!value || !Array.isArray(value.tracks) || value.tracks.length === 0) {
    throw new Error("seed-playlist.json must contain a non-empty tracks array.");
  }

  for (const track of value.tracks) {
    if (!track?.title || !track?.artist) {
      throw new Error("Every seed playlist track must include title and artist.");
    }
  }
}

function validateAnalysis(value) {
  const requiredArrays = [
    "preferenceAxes",
    "recommendationRules",
    "searchDirections",
    "avoid",
  ];

  if (
    !value?.playlistHash ||
    !value?.source ||
    !value?.generatedAt ||
    !value?.analysisPrompt ||
    !value?.tasteSummary
  ) {
    throw new Error("Playlist analysis is missing required scalar fields.");
  }

  for (const key of requiredArrays) {
    if (!Array.isArray(value[key]) || value[key].length === 0) {
      throw new Error(`Playlist analysis is missing ${key}.`);
    }
  }
}

function print(label, value) {
  console.log(`[analyze-playlist] ${label}`);
  console.log(JSON.stringify(value, null, 2));
}

main().catch((error) => {
  console.error(
    `[analyze-playlist] failed: ${
      error instanceof Error ? error.message : "Unknown error"
    }`,
  );
  process.exit(1);
});
