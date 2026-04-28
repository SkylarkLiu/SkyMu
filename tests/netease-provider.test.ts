import { describe, expect, it } from "vitest";
import { NeteaseMusicProvider } from "@/features/music/netease-provider";

describe("netease music provider", () => {
  it("maps search results into tracks", async () => {
    const provider = new NeteaseMusicProvider({
      async search() {
        return {
          status: 200,
          body: {
            result: {
              songs: [
                {
                  id: 123,
                  name: "Quiet Lake",
                  dt: 200_000,
                  ar: [{ name: "Soft Artist" }],
                  al: { picUrl: "https://example.com/a.jpg" },
                },
              ],
            },
          },
        };
      },
      async song_url() {
        return {
          status: 200,
          body: {
            data: [{ id: 123, url: "https://example.com/a.mp3" }],
          },
        };
      },
    });

    const result = await provider.search("quiet");

    expect(result.ok).toBe(true);
    expect(result.data?.[0]).toMatchObject({
      id: "123",
      title: "Quiet Lake",
      artist: "Soft Artist",
      source: "netease",
      durationSeconds: 200,
      albumArtUrl: "https://example.com/a.jpg",
    });
  });

  it("maps recommendation reasons into radio-friendly Chinese copy", async () => {
    const provider = new NeteaseMusicProvider({
      async search() {
        return {
          status: 200,
          body: {
            result: {
              songs: [
                {
                  id: 124,
                  name: "Forever Young",
                  duration: 180_000,
                  artists: [{ name: "艾怡良" }],
                },
              ],
            },
          },
        };
      },
      async song_url() {
        return {
          status: 200,
          body: {
            data: [{ id: 124, url: "https://example.com/forever-young.mp3" }],
          },
        };
      },
    });

    const result = await provider.search("Forever Young 艾怡良");

    expect(result.ok).toBe(true);
    expect(result.data?.[0].reason).toContain("克制的华语女声");
    expect(result.data?.[0].reason).not.toContain("Netease result");
  });

  it("plays a netease track and attaches stream url", async () => {
    let songUrlCookie: string | undefined;
    const provider = new NeteaseMusicProvider({
      async search() {
        return {
          status: 200,
          body: {
            result: {
              songs: [
                {
                  id: 456,
                  name: "Dim Hall",
                  duration: 180_000,
                  artists: [{ name: "Room Tone" }],
                },
              ],
            },
          },
        };
      },
      async song_url(query) {
        songUrlCookie = query.cookie;
        return {
          status: 200,
          body: {
            data: [{ id: 456, url: "https://example.com/dim.mp3" }],
          },
        };
      },
    }, "MUSIC_U=test-cookie");

    await provider.search("dim");
    const result = await provider.play("456");

    expect(result.ok).toBe(true);
    expect(result.data?.current.streamUrl).toBe("https://example.com/dim.mp3");
    expect(result.data?.isPlaying).toBe(true);
    expect(songUrlCookie).toBe("MUSIC_U=test-cookie");
  });

  it("hydrates search result duration from song details when available", async () => {
    const provider = new NeteaseMusicProvider({
      async search() {
        return {
          status: 200,
          body: {
            result: {
              songs: [{ id: 321, name: "Detail Time", duration: 90_000 }],
            },
          },
        };
      },
      async song_detail() {
        return {
          status: 200,
          body: {
            songs: [
              {
                id: 321,
                name: "Detail Time",
                dt: 212_000,
                ar: [{ name: "Hydrated Artist" }],
              },
            ],
          },
        };
      },
      async song_url() {
        return {
          status: 200,
          body: { data: [{ id: 321, url: "https://example.com/detail.mp3" }] },
        };
      },
    });

    const result = await provider.search("detail");

    expect(result.ok).toBe(true);
    expect(result.data?.[0]).toMatchObject({
      artist: "Hydrated Artist",
      durationSeconds: 212,
    });
  });

  it("updates current duration from playable stream metadata when present", async () => {
    const provider = new NeteaseMusicProvider({
      async search() {
        return {
          status: 200,
          body: {
            result: {
              songs: [{ id: 654, name: "Stream Time", duration: 100_000 }],
            },
          },
        };
      },
      async song_url() {
        return {
          status: 200,
          body: {
            data: [
              {
                id: 654,
                url: "https://example.com/stream-time.mp3",
                time: 234_000,
              },
            ],
          },
        };
      },
    });

    await provider.search("stream");
    const result = await provider.play("654");

    expect(result.ok).toBe(true);
    expect(result.data?.current.durationSeconds).toBe(234);
  });

  it("surfaces a friendly playback issue when Netease returns no stream url", async () => {
    const provider = new NeteaseMusicProvider({
      async search() {
        return {
          status: 200,
          body: {
            result: {
              songs: [{ id: 987, name: "Locked Track", duration: 100_000 }],
            },
          },
        };
      },
      async song_url() {
        return {
          status: 200,
          body: {
            data: [{ id: 987, code: 403, url: null as unknown as undefined }],
          },
        };
      },
    });

    await provider.search("locked");
    const result = await provider.play("987");

    expect(result.ok).toBe(true);
    expect(result.data?.current.streamUrl).toBeUndefined();
    expect(result.data?.current.playbackIssue).toMatchObject({
      code: "LOGIN_REQUIRED",
    });
  });

  it("passes cookie into search requests", async () => {
    let searchCookie: string | undefined;
    const provider = new NeteaseMusicProvider({
      async search(query) {
        searchCookie = query.cookie;
        return {
          status: 200,
          body: {
            result: {
              songs: [{ id: 789, name: "Cookie Track", duration: 90_000 }],
            },
          },
        };
      },
      async song_url() {
        return {
          status: 200,
          body: { data: [{ id: 789, url: "https://example.com/cookie.mp3" }] },
        };
      },
    }, "MUSIC_U=test-cookie");

    const result = await provider.search("cookie");

    expect(result.ok).toBe(true);
    expect(searchCookie).toBe("MUSIC_U=test-cookie");
  });

  it("checks login status and refreshes cookie before Netease requests", async () => {
    let searchCookie: string | undefined;
    let refreshCookie: string | undefined;
    const provider = new NeteaseMusicProvider({
      async login_status(query) {
        expect(query.cookie).toBe("MUSIC_U=old");
        return {
          status: 200,
          body: {
            data: {
              profile: {
                nickname: "Sky",
                userId: 1,
              },
            },
          },
        };
      },
      async login_refresh(query) {
        refreshCookie = query.cookie;
        return {
          status: 200,
          cookie: ["MUSIC_U=new", "__csrf=fresh"],
          body: { code: 200 },
        };
      },
      async search(query) {
        searchCookie = query.cookie;
        return {
          status: 200,
          body: {
            result: {
              songs: [{ id: 790, name: "Fresh Track", duration: 90_000 }],
            },
          },
        };
      },
      async song_url() {
        return {
          status: 200,
          body: { data: [{ id: 790, url: "https://example.com/fresh.mp3" }] },
        };
      },
    }, "MUSIC_U=old");

    const result = await provider.search("fresh");

    expect(result.ok).toBe(true);
    expect(refreshCookie).toBe("MUSIC_U=old");
    expect(searchCookie).toBe("MUSIC_U=new; __csrf=fresh");
  });

  it("surfaces expired cookie guidance when login status is invalid", async () => {
    const provider = new NeteaseMusicProvider({
      async login_status() {
        return {
          status: 200,
          body: {
            data: {
              profile: null,
            },
          },
        };
      },
      async search() {
        return {
          status: 200,
          body: {
            result: {
              songs: [{ id: 791, name: "Expired Cookie Track", duration: 90_000 }],
            },
          },
        };
      },
      async song_url() {
        return {
          status: 200,
          body: { data: [{ id: 791, code: 403 }] },
        };
      },
    }, "MUSIC_U=expired");

    await provider.search("expired");
    const result = await provider.play("791");

    expect(result.ok).toBe(true);
    expect(result.data?.current.playbackIssue).toMatchObject({
      code: "LOGIN_REQUIRED",
    });
    expect(result.data?.current.playbackIssue?.message).toContain(
      "pnpm netease:auth",
    );
  });

  it("attaches stream url when moving to the next track", async () => {
    const provider = new NeteaseMusicProvider({
      async search() {
        return {
          status: 200,
          body: {
            result: {
              songs: [
                { id: 1, name: "First", duration: 120_000 },
                { id: 2, name: "Second", duration: 140_000 },
              ],
            },
          },
        };
      },
      async song_url(query) {
        return {
          status: 200,
          body: {
            data: [{ id: Number(query.id), url: `https://example.com/${query.id}.mp3` }],
          },
        };
      },
    });

    await provider.search("dim");
    await provider.play("1");
    const result = await provider.next();

    expect(result.ok).toBe(true);
    expect(result.data?.current.id).toBe("2");
    expect(result.data?.current.streamUrl).toBe("https://example.com/2.mp3");
  });

  it("builds recommendation queues from multiple seed playlist queries", async () => {
    const queries: string[] = [];
    const provider = new NeteaseMusicProvider({
      async search(query) {
        queries.push(query.keywords);
        return {
          status: 200,
          body: {
            result: {
              songs: [
                {
                  id: queries.length,
                  name: `Result ${queries.length}`,
                  duration: 120_000,
                  artists: [{ name: query.keywords }],
                },
              ],
            },
          },
        };
      },
      async song_url(query) {
        return {
          status: 200,
          body: {
            data: [{ id: Number(query.id), url: `https://example.com/${query.id}.mp3` }],
          },
        };
      },
    });

    const result = await provider.recommend(
      "Forever Young 艾怡良 | 哀と悲 六三四Musashi | 中间人 Ice Paper",
      "calm",
      "来点伤感的音乐",
    );

    expect(result.ok).toBe(true);
    expect(queries).toEqual(
      expect.arrayContaining([
        "Forever Young 艾怡良",
        "哀と悲 六三四Musashi",
        "中间人 Ice Paper",
      ]),
    );
    expect(result.data?.length).toBeGreaterThanOrEqual(3);
  });

  it("keeps only the top search result for each recommendation query and removes duplicate titles", async () => {
    const limits: number[] = [];
    const provider = new NeteaseMusicProvider({
      async search(query) {
        limits.push(query.limit ?? 0);
        return {
          status: 200,
          body: {
            result: {
              songs: [
                {
                  id: query.keywords.includes("黑豹") ? 2 : 1,
                  name: query.keywords.includes("黑豹")
                    ? "Forever Young (Live版)"
                    : "Forever Young",
                  duration: 120_000,
                  artists: [{ name: query.keywords }],
                },
                {
                  id: 999,
                  name: "Should Not Enter Queue",
                  duration: 120_000,
                  artists: [{ name: "Second Result" }],
                },
              ],
            },
          },
        };
      },
      async song_url(query) {
        return {
          status: 200,
          body: {
            data: [{ id: Number(query.id), url: `https://example.com/${query.id}.mp3` }],
          },
        };
      },
    });

    const result = await provider.recommend(
      "Forever Young 艾怡良 | Forever Young 黑豹",
      "calm",
      "测试重复标题",
    );

    expect(result.ok).toBe(true);
    expect(limits.every((limit) => limit === 1)).toBe(true);
    expect(result.data?.map((track) => track.title)).toEqual(["Forever Young"]);
  });

  it("keeps all eight seed playlist queries before adding contextual fallback", async () => {
    const queries: string[] = [];
    const provider = new NeteaseMusicProvider({
      async search(query) {
        queries.push(query.keywords);
        return {
          status: 200,
          body: {
            result: {
              songs: [
                {
                  id: queries.length,
                  name: `Seed ${queries.length}`,
                  duration: 120_000,
                  artists: [{ name: query.keywords }],
                },
              ],
            },
          },
        };
      },
      async song_url() {
        return { status: 200, body: { data: [] } };
      },
    });

    const result = await provider.recommend(
      [
        "最初的记忆 徐佳莹",
        "Don't Break My Heart 黑豹乐队",
        "Forever Young 艾怡良",
        "勿hear 雪碧今天不赖床 / 嘉恩",
        "哀と悲 六三四Musashi",
        "愈想愈无谓 原始之音",
        "Komm, süsser Tod / 甘き死よ、来たれ Arianne Schreiber",
        "中间人 Ice Paper",
      ].join(" | "),
      "calm",
      "首页推荐",
    );

    expect(result.ok).toBe(true);
    expect(queries.slice(0, 8)).toHaveLength(8);
    expect(queries).toContain("中间人 Ice Paper");
  });

  it("records recommendation debug entries for queued, missing, and filtered seed queries", async () => {
    const provider = new NeteaseMusicProvider({
      async search(query) {
        if (query.keywords.includes("missing")) {
          return {
            status: 200,
            body: {
              result: {
                songs: [],
              },
            },
          };
        }

        if (query.keywords.includes("duplicate")) {
          return {
            status: 200,
            body: {
              result: {
                songs: [
                  {
                    id: 2,
                    name: "First Result",
                    duration: 120_000,
                    artists: [{ name: "Different Artist" }],
                  },
                ],
              },
            },
          };
        }

        return {
          status: 200,
          body: {
            result: {
              songs: [
                {
                  id: query.keywords.includes("context") ? 3 : 1,
                  name: query.keywords.includes("context")
                    ? "Context Result"
                    : "First Result",
                  duration: 120_000,
                  artists: [{ name: "Seed Artist" }],
                },
              ],
            },
          },
        };
      },
      async song_url() {
        return { status: 200, body: { data: [] } };
      },
    });

    const recommendation = await provider.recommend(
      "first seed | duplicate seed | missing seed",
      "context",
      "debug",
    );
    const state = await provider.current();

    expect(recommendation.ok).toBe(true);
    expect(state.data?.recommendationDebug).toMatchObject({
      source: "netease",
      totalQueries: 4,
      queued: 2,
      noResult: 1,
      filtered: 1,
    });
    expect(
      state.data?.recommendationDebug?.entries.map((entry) => entry.status),
    ).toEqual(["queued", "deduped_title", "no_result", "queued"]);
    expect(state.data?.recommendationDebug?.entries[1]).toMatchObject({
      query: "duplicate seed",
      candidate: {
        title: "First Result",
        artist: "Different Artist",
      },
    });
  });

  it("falls back to the local seed queue when Netease cannot build the initial queue", async () => {
    const provider = new NeteaseMusicProvider({
      async search() {
        throw new Error("Client network socket disconnected before secure TLS connection was established");
      },
      async song_url() {
        throw new Error("should not request stream url while idle");
      },
    });

    const result = await provider.current();

    expect(result.ok).toBe(true);
    expect(result.data?.current.title).toBe("最初的记忆");
    expect(result.data?.current.playbackIssue?.message).toContain(
      "网易云音乐接口暂时不可用",
    );
  });

  it("keeps playback state friendly when stream url lookup fails", async () => {
    const provider = new NeteaseMusicProvider({
      async search() {
        return {
          status: 200,
          body: {
            result: {
              songs: [{ id: 1001, name: "Network Edge", duration: 90_000 }],
            },
          },
        };
      },
      async song_url() {
        throw new Error("TLS connection failed");
      },
    });

    await provider.search("network");
    const result = await provider.play("1001");

    expect(result.ok).toBe(true);
    expect(result.data?.current.playbackIssue?.message).toContain(
      "网易云音乐接口暂时不可用",
    );
  });

  it("parses Netease LRC lyrics into timed lines", async () => {
    const provider = new NeteaseMusicProvider({
      async search() {
        return { status: 200, body: { result: { songs: [] } } };
      },
      async song_url() {
        return { status: 200, body: { data: [] } };
      },
      async lyric() {
        return {
          status: 200,
          body: {
            lrc: {
              lyric:
                "[00:01.20]第一句歌词\n[00:05.003]第二句歌词\n[00:09]第三句歌词",
            },
          },
        };
      },
    });

    const result = await provider.lyrics("1001");

    expect(result.ok).toBe(true);
    expect(result.data?.lines).toEqual([
      { startMs: 1200, text: "第一句歌词" },
      { startMs: 5003, text: "第二句歌词" },
      { startMs: 9000, text: "第三句歌词" },
    ]);
  });
});
