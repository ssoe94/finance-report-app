import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

let dbInstance: DatabaseSync | null = null;

function ensureDirectory(targetPath: string) {
  const directory = path.dirname(targetPath);
  fs.mkdirSync(directory, { recursive: true });
}

export function getDb() {
  if (dbInstance) {
    return dbInstance;
  }

  const dbPath =
    process.env.DB_PATH ||
    path.join(process.cwd(), "storage", "db", "finance-report.sqlite");

  ensureDirectory(dbPath);
  dbInstance = new DatabaseSync(dbPath);
  dbInstance.exec("PRAGMA journal_mode = WAL");

  const schemaPath = path.join(process.cwd(), "monthly_data_store.sql");
  const schema = fs.readFileSync(schemaPath, "utf8");
  dbInstance.exec(schema);

  return dbInstance;
}
