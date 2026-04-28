import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildSeedRecommendationQuery } from "@/features/music/seed-playlist";
import { logger } from "@/lib/logger";
import type {
  GlmPlaylistAnalysisRequest,
  GlmProvider,
  GlmRadioScriptRequest,
  GlmRecommendedPlaylistRequest,
  GlmStructuredRequest,
  GlmTrackMetadataRequest,
} from "./types";

const BRAIN_TIMEOUT_MS = 10_000;

export function getGlmProvider(): GlmProvider {
  if (process.env.SKYMU_BRAIN_PROVIDER === "deepseek") {
    if (!process.env.DEEPSEEK_API_KEY) {
      return new MockGlmProvider();
    }

    return new DeepSeekProvider({
      apiKey: process.env.DEEPSEEK_API_KEY,
      baseUrl: process.env.DEEPSEEK_API_BASE_URL ?? "https://api.deepseek.com",
      model: process.env.DEEPSEEK_MODEL ?? "deepseek-v4-pro",
      reasoningEffort: process.env.DEEPSEEK_REASONING_EFFORT ?? "high",
    });
  }

  if (!process.env.GLM_API_KEY) {
    return new MockGlmProvider();
  }

  return new HttpGlmProvider({
    apiKey: process.env.GLM_API_KEY,
    baseUrl: process.env.GLM_API_BASE_URL ?? "https://open.bigmodel.cn/api/paas/v4",
    model: process.env.GLM_MODEL ?? "glm-4-flash",
  });
}

type HttpGlmProviderOptions = {
  apiKey: string;
  baseUrl: string;
  model: string;
};

class HttpGlmProvider implements GlmProvider {
  readonly kind = "brain" as const;

  constructor(private readonly options: HttpGlmProviderOptions) {}

  async completeStructured(request: GlmStructuredRequest): Promise<unknown> {
    return completeChatJson({
      baseUrl: this.options.baseUrl,
      apiKey: this.options.apiKey,
      body: {
        model: this.options.model,
        messages: [
          {
            role: "system",
            content: readSystemPrompt(),
          },
          {
            role: "user",
            content: JSON.stringify({
              user_input: request.message,
              context: request.context,
            }),
          },
        ],
        response_format: { type: "json_object" },
        temperature: 0.4,
      },
      providerName: "GLM",
    });
  }

  async completeRadioScript(request: GlmRadioScriptRequest): Promise<unknown> {
    return completeChatJson({
      baseUrl: this.options.baseUrl,
      apiKey: this.options.apiKey,
      body: {
        model: this.options.model,
        messages: [
          {
            role: "system",
            content: readRadioPrompt(),
          },
          {
            role: "user",
            content: JSON.stringify(request),
          },
        ],
        response_format: { type: "json_object" },
        temperature: 0.55,
      },
      providerName: "GLM",
    });
  }

  async completePlaylistAnalysis(
    request: GlmPlaylistAnalysisRequest,
  ): Promise<unknown> {
    return completeChatJson({
      baseUrl: this.options.baseUrl,
      apiKey: this.options.apiKey,
      body: {
        model: this.options.model,
        messages: [
          {
            role: "system",
            content: readPlaylistAnalysisPrompt(),
          },
          {
            role: "user",
            content: buildPlaylistAnalysisUserMessage(request),
          },
        ],
        response_format: { type: "json_object" },
        temperature: 0.35,
      },
      providerName: "GLM",
    });
  }

  async completeTrackMetadata(
    request: GlmTrackMetadataRequest,
  ): Promise<unknown> {
    return completeChatJson({
      baseUrl: this.options.baseUrl,
      apiKey: this.options.apiKey,
      body: {
        model: this.options.model,
        messages: buildTrackMetadataMessages(request),
        response_format: { type: "json_object" },
        temperature: 0.25,
      },
      providerName: "GLM",
    });
  }

  async completeRecommendedPlaylist(
    request: GlmRecommendedPlaylistRequest,
  ): Promise<unknown> {
    return completeChatJson({
      baseUrl: this.options.baseUrl,
      apiKey: this.options.apiKey,
      body: {
        model: this.options.model,
        messages: buildRecommendedPlaylistMessages(request),
        response_format: { type: "json_object" },
        temperature: 0.5,
      },
      providerName: "GLM",
    });
  }
}

class DeepSeekProvider implements GlmProvider {
  readonly kind = "brain" as const;

  constructor(private readonly options: DeepSeekProviderOptions) {}

  async completeStructured(request: GlmStructuredRequest): Promise<unknown> {
    return completeChatJson({
      baseUrl: this.options.baseUrl,
      apiKey: this.options.apiKey,
      body: {
        model: this.options.model,
        messages: [
          {
            role: "system",
            content: readSystemPrompt(),
          },
          {
            role: "user",
            content: JSON.stringify({
              user_input: request.message,
              context: request.context,
            }),
          },
        ],
        stream: false,
        reasoning_effort: this.options.reasoningEffort,
        extra_body: { thinking: { type: "enabled" } },
      },
      providerName: "DeepSeek",
    });
  }

  async completeRadioScript(request: GlmRadioScriptRequest): Promise<unknown> {
    return completeChatJson({
      baseUrl: this.options.baseUrl,
      apiKey: this.options.apiKey,
      body: {
        model: this.options.model,
        messages: [
          {
            role: "system",
            content: readRadioPrompt(),
          },
          {
            role: "user",
            content: JSON.stringify(request),
          },
        ],
        stream: false,
        reasoning_effort: this.options.reasoningEffort,
        extra_body: { thinking: { type: "enabled" } },
      },
      providerName: "DeepSeek",
    });
  }

  async completePlaylistAnalysis(
    request: GlmPlaylistAnalysisRequest,
  ): Promise<unknown> {
    return completeChatJson({
      baseUrl: this.options.baseUrl,
      apiKey: this.options.apiKey,
      body: {
        model: this.options.model,
        messages: [
          {
            role: "system",
            content: readPlaylistAnalysisPrompt(),
          },
          {
            role: "user",
            content: buildPlaylistAnalysisUserMessage(request),
          },
        ],
        stream: false,
        reasoning_effort: this.options.reasoningEffort,
        extra_body: { thinking: { type: "enabled" } },
      },
      providerName: "DeepSeek",
    });
  }

  async completeTrackMetadata(
    request: GlmTrackMetadataRequest,
  ): Promise<unknown> {
    return completeChatJson({
      baseUrl: this.options.baseUrl,
      apiKey: this.options.apiKey,
      body: {
        model: this.options.model,
        messages: buildTrackMetadataMessages(request),
        stream: false,
        reasoning_effort: this.options.reasoningEffort,
        extra_body: { thinking: { type: "enabled" } },
      },
      providerName: "DeepSeek",
    });
  }

  async completeRecommendedPlaylist(
    request: GlmRecommendedPlaylistRequest,
  ): Promise<unknown> {
    return completeChatJson({
      baseUrl: this.options.baseUrl,
      apiKey: this.options.apiKey,
      body: {
        model: this.options.model,
        messages: buildRecommendedPlaylistMessages(request),
        stream: false,
        reasoning_effort: this.options.reasoningEffort,
        extra_body: { thinking: { type: "enabled" } },
      },
      providerName: "DeepSeek",
    });
  }
}

async function completeChatJson({
  baseUrl,
  apiKey,
  body,
  providerName,
}: {
  baseUrl: string;
  apiKey: string;
  body: Record<string, unknown>;
  providerName: string;
}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), BRAIN_TIMEOUT_MS);

  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      logger.warn(
        {
          provider: providerName,
          status: response.status,
          body: redactProviderError(errorText),
          model: String(body.model ?? "unknown"),
        },
        "Brain provider request failed",
      );
      throw new Error(
        `${providerName} request failed with ${response.status}: ${redactProviderError(errorText)}`,
      );
    }

    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = payload.choices?.[0]?.message?.content;

    if (!content) {
      throw new Error(`${providerName} returned empty content`);
    }

    return parseStructuredContent(content);
  } finally {
    clearTimeout(timeout);
  }
}

type DeepSeekProviderOptions = {
  apiKey: string;
  baseUrl: string;
  model: string;
  reasoningEffort: string;
};

class MockGlmProvider implements GlmProvider {
  readonly kind = "mock" as const;

  async completeStructured(request: GlmStructuredRequest): Promise<unknown> {
    const input = request.message.toLowerCase();

    if (input.includes("pause") || input.includes("暂停")) {
      return {
        intent: "pause_music",
        reason: "User asked to pause playback.",
        say: "Playback can rest for a moment.",
        actions: [{ type: "music.pause", params: {} }],
      };
    }

    if (
      input.includes("电台") ||
      input.includes("播报") ||
      input.includes("dj") ||
      input.includes("介绍")
    ) {
      return {
        intent: "render_radio",
        reason: "User asked SkyMu to generate a radio DJ narration.",
        say: "我会把当前播放整理成一段轻一点的电台播报。",
        actions: [
          {
            type: "radio.render",
            params: {
              tone: input.includes("早") ? "morning_radio" : "quiet_gallery",
            },
          },
        ],
      };
    }

    if (input.includes("喜欢") || input.includes("remember")) {
      const value = request.message
        .replace(/记住/g, "")
        .replace(/我喜欢/g, "")
        .replace(/喜欢/g, "")
        .replace(/remember/gi, "")
        .trim();

      return {
        intent: "save_preference",
        reason: "User explicitly asked SkyMu to remember a preference.",
        say: value
          ? `I will keep "${value}" as a preference.`
          : "I can remember that preference.",
        actions: [
          {
            type: "memory.save",
            params: {
              key: "like",
              value: value || request.message,
            },
          },
        ],
      };
    }

    if (input.includes("resume") || input.includes("继续")) {
      return {
        intent: "resume_music",
        reason: "User asked to resume playback.",
        say: "Bringing the room tone back in.",
        actions: [{ type: "music.resume", params: {} }],
      };
    }

    if (input.includes("previous") || input.includes("上一")) {
      return {
        intent: "previous_track",
        reason: "User asked to return to the previous track.",
        say: "Returning to the previous track.",
        actions: [{ type: "music.previous", params: {} }],
      };
    }

    if (input.includes("next") || input.includes("下一")) {
      return {
        intent: "next_track",
        reason: "User asked to move to the next track.",
        say: "Moving to the next quiet track.",
        actions: [{ type: "music.next", params: {} }],
      };
    }

    if (
      input.includes("recommend") ||
      input.includes("推荐") ||
      input.includes("来点")
    ) {
      return {
        intent: "recommend_music",
        reason: "User asked for music suited to a scene or mood; using seed playlist context.",
        say: "我会先按你的初始歌单，接一组相近气质的推荐。",
        actions: [
          {
            type: "music.recommend",
            params: {
              seed: await buildSeedRecommendationQuery(request.message),
              mood: "calm",
              scene: request.message,
              source: "seed-playlist",
            },
          },
        ],
        follow_up: "要更偏华语、原声，还是一点摇滚边缘？",
      };
    }

    return {
      intent: "chat",
      reason: "No actionable music command was detected.",
      say: "I am here. Tell me the room, the hour, or the feeling, and I will shape a listening path.",
      actions: [],
    };
  }

  async completeRadioScript(request: GlmRadioScriptRequest): Promise<unknown> {
    const reason =
      request.currentTrack.reason ??
      request.context.preferences ??
      "低速、稀疏，适合把注意力慢慢放回手边的事情";
    const nextTrack = request.queue?.find(
      (track) => track.title !== request.currentTrack.title,
    );

    return {
      script: `晚上好，这里是 SkyMu。现在为你播放的是《${request.currentTrack.title}》，来自 ${request.currentTrack.artist}。${reason.replace(/[。！？!?]+$/, "")}。${
        nextTrack ? `稍后会接上《${nextTrack.title}》。` : ""
      }声音会保持轻一点，留出一点给手边的事情。`,
    };
  }

  async completePlaylistAnalysis(
    request: GlmPlaylistAnalysisRequest,
  ): Promise<unknown> {
    return {
      playlistHash: request.playlistHash,
      source: "fallback-analysis",
      generatedAt: new Date().toISOString(),
      analysisPrompt: request.analysisPrompt,
      tasteSummary:
        "用户的初始歌单偏向华语情绪表达、影视/动漫原声、旧式华语摇滚、冷感说唱与克制女声。整体不是纯热闹取向，而是喜欢带叙事感、回望感、疏离感和低到中等能量的歌曲。",
      preferenceAxes: [
        "情绪：忧伤、怀旧、克制、疏离、释然、末世感",
        "来源：华语流行、影视原声、动漫原声、华语摇滚、说唱/电子",
        "人声：女声抒情与男声冷感表达并存，也接受器乐原声",
        "能量：以 1-3 为主，少量 4 作为宣泄点",
      ],
      recommendationRules: request.requiredRules,
      searchDirections: [
        "华语 情绪流行 热门 克制 女声",
        "影视原声 华语 热门 怀旧",
        "动漫原声 忧伤 器乐 热门",
        "华语摇滚 经典 热门 宣泄",
        "Ice Paper 冷感 华语说唱 电子 热门",
      ],
      avoid: [
        "优先排除同名不同歌手的歌曲",
        "同一歌手可少量出现，但不要连续堆叠",
        "避免只按歌名复刻原歌单，应沿情绪和来源扩展",
      ],
    };
  }

  async completeTrackMetadata(
    request: GlmTrackMetadataRequest,
  ): Promise<unknown> {
    const text = `${request.title} ${request.artist} ${request.album ?? ""}`.toLowerCase();

    if (text.includes("rock") || text.includes("摇滚") || text.includes("黑豹")) {
      return {
        notes: "偏摇滚和宣泄感的歌曲，适合作为歌单里的高能量边缘。",
        moodTags: ["激昂", "宣泄", "硬朗"],
        sourceTags: ["华语摇滚", "经典老歌"],
        vocalType: "男声",
        energy: 4,
      };
    }

    if (text.includes("ost") || text.includes("原声") || text.includes("anime")) {
      return {
        notes: "带原声叙事感的歌曲，适合补足歌单里的画面和留白。",
        moodTags: ["忧伤", "空寂", "沉思"],
        sourceTags: ["影视原声", "动漫原声"],
        vocalType: "器乐",
        energy: 2,
      };
    }

    return {
      notes: "由系统根据歌名、歌手和专辑生成的初步元数据，适合作为推荐和电台文案线索。",
      moodTags: ["克制", "回望", "温柔"],
      sourceTags: ["华语流行", "情绪流行"],
      vocalType: "男声",
      energy: 2,
    };
  }

  async completeRecommendedPlaylist(
    request: GlmRecommendedPlaylistRequest,
  ): Promise<unknown> {
    const tracks = request.seedPlaylist.tracks.slice(0, request.targetCount);

    return {
      name: "SkyMu 推荐歌单",
      tracks: tracks.map((track) => ({
        title: track.title,
        artist: track.artist,
        album: track.album ?? "",
        notes:
          track.notes ||
          "由系统根据种子歌单保守生成的推荐候选，保留原歌单的情绪轮廓。",
        moodTags: track.moodTags ?? ["克制", "回望"],
        sourceTags: track.sourceTags ?? ["华语流行", "情绪流行"],
        vocalType: track.vocalType ?? "男声",
        energy: track.energy ?? 2,
      })),
    };
  }
}

function readSystemPrompt() {
  return readFileSync(join(process.cwd(), "prompts/system/agent.md"), "utf8");
}

function readRadioPrompt() {
  return readFileSync(join(process.cwd(), "prompts/system/radio.md"), "utf8");
}

function readPlaylistAnalysisPrompt() {
  return readFileSync(
    join(process.cwd(), "prompts/system/playlist-analysis.md"),
    "utf8",
  );
}

function buildPlaylistAnalysisUserMessage(request: GlmPlaylistAnalysisRequest) {
  return [
    request.filledPrompt,
    "",
    "请在 JSON 中使用以下控制字段：",
    JSON.stringify(
      {
        playlistHash: request.playlistHash,
        requiredRules: request.requiredRules,
        analysisPrompt: request.analysisPrompt,
      },
      null,
      2,
    ),
  ].join("\n");
}

function buildTrackMetadataMessages(request: GlmTrackMetadataRequest) {
  return [
    {
      role: "system",
      content: [
        "你是 SkyMu 的歌曲元数据分析器，只返回 JSON。",
        "根据歌名、歌手、专辑推断适合个人音乐 Agent 使用的歌曲元数据。",
        "字段必须为：notes, moodTags, sourceTags, vocalType, energy。",
        "moodTags 和 sourceTags 使用中文短标签，各 2-5 个。",
        "vocalType 只能是：女声、男声、男女合唱、器乐。",
        "energy 是 1 到 5 的整数，1 最安静，5 最强烈。",
        "不要输出 Markdown，不要解释 JSON 之外的内容。",
      ].join("\n"),
    },
    {
      role: "user",
      content: JSON.stringify(request),
    },
  ];
}

function buildRecommendedPlaylistMessages(request: GlmRecommendedPlaylistRequest) {
  return [
    {
      role: "system",
      content: [
        "你是 SkyMu 的推荐歌单生成器，只返回 JSON。",
        "根据用户的 seedPlaylist 和 playlistAnalysis 生成一份可用于网易云搜索的推荐歌单。",
        "输出字段必须为：name, tracks。",
        "tracks 每项必须包含：title, artist, album, notes, moodTags, sourceTags, vocalType, energy。",
        "推荐规则：不要推荐同名不同歌手的歌曲；同歌手歌曲可以少量出现但不要堆叠；优先沿分析中的风格方向找热度较高、可搜索到的歌曲。",
        "notes 用中文说明推荐原因，必须具体到这首歌与用户种子歌单的关联。",
        "moodTags/sourceTags 使用中文短标签，各 2-5 个。",
        "vocalType 只能是：女声、男声、男女合唱、器乐。",
        "energy 是 1 到 5 的整数。",
        "不要输出 Markdown，不要解释 JSON 之外的内容。",
      ].join("\n"),
    },
    {
      role: "user",
      content: JSON.stringify(request),
    },
  ];
}

function parseStructuredContent(content: string) {
  const trimmed = content.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  return JSON.parse(fenced?.[1] ?? trimmed);
}

function redactProviderError(value: string) {
  return value
    .replace(/Bearer\s+[A-Za-z0-9._-]+/g, "Bearer [redacted]")
    .slice(0, 800);
}
