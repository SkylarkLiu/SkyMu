import type { AgentAction } from "@/features/agent/schema";
import { getMusicProvider, type ToolResult } from "@/features/music/provider";
import { renderRadioEpisode } from "./renderer";

export type RadioToolExecution = {
  action: AgentAction;
  result: ToolResult<unknown>;
};

export async function executeRadioAction(
  action: AgentAction,
): Promise<RadioToolExecution | null> {
  if (action.type !== "radio.render") {
    return null;
  }

  const playback = await getMusicProvider().current();
  if (!playback.ok || !playback.data) {
    return {
      action,
      result: {
        ok: false,
        error: {
          code: "RADIO_NO_PLAYBACK",
          message: "Unable to read the current track for radio rendering.",
        },
      },
    };
  }

  const tone = readToneParam(action);

  return {
    action,
    result: await renderRadioEpisode({
      currentTrack: {
        id: playback.data.current.id,
        title: playback.data.current.title,
        artist: playback.data.current.artist,
        reason: playback.data.current.reason,
        moodTags: playback.data.current.moodTags,
        sourceTags: playback.data.current.sourceTags,
        vocalType: playback.data.current.vocalType,
        energy: playback.data.current.energy,
      },
      queue: playback.data.queue.map((track) => ({
        id: track.id,
        title: track.title,
        artist: track.artist,
        reason: track.reason,
        moodTags: track.moodTags,
        sourceTags: track.sourceTags,
        vocalType: track.vocalType,
        energy: track.energy,
      })),
      tone,
    }),
  };
}

function readToneParam(action: AgentAction) {
  const value = action.params.tone;
  if (
    value === "late_night_dj" ||
    value === "morning_radio" ||
    value === "quiet_gallery"
  ) {
    return value;
  }

  return "quiet_gallery";
}
