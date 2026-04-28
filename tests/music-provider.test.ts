import { describe, expect, it } from "vitest";
import { executeMusicAction } from "@/features/music/actions";
import { getMusicProvider } from "@/features/music/provider";

describe("mock music provider", () => {
  it("plays and advances the current track", async () => {
    const provider = getMusicProvider();
    const loaded = await provider.loadPlaylist("seed");
    const firstTrackId = loaded.data?.queue[0]?.id ?? "";
    const secondTrackId = loaded.data?.queue[1]?.id ?? "";
    const first = await provider.play(firstTrackId);

    expect(first.ok).toBe(true);
    expect(first.data?.playlist?.id).toBe("seed");
    expect(first.data?.current.id).toBe(firstTrackId);
    expect(first.data?.isPlaying).toBe(true);

    const next = await provider.next();

    expect(next.ok).toBe(true);
    expect(next.data?.current.id).toBe(secondTrackId);
  });

  it("executes recommendation actions and starts playback", async () => {
    const execution = await executeMusicAction({
      type: "music.recommend",
      params: {
        seed: "night",
        mood: "reflective",
        scene: "writing",
      },
    });

    expect(execution?.result.ok).toBe(true);
    expect(Array.isArray(execution?.result.data)).toBe(true);

    const current = await getMusicProvider().current();
    expect(current.data?.isPlaying).toBe(true);
  });
});
