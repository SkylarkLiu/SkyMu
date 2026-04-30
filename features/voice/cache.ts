import { readdir, rm, stat } from "node:fs/promises";
import path from "node:path";

const mediaExtensions = new Set([".mp3", ".srt", ".wav"]);

export type TtsCacheCleanupResult = {
  scanned: number;
  removed: number;
  outputDir: string;
};

export async function cleanupTtsCache({
  outputDir =
    process.env.MIMO_TTS_OUTPUT_DIR ??
    process.env.EDGE_TTS_OUTPUT_DIR ??
    "public/audio/tts",
  maxAgeMs = Number(
    process.env.TTS_CACHE_MAX_AGE_MS ??
      process.env.EDGE_TTS_CACHE_MAX_AGE_MS ??
      1000 * 60 * 60 * 24 * 14,
  ),
  now = new Date(),
}: {
  outputDir?: string;
  maxAgeMs?: number;
  now?: Date;
} = {}): Promise<TtsCacheCleanupResult> {
  const absoluteOutputDir =
    outputDir === "public/audio/tts"
      ? path.join(process.cwd(), "public", "audio", "tts")
      : path.resolve(/* turbopackIgnore: true */ outputDir);

  const entries = await readdir(absoluteOutputDir).catch(() => []);
  let scanned = 0;
  let removed = 0;

  await Promise.all(
    entries.map(async (entry) => {
      const filePath = path.join(absoluteOutputDir, entry);
      const extension = path.extname(entry);
      if (!mediaExtensions.has(extension)) {
        return;
      }

      scanned += 1;
      const fileStat = await stat(filePath).catch(() => null);
      if (!fileStat) {
        return;
      }

      if (now.getTime() - fileStat.mtimeMs > maxAgeMs) {
        await rm(filePath, { force: true });
        removed += 1;
      }
    }),
  );

  return { scanned, removed, outputDir };
}
