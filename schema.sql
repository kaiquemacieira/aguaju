CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK (kind IN ('falta','corte')),
  reason TEXT,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  bairro TEXT,
  started_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolved_at TEXT,
  confirmations INTEGER NOT NULL DEFAULT 1,
  support INTEGER NOT NULL DEFAULT 0,
  ip_hash TEXT
);
CREATE TABLE IF NOT EXISTS votes (
  report_id INTEGER NOT NULL,
  ip_hash TEXT NOT NULL,
  PRIMARY KEY (report_id, ip_hash)
);
