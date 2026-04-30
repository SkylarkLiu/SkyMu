import { z } from "zod";

export const radioTrackSchema = z.object({
  id: z.string().trim().min(1),
  title: z.string().trim().min(1),
  artist: z.string().trim().min(1),
  reason: z.string().trim().optional(),
  moodTags: z.array(z.string().trim().min(1)).optional(),
  sourceTags: z.array(z.string().trim().min(1)).optional(),
  vocalType: z.enum(["女声", "男声", "男女合唱", "器乐"]).optional(),
  energy: z.number().int().min(1).max(5).optional(),
});

export const radioRenderRequestSchema = z.object({
  currentTrack: radioTrackSchema,
  queue: z.array(radioTrackSchema).optional(),
  tone: z
    .enum(["late_night_dj", "morning_radio", "quiet_gallery"])
    .optional()
    .default("quiet_gallery"),
  voicePrompt: z.string().trim().min(1).max(500).optional(),
  forceRefresh: z.boolean().optional().default(false),
});

export const radioScriptCacheRequestSchema = z.object({
  currentTrack: radioTrackSchema,
  tone: z
    .enum(["late_night_dj", "morning_radio", "quiet_gallery"])
    .optional()
    .default("quiet_gallery"),
});

export const radioScriptResponseSchema = z.object({
  script: z.string().trim().min(20).max(500),
});

export const radioSubtitleSchema = z.object({
  startMs: z.number().int().nonnegative(),
  endMs: z.number().int().nonnegative(),
  text: z.string(),
});

export const radioRenderResponseSchema = z.object({
  id: z.string(),
  trackId: z.string(),
  title: z.string(),
  script: z.string(),
  scriptSource: z.enum(["brain", "fallback"]),
  scriptNotice: z.string().optional(),
  scriptCacheHit: z.boolean().optional(),
  audioUrl: z.string(),
  ttsCacheKey: z.string().optional(),
  ttsCacheHit: z.boolean().optional(),
  durationMs: z.number().int().nonnegative(),
  subtitles: z.array(radioSubtitleSchema),
  ducking: z.object({
    enabled: z.boolean(),
    targetMusicVolume: z.number().min(0).max(1),
    fadeMs: z.number().int().nonnegative(),
    releaseMs: z.number().int().nonnegative(),
    reason: z.string(),
  }),
});

export type RadioRenderRequest = z.input<typeof radioRenderRequestSchema>;
export type RadioRenderResponse = z.infer<typeof radioRenderResponseSchema>;
export type RadioScriptCacheRequest = z.input<typeof radioScriptCacheRequestSchema>;
