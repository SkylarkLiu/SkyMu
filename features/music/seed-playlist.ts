import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join } from "node:path";
import { z } from "zod";

export const seedPlaylistTrackSchema = z.object({
  title: z.string().trim().min(1),
  artist: z.string().trim().min(1),
  album: z.string().trim().optional().default(""),
  notes: z.string().trim().optional().default(""),
  moodTags: z.array(z.string().trim().min(1)).optional().default([]),
  sourceTags: z.array(z.string().trim().min(1)).optional().default([]),
  vocalType: z
    .enum(["女声", "男声", "男女合唱", "器乐"])
    .optional()
    .default("器乐"),
  energy: z.number().int().min(1).max(5).optional().default(2),
});

export const seedPlaylistSchema = z.object({
  name: z.string().trim().min(1),
  source: z.string().trim().min(1),
  tracks: z.array(seedPlaylistTrackSchema).min(1),
});

export type SeedPlaylist = z.infer<typeof seedPlaylistSchema>;
export type SeedPlaylistTrack = z.infer<typeof seedPlaylistTrackSchema>;

export async function loadSeedPlaylist(): Promise<SeedPlaylist> {
  const raw = await readFile(getSeedPlaylistPath(), "utf8");
  return seedPlaylistSchema.parse(JSON.parse(raw));
}

export async function saveSeedPlaylist(playlist: SeedPlaylist) {
  const parsed = seedPlaylistSchema.parse(playlist);
  const path = getSeedPlaylistPath();
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(parsed, null, 2)}\n`, "utf8");
  return parsed;
}

export async function addSeedPlaylistTrack(track: SeedPlaylistTrack) {
  const playlist = await loadSeedPlaylist();
  const parsedTrack = seedPlaylistTrackSchema.parse(track);
  const exists = playlist.tracks.some(
    (item) =>
      normalizeTrackIdentity(item.title, item.artist) ===
      normalizeTrackIdentity(parsedTrack.title, parsedTrack.artist),
  );

  if (!exists) {
    playlist.tracks.push(parsedTrack);
  }

  return saveSeedPlaylist(playlist);
}

export async function deleteSeedPlaylistTrack(index: number) {
  const playlist = await loadSeedPlaylist();

  if (!Number.isInteger(index) || index < 0 || index >= playlist.tracks.length) {
    return null;
  }

  playlist.tracks.splice(index, 1);
  return saveSeedPlaylist(playlist);
}

export async function updateSeedPlaylistTrack(
  index: number,
  track: SeedPlaylistTrack,
) {
  const playlist = await loadSeedPlaylist();

  if (!Number.isInteger(index) || index < 0 || index >= playlist.tracks.length) {
    return null;
  }

  playlist.tracks[index] = seedPlaylistTrackSchema.parse(track);
  return saveSeedPlaylist(playlist);
}

export async function summarizeSeedPlaylist() {
  const playlist = await loadSeedPlaylist().catch(() => null);
  if (!playlist) {
    return "";
  }

  const tracks = playlist.tracks
    .map((track) => {
      const album = track.album ? `，专辑：${track.album}` : "";
      const notes = track.notes ? `，线索：${track.notes}` : "";
      const mood = track.moodTags.length > 0 ? `，情绪：${track.moodTags.join("/")}` : "";
      const source = track.sourceTags.length > 0 ? `，风格：${track.sourceTags.join("/")}` : "";
      const vocal = track.vocalType !== "器乐" || track.moodTags.length === 0 ? `，人声：${track.vocalType}` : "";
      const energy = track.energy !== 2 ? `，能量：${track.energy}/5` : "";
      return `- ${track.title} / ${track.artist}${album}${notes}${mood}${source}${vocal}${energy}`;
    })
    .join("\n");

  return `${playlist.name}\n${tracks}`;
}

export async function buildSeedRecommendationQuery(scene?: string) {
  const playlist = await loadSeedPlaylist().catch(() => null);
  if (!playlist) {
    return scene?.trim() || "华语 安静 推荐";
  }

  const selected = selectSeedTracks(playlist.tracks, scene);
  return selected
    .map((track) => `${track.title} ${track.artist}`)
    .join(" | ");
}

/**
 * 基于 moodTags 做更细的场景匹配，同时保留旧的硬编码兜底。
 * 优先使用 moodTags 匹配，无 moodTags 时退回到旧的歌名匹配。
 */
function selectSeedTracks(tracks: SeedPlaylistTrack[], scene?: string) {
  const normalizedScene = scene?.toLowerCase() ?? "";

  // 尝试基于 moodTags 匹配
  const moodMatched = matchByMoodTags(tracks, normalizedScene);
  if (moodMatched.length > 0) {
    return moodMatched;
  }

  // 兜底：旧的硬编码歌名匹配
  return matchByLegacyTitle(tracks, normalizedScene);
}

function matchByMoodTags(tracks: SeedPlaylistTrack[], scene: string): SeedPlaylistTrack[] {
  // 伤感/忧伤场景 → 匹配含"忧伤""怀念""克制"标签的曲目
  if (scene.includes("伤感") || scene.includes("sad") || scene.includes("忧")) {
    return tracks.filter((t) =>
      t.moodTags.some((tag) => ["忧伤", "怀旧", "克制", "不舍", "回望", "无奈", "释然"].includes(tag)),
    );
  }

  // 摇滚/心碎场景 → 匹配含"激昂""硬朗""宣泄""冷感"标签的曲目
  if (scene.includes("摇滚") || scene.includes("rock") || scene.includes("心碎")) {
    return tracks.filter((t) =>
      t.moodTags.some((tag) => ["激昂", "硬朗", "宣泄", "冷感", "诚实"].includes(tag)),
    );
  }

  // 安静/专注场景 → 匹配低能量曲目（energy ≤ 2）
  if (scene.includes("安静") || scene.includes("专注") || scene.includes("focus") || scene.includes("写作") || scene.includes("写字")) {
    return tracks.filter((t) => (t.energy ?? 2) <= 2);
  }

  // 夜晚/深夜场景 → 匹配含"空寂""末世""失重"标签的曲目
  if (scene.includes("夜") || scene.includes("night") || scene.includes("深夜")) {
    return tracks.filter((t) =>
      t.moodTags.some((tag) => ["空寂", "沉思", "末世", "失重", "柔软", "低沉"].includes(tag)),
    );
  }

  // 没有明确场景匹配 → 返回空，交由兜底逻辑
  return [];
}

function matchByLegacyTitle(tracks: SeedPlaylistTrack[], scene: string): SeedPlaylistTrack[] {
  if (
    scene.includes("伤感") ||
    scene.includes("sad") ||
    scene.includes("忧")
  ) {
    return tracks.filter((track) =>
      ["Forever Young", "哀と悲", "Komm, süsser Tod / 甘き死よ、来たれ", "中间人"].includes(
        track.title,
      ),
    );
  }

  if (
    scene.includes("摇滚") ||
    scene.includes("rock") ||
    scene.includes("心碎")
  ) {
    return tracks.filter((track) =>
      ["Don't Break My Heart", "中间人", "最初的记忆"].includes(track.title),
    );
  }

  return tracks;
}

function getSeedPlaylistPath() {
  if (
    process.env.NODE_ENV === "test" &&
    process.env.SEED_PLAYLIST_PATH &&
    isAbsolute(process.env.SEED_PLAYLIST_PATH)
  ) {
    return process.env.SEED_PLAYLIST_PATH;
  }

  return join(
    /*turbopackIgnore: true*/ process.cwd(),
    "data",
    "seed-playlist.json",
  );
}

function normalizeTrackIdentity(title: string, artist: string) {
  return `${title}::${artist}`.trim().toLowerCase().replace(/\s+/g, " ");
}
