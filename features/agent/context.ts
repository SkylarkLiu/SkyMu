import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { summarizeRecentMemory } from "@/features/memory/repository";
import {
  buildSeedRecommendationPrompt,
  summarizeSeedPlaylistAnalysis,
} from "@/features/music/playlist-analysis";
import { summarizeSeedPlaylist } from "@/features/music/seed-playlist";
import { summarizePreferences } from "@/features/preferences/repository";

export type AgentContext = {
  now: string;
  tasteNotes: string;
  routineNotes: string;
  moodRules: string;
  preferences: string;
  recentMemory: string;
  seedPlaylist: string;
  seedPlaylistAnalysis: string;
  recommendationPrompt: string;
};

export async function buildAgentContext(): Promise<AgentContext> {
  return {
    now: new Date().toISOString(),
    tasteNotes: await readDataFile("taste.md"),
    routineNotes: await readDataFile("routines.md"),
    moodRules: await readDataFile("mood-rules.md"),
    preferences: summarizePreferences(),
    recentMemory: summarizeRecentMemory(),
    seedPlaylist: await summarizeSeedPlaylist(),
    seedPlaylistAnalysis: await summarizeSeedPlaylistAnalysis(),
    recommendationPrompt: await buildSeedRecommendationPrompt(),
  };
}

async function readDataFile(name: string) {
  return readFile(join(process.cwd(), "data", name), "utf8").catch(() => "");
}
