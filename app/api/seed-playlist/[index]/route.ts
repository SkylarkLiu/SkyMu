import { NextResponse } from "next/server";
import { z } from "zod";
import {
  deleteSeedPlaylistTrack,
  seedPlaylistTrackSchema,
  updateSeedPlaylistTrack,
} from "@/features/music/seed-playlist";
import { syncSeedPlaylistPlayback } from "@/features/music/playlist-sync";

const paramsSchema = z.object({
  index: z.coerce.number().int().nonnegative(),
});

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ index: string }> },
) {
  const params = paramsSchema.safeParse(await context.params);

  if (!params.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INVALID_SEED_TRACK_INDEX",
          message: "A valid track index is required.",
        },
      },
      { status: 400 },
    );
  }

  const playlist = await deleteSeedPlaylistTrack(params.data.index);

  if (!playlist) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "SEED_TRACK_NOT_FOUND",
          message: "The seed playlist track was not found.",
        },
      },
      { status: 404 },
    );
  }

  await syncSeedPlaylistPlayback();

  return NextResponse.json({
    ok: true,
    data: playlist,
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ index: string }> },
) {
  const params = paramsSchema.safeParse(await context.params);
  const json = await request.json().catch(() => null);
  const parsedTrack = seedPlaylistTrackSchema.safeParse(json?.track);

  if (!params.success || !parsedTrack.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INVALID_SEED_TRACK_UPDATE",
          message: "A valid track index and track payload are required.",
        },
      },
      { status: 400 },
    );
  }

  const playlist = await updateSeedPlaylistTrack(
    params.data.index,
    parsedTrack.data,
  );

  if (!playlist) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "SEED_TRACK_NOT_FOUND",
          message: "The seed playlist track was not found.",
        },
      },
      { status: 404 },
    );
  }

  await syncSeedPlaylistPlayback();

  return NextResponse.json({
    ok: true,
    data: playlist,
  });
}
