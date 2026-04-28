import type {
  LyricLine,
  MusicPlaylistId,
  PlaybackState,
  ToolResult,
  Track,
} from "./provider";

export async function fetchPlaybackState(): Promise<PlaybackState> {
  const response = await fetch("/api/music/current");
  const result = (await response.json()) as ToolResult<PlaybackState>;

  if (!response.ok || !result.ok || !result.data) {
    throw new Error(result.error?.message ?? "Unable to read playback state");
  }

  return result.data;
}

export async function sendMusicControl(
  command: "play" | "pause" | "resume" | "previous" | "next",
  trackId?: string,
): Promise<PlaybackState | { paused: true }> {
  const response = await fetch("/api/music/control", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ command, trackId }),
  });
  const result = (await response.json()) as ToolResult<
    PlaybackState | { paused: true }
  >;

  if (!response.ok || !result.ok || !result.data) {
    throw new Error(result.error?.message ?? "Unable to control playback");
  }

  return result.data;
}

export async function loadMusicPlaylist(
  playlistId: MusicPlaylistId,
  options?: { forceRefresh?: boolean },
): Promise<PlaybackState> {
  const response = await fetch("/api/music/playlist", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      playlistId,
      forceRefresh: options?.forceRefresh ?? false,
    }),
  });
  const result = (await response.json()) as ToolResult<PlaybackState>;

  if (!response.ok || !result.ok || !result.data) {
    throw new Error(result.error?.message ?? "Unable to load playlist");
  }

  return result.data;
}

export async function fetchLyrics(trackId: string): Promise<LyricLine[]> {
  const response = await fetch(
    `/api/music/lyrics?trackId=${encodeURIComponent(trackId)}`,
  );
  const result = (await response.json()) as ToolResult<{
    trackId: string;
    lines: LyricLine[];
  }>;

  if (!response.ok || !result.ok || !result.data) {
    throw new Error(result.error?.message ?? "Unable to read lyrics");
  }

  return result.data.lines;
}

export function isTrackList(value: unknown): value is Track[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        typeof item === "object" &&
        item !== null &&
        "id" in item &&
        "title" in item,
    )
  );
}
