import { NextResponse } from "next/server";
import { runTtsCacheMaintenance } from "@/features/voice/cache-maintenance";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization");

  if (secret && authorization !== `Bearer ${secret}`) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "UNAUTHORIZED_CRON",
          message: "Cron authorization failed.",
        },
      },
      { status: 401 },
    );
  }

  return NextResponse.json({
    ok: true,
    data: await runTtsCacheMaintenance(),
  });
}
