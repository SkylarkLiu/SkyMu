import type { RadioRenderRequest } from "./schema";
import { buildAgentContext } from "@/features/agent/context";
import { getBrainProvider } from "@/lib/glm/client";
import { radioScriptResponseSchema } from "./schema";

export async function buildRadioScriptWithBrain(input: RadioRenderRequest) {
  const normalizedInput = {
    ...input,
    tone: input.tone ?? "quiet_gallery",
  };
  const context = await buildAgentContext();
  const provider = getBrainProvider();
  const raw = await provider
    .completeRadioScript({
      ...normalizedInput,
      context,
    })
    .catch(() => null);
  const parsed = radioScriptResponseSchema.safeParse(raw);

  if (parsed.success) {
    return {
      script: parsed.data.script,
      scriptSource: provider.kind === "brain" ? ("brain" as const) : ("fallback" as const),
    };
  }

  return {
    script: buildRadioScript(normalizedInput),
    scriptSource: "fallback" as const,
  };
}

export function buildRadioScript(input: RadioRenderRequest) {
  const { currentTrack, queue, tone } = input;
  const greeting = tone === "morning_radio" ? "早上好" : "晚上好";
  const angle = describeTrackAngle(currentTrack);
  const reason = normalizeSentence(currentTrack.reason ?? angle);
  const nextTrack = queue?.find((track) => track.id !== currentTrack.id);
  const nextLine = nextTrack
    ? `等这段前奏过去一点，后面还会接近《${nextTrack.title}》那一侧的光。`
    : "接下来，声音会保持轻一点。";

  if (tone === "quiet_gallery") {
    return `${greeting}，这里是 SkyMu。先让《${currentTrack.title}》的前奏铺开一点，来自 ${currentTrack.artist}。${reason}${nextLine}`;
  }

  if (tone === "morning_radio") {
    return `${greeting}，这里是 SkyMu。《${currentTrack.title}》已经在房间里慢慢打开，${currentTrack.artist}。${reason}先不急着把一天推快，让音乐把边缘照亮一点。${nextLine}`;
  }

  return `${greeting}，这里是 SkyMu 深夜电台。《${currentTrack.title}》的开头先留给夜色，${currentTrack.artist}。${reason}如果你还在写字或整理思绪，就让它站在房间的边缘。${nextLine}`;
}

function normalizeSentence(value: string) {
  const trimmed = value.trim().replace(/[。！？!?]+$/, "");
  return `${trimmed}。`;
}

/**
 * 基于元数据生成电台文案角度。
 * 优先使用 moodTags / sourceTags / vocalType / energy 构建细腻描述，
 * 兜底到旧的硬编码歌名匹配逻辑。
 */
function describeTrackAngle(
  track: RadioRenderRequest["currentTrack"],
): string {
  // 优先使用元数据驱动
  const metaAngle = buildAngleFromMetadata(track);
  if (metaAngle) {
    return metaAngle;
  }

  // 兜底：旧的硬编码匹配
  return buildLegacyAngle(track);
}

function buildAngleFromMetadata(
  track: RadioRenderRequest["currentTrack"],
): string | null {
  const { moodTags, sourceTags, vocalType, energy } = track;

  // 至少需要 moodTags 或 sourceTags 才能生成有意义的文案角度
  if ((!moodTags || moodTags.length === 0) && (!sourceTags || sourceTags.length === 0)) {
    return null;
  }

  const parts: string[] = [];

  // 基于 vocalType 的气质描述
  if (vocalType) {
    parts.push(vocalTypeDescriptor(vocalType));
  }

  // 基于 energy 的能量描述
  if (energy !== undefined) {
    parts.push(energyDescriptor(energy));
  }

  // 基于 moodTags 的情绪描述
  if (moodTags && moodTags.length > 0) {
    parts.push(moodDescriptor(moodTags));
  }

  // 基于 sourceTags 的来源描述
  if (sourceTags && sourceTags.length > 0) {
    parts.push(sourceDescriptor(sourceTags));
  }

  if (parts.length === 0) {
    return null;
  }

  return parts.join("，");
}

function vocalTypeDescriptor(vocalType: string): string {
  switch (vocalType) {
    case "女声":
      return "女声在这里留出了一点呼吸的余地";
    case "男声":
      return "男声带着一点不解释的坚定";
    case "男女合唱":
      return "两个人的声音交替靠近，像在对话又像各自沉默";
    case "器乐":
      return "没有人声，只有旋律自己在房间里走动";
    default:
      return "";
  }
}

function energyDescriptor(energy: number): string {
  if (energy <= 1) {
    return "声音几乎不动，适合把世界的边缘放慢";
  }
  if (energy <= 2) {
    return "能量很低，不会打扰你手边的事情";
  }
  if (energy <= 3) {
    return "力度刚好，有一点往前走的冲动但不催促";
  }
  if (energy <= 4) {
    return "带着一点向上的力度，适合把心里的什么东西推远一点";
  }
  return "声音很满，适合需要被完全包围的时刻";
}

function moodDescriptor(moodTags: string[]): string {
  const tag = moodTags[0];
  const moodMap: Record<string, string> = {
    忧伤: "忧伤不往前冲，只在旁边陪着",
    怀旧: "像把记忆轻轻翻到第一页，适合让很久没说出口的东西慢慢浮上来",
    温柔: "温柔里带着一点不肯松开的东西",
    激昂: "情绪直接，但不把空间挤满",
    宣泄: "有一种把心里钝痛放到更远一点的力气",
    硬朗: "带着旧式摇滚的硬边，适合把脆弱推到安全的距离",
    克制: "克制里有情绪张力，不会一下子放开但一直在酝酿",
    回望: "像一束回头看的光，温柔里有一点不舍",
    不舍: "不舍得松手的东西，留在了旋律的褶皱里",
    疏离: "边缘有一点拒绝靠近的姿态，适合把世界的音量暂时调低",
    轻快: "轻一点快一点，但不催促",
    独立: "有一种不依附的独立气质",
    空寂: "空旷得像一间没人的房间，但那个空不是荒凉",
    沉思: "适合把注意力慢慢放回手边的事情",
    无奈: "无奈但已经接受了一点，像叹息之后的安静",
    释然: "有一点释然的重量，适合放下的时刻",
    低沉: "低沉但不是沉重，更像夜里地板上的影子",
    末世: "有一种末日之后还在低声唱着的柔软",
    失重: "带一点失重感，适合那些说不清楚的疲惫",
    柔软: "柔软但不脆弱，像深夜轻轻放下的东西",
    冷感: "冷一点，也诚实一点",
    诚实: "不修饰的情绪，像站在关系中间保留一点距离",
  };

  return moodMap[tag] ?? `带着一点${tag}的气息`;
}

function sourceDescriptor(sourceTags: string[]): string {
  const tag = sourceTags[0];
  const sourceMap: Record<string, string> = {
    影视原声: "从影视原声延伸出来，带着一点叙事感",
    华语流行: "华语流行里偏安静的一侧",
    女声抒情: "沿着女声抒情的脉络展开",
    华语摇滚: "来自华语摇滚的一侧",
    经典老歌: "来自更早的年代，保留了一点旧式质感",
    金马原声: "金马奖带来的那一束光",
    华语独立: "独立气质，不讨好也不急",
    翻唱: "翻唱版保留了原曲的骨架，但换了一层温度",
    双人合唱: "两个声音在歌里交替",
    动漫原声: "动漫原声里最安静的阴影",
    器乐: "没有歌词，只有旋律自己在走",
    日系: "日系原声特有的留白与克制",
    粤语: "粤语歌词里有一种特别的收束感",
    德语: "德语歌词让这首歌多了一层遥远的仪式感",
    末世感: "末世感不来自毁灭，而来自一切还在继续",
    说唱: "说唱的气质让歌词更像自言自语",
    电子: "电子纹理在背后缓慢移动",
  };

  return sourceMap[tag] ?? `从${tag}这一侧延伸出来`;
}

/** 旧的硬编码歌名匹配兜底逻辑 */
function buildLegacyAngle(track: RadioRenderRequest["currentTrack"]): string {
  const text = `${track.title} ${track.artist}`.toLowerCase();

  if (text.includes("don't break my heart") || text.includes("黑豹")) {
    return "这首歌带着一点旧式华语摇滚的硬边，适合把心里的钝痛放到更远一点的位置";
  }

  if (text.includes("forever young") || text.includes("艾怡良")) {
    return "它不是明亮的青春感，更像一束回头看的光，温柔里有一点不肯松开的东西";
  }

  if (text.includes("哀と悲") || text.includes("musashi") || text.includes("naruto")) {
    return "这段旋律像动漫原声里最安静的阴影，悲伤不往前冲，只在旁边陪着";
  }

  if (text.includes("komm") || text.includes("甘き死") || text.includes("evangelion")) {
    return "它有一种末日之后还在低声唱着的柔软，适合那些说不清楚的疲惫";
  }

  if (text.includes("中间人") || text.includes("ice paper")) {
    return "这首歌站在关系和自我之间，冷一点，也诚实一点";
  }

  if (text.includes("最初的记忆") || text.includes("徐佳莹")) {
    return "它像把记忆轻轻翻到第一页，适合让一些很久没说出口的情绪慢慢浮上来";
  }

  if (text.includes("勿hear")) {
    return "它的边缘有一点拒绝靠近的姿态，适合把世界的音量暂时调低";
  }

  return "它从你的初始歌单延伸出来，保留了一点私人记忆，也保留了一点不必解释的情绪";
}
