import { createHash } from "node:crypto";
import type { ToolResult } from "@/features/music/provider";
import { createFallbackTtsProvider, createTtsProvider } from "@/features/voice/tts";
import { createDuckingPlan } from "@/features/voice/ducking";
import { buildRadioScriptWithBrain } from "./script";
import {
  readCachedRadioScript,
  writeCachedRadioScript,
} from "./script-cache";
import type { RadioRenderRequest, RadioRenderResponse } from "./schema";

export async function renderRadioEpisode(
  input: RadioRenderRequest,
): Promise<ToolResult<RadioRenderResponse>> {
  const cachedScript = input.forceRefresh
    ? null
    : await readCachedRadioScript(input);
  const renderedScript = cachedScript
    ? {
        script: cachedScript.script,
        scriptSource: "brain" as const,
        cacheHit: true,
      }
    : {
        ...(await buildRadioScriptWithBrain(input)),
        cacheHit: false,
      };
  const script = renderedScript.script;

  if (!cachedScript && renderedScript.scriptSource === "brain") {
    await writeCachedRadioScript(input, script);
  }

  const primaryResult = await createTtsProvider().speak({
    text: script,
    voice: input.voicePrompt,
    style: input.tone === "late_night_dj" ? "late_night" : "calm",
  });
  const ttsResult =
    primaryResult.ok ||
    process.env.VOICE_PROVIDER === "mock" ||
    process.env.VOICE_PROVIDER === "mimo"
      ? primaryResult
      : await createFallbackTtsProvider().speak({
          text: script,
          voice: input.voicePrompt,
          style: input.tone === "late_night_dj" ? "late_night" : "calm",
        });

  if (!ttsResult.ok || !ttsResult.data) {
    return {
      ok: false,
      error: ttsResult.error ?? {
        code: "RADIO_TTS_FAILED",
        message: "Unable to render radio speech.",
      },
    };
  }

  return {
    ok: true,
    data: {
      id: `radio-${createHash("sha256").update(script).digest("hex").slice(0, 16)}`,
      trackId: input.currentTrack.id,
      title: `SkyMu 电台 - ${input.currentTrack.title}`,
      script,
      scriptSource: renderedScript.scriptSource,
      scriptNotice:
        renderedScript.scriptSource === "fallback" ? "当前文案为系统生成" : undefined,
      scriptCacheHit: renderedScript.cacheHit,
      audioUrl: ttsResult.data.audioUrl,
      ttsCacheKey: ttsResult.data.cacheKey,
      ttsCacheHit: ttsResult.data.cacheHit,
      durationMs: ttsResult.data.durationMs,
      subtitles: ttsResult.data.subtitles ?? [],
      ducking: createDuckingPlan({
        durationMs: ttsResult.data.durationMs,
        isMusicPlaying: true,
      }),
    },
  };
}
