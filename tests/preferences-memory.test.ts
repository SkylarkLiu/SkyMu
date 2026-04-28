import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createMemoryEvent, listRecentMemoryEvents } from "@/features/memory/repository";
import {
  createPreference,
  deletePreference,
  listPreferences,
  summarizePreferences,
  updatePreference,
} from "@/features/preferences/repository";
import { resetDatabaseForTests } from "@/lib/db/sqlite";

let tempDir: string;

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), "skymu-test-"));
  process.env.SKYMU_DB_PATH = join(tempDir, "test.sqlite");
  resetDatabaseForTests();
});

afterEach(() => {
  resetDatabaseForTests();
  delete process.env.SKYMU_DB_PATH;
  rmSync(tempDir, { recursive: true, force: true });
});

describe("preferences repository", () => {
  it("seeds and persists preferences", () => {
    const seeded = listPreferences();
    expect(seeded.length).toBeGreaterThan(0);

    const created = createPreference({
      type: "artist",
      label: "Nils Frahm",
      weight: 2,
      source: "user",
    });

    const updated = updatePreference(created.id, { weight: 3 });
    expect(updated?.weight).toBe(3);
    expect(summarizePreferences()).toContain("Nils Frahm");

    expect(deletePreference(created.id)).toBe(true);
    expect(summarizePreferences()).not.toContain("Nils Frahm");
  });
});

describe("memory repository", () => {
  it("stores recent memory events", () => {
    createMemoryEvent({
      type: "music_recommendation",
      topic: "night writing",
      value: {
        tracks: ["Room With No Rush"],
      },
    });

    const recent = listRecentMemoryEvents();
    expect(recent[0]?.topic).toBe("night writing");
    expect(recent[0]?.type).toBe("music_recommendation");
  });
});
