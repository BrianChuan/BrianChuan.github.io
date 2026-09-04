-- Cloudflare D1 Schema for English Learning App
DROP TABLE IF EXISTS users;

CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT,
    display_name TEXT,
    google_script_url TEXT NOT NULL,
    role TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Example user (You should replace the password and google_script_url manually via D1 console)
-- INSERT INTO users (username, password_hash, display_name, google_script_url, role) VALUES ('your_username', 'hash_value', 'User', 'https://script.google.com/macros/s/YOUR_SCRIPT_ID/exec', 'admin');
