import { z } from "zod";

export const agentIntentSchema = z.enum([
  "play_music",
  "pause_music",
  "resume_music",
  "next_track",
  "previous_track",
  "recommend_music",
  "search_music",
  "explain_recommendation",
  "plan_today",
  "check_weather_context",
  "summarize_taste",
  "save_preference",
  "read_memory",
  "render_radio",
  "chat",
]);

export const agentActionSchema = z.object({
  type: z.enum([
    "music.search",
    "music.recommend",
    "music.play",
    "music.pause",
    "music.resume",
    "music.previous",
    "music.next",
    "music.current",
    "memory.save",
    "memory.query",
    "context.now",
    "context.weather",
    "context.calendarToday",
    "voice.speak",
    "radio.render",
  ]),
  params: z.record(z.string(), z.unknown()).default({}),
});

export const agentResponseSchema = z.object({
  intent: agentIntentSchema,
  reason: z.string().min(1),
  say: z.string().min(1),
  actions: z.array(agentActionSchema).default([]),
  follow_up: z.string().optional(),
});

export const agentToolExecutionSchema = z.object({
  action: agentActionSchema,
  result: z.object({
    ok: z.boolean(),
    data: z.unknown().optional(),
    error: z
      .object({
        code: z.string(),
        message: z.string(),
      })
      .optional(),
  }),
});

export const agentChatResponseSchema = agentResponseSchema.extend({
  toolResults: z.array(agentToolExecutionSchema).default([]),
});

export const chatRequestSchema = z.object({
  message: z.string().trim().min(1).max(1200),
});

export type AgentIntent = z.infer<typeof agentIntentSchema>;
export type AgentAction = z.infer<typeof agentActionSchema>;
export type AgentResponse = z.infer<typeof agentResponseSchema>;
export type AgentChatResponse = z.infer<typeof agentChatResponseSchema>;
export type ChatRequest = z.infer<typeof chatRequestSchema>;
