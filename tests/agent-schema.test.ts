import { describe, expect, it } from "vitest";
import { agentChatResponseSchema, agentResponseSchema } from "@/features/agent/schema";
import { fallbackAgentResponse } from "@/features/agent/router";

describe("agent response schema", () => {
  it("accepts structured brain output", () => {
    const parsed = agentResponseSchema.safeParse({
      intent: "recommend_music",
      reason: "scene request",
      say: "Try a quiet focus set.",
      actions: [
        {
          type: "music.recommend",
          params: {
            seed: "focus",
          },
        },
      ],
    });

    expect(parsed.success).toBe(true);
  });

  it("keeps fallback schema-valid", () => {
    expect(agentResponseSchema.safeParse(fallbackAgentResponse("hello")).success).toBe(
      true,
    );
  });

  it("falls back to executable recommendation actions", () => {
    const response = fallbackAgentResponse("来点适合凌晨写字的歌");

    expect(response.intent).toBe("recommend_music");
    expect(response.actions[0]?.type).toBe("music.recommend");
  });

  it("falls back to executable memory save actions", () => {
    const response = fallbackAgentResponse("记住我喜欢 late night ambient");

    expect(response.intent).toBe("save_preference");
    expect(response.actions[0]).toMatchObject({
      type: "memory.save",
      params: {
        value: "late night ambient",
      },
    });
  });

  it("falls back to executable radio render actions", () => {
    const response = fallbackAgentResponse("请生成一段电台播报");

    expect(response.intent).toBe("render_radio");
    expect(response.actions[0]?.type).toBe("radio.render");
  });

  it("accepts executed tool results on chat responses", () => {
    const parsed = agentChatResponseSchema.safeParse({
      ...fallbackAgentResponse("hello"),
      toolResults: [
        {
          action: {
            type: "music.pause",
            params: {},
          },
          result: {
            ok: true,
            data: {
              paused: true,
            },
          },
        },
      ],
    });

    expect(parsed.success).toBe(true);
  });
});
