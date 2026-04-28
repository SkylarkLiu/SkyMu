import { NextResponse } from "next/server";
import { routeAgentMessage } from "@/features/agent/router";
import { chatRequestSchema } from "@/features/agent/schema";
import { executeAgentActions } from "@/features/agent/tools";
import { createMemoryEvent } from "@/features/memory/repository";

export async function POST(request: Request) {
  const json = await request.json().catch(() => null);
  const parsed = chatRequestSchema.safeParse(json);

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "INVALID_CHAT_REQUEST",
          message: "Message is required.",
        },
      },
      { status: 400 },
    );
  }

  const response = await routeAgentMessage(parsed.data.message);
  const toolResults = await executeAgentActions(response);

  createMemoryEvent({
    type: "agent_intent",
    topic: response.intent,
    value: {
      message: parsed.data.message,
      say: response.say,
      actions: response.actions.map((action) => action.type),
    },
  });

  return NextResponse.json({
    ...response,
    toolResults,
  });
}
