import { z } from "zod";

export const preferenceTypeSchema = z.enum([
  "like",
  "dislike",
  "scene",
  "artist",
  "rule",
]);

export const preferenceSchema = z.object({
  id: z.string(),
  type: preferenceTypeSchema,
  label: z.string().min(1).max(120),
  weight: z.number().int().min(-5).max(5),
  source: z.enum(["seed", "user", "agent"]).default("user"),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const createPreferenceSchema = z.object({
  type: preferenceTypeSchema.default("like"),
  label: z.string().trim().min(1).max(120),
  weight: z.number().int().min(-5).max(5).default(1),
  source: z.enum(["seed", "user", "agent"]).default("user"),
});

export const updatePreferenceSchema = createPreferenceSchema.partial();

export type PreferenceType = z.infer<typeof preferenceTypeSchema>;
export type Preference = z.infer<typeof preferenceSchema>;
export type CreatePreferenceInput = z.infer<typeof createPreferenceSchema>;
export type UpdatePreferenceInput = z.infer<typeof updatePreferenceSchema>;
