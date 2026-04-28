import { randomUUID } from "node:crypto";
import { getDatabase } from "@/lib/db/sqlite";
import type {
  CreatePreferenceInput,
  Preference,
  PreferenceType,
  UpdatePreferenceInput,
} from "./schema";

type PreferenceRow = {
  id: string;
  type: PreferenceType;
  label: string;
  weight: number;
  source: "seed" | "user" | "agent";
  created_at: string;
  updated_at: string;
};

const seedPreferences: CreatePreferenceInput[] = [
  { type: "like", label: "late night ambient", weight: 2, source: "seed" },
  { type: "like", label: "soft electronic", weight: 2, source: "seed" },
  { type: "scene", label: "writing focus", weight: 2, source: "seed" },
  { type: "rule", label: "avoid loud intros", weight: -2, source: "seed" },
];

export function ensureSeedPreferences() {
  const db = getDatabase();
  const row = db
    .prepare("SELECT COUNT(*) as count FROM preferences")
    .get() as { count: number };

  if (row.count > 0) {
    return;
  }

  for (const preference of seedPreferences) {
    createPreference(preference);
  }
}

export function listPreferences(): Preference[] {
  ensureSeedPreferences();
  const rows = getDatabase()
    .prepare(
      "SELECT id, type, label, weight, source, created_at, updated_at FROM preferences ORDER BY created_at ASC",
    )
    .all() as PreferenceRow[];

  return rows.map(mapPreferenceRow);
}

export function createPreference(input: CreatePreferenceInput): Preference {
  const now = new Date().toISOString();
  const preference: Preference = {
    id: randomUUID(),
    type: input.type,
    label: input.label,
    weight: input.weight,
    source: input.source,
    createdAt: now,
    updatedAt: now,
  };

  getDatabase()
    .prepare(
      `INSERT INTO preferences
        (id, type, label, weight, source, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      preference.id,
      preference.type,
      preference.label,
      preference.weight,
      preference.source,
      preference.createdAt,
      preference.updatedAt,
    );

  return preference;
}

export function updatePreference(
  id: string,
  input: UpdatePreferenceInput,
): Preference | null {
  const current = getPreference(id);
  if (!current) {
    return null;
  }

  const next: Preference = {
    ...current,
    ...input,
    updatedAt: new Date().toISOString(),
  };

  getDatabase()
    .prepare(
      `UPDATE preferences
       SET type = ?, label = ?, weight = ?, source = ?, updated_at = ?
       WHERE id = ?`,
    )
    .run(next.type, next.label, next.weight, next.source, next.updatedAt, id);

  return next;
}

export function deletePreference(id: string) {
  const result = getDatabase()
    .prepare("DELETE FROM preferences WHERE id = ?")
    .run(id);

  return result.changes > 0;
}

export function summarizePreferences() {
  const preferences = listPreferences();
  const grouped = preferences.reduce<Record<string, string[]>>((acc, item) => {
    acc[item.type] ??= [];
    acc[item.type].push(`${item.label} (${item.weight})`);
    return acc;
  }, {});

  return Object.entries(grouped)
    .map(([type, labels]) => `${type}: ${labels.join(", ")}`)
    .join("\n");
}

function getPreference(id: string): Preference | null {
  const row = getDatabase()
    .prepare(
      "SELECT id, type, label, weight, source, created_at, updated_at FROM preferences WHERE id = ?",
    )
    .get(id) as PreferenceRow | undefined;

  return row ? mapPreferenceRow(row) : null;
}

function mapPreferenceRow(row: PreferenceRow): Preference {
  return {
    id: row.id,
    type: row.type,
    label: row.label,
    weight: row.weight,
    source: row.source,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
