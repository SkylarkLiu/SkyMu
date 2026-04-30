import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MimoTtsProvider } from "@/features/voice/mimo-tts-provider";

const outputDir = "tests/.tmp/mimo-tts";

afterEach(() => {
  rmSync("tests/.tmp", { recursive: true, force: true });
});

describe("MimoTtsProvider", () => {
  it("calls MiMo VoiceDesign with a voice prompt and saves wav audio", async () => {
    const fetcher = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));

      expect(body).toMatchObject({
        model: "mimo-v2.5-tts-voicedesign",
        messages: [
          {
            role: "user",
            content: "成熟、低声、像深夜电台主持人。",
          },
          {
            role: "assistant",
            content: "这里是 SkyMu。",
          },
        ],
        audio: {
          format: "wav",
        },
      });
      expect((init?.headers as Record<string, string>)["api-key"]).toBe("test-key");

      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                audio: {
                  data: Buffer.from("wav-bytes").toString("base64"),
                },
              },
            },
          ],
        }),
      );
    }) as typeof fetch;
    const provider = new MimoTtsProvider({
      apiKey: "test-key",
      outputDir,
      fetcher,
    });

    const result = await provider.speak({
      text: "这里是 SkyMu。",
      voice: "成熟、低声、像深夜电台主持人。",
    });

    expect(result.ok).toBe(true);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(result.data?.audioUrl).toMatch(/^\/tests\/\.tmp\/mimo-tts\/.+\.wav$/);
    expect(result.data?.subtitles?.[0]?.text).toBe("这里是 SkyMu。");
    expect(
      readFileSync(join(outputDir, `${result.data?.cacheKey}.wav`), "utf8"),
    ).toBe("wav-bytes");
  });

  it("hits the cache for the same text and voice prompt", async () => {
    const fetcher = vi.fn(async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                audio: {
                  data: Buffer.from("cached-wav").toString("base64"),
                },
              },
            },
          ],
        }),
      ),
    ) as typeof fetch;
    const provider = new MimoTtsProvider({
      apiKey: "test-key",
      outputDir,
      fetcher,
    });

    const first = await provider.speak({ text: "缓存测试。", voice: "御姐音色" });
    const second = await provider.speak({ text: "缓存测试。", voice: "御姐音色" });

    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(existsSync(join(outputDir, `${first.data?.cacheKey}.wav`))).toBe(true);
  });

  it("returns a friendly error when the API key is missing", async () => {
    const provider = new MimoTtsProvider({
      apiKey: "",
      outputDir,
      fetcher: vi.fn() as typeof fetch,
    });

    const result = await provider.speak({ text: "没有 key。" });

    expect(result.ok).toBe(false);
    expect(result.error?.code).toBe("MIMO_TTS_MISSING_API_KEY");
  });
});
