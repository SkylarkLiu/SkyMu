import { createHash } from "node:crypto";
import type { ToolResult } from "@/features/music/provider";
import type { TtsInput, TtsProvider, TtsResult, TtsSegment } from "./provider";

let lastCacheKey: string | undefined;

export class MockTtsProvider implements TtsProvider {
  async speak(input: TtsInput): Promise<ToolResult<TtsResult>> {
    const cacheKey = `mock-tts-${createHash("sha256")
      .update(input.text)
      .digest("hex")
      .slice(0, 16)}`;
    lastCacheKey = cacheKey;

    return {
      ok: true,
      data: {
        audioUrl: "",
        durationMs: estimateDurationMs(input.text),
        cacheKey,
        cacheHit: false,
        subtitles: buildMockSubtitles(input.text),
      },
    };
  }

  async stop(): Promise<ToolResult<{ stopped: boolean }>> {
    lastCacheKey = undefined;
    return { ok: true, data: { stopped: true } };
  }
}

export const mockTtsProvider = new MockTtsProvider();

export function getLastMockTtsCacheKey() {
  return lastCacheKey;
}

function buildMockSubtitles(text: string): TtsSegment[] {
  const parts = text
    .split(/(?<=[。！？!?])/)
    .map((part) => part.trim())
    .filter(Boolean);

  let cursor = 0;
  return (parts.length > 0 ? parts : [text]).map((part) => {
    const duration = Math.max(1_800, Math.min(5_000, part.length * 170));
    const segment = {
      startMs: cursor,
      endMs: cursor + duration,
      text: part,
    };
    cursor += duration;
    return segment;
  });
}

function estimateDurationMs(text: string) {
  return Math.max(2_000, Math.min(45_000, text.length * 180));
}
