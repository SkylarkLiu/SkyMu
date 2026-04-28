import { buildRuntimeContext, type RuntimeContext, type TimeBand } from "@/features/context/provider";

export type TodayPlanSection = {
  id: TimeBand;
  label: string;
  suggestion: string;
  reason: string;
  active: boolean;
};

export type TodayPlan = {
  generatedAt: string;
  context: RuntimeContext;
  sections: TodayPlanSection[];
};

const sectionCopy: Record<TimeBand, Omit<TodayPlanSection, "id" | "active">> = {
  morning: {
    label: "Morning",
    suggestion: "Clean focus with light rhythm and little foreground voice.",
    reason: "Morning routines favor clarity and lower cognitive friction.",
  },
  afternoon: {
    label: "Afternoon",
    suggestion: "Steady minimal piano with soft electronic edges.",
    reason: "The mock calendar leaves an open stretch for sustained work.",
  },
  evening: {
    label: "Evening",
    suggestion: "Warm ambient textures and slower transitions.",
    reason: "Evening should bridge work and rest without sharp contrast.",
  },
  night: {
    label: "Night",
    suggestion: "Low tempo, fewer lyrics, longer silence between tracks.",
    reason: "Late preferences and memory lean toward dim writing music.",
  },
};

export async function buildTodayPlan(date = new Date()): Promise<TodayPlan> {
  const context = await buildRuntimeContext(date);
  const sections = (Object.keys(sectionCopy) as TimeBand[]).map((id) => ({
    id,
    ...sectionCopy[id],
    active: id === context.now.band,
  }));

  return {
    generatedAt: new Date().toISOString(),
    context,
    sections,
  };
}
