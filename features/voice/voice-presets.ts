export type VoicePresetId = "yujie" | "luoli";

export type VoicePreset = {
  id: VoicePresetId;
  label: string;
  prompt: string;
};

export const voicePresets: VoicePreset[] = [
  {
    id: "yujie",
    label: "御姐音色",
    prompt:
      "成熟、克制、温柔但有距离感的中文女性电台音色。声音低饱和，语速偏慢，吐字清晰，像深夜节目主持人，不夸张、不甜腻。",
  },
  {
    id: "luoli",
    label: "萝莉音色",
    prompt:
      "年轻、清亮、轻柔的中文少女音色。语气自然亲近，音量不高，带一点明亮感，但不要撒娇、不要过度动漫化，适合安静电台播报。",
  },
];

export function getVoicePreset(id: string | undefined) {
  return voicePresets.find((preset) => preset.id === id) ?? voicePresets[1];
}
