import { createRequire } from "node:module";
import { NextResponse } from "next/server";
import { z } from "zod";
import type { SeedPlaylistTrack } from "@/features/music/seed-playlist";

const searchRequestSchema = z.object({
  title: z.string().trim().optional().default(""),
  artist: z.string().trim().optional().default(""),
});

type NeteaseSearchSong = {
  id: number;
  name?: string;
  ar?: Array<{ name?: string }>;
  artists?: Array<{ name?: string }>;
  al?: {
    name?: string;
  };
  album?: {
    name?: string;
  };
};

type NeteaseSearchResponse = {
  body?: {
    result?: {
      songs?: NeteaseSearchSong[];
    };
  };
};

type NeteaseClient = {
  search(query: {
    keywords: string;
    type?: number;
    limit?: number;
    cookie?: string;
  }): Promise<NeteaseSearchResponse>;
};

export async function GET(request: Request) {
  const url = new URL(request.url);
  const parsed = searchRequestSchema.safeParse({
    title: url.searchParams.get("title") ?? "",
    artist: url.searchParams.get("artist") ?? "",
  });

  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INVALID_SEED_PLAYLIST_SEARCH",
          message: "Song title or artist is required.",
        },
      },
      { status: 400 },
    );
  }

  const keywords = [parsed.data.title, parsed.data.artist]
    .map((item) => item.trim())
    .filter(Boolean)
    .join(" ");

  if (!keywords) {
    return NextResponse.json({
      ok: true,
      data: [],
    });
  }

  try {
    const client = loadNeteaseClient();
    const response = await client.search({
      keywords,
      type: 1,
      limit: 10,
      cookie: process.env.NETEASE_COOKIE,
    });
    const songs = response.body?.result?.songs ?? [];

    return NextResponse.json({
      ok: true,
      data: songs.map(mapSearchSongToSeedTrack),
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "NETEASE_SEED_SEARCH_FAILED",
          message:
            error instanceof Error
              ? error.message
              : "Unable to search Netease songs.",
        },
      },
      { status: 502 },
    );
  }
}

function mapSearchSongToSeedTrack(song: NeteaseSearchSong): SeedPlaylistTrack {
  return {
    title: song.name ?? "未知歌曲",
    artist:
      song.ar?.map((artist) => artist.name).filter(Boolean).join(" / ") ||
      song.artists?.map((artist) => artist.name).filter(Boolean).join(" / ") ||
      "未知歌手",
    album: song.al?.name ?? song.album?.name ?? "",
    notes: "通过网易云音乐搜索添加",
    moodTags: [],
    sourceTags: [],
    vocalType: "器乐",
    energy: 2,
  };
}

function loadNeteaseClient(): NeteaseClient {
  const runtimeRequire = createRequire(import.meta.url);
  return runtimeRequire("NeteaseCloudMusicApi") as NeteaseClient;
}
