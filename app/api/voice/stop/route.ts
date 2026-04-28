import { NextResponse } from "next/server";
import { getVoiceProvider } from "@/features/voice/tts";

export async function POST() {
  return NextResponse.json(await getVoiceProvider().stop());
}
