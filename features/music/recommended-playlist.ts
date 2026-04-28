import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join } from "node:path";
import { z } from "zod";
import { getGlmProvider } from "@/lib/glm/client";
import { hashPlaylist, loadOrCreateSeedPlaylistAnalysis } from "./playlist-analysis";
import {
  loadSeedPlaylist,
  seedPlaylistTrackSchema,
  type SeedPlaylist,
  type SeedPlaylistTrack,
} from "./seed-playlist";

export const recommendedPlaylistSchema = z.object({
  name: z.string().trim().min(1),
  source: z.enum(["glm-recommended-playlist", "fallback-recommended-playlist"]),
  generatedAt: z.string().trim().min(1),
  seedPlaylistHash: z.string().trim().min(8),
  tracks: z.array(seedPlaylistTrackSchema).min(1),
});

const glmRecommendedPlaylistSchema = z.object({
  name: z.string().trim().min(1).default("SkyMu 推荐歌单"),
  tracks: z.array(seedPlaylistTrackSchema).min(1),
});

export type RecommendedPlaylist = z.infer<typeof recommendedPlaylistSchema>;

export async function loadOrCreateRecommendedPlaylist(options?: {
  forceRefresh?: boolean;
}) {
  const seedPlaylist = await loadSeedPlaylist();
  const seedPlaylistHash = hashPlaylist(seedPlaylist);

  if (!options?.forceRefresh) {
    const cached = await readCachedRecommendedPlaylist(seedPlaylistHash);
    if (cached) {
      return cached;
    }
  }

  const playlist = await generateRecommendedPlaylist(
    seedPlaylist,
    seedPlaylistHash,
  );
  await saveRecommendedPlaylist(playlist);
  return playlist;
}

export async function saveRecommendedPlaylist(playlist: RecommendedPlaylist) {
  const parsed = recommendedPlaylistSchema.parse(playlist);
  const path = getRecommendedPlaylistPath();
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(parsed, null, 2)}\n`, "utf8");
  return parsed;
}

export async function buildRecommendedRecommendationQuery(options?: {
  forceRefresh?: boolean;
}) {
  const playlist = await loadOrCreateRecommendedPlaylist(options);
  return playlist.tracks
    .map((track) => `${track.title} ${track.artist}`)
    .join(" | ");
}

async function readCachedRecommendedPlaylist(seedPlaylistHash: string) {
  const raw = await readFile(getRecommendedPlaylistPath(), "utf8").catch(
    () => "",
  );

  if (!raw) {
    return null;
  }

  const parsed = recommendedPlaylistSchema.safeParse(safeJsonParse(raw));

  if (!parsed.success || parsed.data.seedPlaylistHash !== seedPlaylistHash) {
    return null;
  }

  return parsed.data;
}

async function generateRecommendedPlaylist(
  seedPlaylist: SeedPlaylist,
  seedPlaylistHash: string,
): Promise<RecommendedPlaylist> {
  const provider = getGlmProvider();

  if (provider.kind === "brain") {
    const analysis = await loadOrCreateSeedPlaylistAnalysis().catch(() => null);
    const raw = await provider
      .completeRecommendedPlaylist({
        seedPlaylist,
        playlistAnalysis: analysis
          ? {
              tasteSummary: analysis.tasteSummary,
              preferenceAxes: analysis.preferenceAxes,
              searchDirections: analysis.searchDirections,
              avoid: analysis.avoid,
            }
          : undefined,
        targetCount: 8,
      })
      .catch(() => null);
    const parsed = glmRecommendedPlaylistSchema.safeParse(raw);

    if (parsed.success) {
      return {
        name: parsed.data.name,
        source: "glm-recommended-playlist",
        generatedAt: new Date().toISOString(),
        seedPlaylistHash,
        tracks: normalizeRecommendedTracks(parsed.data.tracks),
      };
    }
  }

  return buildFallbackRecommendedPlaylist(seedPlaylist, seedPlaylistHash);
}

function buildFallbackRecommendedPlaylist(
  seedPlaylist: SeedPlaylist,
  seedPlaylistHash: string,
): RecommendedPlaylist {
  return {
    name: "SkyMu 推荐歌单",
    source: "fallback-recommended-playlist",
    generatedAt: new Date().toISOString(),
    seedPlaylistHash,
    tracks: seedPlaylist.tracks.slice(0, 8).map((track) => ({
      ...track,
      notes:
        track.notes ||
        "当前推荐歌单由系统基于种子歌单保守生成，保留原始口味线索。",
    })),
  };
}

function normalizeRecommendedTracks(tracks: SeedPlaylistTrack[]) {
  const seenTitles = new Set<string>();
  const artistCounts = new Map<string, number>();
  const deduped: SeedPlaylistTrack[] = [];

  for (const track of tracks) {
    const titleKey = normalizeText(track.title);
    const artistKey = normalizeText(track.artist);

    if (seenTitles.has(titleKey)) {
      continue;
    }

    if ((artistCounts.get(artistKey) ?? 0) >= 2) {
      continue;
    }

    deduped.push(track);
    seenTitles.add(titleKey);
    artistCounts.set(artistKey, (artistCounts.get(artistKey) ?? 0) + 1);
  }

  return deduped.length > 0 ? deduped.slice(0, 12) : tracks.slice(0, 8);
}

function getRecommendedPlaylistPath() {
  if (process.env.RECOMMENDED_PLAYLIST_PATH) {
    return isAbsolute(process.env.RECOMMENDED_PLAYLIST_PATH)
      ? process.env.RECOMMENDED_PLAYLIST_PATH
      : join(
          /*turbopackIgnore: true*/ process.cwd(),
          process.env.RECOMMENDED_PLAYLIST_PATH,
        );
  }

  return join(
    /*turbopackIgnore: true*/ process.cwd(),
    "data",
    "recommended-playlist.json",
  );
}

function normalizeText(value: string) {
  return value.toLowerCase().replace(/\s+/g, "").trim();
}

function safeJsonParse(raw: string) {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}
