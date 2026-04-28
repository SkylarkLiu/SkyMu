import type { TodayPlan } from "./plan";
import type { ToolResult } from "@/features/music/provider";
import type { ScheduleRun } from "@/features/schedule/scheduler";
import type { TtsResult } from "@/features/voice/tts";

export async function fetchTodayPlan(): Promise<TodayPlan> {
  const response = await fetch("/api/today");
  const result = (await response.json()) as ToolResult<TodayPlan>;

  if (!response.ok || !result.ok || !result.data) {
    throw new Error(result.error?.message ?? "Unable to load today plan");
  }

  return result.data;
}

export async function runSchedule(slotId: string): Promise<ScheduleRun> {
  const response = await fetch("/api/schedule/run", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ slotId }),
  });
  const result = (await response.json()) as ToolResult<ScheduleRun>;

  if (!response.ok || !result.ok || !result.data) {
    throw new Error(result.error?.message ?? "Unable to run schedule");
  }

  return result.data;
}

export async function speakText(text: string): Promise<TtsResult> {
  const response = await fetch("/api/voice/speak", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
  const result = (await response.json()) as ToolResult<TtsResult>;

  if (!response.ok || !result.ok || !result.data) {
    throw new Error(result.error?.message ?? "Unable to speak text");
  }

  return result.data;
}
