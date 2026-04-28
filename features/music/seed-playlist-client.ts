import type { ToolResult } from "./provider";
import type { SeedPlaylist, SeedPlaylistTrack } from "./seed-playlist";
import type { TrackMetadata } from "./track-metadata";

export async function fetchSeedPlaylist(): Promise<SeedPlaylist> {
  const response = await fetch("/api/seed-playlist");
  const result = (await response.json()) as ToolResult<SeedPlaylist>;

  if (!response.ok || !result.ok || !result.data) {
    throw new Error(result.error?.message ?? "无法读取种子歌单");
  }

  return result.data;
}

export async function searchNeteaseSeedTracks(input: {
  title?: string;
  artist?: string;
}): Promise<SeedPlaylistTrack[]> {
  const params = new URLSearchParams();

  if (input.title) {
    params.set("title", input.title);
  }

  if (input.artist) {
    params.set("artist", input.artist);
  }

  const response = await fetch(`/api/seed-playlist/search?${params.toString()}`);
  const result = (await response.json()) as ToolResult<SeedPlaylistTrack[]>;

  if (!response.ok || !result.ok || !result.data) {
    throw new Error(result.error?.message ?? "无法搜索网易云歌曲");
  }

  return result.data;
}

export async function addSeedPlaylistTrackRequest(
  track: SeedPlaylistTrack,
): Promise<SeedPlaylist> {
  const response = await fetch("/api/seed-playlist", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ track }),
  });
  const result = (await response.json()) as ToolResult<SeedPlaylist>;

  if (!response.ok || !result.ok || !result.data) {
    throw new Error(result.error?.message ?? "无法添加种子歌曲");
  }

  return result.data;
}

export async function deleteSeedPlaylistTrackRequest(
  index: number,
): Promise<SeedPlaylist> {
  const response = await fetch(`/api/seed-playlist/${index}`, {
    method: "DELETE",
  });
  const result = (await response.json()) as ToolResult<SeedPlaylist>;

  if (!response.ok || !result.ok || !result.data) {
    throw new Error(result.error?.message ?? "无法删除种子歌曲");
  }

  return result.data;
}

export async function updateSeedPlaylistTrackRequest(input: {
  index: number;
  track: SeedPlaylistTrack;
}): Promise<SeedPlaylist> {
  const response = await fetch(`/api/seed-playlist/${input.index}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ track: input.track }),
  });
  const result = (await response.json()) as ToolResult<SeedPlaylist>;

  if (!response.ok || !result.ok || !result.data) {
    throw new Error(result.error?.message ?? "无法更新种子歌曲");
  }

  return result.data;
}

export async function analyzeSeedPlaylistTrackRequest(
  track: Pick<SeedPlaylistTrack, "title" | "artist" | "album">,
): Promise<TrackMetadata> {
  const response = await fetch("/api/seed-playlist/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ track }),
  });
  const result = (await response.json()) as ToolResult<TrackMetadata>;

  if (!response.ok || !result.ok || !result.data) {
    throw new Error(result.error?.message ?? "无法自动分析歌曲元数据");
  }

  return result.data;
}
