import { NextResponse } from "next/server";
import { z } from "zod";
import { createFallbackTtsProvider, getVoiceProvider } from "@/features/voice/tts";

const voiceSpeakRequestSchema = z.object({
  text: z.string().trim().min(1).max(800),
  voice: z.string().trim().min(1).optional(),
});

export async function POST(request: Request) {
  const json = await request.json().catch(() => null);
  const parsed = voiceSpeakRequestSchema.safeParse(json);

  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INVALID_VOICE_TEXT",
          message: "Text is required for speech.",
        },
      },
      { status: 400 },
    );
  }

  const result = await getVoiceProvider().speak({
    text: parsed.data.text,
    voice: parsed.data.voice,
    style: "calm",
  });

  if (!result.ok && process.env.VOICE_PROVIDER === "edge") {
    return NextResponse.json(
      await createFallbackTtsProvider().speak({
        text: parsed.data.text,
        voice: parsed.data.voice,
        style: "calm",
      }),
    );
  }

  return NextResponse.json(result);
}
