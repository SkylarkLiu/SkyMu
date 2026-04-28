import { NextResponse } from "next/server";
import { listRecentMemoryEvents } from "@/features/memory/repository";

export async function GET() {
  return NextResponse.json({
    ok: true,
    data: listRecentMemoryEvents(),
  });
}
