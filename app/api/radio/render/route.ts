import { NextResponse } from "next/server";
import { radioRenderRequestSchema } from "@/features/radio/schema";
import { renderRadioEpisode } from "@/features/radio/renderer";

export async function POST(request: Request) {
  const json = await request.json().catch(() => null);
  const parsed = radioRenderRequestSchema.safeParse(json);

  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INVALID_RADIO_RENDER_INPUT",
          message: "Current track is required to render a radio episode.",
        },
      },
      { status: 400 },
    );
  }

  return NextResponse.json(await renderRadioEpisode(parsed.data));
}
