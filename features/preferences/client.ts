import type {
  CreatePreferenceInput,
  Preference,
  UpdatePreferenceInput,
} from "./schema";
import type { ToolResult } from "@/features/music/provider";

export async function fetchPreferences(): Promise<Preference[]> {
  const response = await fetch("/api/preferences");
  const result = (await response.json()) as ToolResult<Preference[]>;

  if (!response.ok || !result.ok || !result.data) {
    throw new Error(result.error?.message ?? "Unable to load preferences");
  }

  return result.data;
}

export async function createPreferenceRequest(
  input: CreatePreferenceInput,
): Promise<Preference> {
  const response = await fetch("/api/preferences", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const result = (await response.json()) as ToolResult<Preference>;

  if (!response.ok || !result.ok || !result.data) {
    throw new Error(result.error?.message ?? "Unable to create preference");
  }

  return result.data;
}

export async function updatePreferenceRequest(
  id: string,
  input: UpdatePreferenceInput,
): Promise<Preference> {
  const response = await fetch(`/api/preferences/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const result = (await response.json()) as ToolResult<Preference>;

  if (!response.ok || !result.ok || !result.data) {
    throw new Error(result.error?.message ?? "Unable to update preference");
  }

  return result.data;
}

export async function deletePreferenceRequest(id: string): Promise<void> {
  const response = await fetch(`/api/preferences/${id}`, {
    method: "DELETE",
  });
  const result = (await response.json()) as ToolResult<{ deleted: true }>;

  if (!response.ok || !result.ok) {
    throw new Error(result.error?.message ?? "Unable to delete preference");
  }
}
