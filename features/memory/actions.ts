import type { AgentAction } from "@/features/agent/schema";
import {
  createPreference,
  listPreferences,
} from "@/features/preferences/repository";
import type { ToolResult } from "@/features/music/provider";
import { createMemoryEvent, queryMemoryEvents } from "./repository";

export type MemoryToolExecution = {
  action: AgentAction;
  result: ToolResult<unknown>;
};

export async function executeMemoryAction(
  action: AgentAction,
): Promise<MemoryToolExecution | null> {
  if (action.type === "memory.save") {
    const key = readStringParam(action, "key", "preference");
    const value = readStringParam(action, "value", "");

    if (!value) {
      return {
        action,
        result: {
          ok: false,
          error: {
            code: "EMPTY_MEMORY_VALUE",
            message: "Cannot save an empty memory value.",
          },
        },
      };
    }

    const preference = createPreference({
      type: key === "dislike" ? "dislike" : "like",
      label: value,
      weight: key === "dislike" ? -1 : 1,
      source: "agent",
    });

    createMemoryEvent({
      type: "preference_saved",
      topic: key,
      value: preference,
    });

    return { action, result: { ok: true, data: preference } };
  }

  if (action.type === "memory.query") {
    const topic = readStringParam(action, "topic", "");
    return {
      action,
      result: {
        ok: true,
        data: topic ? queryMemoryEvents(topic) : listPreferences(),
      },
    };
  }

  return null;
}

function readStringParam(action: AgentAction, key: string, fallback: string) {
  const value = action.params[key];
  return typeof value === "string" && value.trim().length > 0
    ? value
    : fallback;
}
