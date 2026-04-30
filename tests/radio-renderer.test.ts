import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { agentResponseSchema } from "@/features/agent/schema";
import { executeAgentActions } from "@/features/agent/tools";
import { POST } from "@/app/api/radio/render/route";
import { DELETE as DELETE_SCRIPT_CACHE } from "@/app/api/radio/script-cache/route";
import { buildRadioScript } from "@/features/radio/script";
import { getMusicProvider } from "@/features/music/provider";
import {
  createRadioScriptCacheKey,
  readCachedRadioScript,
  writeCachedRadioScript,
} from "@/features/radio/script-cache";

const currentTrack = {
  id: "forever-young-aiyiliang",
  title: "Forever Young",
  artist: "艾怡良",
  reason: "克制的华语女声，像一束回头看的光",
};

describe("radio script", () => {
  it("builds deterministic Chinese DJ copy from the current track", () => {
    const script = buildRadioScript({
      currentTrack,
      queue: [
        currentTrack,
        {
          id: "ai-to-hi-musashi",
          title: "哀と悲",
          artist: "六三四Musashi",
        },
      ],
      tone: "quiet_gallery",
    });

    expect(script).toContain("这里是 SkyMu");
    expect(script).toContain("《Forever Young》");
    expect(script).toContain("克制的华语女声");
    expect(script).not.toContain("哀と悲");
    expect(script).not.toMatch(/凌晨|早上好|晚上好|下一首|接下来|稍后/);
  });

  it("varies fallback DJ copy by song identity instead of only swapping titles", () => {
    const rockScript = buildRadioScript({
      currentTrack: {
        id: "dont-break-my-heart",
        title: "Don't Break My Heart",
        artist: "黑豹乐队",
      },
      tone: "quiet_gallery",
    });
    const animeScript = buildRadioScript({
      currentTrack: {
        id: "ai-to-hi",
        title: "哀と悲",
        artist: "六三四Musashi",
      },
      tone: "quiet_gallery",
    });

    expect(rockScript).toContain("华语摇滚");
    expect(animeScript).toContain("动漫原声");
    expect(rockScript).not.toBe(animeScript);
  });
});

describe("radio render route", () => {
  it("returns 400 for invalid input", async () => {
    const response = await POST(
      new Request("http://localhost/api/radio/render", {
        method: "POST",
        body: JSON.stringify({ currentTrack: { id: "" } }),
      }),
    );
    const json = await response.json();

    expect(response.status).toBe(400);
    expect(json.ok).toBe(false);
  });
});

describe("radio script cache", () => {
  it("stores and reads brain-generated scripts by track identity and tone", async () => {
    const directory = await mkdtemp(join(tmpdir(), "skymu-radio-cache-"));
    const previousPath = process.env.RADIO_SCRIPT_CACHE_PATH;
    process.env.RADIO_SCRIPT_CACHE_PATH = join(directory, "radio-scripts.json");

    try {
      const input = {
        currentTrack,
        tone: "quiet_gallery" as const,
      };

      const entry = await writeCachedRadioScript(
        input,
        "晚上好，这里是 SkyMu。这个文案来自一次真实的大脑生成。",
      );
      const cached = await readCachedRadioScript(input);

      expect(entry.cacheKey).toBe(createRadioScriptCacheKey(input));
      expect(cached).toMatchObject({
        cacheKey: entry.cacheKey,
        trackId: currentTrack.id,
        title: currentTrack.title,
        artist: currentTrack.artist,
        tone: "quiet_gallery",
        source: "brain",
        script: "晚上好，这里是 SkyMu。这个文案来自一次真实的大脑生成。",
      });
    } finally {
      if (previousPath === undefined) {
        delete process.env.RADIO_SCRIPT_CACHE_PATH;
      } else {
        process.env.RADIO_SCRIPT_CACHE_PATH = previousPath;
      }
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("uses song identity instead of provider-specific track id for cache keys", () => {
    const firstKey = createRadioScriptCacheKey({
      currentTrack: {
        id: "lx-query-0-forever-young",
        title: "Forever Young",
        artist: "艾怡良",
      },
      tone: "quiet_gallery",
    });
    const secondKey = createRadioScriptCacheKey({
      currentTrack: {
        id: "479979440",
        title: "Forever Young",
        artist: "艾怡良",
      },
      tone: "quiet_gallery",
    });

    expect(firstKey).toBe(secondKey);
  });

  it("clears the current track script cache through the maintenance route", async () => {
    const directory = await mkdtemp(join(tmpdir(), "skymu-radio-cache-"));
    const previousPath = process.env.RADIO_SCRIPT_CACHE_PATH;
    process.env.RADIO_SCRIPT_CACHE_PATH = join(directory, "radio-scripts.json");

    try {
      const input = {
        currentTrack,
        tone: "quiet_gallery" as const,
      };

      await writeCachedRadioScript(
        input,
        "晚上好，这里是 SkyMu。稍后这段文案会被清理。",
      );

      const response = await DELETE_SCRIPT_CACHE(
        new Request("http://localhost/api/radio/script-cache", {
          method: "DELETE",
          body: JSON.stringify(input),
        }),
      );
      const json = await response.json();

      expect(response.status).toBe(200);
      expect(json).toMatchObject({
        ok: true,
        data: {
          deleted: true,
        },
      });
      await expect(readCachedRadioScript(input)).resolves.toBeNull();
    } finally {
      if (previousPath === undefined) {
        delete process.env.RADIO_SCRIPT_CACHE_PATH;
      } else {
        process.env.RADIO_SCRIPT_CACHE_PATH = previousPath;
      }
      await rm(directory, { recursive: true, force: true });
    }
  });
});

describe("radio agent action", () => {
  it("accepts and executes radio.render from Agent actions", async () => {
    const playback = await getMusicProvider().loadPlaylist("seed");
    const current = playback.data?.current;
    const response = agentResponseSchema.parse({
      intent: "render_radio",
      reason: "User asked for a radio narration.",
      say: "生成一段轻一点的电台播报。",
      actions: [{ type: "radio.render", params: { tone: "quiet_gallery" } }],
    });

    const results = await executeAgentActions(response);

    expect(results).toHaveLength(1);
    expect(results[0]?.action.type).toBe("radio.render");
    expect(results[0]?.result.ok).toBe(true);
    expect(results[0]?.result.data).toMatchObject({
      trackId: current?.id,
      title: `SkyMu 电台 - ${current?.title}`,
    });
    expect(["brain", "fallback"]).toContain(results[0]?.result.data?.scriptSource);
  });
});
