export type DuckingPlan = {
  enabled: boolean;
  targetMusicVolume: number;
  fadeMs: number;
  releaseMs: number;
  reason: string;
};

export function createDuckingPlan({
  durationMs,
  isMusicPlaying,
}: {
  durationMs: number;
  isMusicPlaying: boolean;
}): DuckingPlan {
  return {
    enabled: isMusicPlaying && durationMs > 0,
    targetMusicVolume: isMusicPlaying ? 0.38 : 1,
    fadeMs: 900,
    releaseMs: 1_400,
    reason: isMusicPlaying
      ? "电台播报期间预留音乐压低策略，本次只返回计划，不做混音。"
      : "当前无需压低音乐。",
  };
}
