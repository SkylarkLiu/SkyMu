import { cleanupTtsCache, type TtsCacheCleanupResult } from "./cache";

type MaintenanceState = {
  started: boolean;
  interval?: ReturnType<typeof setInterval>;
  lastRun?: TtsCacheCleanupResult;
  lastError?: string;
};

const state = globalThis as typeof globalThis & {
  __skymuTtsCacheMaintenance?: MaintenanceState;
};

export function ensureTtsCacheMaintenanceStarted() {
  state.__skymuTtsCacheMaintenance ??= { started: false };

  if (state.__skymuTtsCacheMaintenance.started) {
    return state.__skymuTtsCacheMaintenance;
  }

  state.__skymuTtsCacheMaintenance.started = true;
  void runTtsCacheMaintenance();

  const intervalMs = Number(
    process.env.TTS_CACHE_CLEANUP_INTERVAL_MS ??
      process.env.EDGE_TTS_CACHE_CLEANUP_INTERVAL_MS ??
      1000 * 60 * 60 * 24,
  );
  state.__skymuTtsCacheMaintenance.interval = setInterval(() => {
    void runTtsCacheMaintenance();
  }, intervalMs);
  state.__skymuTtsCacheMaintenance.interval.unref?.();

  return state.__skymuTtsCacheMaintenance;
}

export async function runTtsCacheMaintenance() {
  state.__skymuTtsCacheMaintenance ??= { started: false };

  try {
    const result = await cleanupTtsCache();
    state.__skymuTtsCacheMaintenance.lastRun = result;
    state.__skymuTtsCacheMaintenance.lastError = undefined;
    return result;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "TTS cache cleanup failed.";
    state.__skymuTtsCacheMaintenance.lastError = message;
    return {
      scanned: 0,
      removed: 0,
      outputDir:
        process.env.MIMO_TTS_OUTPUT_DIR ??
        process.env.EDGE_TTS_OUTPUT_DIR ??
        "public/audio/tts",
    };
  }
}

export function getTtsCacheMaintenanceState() {
  state.__skymuTtsCacheMaintenance ??= { started: false };
  return state.__skymuTtsCacheMaintenance;
}
