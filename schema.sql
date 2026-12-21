-- Cloudflare D1 Schema for English Learning App (Multi-Account Full D1 Architecture)
-- Safe, idempotent DDL: never drops existing user or learning data.

CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT,
    display_name TEXT,
    google_script_url TEXT DEFAULT '',
    role TEXT DEFAULT 'user',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS learning_logs (
    id TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    type TEXT NOT NULL CHECK(type IN ('input', 'output')),
    date TEXT NOT NULL,
    duration INTEGER NOT NULL DEFAULT 0,
    source TEXT DEFAULT '',
    output_type TEXT DEFAULT '',
    title TEXT NOT NULL DEFAULT '',
    passive INTEGER NOT NULL DEFAULT 0,
    rating INTEGER DEFAULT 3,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, id)
);

CREATE INDEX IF NOT EXISTS idx_learning_logs_user_date
    ON learning_logs(user_id, date DESC);

CREATE TABLE IF NOT EXISTS vocab_items (
    id TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    word TEXT NOT NULL,
    word_key TEXT NOT NULL,
    definition TEXT DEFAULT '',
    count INTEGER NOT NULL DEFAULT 1,
    date TEXT DEFAULT '',
    first_date TEXT DEFAULT '',
    last_date TEXT DEFAULT '',
    source TEXT DEFAULT '',
    sentences_json TEXT NOT NULL DEFAULT '[]',
    mastery INTEGER NOT NULL DEFAULT 0,
    correct_count INTEGER NOT NULL DEFAULT 0,
    wrong_count INTEGER NOT NULL DEFAULT 0,
    last_reviewed TEXT DEFAULT '',
    next_review_date TEXT DEFAULT '',
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, word_key)
);

CREATE INDEX IF NOT EXISTS idx_vocab_items_user_review
    ON vocab_items(user_id, next_review_date);

CREATE TABLE IF NOT EXISTS checkpoints (
    id TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    date TEXT NOT NULL,
    hours REAL NOT NULL DEFAULT 0,
    score REAL NOT NULL DEFAULT 0,
    notes TEXT DEFAULT '',
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, id)
);

CREATE INDEX IF NOT EXISTS idx_checkpoints_user_date
    ON checkpoints(user_id, date DESC);

CREATE TABLE IF NOT EXISTS login_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL,
    ip TEXT DEFAULT '',
    user_agent TEXT DEFAULT '',
    status TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_login_logs_user_time
    ON login_logs(username, created_at DESC);

-- Example user (google_script_url is optional for Google Sheets backup):
-- INSERT INTO users (username, password_hash, display_name, google_script_url, role)
-- VALUES ('your_username', 'hash_value', 'Brian', '', 'admin');
