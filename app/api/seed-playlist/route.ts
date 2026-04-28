import { NextResponse } from "next/server";
import { z } from "zod";
import {
  addSeedPlaylistTrack,
  loadSeedPlaylist,
  seedPlaylistTrackSchema,
} from "@/features/music/seed-playlist";
import { syncSeedPlaylistPlayback } from "@/features/music/playlist-sync";

const addSeedTrackRequestSchema = z.object({
  track: seedPlaylistTrackSchema,
});

export async function GET() {
  return NextResponse.json({
    ok: true,
    data: await loadSeedPlaylist(),
  });
}

export async function POST(request: Request) {
  const json = await request.json().catch(() => null);
  const parsed = addSeedTrackRequestSchema.safeParse(json);

  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INVALID_SEED_TRACK",
          message: "A valid track is required.",
        },
      },
      { status: 400 },
    );
  }

  const playlist = await addSeedPlaylistTrack(parsed.data.track);
  await syncSeedPlaylistPlayback();

  return NextResponse.json({
    ok: true,
    data: playlist,
  });
}
