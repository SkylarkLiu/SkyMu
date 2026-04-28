import { describe, expect, it } from "vitest";
import { parseSrtToSubtitles } from "@/features/voice/srt";

describe("parseSrtToSubtitles", () => {
  it("parses Chinese subtitles with millisecond timing", () => {
    const subtitles = parseSrtToSubtitles(`1
00:00:00,000 --> 00:00:02,500
这是一段字幕

2
00:00:02,500 --> 00:00:04,300
第二段字幕`);

    expect(subtitles).toEqual([
      { startMs: 0, endMs: 2500, text: "这是一段字幕" },
      { startMs: 2500, endMs: 4300, text: "第二段字幕" },
    ]);
  });

  it("merges multiline subtitle text", () => {
    const subtitles = parseSrtToSubtitles(`1
00:00:01,000 --> 00:00:03,000
第一行
第二行`);

    expect(subtitles[0]).toEqual({
      startMs: 1000,
      endMs: 3000,
      text: "第一行 第二行",
    });
  });

  it("returns an empty list for empty or malformed SRT", () => {
    expect(parseSrtToSubtitles("")).toEqual([]);
    expect(parseSrtToSubtitles("not an srt")).toEqual([]);
  });
});
