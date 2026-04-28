import { NextResponse } from "next/server";
import { z } from "zod";
import { createMemoryEvent } from "@/features/memory/repository";
import { runScheduleManually } from "@/features/schedule/scheduler";
import { cleanupTtsCache } from "@/features/voice/cache";

const scheduleRunRequestSchema = z.object({
  slotId: z.string().min(1),
});

export async function POST(request: Request) {
  const json = await request.json().catch(() => null);
  const parsed = scheduleRunRequestSchema.safeParse(json);

  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INVALID_SCHEDULE_RUN",
          message: "slotId is required.",
        },
      },
      { status: 400 },
    );
  }

  const run = runScheduleManually(parsed.data.slotId);

  if (!run) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "SCHEDULE_SLOT_NOT_FOUND",
          message: "Schedule slot was not found.",
        },
      },
      { status: 404 },
    );
  }

  const data =
    run.slot.id === "tts-cache-cleanup" ? await cleanupTtsCache() : undefined;
  const completedRun = {
    ...run,
    data,
  };

  createMemoryEvent({
    type: "agent_intent",
    topic: `schedule:${run.slot.id}`,
    value: completedRun,
  });

  return NextResponse.json({ ok: true, data: completedRun });
}
