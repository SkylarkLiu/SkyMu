import { z } from "zod";
import { getBrainProvider } from "@/lib/glm/client";
import type { SeedPlaylistTrack } from "./seed-playlist";

export const trackMetadataSchema = z.object({
  notes: z.string().trim().min(1).max(180),
  moodTags: z.array(z.string().trim().min(1)).min(1).max(6),
  sourceTags: z.array(z.string().trim().min(1)).min(1).max(6),
  vocalType: z.enum(["女声", "男声", "男女合唱", "器乐"]),
  energy: z.number().int().min(1).max(5),
});

export type TrackMetadata = z.infer<typeof trackMetadataSchema>;

export async function analyzeSeedTrackMetadata(
  track: Pick<SeedPlaylistTrack, "title" | "artist" | "album">,
): Promise<TrackMetadata> {
  const provider = getBrainProvider();
  const raw = await provider
    .completeTrackMetadata({
      title: track.title,
      artist: track.artist,
      album: track.album,
    })
    .catch(() => null);
  const parsed = trackMetadataSchema.safeParse(raw);

  return parsed.success ? parsed.data : buildFallbackTrackMetadata(track);
}

function buildFallbackTrackMetadata(
  track: Pick<SeedPlaylistTrack, "title" | "artist" | "album">,
): TrackMetadata {
  const text = `${track.title} ${track.artist} ${track.album ?? ""}`.toLowerCase();

  if (
    text.includes("rock") ||
    text.includes("摇滚") ||
    text.includes("黑豹") ||
    text.includes("break my heart")
  ) {
    return {
      notes: "偏摇滚和宣泄感的歌曲，适合作为歌单里的高能量边缘。",
      moodTags: ["激昂", "宣泄", "硬朗"],
      sourceTags: ["华语摇滚", "经典老歌"],
      vocalType: "男声",
      energy: 4,
    };
  }

  if (
    text.includes("ost") ||
    text.includes("原声") ||
    text.includes("anime") ||
    text.includes("naruto") ||
    text.includes("evangelion")
  ) {
    return {
      notes: "带原声叙事感的歌曲，适合补足歌单里的画面和留白。",
      moodTags: ["忧伤", "空寂", "沉思"],
      sourceTags: ["影视原声", "动漫原声"],
      vocalType: text.includes("schreiber") ? "女声" : "器乐",
      energy: 2,
    };
  }

  if (
    text.includes("女") ||
    text.includes("徐佳莹") ||
    text.includes("艾怡良")
  ) {
    return {
      notes: "偏华语女声与情绪表达，适合补足歌单里的克制和回望感。",
      moodTags: ["克制", "回望", "温柔"],
      sourceTags: ["华语流行", "女声抒情"],
      vocalType: "女声",
      energy: 2,
    };
  }

  return {
    notes: "由系统根据歌名、歌手和专辑生成的初步元数据，适合作为推荐和电台文案线索。",
    moodTags: ["克制", "疏离", "沉思"],
    sourceTags: ["华语流行", "情绪流行"],
    vocalType: "男声",
    energy: 2,
  };
}
