import { NextResponse } from "next/server";
import { buildTodayPlan } from "@/features/today/plan";

export async function GET() {
  return NextResponse.json({
    ok: true,
    data: await buildTodayPlan(),
  });
}
