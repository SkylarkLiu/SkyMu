import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { utimes } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTtsCache } from "@/features/voice/cache";
import { createDuckingPlan } from "@/features/voice/ducking";

const tmpRoot = "tests/.tmp-voice-cache";
const outputDir = `${tmpRoot}/tts-cache`;

afterEach(() => {
  rmSync(tmpRoot, { recursive: true, force: true });
});

describe("tts cache cleanup", () => {
  it("removes expired mp3 and srt files only", async () => {
    mkdirSync(outputDir, { recursive: true });
    const oldMp3 = join(outputDir, "old.mp3");
    const oldSrt = join(outputDir, "old.srt");
    const freshMp3 = join(outputDir, "fresh.mp3");
    const note = join(outputDir, "note.txt");
    writeFileSync(oldMp3, "mp3");
    writeFileSync(oldSrt, "srt");
    writeFileSync(freshMp3, "mp3");
    writeFileSync(note, "note");

    const oldDate = new Date("2026-04-01T00:00:00.000Z");
    await utimes(oldMp3, oldDate, oldDate);
    await utimes(oldSrt, oldDate, oldDate);

    const result = await cleanupTtsCache({
      outputDir,
      maxAgeMs: 1_000,
      now: new Date("2026-04-24T00:00:00.000Z"),
    });

    expect(result).toEqual({ scanned: 3, removed: 2, outputDir });
  });
});

describe("ducking plan", () => {
  it("returns a non-destructive strategy for active music", () => {
    expect(createDuckingPlan({ durationMs: 12_000, isMusicPlaying: true })).toMatchObject({
      enabled: true,
      targetMusicVolume: 0.38,
    });
  });
});
