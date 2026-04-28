import type { RadioRenderResponse } from "./schema";

export function isRadioRenderResponse(value: unknown): value is RadioRenderResponse {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Partial<RadioRenderResponse>;

  return (
    typeof candidate.id === "string" &&
    typeof candidate.trackId === "string" &&
    typeof candidate.title === "string" &&
    typeof candidate.script === "string" &&
    typeof candidate.audioUrl === "string" &&
    typeof candidate.durationMs === "number" &&
    Array.isArray(candidate.subtitles)
  );
}
