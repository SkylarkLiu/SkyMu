import { EdgeTtsProvider } from "./edge-tts-provider";
import { MimoTtsProvider } from "./mimo-tts-provider";
import { mockTtsProvider, MockTtsProvider } from "./mock-tts-provider";
import type { TtsProvider } from "./provider";

export type { TtsInput, TtsProvider, TtsResult, TtsSegment } from "./provider";

export function createTtsProvider(): TtsProvider {
  if (process.env.VOICE_PROVIDER === "mimo") {
    return new MimoTtsProvider();
  }

  if (process.env.VOICE_PROVIDER === "edge") {
    return new EdgeTtsProvider();
  }

  return mockTtsProvider;
}

export function createFallbackTtsProvider(): TtsProvider {
  return new MockTtsProvider();
}

export function getVoiceProvider(): TtsProvider {
  return createTtsProvider();
}
