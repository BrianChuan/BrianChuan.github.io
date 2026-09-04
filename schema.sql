-- Cloudflare D1 Schema for English Learning App
DROP TABLE IF EXISTS users;

CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT,
    password_plain TEXT, -- For backward compatibility until changed
    google_script_url TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Example user (You should replace the password and google_script_url manually via D1 console)
-- INSERT INTO users (username, password_plain, google_script_url) VALUES ('your_username', 'your_password', 'https://script.google.com/macros/s/YOUR_SCRIPT_ID/exec');
