export type ScheduleSlot = {
  id: string;
  label: string;
  hour: number;
  prompt: string;
};

export type ScheduleRun = {
  slot: ScheduleSlot;
  due: boolean;
  message: string;
  data?: unknown;
};

export const defaultSchedule: ScheduleSlot[] = [
  {
    id: "morning-focus",
    label: "Morning focus",
    hour: 7,
    prompt: "Offer a clear and quiet morning listening path.",
  },
  {
    id: "night-soften",
    label: "Night soften",
    hour: 22,
    prompt: "Lower the tempo and reduce lyrical density.",
  },
  {
    id: "tts-cache-cleanup",
    label: "TTS cache cleanup",
    hour: 4,
    prompt: "Remove expired cached TTS audio and subtitle files.",
  },
];

export function getDueScheduleRuns(date = new Date()): ScheduleRun[] {
  const hour = Number(
    new Intl.DateTimeFormat("en-US", {
      hour: "2-digit",
      hour12: false,
      timeZone: process.env.SKYMU_TIMEZONE ?? "Asia/Shanghai",
    }).format(date),
  );

  return defaultSchedule.map((slot) => ({
    slot,
    due: slot.hour === hour,
    message: slot.prompt,
  }));
}

export function runScheduleManually(slotId: string): ScheduleRun | null {
  const slot = defaultSchedule.find((item) => item.id === slotId);

  if (!slot) {
    return null;
  }

  return {
    slot,
    due: true,
    message: slot.prompt,
  };
}
