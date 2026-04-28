import type { TtsSegment } from "./provider";

const timePattern = /^(\d{2}):(\d{2}):(\d{2}),(\d{3})$/;

export function parseSrtToSubtitles(srt: string): TtsSegment[] {
  if (!srt.trim()) {
    return [];
  }

  try {
    return srt
      .replace(/\r\n/g, "\n")
      .split(/\n{2,}/)
      .map(parseBlock)
      .filter((segment): segment is TtsSegment => Boolean(segment));
  } catch {
    return [];
  }
}

function parseBlock(block: string): TtsSegment | undefined {
  const lines = block
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const timingIndex = lines.findIndex((line) => line.includes("-->"));
  if (timingIndex < 0) {
    return undefined;
  }

  const [start, end] = lines[timingIndex].split("-->").map((part) => part.trim());
  const startMs = parseSrtTime(start);
  const endMs = parseSrtTime(end);
  const text = lines.slice(timingIndex + 1).join(" ").trim();

  if (startMs === undefined || endMs === undefined || !text) {
    return undefined;
  }

  return { startMs, endMs, text };
}

function parseSrtTime(value: string) {
  const match = timePattern.exec(value);
  if (!match) {
    return undefined;
  }

  const [, hours, minutes, seconds, milliseconds] = match;

  return (
    Number(hours) * 3_600_000 +
    Number(minutes) * 60_000 +
    Number(seconds) * 1_000 +
    Number(milliseconds)
  );
}
