import { NextResponse } from "next/server";
import { defaultSchedule, getDueScheduleRuns } from "@/features/schedule/scheduler";
import { getTtsCacheMaintenanceState } from "@/features/voice/cache-maintenance";

export async function GET() {
  return NextResponse.json({
    ok: true,
    data: {
      slots: defaultSchedule,
      due: getDueScheduleRuns().filter((run) => run.due),
      ttsCacheMaintenance: getTtsCacheMaintenanceState(),
    },
  });
}
