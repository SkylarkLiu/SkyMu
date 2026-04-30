import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import type { ToolResult } from "@/features/music/provider";
import type { TtsInput, TtsProvider, TtsResult } from "./provider";
import { parseSrtToSubtitles } from "./srt";

const execFileAsync = promisify(execFile);

export type EdgeTtsExecFileRunner = (
  file: string,
  args: string[],
  options: { timeout: number },
) => Promise<unknown>;

export type EdgeTtsProviderOptions = {
  outputDir?: string;
  execFileRunner?: EdgeTtsExecFileRunner;
};

export class EdgeTtsProvider implements TtsProvider {
  private readonly outputDir: string;
  private readonly execFileRunner: EdgeTtsExecFileRunner;

  constructor(options: EdgeTtsProviderOptions = {}) {
    this.outputDir =
      options.outputDir ??
      process.env.EDGE_TTS_OUTPUT_DIR ??
      "public/audio/tts";
    this.execFileRunner = options.execFileRunner ?? execFileAsync;
  }

  async speak(input: TtsInput): Promise<ToolResult<TtsResult>> {
    const voice = input.voice ?? process.env.EDGE_TTS_VOICE ?? "zh-CN-YunxiNeural";
    const rate = process.env.EDGE_TTS_RATE ?? speedToRate(input.speed) ?? "-8%";
    const volume = process.env.EDGE_TTS_VOLUME ?? "+0%";
    const pitch = process.env.EDGE_TTS_PITCH ?? "-2Hz";
    const cacheKey = createCacheKey({
      text: input.text,
      voice,
      rate,
      volume,
      pitch,
      style: input.style,
    });
    const outputDir = path.resolve(this.outputDir);
    const audioPath = path.join(outputDir, `${cacheKey}.mp3`);
    const srtPath = path.join(outputDir, `${cacheKey}.srt`);

    try {
      await mkdir(outputDir, { recursive: true });
      const cacheHit = existsSync(audioPath) && existsSync(srtPath);

      if (!cacheHit) {
        await this.execFileRunner(
          "edge-tts",
          [
            "--voice",
            voice,
            "--rate",
            rate,
            "--volume",
            volume,
            "--pitch",
            pitch,
            "--text",
            input.text,
            "--write-media",
            audioPath,
            "--write-subtitles",
            srtPath,
          ],
          { timeout: 60_000 },
        );
      }

      const subtitles = existsSync(srtPath)
        ? parseSrtToSubtitles(await readFile(srtPath, "utf8"))
        : [];

      return {
        ok: true,
        data: {
          audioUrl: toPublicAudioUrl(this.outputDir, cacheKey, "mp3"),
          durationMs: subtitles.at(-1)?.endMs ?? estimateDurationMs(input.text),
          cacheKey,
          cacheHit,
          subtitles,
          srtUrl: toPublicAudioUrl(this.outputDir, cacheKey, "srt"),
        },
      };
    } catch (error) {
      return {
        ok: false,
        error: {
          code: "EDGE_TTS_FAILED",
          message:
            error instanceof Error
              ? error.message
              : "Edge TTS failed to generate speech.",
        },
      };
    }
  }

  async stop(): Promise<ToolResult<{ stopped: boolean }>> {
    return { ok: true, data: { stopped: true } };
  }
}

function createCacheKey(input: Record<string, unknown>) {
  return createHash("sha256")
    .update(JSON.stringify(input))
    .digest("hex")
    .slice(0, 32);
}

function speedToRate(speed?: number) {
  if (speed === undefined) {
    return undefined;
  }

  const percent = Math.round((speed - 1) * 100);
  return `${percent >= 0 ? "+" : ""}${percent}%`;
}

function estimateDurationMs(text: string) {
  return Math.max(2_000, Math.min(45_000, text.length * 180));
}

function toPublicAudioUrl(outputDir: string, cacheKey: string, extension: "mp3" | "srt") {
  const normalized = outputDir.replaceAll("\\", "/").replace(/^public\//, "");
  return `/${normalized}/${cacheKey}.${extension}`;
}
