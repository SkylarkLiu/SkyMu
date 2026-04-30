import { getBrainProvider } from "@/lib/glm/client";
import { logger } from "@/lib/logger";
import { agentResponseSchema, type AgentResponse } from "./schema";
import { buildAgentContext } from "./context";
import { buildSeedRecommendationQuery } from "@/features/music/seed-playlist";

export async function routeAgentMessage(message: string): Promise<AgentResponse> {
  const provider = getBrainProvider();
  const context = await buildAgentContext();
  const raw = await provider
    .completeStructured({
      message,
      context,
    })
    .catch((error) => {
      logger.warn(
        {
          provider: provider.kind,
          error: error instanceof Error ? error.message : String(error),
        },
        "Agent brain provider unavailable",
      );
      return null;
    });

  const parsed = agentResponseSchema.safeParse(raw);

  if (parsed.success) {
    return parsed.data;
  }

  if (raw !== null) {
    logger.warn(
      {
        provider: provider.kind,
        issues: parsed.error.issues,
      },
      "Agent brain output failed schema validation",
    );
  }

  return fallbackAgentResponseFromSeedPlaylist(message);
}

export function fallbackAgentResponse(message: string): AgentResponse {
  const input = message.toLowerCase();

  if (
    input.includes("电台") ||
    input.includes("播报") ||
    input.includes("dj") ||
    input.includes("介绍")
  ) {
    return {
      intent: "render_radio",
      reason: "Brain provider unavailable or invalid; local fallback detected a radio narration request.",
      say: "我先用当前播放生成一段轻一点的电台播报。",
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

  if (input.includes("喜欢") || input.includes("记住") || input.includes("remember")) {
    const value = message
      .replace(/记住/g, "")
      .replace(/我喜欢/g, "")
      .replace(/喜欢/g, "")
      .replace(/remember/gi, "")
      .trim();

    return {
      intent: "save_preference",
      reason: "Brain provider unavailable or invalid; local fallback detected a preference save request.",
      say: value ? `我会记住你喜欢「${value}」。` : "我会记住这个偏好。",
      actions: [
        {
          type: "memory.save",
          params: {
            key: "like",
            value: value || message,
          },
        },
      ],
    };
  }

  if (input.includes("暂停") || input.includes("pause")) {
    return {
      intent: "pause_music",
      reason: "Brain provider unavailable or invalid; local fallback detected pause.",
      say: "先把音乐停一下。",
      actions: [{ type: "music.pause", params: {} }],
    };
  }

  if (input.includes("继续") || input.includes("resume")) {
    return {
      intent: "resume_music",
      reason: "Brain provider unavailable or invalid; local fallback detected resume.",
      say: "把音乐轻轻接回来。",
      actions: [{ type: "music.resume", params: {} }],
    };
  }

  if (input.includes("上一") || input.includes("previous")) {
    return {
      intent: "previous_track",
      reason: "Brain provider unavailable or invalid; local fallback detected previous track.",
      say: "回到上一首。",
      actions: [{ type: "music.previous", params: {} }],
    };
  }

  if (input.includes("下一") || input.includes("next")) {
    return {
      intent: "next_track",
      reason: "Brain provider unavailable or invalid; local fallback detected next track.",
      say: "切到下一首。",
      actions: [{ type: "music.next", params: {} }],
    };
  }

  if (
    input.includes("推荐") ||
    input.includes("来点") ||
    input.includes("放点") ||
    input.includes("播放") ||
    input.includes("recommend")
  ) {
    return {
      intent: "recommend_music",
      reason: "Brain provider unavailable or invalid; local fallback detected a music recommendation request.",
      say: "我先给你接一组安静、低速的推荐。",
      actions: [
        {
          type: "music.recommend",
          params: {
            seed: "Forever Young 艾怡良 | 哀と悲 六三四Musashi | 中间人 Ice Paper",
            mood: "calm",
            scene: message,
            source: "seed-playlist",
          },
        },
      ],
      follow_up: "要更偏氛围、钢琴，还是轻电子？",
    };
  }

  return {
    intent: "chat",
    reason: "Brain output failed schema validation or provider was unavailable.",
    say: `我听见了：「${message}」。你可以告诉我想要的场景、情绪，或者让我生成电台播报。`,
    actions: [],
    follow_up: "要我先放一组安静的推荐吗？",
  };
}

export async function fallbackAgentResponseFromSeedPlaylist(
  message: string,
): Promise<AgentResponse> {
  const response = fallbackAgentResponse(message);
  const action = response.actions[0];

  if (action?.type !== "music.recommend") {
    return response;
  }

  return {
    ...response,
    actions: [
      {
        ...action,
        params: {
          ...action.params,
          seed: await buildSeedRecommendationQuery(message),
          source: "seed-playlist",
        },
      },
    ],
  };
}
