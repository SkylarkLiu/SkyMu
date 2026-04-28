import { existsSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EdgeTtsProvider } from "@/features/voice/edge-tts-provider";

const outputDir = "tests/.tmp/edge-tts";

afterEach(() => {
  rmSync("tests/.tmp", { recursive: true, force: true });
});

describe("EdgeTtsProvider", () => {
  it("invokes edge-tts and returns parsed subtitles", async () => {
    const runner = vi.fn(async (_file: string, args: string[]) => {
      const audioPath = args[args.indexOf("--write-media") + 1];
      const srtPath = args[args.indexOf("--write-subtitles") + 1];
      writeFileSync(audioPath, "mp3");
      writeFileSync(
        srtPath,
        `1
00:00:00,000 --> 00:00:01,800
这里是 SkyMu。`,
      );
    });
    const provider = new EdgeTtsProvider({ outputDir, execFileRunner: runner });

    const result = await provider.speak({ text: "这里是 SkyMu。", voice: "zh-CN-YunxiNeural" });

    expect(result.ok).toBe(true);
    expect(runner).toHaveBeenCalledOnce();
    expect(result.data?.audioUrl).toMatch(/^\/tests\/\.tmp\/edge-tts\/.+\.mp3$/);
    expect(result.data?.durationMs).toBe(1800);
    expect(result.data?.subtitles?.[0]?.text).toBe("这里是 SkyMu。");
  });

  it("hits the cache on repeated text", async () => {
    const runner = vi.fn(async (_file: string, args: string[]) => {
      const audioPath = args[args.indexOf("--write-media") + 1];
      const srtPath = args[args.indexOf("--write-subtitles") + 1];
      writeFileSync(audioPath, "mp3");
      writeFileSync(
        srtPath,
        `1
00:00:00,000 --> 00:00:02,000
缓存字幕。`,
      );
    });
    const provider = new EdgeTtsProvider({ outputDir, execFileRunner: runner });

    const first = await provider.speak({ text: "缓存测试。", voice: "zh-CN-YunxiNeural" });
    const second = await provider.speak({ text: "缓存测试。", voice: "zh-CN-YunxiNeural" });

    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    expect(runner).toHaveBeenCalledOnce();
    expect(existsSync(join(outputDir, `${first.data?.cacheKey}.mp3`))).toBe(true);
  });
});
