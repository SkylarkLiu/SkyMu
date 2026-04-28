import { NextResponse } from "next/server";
import { getMusicProvider } from "@/features/music/provider";

export async function GET() {
  const result = await getMusicProvider().current();
  return NextResponse.json(result);
}
