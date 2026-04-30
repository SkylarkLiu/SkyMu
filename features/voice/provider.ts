import type { ToolResult } from "@/features/music/provider";

export type TtsSegment = {
  startMs: number;
  endMs: number;
  text: string;
};

export type TtsResult = {
  audioUrl: string;
  durationMs: number;
  cacheKey: string;
  cacheHit?: boolean;
  subtitles?: TtsSegment[];
  srtUrl?: string;
};

export type TtsInput = {
  text: string;
  /**
   * Provider-specific voice value. For MiMo VoiceDesign this is the natural
   * language voice design prompt.
   */
  voice?: string;
  speed?: number;
  style?: "calm" | "late_night" | "warm";
};

export type TtsProvider = {
  speak(input: TtsInput): Promise<ToolResult<TtsResult>>;
  stop(): Promise<ToolResult<{ stopped: boolean }>>;
};
