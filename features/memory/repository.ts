import { randomUUID } from "node:crypto";
import { getDatabase } from "@/lib/db/sqlite";
import type { CreateMemoryEventInput, MemoryEvent, MemoryEventType } from "./schema";

type MemoryEventRow = {
  id: string;
  type: MemoryEventType;
  topic: string;
  value_json: string;
  created_at: string;
};

export function createMemoryEvent(input: CreateMemoryEventInput): MemoryEvent {
  const event: MemoryEvent = {
    id: randomUUID(),
    type: input.type,
    topic: input.topic,
    value: input.value,
    createdAt: new Date().toISOString(),
  };

  getDatabase()
    .prepare(
      `INSERT INTO memory_events (id, type, topic, value_json, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .run(
      event.id,
      event.type,
      event.topic,
      JSON.stringify(event.value),
      event.createdAt,
    );

  return event;
}

export function listRecentMemoryEvents(limit = 12): MemoryEvent[] {
  const rows = getDatabase()
    .prepare(
      `SELECT id, type, topic, value_json, created_at
       FROM memory_events
       ORDER BY created_at DESC
       LIMIT ?`,
    )
    .all(limit) as MemoryEventRow[];

  return rows.map(mapMemoryEventRow);
}

export function queryMemoryEvents(topic: string, limit = 8): MemoryEvent[] {
  const rows = getDatabase()
    .prepare(
      `SELECT id, type, topic, value_json, created_at
       FROM memory_events
       WHERE topic LIKE ?
       ORDER BY created_at DESC
       LIMIT ?`,
    )
    .all(`%${topic}%`, limit) as MemoryEventRow[];

  return rows.map(mapMemoryEventRow);
}

export function summarizeRecentMemory() {
  return listRecentMemoryEvents(8)
    .map((event) => `${event.type}/${event.topic}: ${JSON.stringify(event.value)}`)
    .join("\n");
}

function mapMemoryEventRow(row: MemoryEventRow): MemoryEvent {
  return {
    id: row.id,
    type: row.type,
    topic: row.topic,
    value: JSON.parse(row.value_json) as unknown,
    createdAt: row.created_at,
  };
}
