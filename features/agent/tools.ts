import type { AgentResponse } from "./schema";
import { executeMusicAction, type MusicToolExecution } from "@/features/music/actions";
import {
  executeMemoryAction,
  type MemoryToolExecution,
} from "@/features/memory/actions";
import { executeRadioAction, type RadioToolExecution } from "@/features/radio/actions";

export type AgentToolExecution =
  | MusicToolExecution
  | MemoryToolExecution
  | RadioToolExecution;

export async function executeAgentActions(
  response: AgentResponse,
): Promise<AgentToolExecution[]> {
  const executions = await Promise.all(
    response.actions.map(async (action) => {
      const musicResult = await executeMusicAction(action);
      if (musicResult) {
        return musicResult;
      }

      const memoryResult = await executeMemoryAction(action);
      if (memoryResult) {
        return memoryResult;
      }

      return executeRadioAction(action);
    }),
  );

  return executions.filter((item): item is AgentToolExecution => item !== null);
}
