-- ==========================================================
-- Cloudflare D1 Database Schema - 英文沉浸式學習系統
-- ==========================================================

-- 1. 使用者資料表 (Users)
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    display_name TEXT,
    google_script_url TEXT,            -- 該使用者專屬的 Google Apps Script 部署網址 (可為 NULL，預設使用全域設定)
    role TEXT DEFAULT 'user',          -- 'admin' 或 'user'
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 2. 登入紀錄表 (可選：集中於 D1 儲存登入安全日誌)
CREATE TABLE IF NOT EXISTS login_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT,
    ip_address TEXT,
    user_agent TEXT,
    status TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ==========================================================
-- 初始範例資料 (可依需求在 Cloudflare D1 控制台執行或修改)
-- 注意：密碼範例請於正式環境中使用 SHA-256 加鹽雜湊或自訂密碼
-- ==========================================================

-- 範例：建立管理員帳號 (預設使用者)
-- INSERT OR IGNORE INTO users (username, password_hash, display_name, google_script_url, role) 
-- VALUES ('brian', 'your_password_here', 'Brian Hsieh', 'https://script.google.com/macros/s/AKfycby.../exec', 'admin');

-- 範例：建立第二位使用者帳號
-- INSERT OR IGNORE INTO users (username, password_hash, display_name, google_script_url, role) 
-- VALUES ('user2', 'user2_password_here', 'Study Partner', 'https://script.google.com/macros/s/AKfycby_USER2.../exec', 'user');
