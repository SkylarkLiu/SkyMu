import { describe, expect, it } from "vitest";
import { contextNow } from "@/features/context/provider";
import { getDueScheduleRuns, runScheduleManually } from "@/features/schedule/scheduler";
import { buildTodayPlan } from "@/features/today/plan";
import { getVoiceProvider } from "@/features/voice/tts";

describe("runtime context", () => {
  it("classifies the local time band", () => {
    const now = contextNow(new Date("2026-04-24T01:00:00.000Z"));

    expect(now.timezone).toBe("Asia/Shanghai");
    expect(now.band).toBe("morning");
  });
});

describe("today plan", () => {
  it("marks exactly one section active", async () => {
    const plan = await buildTodayPlan(new Date("2026-04-24T14:30:00.000Z"));
    const active = plan.sections.filter((section) => section.active);

    expect(active).toHaveLength(1);
    expect(active[0]?.id).toBe("night");
  });
});

describe("scheduler", () => {
  it("runs a schedule slot manually", () => {
    const run = runScheduleManually("night-soften");

    expect(run?.due).toBe(true);
    expect(run?.message).toContain("tempo");
  });

  it("returns due schedule checks", () => {
    const runs = getDueScheduleRuns(new Date("2026-04-23T23:00:00.000Z"));

    expect(runs.some((run) => run.slot.id === "morning-focus" && run.due)).toBe(
      true,
    );
  });
});

describe("voice provider", () => {
  it("speaks and stops with cached mock state", async () => {
    const provider = getVoiceProvider();
    const spoken = await provider.speak({ text: "A quiet test phrase." });

    expect(spoken.ok).toBe(true);
    expect(spoken.data?.cacheKey).toMatch(/^mock-tts-/);

    const stopped = await provider.stop();
    expect(stopped.data?.stopped).toBe(true);
  });
});
