import { NextResponse } from "next/server";
import { z } from "zod";
import { getMusicProvider } from "@/features/music/provider";

const musicControlRequestSchema = z.object({
  command: z.enum(["play", "pause", "resume", "previous", "next", "volume"]),
  trackId: z.string().optional(),
  volume: z.number().min(0).max(1).optional(),
});

export async function POST(request: Request) {
  const json = await request.json().catch(() => null);
  const parsed = musicControlRequestSchema.safeParse(json);

  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INVALID_MUSIC_CONTROL",
          message: "Unsupported music control command.",
        },
      },
      { status: 400 },
    );
  }

  const provider = getMusicProvider();
  const { command, trackId } = parsed.data;

  if (command === "play") {
    return NextResponse.json(
      await provider.play(trackId ?? "forever-young-aiyiliang"),
    );
  }

  if (command === "pause") {
    return NextResponse.json(await provider.pause());
  }

  if (command === "resume") {
    return NextResponse.json(await provider.resume());
  }

  if (command === "previous") {
    return NextResponse.json(await provider.previous());
  }

  if (command === "volume") {
    if (!provider.setVolume || typeof parsed.data.volume !== "number") {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "UNSUPPORTED_MUSIC_VOLUME",
            message: "Current music provider does not support volume control.",
          },
        },
        { status: 400 },
      );
    }

    return NextResponse.json(await provider.setVolume(parsed.data.volume));
  }

  return NextResponse.json(await provider.next());
}
