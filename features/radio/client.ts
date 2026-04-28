import type { ToolResult } from "@/features/music/provider";
import type {
  RadioRenderRequest,
  RadioRenderResponse,
  RadioScriptCacheRequest,
} from "./schema";

export async function renderRadioEpisode(
  input: RadioRenderRequest,
  options?: { forceRefresh?: boolean },
): Promise<RadioRenderResponse> {
  const response = await fetch("/api/radio/render", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...input,
      forceRefresh: options?.forceRefresh ?? input.forceRefresh,
    }),
  });
  const result = (await response.json()) as ToolResult<RadioRenderResponse>;

  if (!response.ok || !result.ok || !result.data) {
    throw new Error(result.error?.message ?? "无法生成电台播报");
  }

  return result.data;
}

export async function clearRadioScriptCache(
  input: RadioScriptCacheRequest,
): Promise<{ deleted: boolean; cacheKey: string }> {
  const response = await fetch("/api/radio/script-cache", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const result = (await response.json()) as ToolResult<{
    deleted: boolean;
    cacheKey: string;
  }>;

  if (!response.ok || !result.ok || !result.data) {
    throw new Error(result.error?.message ?? "无法清除电台文案缓存");
  }

  return result.data;
}
