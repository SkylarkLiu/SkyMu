import { NextResponse } from "next/server";
import { z } from "zod";
import { seedPlaylistTrackSchema } from "@/features/music/seed-playlist";
import { analyzeSeedTrackMetadata } from "@/features/music/track-metadata";

const requestSchema = z.object({
  track: seedPlaylistTrackSchema.pick({
    title: true,
    artist: true,
    album: true,
  }),
});

export async function POST(request: Request) {
  const json = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(json);

  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INVALID_TRACK_METADATA_INPUT",
          message: "A valid title, artist, and optional album are required.",
        },
      },
      { status: 400 },
    );
  }

  return NextResponse.json({
    ok: true,
    data: await analyzeSeedTrackMetadata(parsed.data.track),
  });
}
