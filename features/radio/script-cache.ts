import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join } from "node:path";
import { z } from "zod";
import type { RadioRenderRequest } from "./schema";

const cacheEntrySchema = z.object({
  cacheKey: z.string(),
  trackId: z.string(),
  title: z.string(),
  artist: z.string(),
  tone: z.enum(["late_night_dj", "morning_radio", "quiet_gallery"]),
  script: z.string().min(1),
  source: z.literal("brain"),
  generatedAt: z.string(),
  updatedAt: z.string(),
});

const cacheFileSchema = z.object({
  version: z.literal(1),
  entries: z.record(z.string(), cacheEntrySchema),
});

export type RadioScriptCacheEntry = z.infer<typeof cacheEntrySchema>;
type RadioScriptCacheFile = z.infer<typeof cacheFileSchema>;
const RADIO_SCRIPT_RULE_VERSION = "no-time-no-next-v1";

export function createRadioScriptCacheKey(input: RadioRenderRequest) {
  const tone = input.tone ?? "quiet_gallery";
  const identity = [
    RADIO_SCRIPT_RULE_VERSION,
    normalizeCachePart(input.currentTrack.title),
    normalizeCachePart(input.currentTrack.artist),
    tone,
  ].join("|");

  return createHash("sha256").update(identity).digest("hex");
}

export async function readCachedRadioScript(
  input: RadioRenderRequest,
): Promise<RadioScriptCacheEntry | null> {
  const cache = await readCacheFile();
  const cacheKey = createRadioScriptCacheKey(input);
  return cache.entries[cacheKey] ?? null;
}

export async function deleteCachedRadioScript(input: RadioRenderRequest) {
  const cache = await readCacheFile();
  const cacheKey = createRadioScriptCacheKey(input);
  const existed = Boolean(cache.entries[cacheKey]);

  if (!existed) {
    return {
      deleted: false,
      cacheKey,
    };
  }

  delete cache.entries[cacheKey];
  await writeCacheFile(cache);

  return {
    deleted: true,
    cacheKey,
  };
}

export async function writeCachedRadioScript(
  input: RadioRenderRequest,
  script: string,
): Promise<RadioScriptCacheEntry> {
  const cache = await readCacheFile();
  const cacheKey = createRadioScriptCacheKey(input);
  const existing = cache.entries[cacheKey];
  const now = new Date().toISOString();
  const entry: RadioScriptCacheEntry = {
    cacheKey,
    trackId: input.currentTrack.id,
    title: input.currentTrack.title,
    artist: input.currentTrack.artist,
    tone: input.tone ?? "quiet_gallery",
    script,
    source: "brain",
    generatedAt: existing?.generatedAt ?? now,
    updatedAt: now,
  };

  cache.entries[cacheKey] = entry;
  await writeCacheFile(cache);
  return entry;
}

async function readCacheFile(): Promise<RadioScriptCacheFile> {
  try {
    const json = JSON.parse(await readFile(getCachePath(), "utf8")) as unknown;
    const parsed = cacheFileSchema.safeParse(json);
    return parsed.success ? parsed.data : emptyCache();
  } catch {
    return emptyCache();
  }
}

async function writeCacheFile(cache: RadioScriptCacheFile) {
  const cachePath = getCachePath();
  await mkdir(dirname(cachePath), { recursive: true });
  await writeFile(cachePath, `${JSON.stringify(cache, null, 2)}\n`, "utf8");
}

function getCachePath() {
  if (
    process.env.NODE_ENV === "test" &&
    process.env.RADIO_SCRIPT_CACHE_PATH &&
    isAbsolute(process.env.RADIO_SCRIPT_CACHE_PATH)
  ) {
    return process.env.RADIO_SCRIPT_CACHE_PATH;
  }

  return join("data", normalizeCachePath(process.env.RADIO_SCRIPT_CACHE_PATH));
}

function emptyCache(): RadioScriptCacheFile {
  return {
    version: 1 as const,
    entries: {},
  };
}

function normalizeCachePart(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function normalizeCachePath(value: string | undefined) {
  if (!value) {
    return "radio-scripts.json";
  }

  return value
    .replace(/^\.?\/*data\//, "")
    .replace(/^\.?\/*/, "")
    .replace(/\.\.+/g, "")
    .replace(/\/+/g, "/");
}
