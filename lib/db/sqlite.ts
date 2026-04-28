import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const DEFAULT_DB_PATH = join(process.cwd(), "data", "skymu.sqlite");

let database: DatabaseSync | undefined;

export function getDatabase() {
  if (!database) {
    const dbPath = process.env.SKYMU_DB_PATH ?? DEFAULT_DB_PATH;
    if (dbPath !== ":memory:") {
      mkdirSync(dirname(dbPath), { recursive: true });
    }

    database = new DatabaseSync(dbPath);
    database.exec("PRAGMA journal_mode = WAL;");
    database.exec("PRAGMA foreign_keys = ON;");
    migrate(database);
  }

  return database;
}

export function resetDatabaseForTests() {
  database?.close();
  database = undefined;
}

function migrate(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS preferences (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      label TEXT NOT NULL,
      weight INTEGER NOT NULL DEFAULT 1,
      source TEXT NOT NULL DEFAULT 'user',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS memory_events (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      topic TEXT NOT NULL,
      value_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_preferences_type ON preferences(type);
    CREATE INDEX IF NOT EXISTS idx_memory_events_created_at ON memory_events(created_at);
    CREATE INDEX IF NOT EXISTS idx_memory_events_topic ON memory_events(topic);
  `);
}
