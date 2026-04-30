import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import type { ToolResult } from "@/features/music/provider";
import type { TtsInput, TtsProvider, TtsResult, TtsSegment } from "./provider";
import { getVoicePreset } from "./voice-presets";

const mimoTtsResponseSchema = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({
          audio: z.object({
            data: z.string().min(1),
          }),
        }),
      }),
    )
    .min(1),
});

export type MimoTtsFetch = typeof fetch;

export type MimoTtsProviderOptions = {
  apiKey?: string;
  baseUrl?: string;
  model?: string;
  outputDir?: string;
  audioFormat?: "wav";
  fetcher?: MimoTtsFetch;
};

export class MimoTtsProvider implements TtsProvider {
  private readonly apiKey: string | undefined;
  private readonly baseUrl: string;
  private readonly model: string;
  private readonly outputDir: string;
  private readonly audioFormat: "wav";
  private readonly fetcher: MimoTtsFetch;

  constructor(options: MimoTtsProviderOptions = {}) {
    this.apiKey = options.apiKey ?? process.env.MIMO_API_KEY;
    this.baseUrl =
      options.baseUrl ??
      process.env.MIMO_TTS_BASE_URL ??
      "https://token-plan-cn.xiaomimimo.com/v1";
    this.model =
      options.model ??
      process.env.MIMO_TTS_MODEL ??
      "mimo-v2.5-tts-voicedesign";
    this.outputDir =
      options.outputDir ??
      process.env.MIMO_TTS_OUTPUT_DIR ??
      process.env.EDGE_TTS_OUTPUT_DIR ??
      "public/audio/tts";
    this.audioFormat = options.audioFormat ?? "wav";
    this.fetcher = options.fetcher ?? fetch;
  }

  async speak(input: TtsInput): Promise<ToolResult<TtsResult>> {
    const voicePrompt = resolveVoicePrompt(input.voice);
    const cacheKey = createCacheKey({
      provider: "mimo",
      model: this.model,
      text: input.text,
      voicePrompt,
      style: input.style,
      audioFormat: this.audioFormat,
    });
    const outputDir = path.resolve(this.outputDir);
    const audioPath = path.join(outputDir, `${cacheKey}.${this.audioFormat}`);

    try {
      await mkdir(outputDir, { recursive: true });
      const cacheHit = existsSync(audioPath);

      if (!cacheHit) {
        if (!this.apiKey) {
          return {
            ok: false,
            error: {
              code: "MIMO_TTS_MISSING_API_KEY",
              message: "MIMO_API_KEY is required when VOICE_PROVIDER=mimo.",
            },
          };
        }

        const audioBytes = await this.requestSpeech(input.text, voicePrompt);
        await writeFile(audioPath, audioBytes);
      }

      const subtitles = buildSubtitles(input.text);

      return {
        ok: true,
        data: {
          audioUrl: toPublicAudioUrl(this.outputDir, cacheKey, this.audioFormat),
          durationMs: subtitles.at(-1)?.endMs ?? estimateDurationMs(input.text),
          cacheKey,
          cacheHit,
          subtitles,
        },
      };
    } catch (error) {
      return {
        ok: false,
        error: {
          code: "MIMO_TTS_FAILED",
          message:
            error instanceof Error
              ? error.message
              : "MiMo TTS failed to generate speech.",
        },
      };
    }
  }

  async stop(): Promise<ToolResult<{ stopped: boolean }>> {
    return { ok: true, data: { stopped: true } };
  }

  private async requestSpeech(text: string, voicePrompt: string) {
    const response = await this.fetcher(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-key": this.apiKey ?? "",
      },
      body: JSON.stringify({
        model: this.model,
        messages: [
          {
            role: "user",
            content: voicePrompt,
          },
          {
            role: "assistant",
            content: text,
          },
        ],
        audio: {
          format: this.audioFormat,
        },
      }),
    });

    if (!response.ok) {
      const body = await response.text().catch(() => "");
      throw new Error(
        `MiMo TTS returned ${response.status}${body ? `: ${body}` : ""}`,
      );
    }

    const parsed = mimoTtsResponseSchema.safeParse(await response.json());
    if (!parsed.success) {
      throw new Error("MiMo TTS response did not include audio data.");
    }

    return Buffer.from(parsed.data.choices[0].message.audio.data, "base64");
  }
}

function resolveVoicePrompt(voice: string | undefined) {
  if (voice?.trim()) {
    return voice.trim();
  }

  const preset = getVoicePreset(process.env.MIMO_TTS_DEFAULT_VOICE_PRESET);
  if (preset.id === "yujie") {
    return process.env.MIMO_TTS_YUJIE_PROMPT ?? preset.prompt;
  }

  return process.env.MIMO_TTS_LUOLI_PROMPT ?? preset.prompt;
}

function buildSubtitles(text: string): TtsSegment[] {
  const parts = text
    .split(/(?<=[。！？!?])/)
    .map((part) => part.trim())
    .filter(Boolean);

  let cursor = 0;
  return (parts.length > 0 ? parts : [text]).map((part) => {
    const duration = Math.max(1_800, Math.min(5_200, part.length * 180));
    const segment = {
      startMs: cursor,
      endMs: cursor + duration,
      text: part,
    };
    cursor += duration;
    return segment;
  });
}

function createCacheKey(input: Record<string, unknown>) {
  return createHash("sha256")
    .update(JSON.stringify(input))
    .digest("hex")
    .slice(0, 32);
}

function estimateDurationMs(text: string) {
  return Math.max(2_000, Math.min(45_000, text.length * 180));
}

function toPublicAudioUrl(outputDir: string, cacheKey: string, extension: "wav") {
  const normalized = outputDir.replaceAll("\\", "/").replace(/^public\//, "");
  return `/${normalized}/${cacheKey}.${extension}`;
}
