import { z } from "zod";

export const memoryEventTypeSchema = z.enum([
  "agent_intent",
  "music_recommendation",
  "music_playback",
  "preference_saved",
]);

export const memoryEventSchema = z.object({
  id: z.string(),
  type: memoryEventTypeSchema,
  topic: z.string().min(1),
  value: z.unknown(),
  createdAt: z.string(),
});

export const createMemoryEventSchema = z.object({
  type: memoryEventTypeSchema,
  topic: z.string().trim().min(1).max(120),
  value: z.unknown(),
});

export type MemoryEventType = z.infer<typeof memoryEventTypeSchema>;
export type MemoryEvent = z.infer<typeof memoryEventSchema>;
export type CreateMemoryEventInput = z.infer<typeof createMemoryEventSchema>;
