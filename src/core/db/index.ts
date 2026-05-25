import initSqlJs, { Database as SqlJsDatabase } from 'sql.js';
import path from 'path';
import fs from 'fs';

const DATA_DIR = path.resolve(process.env.API_HUB_DATA || path.join(process.cwd(), 'data'));
const DB_PATH = path.join(DATA_DIR, 'api-hub.db');

let _db: SqlJsDatabase | null = null;

export async function getDb(): Promise<SqlJsDatabase> {
  if (_db) return _db;

  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

  const wasmPath = '/Users/adamwang/Project/api-hub/node_modules/sql.js/dist/sql-wasm.wasm';
  const SQL = await initSqlJs({ locateFile: () => wasmPath });

  if (fs.existsSync(DB_PATH)) {
    const buffer = fs.readFileSync(DB_PATH);
    _db = new SQL.Database(buffer);
  } else {
    _db = new SQL.Database();
  }

  _db.run('PRAGMA foreign_keys = ON;');
  initSchema(_db);
  return _db;
}

export function saveDb(db: SqlJsDatabase) {
  const data = db.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(DB_PATH, buffer);
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS apis (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id),
  platform TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT '使用中',
  base_url TEXT,
  auth_type TEXT,
  doc_url TEXT,
  notes TEXT,
  component TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS credentials (
  id TEXT PRIMARY KEY,
  api_id TEXT NOT NULL REFERENCES apis(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  label TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS endpoints (
  id TEXT PRIMARY KEY,
  api_id TEXT NOT NULL REFERENCES apis(id) ON DELETE CASCADE,
  method TEXT NOT NULL,
  path TEXT NOT NULL,
  purpose TEXT,
  params_json TEXT,
  response_example TEXT
);

CREATE TABLE IF NOT EXISTS usage (
  id TEXT PRIMARY KEY,
  api_id TEXT NOT NULL REFERENCES apis(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  tokens_in INTEGER,
  tokens_out INTEGER,
  cost REAL,
  requests INTEGER,
  raw_data TEXT
);

CREATE TABLE IF NOT EXISTS balance_snapshots (
  id TEXT PRIMARY KEY,
  api_id TEXT NOT NULL REFERENCES apis(id) ON DELETE CASCADE,
  balance REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'CNY',
  total_used REAL,
  raw_response TEXT,
  queried_at TEXT NOT NULL
);
`;

function initSchema(db: SqlJsDatabase) {
  db.run(SCHEMA_SQL);
  saveDb(db);
}
