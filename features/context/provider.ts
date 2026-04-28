import { summarizeRecentMemory } from "@/features/memory/repository";
import { summarizePreferences } from "@/features/preferences/repository";

export type TimeBand = "morning" | "afternoon" | "evening" | "night";

export type NowContext = {
  iso: string;
  localTime: string;
  hour: number;
  timezone: string;
  band: TimeBand;
};

export type WeatherContext = {
  source: "mock";
  condition: string;
  temperatureC: number;
  note: string;
};

export type CalendarEvent = {
  time: string;
  title: string;
  tone: "focus" | "rest" | "transition";
};

export type CalendarContext = {
  source: "mock";
  events: CalendarEvent[];
};

export type RuntimeContext = {
  now: NowContext;
  weather: WeatherContext;
  calendar: CalendarContext;
  preferences: string;
  recentMemory: string;
};

export async function buildRuntimeContext(date = new Date()): Promise<RuntimeContext> {
  return {
    now: contextNow(date),
    weather: await contextWeather(),
    calendar: await contextCalendarToday(),
    preferences: summarizePreferences(),
    recentMemory: summarizeRecentMemory(),
  };
}

export function contextNow(date = new Date()): NowContext {
  const timezone = process.env.SKYMU_TIMEZONE ?? "Asia/Shanghai";
  const parts = new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: timezone,
  }).formatToParts(date);
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? "0");
  const minute = parts.find((part) => part.type === "minute")?.value ?? "00";

  return {
    iso: date.toISOString(),
    localTime: `${String(hour).padStart(2, "0")}:${minute}`,
    hour,
    timezone,
    band: getTimeBand(hour),
  };
}

export async function contextWeather(): Promise<WeatherContext> {
  return {
    source: "mock",
    condition: "soft overcast",
    temperatureC: 18,
    note: "Mock weather keeps the scene cool and low contrast.",
  };
}

export async function contextCalendarToday(): Promise<CalendarContext> {
  return {
    source: "mock",
    events: [
      { time: "09:30", title: "focused work", tone: "focus" },
      { time: "15:00", title: "open stretch", tone: "transition" },
      { time: "22:30", title: "slow down", tone: "rest" },
    ],
  };
}

function getTimeBand(hour: number): TimeBand {
  if (hour >= 5 && hour < 12) {
    return "morning";
  }

  if (hour >= 12 && hour < 18) {
    return "afternoon";
  }

  if (hour >= 18 && hour < 22) {
    return "evening";
  }

  return "night";
}
