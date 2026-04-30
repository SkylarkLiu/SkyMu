import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join } from "node:path";
import { z } from "zod";
import { getBrainProvider } from "@/lib/glm/client";
import { hashPlaylist, loadOrCreateSeedPlaylistAnalysis } from "./playlist-analysis";
import {
  loadSeedPlaylist,
  seedPlaylistTrackSchema,
  type SeedPlaylist,
  type SeedPlaylistTrack,
} from "./seed-playlist";

export const recommendedPlaylistSchema = z.object({
  name: z.string().trim().min(1),
  source: z.enum([
    "brain-recommended-playlist",
    "glm-recommended-playlist",
    "fallback-recommended-playlist",
  ]),
  generatedAt: z.string().trim().min(1),
  seedPlaylistHash: z.string().trim().min(8),
  tracks: z.array(seedPlaylistTrackSchema).min(1),
});

const glmRecommendedPlaylistSchema = z.object({
  name: z.string().trim().min(1).default("SkyMu 推荐歌单"),
  tracks: z.array(seedPlaylistTrackSchema).min(1),
});

export type RecommendedPlaylist = z.infer<typeof recommendedPlaylistSchema>;

export async function loadOrCreateRecommendedPlaylist(options?: {
  forceRefresh?: boolean;
}) {
  const seedPlaylist = await loadSeedPlaylist();
  const seedPlaylistHash = hashPlaylist(seedPlaylist);
  const cached = await readCachedRecommendedPlaylist();

  if (!options?.forceRefresh) {
    if (cached) {
      return cached;
    }
  }

  const playlist = await generateRecommendedPlaylist(
    seedPlaylist,
    seedPlaylistHash,
    cached,
  );
  await saveRecommendedPlaylist(playlist);
  return playlist;
}

export async function saveRecommendedPlaylist(playlist: RecommendedPlaylist) {
  const parsed = recommendedPlaylistSchema.parse(playlist);
  const path = getRecommendedPlaylistPath();
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(parsed, null, 2)}\n`, "utf8");
  return parsed;
}

export async function buildRecommendedRecommendationQuery(options?: {
  forceRefresh?: boolean;
}) {
  const playlist = await loadOrCreateRecommendedPlaylist(options);
  return playlist.tracks
    .map((track) => `${track.title} ${track.artist}`)
    .join(" | ");
}

async function readCachedRecommendedPlaylist() {
  const raw = await readFile(getRecommendedPlaylistPath(), "utf8").catch(
    () => "",
  );

  if (!raw) {
    return null;
  }

  const parsed = recommendedPlaylistSchema.safeParse(safeJsonParse(raw));

  if (!parsed.success) {
    return null;
  }

  return parsed.data;
}

async function generateRecommendedPlaylist(
  seedPlaylist: SeedPlaylist,
  seedPlaylistHash: string,
  previousPlaylist: RecommendedPlaylist | null,
): Promise<RecommendedPlaylist> {
  const provider = getBrainProvider();
  const excludeTracks = [
    ...seedPlaylist.tracks,
    ...(previousPlaylist?.tracks ?? []),
  ].map((track) => ({
    title: track.title,
    artist: track.artist,
  }));

  if (provider.kind === "brain") {
    const analysis = await loadOrCreateSeedPlaylistAnalysis().catch(() => null);
    const raw = await provider
      .completeRecommendedPlaylist({
        seedPlaylist,
        playlistAnalysis: analysis
          ? {
              tasteSummary: analysis.tasteSummary,
              preferenceAxes: analysis.preferenceAxes,
              searchDirections: analysis.searchDirections,
              avoid: analysis.avoid,
            }
          : undefined,
        excludeTracks,
        targetCount: 8,
      })
      .catch(() => null);
    const parsed = glmRecommendedPlaylistSchema.safeParse(raw);

    if (parsed.success) {
      return {
        name: parsed.data.name,
        source: "brain-recommended-playlist",
        generatedAt: new Date().toISOString(),
        seedPlaylistHash,
        tracks: normalizeRecommendedTracks(
          parsed.data.tracks,
          seedPlaylist,
          previousPlaylist,
        ),
      };
    }
  }

  return buildFallbackRecommendedPlaylist(
    seedPlaylist,
    seedPlaylistHash,
    previousPlaylist,
  );
}

function buildFallbackRecommendedPlaylist(
  seedPlaylist: SeedPlaylist,
  seedPlaylistHash: string,
  previousPlaylist: RecommendedPlaylist | null,
): RecommendedPlaylist {
  return {
    name: "SkyMu 推荐歌单",
    source: "fallback-recommended-playlist",
    generatedAt: new Date().toISOString(),
    seedPlaylistHash,
    tracks: normalizeRecommendedTracks(
      buildFreshRecommendationCandidates(seedPlaylist),
      seedPlaylist,
      previousPlaylist,
    ),
  };
}

function normalizeRecommendedTracks(
  tracks: SeedPlaylistTrack[],
  seedPlaylist: SeedPlaylist,
  previousPlaylist: RecommendedPlaylist | null,
) {
  const excludedTitles = new Set(
    [...seedPlaylist.tracks, ...(previousPlaylist?.tracks ?? [])].map((track) =>
      normalizeTitleForFreshness(track.title),
    ),
  );
  const seenTitles = new Set<string>();
  const artistCounts = new Map<string, number>();
  const deduped: SeedPlaylistTrack[] = [];

  for (const track of [
    ...tracks,
    ...buildFreshRecommendationCandidates(seedPlaylist),
  ]) {
    const titleKey = normalizeTitleForFreshness(track.title);
    const artistKey = normalizeArtist(track.artist);

    if (
      excludedTitles.has(titleKey) ||
      isLikelySameSongVariant(titleKey, excludedTitles)
    ) {
      continue;
    }

    if (seenTitles.has(titleKey)) {
      continue;
    }

    if ((artistCounts.get(artistKey) ?? 0) >= 2) {
      continue;
    }

    deduped.push(track);
    seenTitles.add(titleKey);
    artistCounts.set(artistKey, (artistCounts.get(artistKey) ?? 0) + 1);

    if (deduped.length >= 8) {
      break;
    }
  }

  return deduped;
}

function getRecommendedPlaylistPath() {
  if (process.env.RECOMMENDED_PLAYLIST_PATH) {
    return isAbsolute(process.env.RECOMMENDED_PLAYLIST_PATH)
      ? process.env.RECOMMENDED_PLAYLIST_PATH
      : join(
          /*turbopackIgnore: true*/ process.cwd(),
          process.env.RECOMMENDED_PLAYLIST_PATH,
        );
  }

  return join(
    /*turbopackIgnore: true*/ process.cwd(),
    "data",
    "recommended-playlist.json",
  );
}

function buildFreshRecommendationCandidates(
  seedPlaylist: SeedPlaylist,
): SeedPlaylistTrack[] {
  const seedText = seedPlaylist.tracks
    .flatMap((track) => [
      track.title,
      track.artist,
      track.notes,
      ...track.moodTags,
      ...track.sourceTags,
    ])
    .join(" ")
    .toLowerCase();
  const baseCandidates: SeedPlaylistTrack[] = [
    {
      title: "暗涌",
      artist: "王菲",
      album: "玩具",
      notes: "沿着克制女声和暗色情绪继续走，但换成更冷静的华语表达。",
      moodTags: ["克制", "暗涌", "疏离"],
      sourceTags: ["华语流行", "女声抒情"],
      vocalType: "女声",
      energy: 2,
    },
    {
      title: "山海",
      artist: "草东没有派对",
      album: "丑奴儿",
      notes: "保留华语摇滚的宣泄感，但质地更粗粝，也更有新鲜边缘。",
      moodTags: ["宣泄", "冷感", "粗粝"],
      sourceTags: ["华语摇滚", "独立摇滚"],
      vocalType: "男声",
      energy: 4,
    },
    {
      title: "小半",
      artist: "陈粒",
      album: "小梦大半",
      notes: "接近歌单里的私人叙事和温柔回望，但旋律与表达更轻盈。",
      moodTags: ["温柔", "回望", "私人"],
      sourceTags: ["华语独立", "女声抒情"],
      vocalType: "女声",
      energy: 2,
    },
    {
      title: "杀死那个石家庄人",
      artist: "万能青年旅店",
      album: "万能青年旅店",
      notes: "从经典华语摇滚延伸到更具叙事感的城市摇滚。",
      moodTags: ["叙事", "沉郁", "宣泄"],
      sourceTags: ["华语摇滚", "独立摇滚"],
      vocalType: "男声",
      energy: 4,
    },
    {
      title: "Ref:rain",
      artist: "Aimer",
      album: "Penny Rain",
      notes: "靠近动漫/影视原声的湿润情绪，但换成日系女声的清冷质感。",
      moodTags: ["雨感", "忧伤", "柔软"],
      sourceTags: ["日系流行", "动漫原声"],
      vocalType: "女声",
      energy: 2,
    },
    {
      title: "你曾是少年",
      artist: "S.H.E",
      album: "你曾是少年",
      notes: "承接怀旧和青春记忆线索，但更明亮，作为轻微风格创新。",
      moodTags: ["怀旧", "明亮", "青春"],
      sourceTags: ["华语流行", "合唱"],
      vocalType: "女声",
      energy: 3,
    },
    {
      title: "安和桥",
      artist: "宋冬野",
      album: "安和桥北",
      notes: "延续低速叙事和私人记忆感，让歌单多一点民谣留白。",
      moodTags: ["低速", "回忆", "留白"],
      sourceTags: ["华语民谣", "叙事"],
      vocalType: "男声",
      energy: 2,
    },
    {
      title: "なんでもないや",
      artist: "RADWIMPS",
      album: "君の名は。",
      notes: "从动漫原声方向延伸，保留情绪张力，同时带一点明亮的电影感。",
      moodTags: ["电影感", "回望", "释然"],
      sourceTags: ["动漫原声", "日系摇滚"],
      vocalType: "男声",
      energy: 3,
    },
    {
      title: "陀飞轮",
      artist: "陈奕迅",
      album: "Time Flies",
      notes: "延续成熟华语叙事和时间感，适合作为冷静的情绪补位。",
      moodTags: ["时间感", "克制", "成熟"],
      sourceTags: ["粤语流行", "华语流行"],
      vocalType: "男声",
      energy: 3,
    },
    {
      title: "After Dark",
      artist: "Asian Kung-Fu Generation",
      album: "ワールド ワールド ワールド",
      notes: "从动漫原声与摇滚边缘轻轻外扩，带一点速度但不刺眼。",
      moodTags: ["疾走", "热血", "明亮"],
      sourceTags: ["日系摇滚", "动漫原声"],
      vocalType: "男声",
      energy: 4,
    },
    {
      title: "我用什么把你留住",
      artist: "福禄寿FloruitShow",
      album: "我用什么把你留住",
      notes: "延续女声、叙事和不舍感，但比原歌单更有合唱式的情绪推进。",
      moodTags: ["不舍", "叙事", "缓慢"],
      sourceTags: ["华语独立", "女声合唱"],
      vocalType: "女声",
      energy: 3,
    },
    {
      title: "秦皇岛",
      artist: "万能青年旅店",
      album: "万能青年旅店",
      notes: "从华语摇滚线索延伸到更松弛的城市叙事，保留粗粝但不过度刺耳。",
      moodTags: ["城市", "低沉", "叙事"],
      sourceTags: ["华语摇滚", "独立摇滚"],
      vocalType: "男声",
      energy: 3,
    },
    {
      title: "鱼仔",
      artist: "卢广仲",
      album: "鱼仔",
      notes: "承接怀旧与私人记忆方向，用更温柔的台式民谣做一点明亮补位。",
      moodTags: ["怀旧", "温柔", "海风"],
      sourceTags: ["华语民谣", "台语流行"],
      vocalType: "男声",
      energy: 2,
    },
    {
      title: "Last Dance",
      artist: "伍佰 & China Blue",
      album: "爱情的尽头",
      notes: "沿着老派华语摇滚与复古情绪推进，熟悉但不是原歌单同曲变体。",
      moodTags: ["复古", "摇晃", "怀旧"],
      sourceTags: ["华语摇滚", "经典老歌"],
      vocalType: "男声",
      energy: 3,
    },
    {
      title: "One Last Kiss",
      artist: "宇多田ヒカル",
      album: "One Last Kiss",
      notes: "从 EVA 与外语女声线索外扩，保留末世感和告别感。",
      moodTags: ["告别", "失重", "末世"],
      sourceTags: ["日系流行", "影视原声"],
      vocalType: "女声",
      energy: 3,
    },
    {
      title: "Sweet Dreams",
      artist: "Jang Nara",
      album: "Sweet Dream",
      notes: "在低饱和情绪之外加一点轻盈的亚洲流行质感，作为温和创新。",
      moodTags: ["轻盈", "梦感", "柔软"],
      sourceTags: ["韩语流行", "女声流行"],
      vocalType: "女声",
      energy: 3,
    },
  ];

  if (seedText.includes("摇滚") || seedText.includes("rock")) {
    return baseCandidates;
  }

  return [
    ...baseCandidates.filter((track) => track.energy <= 3),
    ...baseCandidates.filter((track) => track.energy > 3),
  ];
}

function normalizeTitleForFreshness(value: string) {
  return value
    .toLowerCase()
    .replace(/[（(【\[].*?[）)】\]]/g, "")
    .replace(/\b(live|remix|dj|cover|伴奏|翻唱|加速| slowed|reverb)\b/gi, "")
    .replace(/[^\p{L}\p{N}]+/gu, "")
    .trim();
}

function normalizeArtist(value: string) {
  return value.toLowerCase().replace(/\s+/g, "").trim();
}

function isLikelySameSongVariant(titleKey: string, seedTitles: Set<string>) {
  if (!titleKey) {
    return true;
  }

  return Array.from(seedTitles).some(
    (seedTitle) =>
      seedTitle &&
      (titleKey.includes(seedTitle) || seedTitle.includes(titleKey)),
  );
}

function safeJsonParse(raw: string) {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}
