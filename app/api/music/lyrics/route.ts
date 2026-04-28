import { NextResponse } from "next/server";
import { z } from "zod";
import { getMusicProvider } from "@/features/music/provider";

const lyricRequestSchema = z.object({
  trackId: z.string().trim().min(1),
});

export async function GET(request: Request) {
  const url = new URL(request.url);
  const parsed = lyricRequestSchema.safeParse({
    trackId: url.searchParams.get("trackId"),
  });

  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INVALID_LYRIC_REQUEST",
          message: "trackId is required.",
        },
      },
      { status: 400 },
    );
  }

  return NextResponse.json(
    await getMusicProvider().lyrics(parsed.data.trackId),
  );
}
