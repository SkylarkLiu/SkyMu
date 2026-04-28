import type { AgentAction } from "@/features/agent/schema";
import { createMemoryEvent } from "@/features/memory/repository";
import { buildSeedRecommendationPrompt } from "@/features/music/playlist-analysis";
import { buildSeedRecommendationQuery } from "@/features/music/seed-playlist";
import { summarizePreferences } from "@/features/preferences/repository";
import { getMusicProvider, type ToolResult } from "./provider";

export type MusicToolExecution = {
  action: AgentAction;
  result: ToolResult<unknown>;
};

export async function executeMusicAction(
  action: AgentAction,
): Promise<MusicToolExecution | null> {
  const provider = getMusicProvider();

  switch (action.type) {
    case "music.search": {
      const query = readStringParam(action, "query", "quiet focus");
      return { action, result: await provider.search(query) };
    }
    case "music.recommend": {
      const scene = readOptionalStringParam(action, "scene");
      const seed = await readRecommendationSeed(action, scene);
      const mood = readOptionalStringParam(action, "mood");
      const preferenceSummary = summarizePreferences();
      const recommendationPrompt = await buildSeedRecommendationPrompt();
      const recommendations = await provider.recommend(
        `${seed}\n${recommendationPrompt}\n${preferenceSummary}`,
        mood,
        scene,
      );

      if (recommendations.ok && recommendations.data?.[0]) {
        await provider.play(recommendations.data[0].id);
        createMemoryEvent({
          type: "music_recommendation",
          topic: scene ?? mood ?? seed,
          value: recommendations.data.map((track) => ({
            id: track.id,
            title: track.title,
            artist: track.artist,
            reason: track.reason,
          })),
        });
      }

      return { action, result: recommendations };
    }
    case "music.play": {
      const trackId = readStringParam(action, "trackId", "forever-young-aiyiliang");
      const result = await provider.play(trackId);
      if (result.ok && result.data) {
        createMemoryEvent({
          type: "music_playback",
          topic: result.data.current.id,
          value: {
            command: "play",
            track: result.data.current,
          },
        });
      }
      return { action, result };
    }
    case "music.pause":
      return { action, result: await provider.pause() };
    case "music.resume":
      return { action, result: await provider.resume() };
    case "music.previous":
      return { action, result: await provider.previous() };
    case "music.next":
      {
        const result = await provider.next();
        if (result.ok && result.data) {
          createMemoryEvent({
            type: "music_playback",
            topic: result.data.current.id,
            value: {
              command: "next",
              track: result.data.current,
            },
          });
        }
        return { action, result };
      }
    case "music.current":
      return { action, result: await provider.current() };
    default:
      return null;
  }
}

async function readRecommendationSeed(action: AgentAction, scene?: string) {
  const explicitSeed = readOptionalStringParam(action, "seed");
  const source = readOptionalStringParam(action, "source");

  if (explicitSeed && explicitSeed !== "quiet focus") {
    return explicitSeed;
  }

  if (source === "seed-playlist" || !explicitSeed) {
    return buildSeedRecommendationQuery(scene);
  }

  return explicitSeed;
}

function readStringParam(action: AgentAction, key: string, fallback: string) {
  const value = action.params[key];
  return typeof value === "string" && value.trim().length > 0
    ? value
    : fallback;
}

function readOptionalStringParam(action: AgentAction, key: string) {
  const value = action.params[key];
  return typeof value === "string" && value.trim().length > 0
    ? value
    : undefined;
}
