import { NextResponse } from "next/server";
import { z } from "zod";
import { getMusicProvider } from "@/features/music/provider";

const requestSchema = z.object({
  playlistId: z.enum(["seed", "recommended"]),
  forceRefresh: z.boolean().optional().default(false),
});

export async function POST(request: Request) {
  const json = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(json);

  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INVALID_PLAYLIST_LOAD",
          message: "A supported playlistId is required.",
        },
      },
      { status: 400 },
    );
  }

  return NextResponse.json(
    await getMusicProvider().loadPlaylist(parsed.data.playlistId, {
      forceRefresh: parsed.data.forceRefresh,
    }),
  );
}
