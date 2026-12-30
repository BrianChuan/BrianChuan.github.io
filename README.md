# BrianChuan.github.io

謝進權 (Brian Hsieh) 的個人門戶網站、簡歷作品集與**英文沉浸式學習紀錄器**全端專案。

## 專案架構

```text
.
├── index.html                    # 個人常用連結門戶 (Portal)
├── resume.html                   # 個人簡歷與作品集 (含互動式 CLI 與網誌滑出面板)
├── css/                          # 門戶與履歷樣式
├── js/                           # 作品集資料 (projects.json) 與前端邏輯 (custom.js)
├── assets/img/                   # 圖片資源 (已最佳化壓縮)
├── english-learning/             # 英文沉浸式學習紀錄器前端與選用 GAS 備份腳本
│   ├── index.html                # 含桌面雙欄與行動端原生 4 分頁體驗
│   ├── app.js                    # 多帳號命名空間隔離、SRS 測驗、Web Speech 發音、Prompt 生成
│   ├── styles.css
│   └── GoogleAppsScript.js       # 選用 Google Sheets 備份/舊資料匯入後端
├── functions/api/                # Cloudflare Pages Functions Serverless API
│   ├── _auth.js                  # 共用認證模組 (PBKDF2-SHA256 + HMAC-SHA256 JWT)
│   ├── _d1.js                    # D1 主存儲資料層 (user_id 隔離、自動建表、SRS、舊資料遷移)
│   ├── login.js                  # POST /api/login
│   ├── me.js                     # GET /api/me (驗證 JWT 並回傳帳號與存儲模式)
│   ├── sync.js                   # POST /api/sync (D1 同步 / backup_sheets 備份 / 本機預覽相容)
│   ├── extract-vocab.js          # POST /api/extract-vocab (Gemini 單字萃取/補全 + Key 輪替)
│   └── change-password.js        # POST /api/change-password
├── schema.sql                    # Cloudflare D1 5 表結構 (users / learning_logs / vocab_items / checkpoints / login_logs)
└── wrangler.toml.example         # Cloudflare Pages / D1 本機開發設定範本
```

## 英文學習紀錄器核心特色

- **Cloudflare D1 多帳號主架構**：所有 `learning_logs`、`vocab_items`、`checkpoints` 嚴格以 `user_id` 隔離；前端 `localStorage` 以 `el_u_<username>_*` 命名空間隔離，並支援一鍵登出與舊版單帳資料一次性遷移。
- **選用 Google Sheets 備份與無痛遷移**：帳號若綁定 `google_script_url`，且 D1 為空時會自動從舊 Google Sheets 匯入一次；介面亦提供「備份試算表」按鈕（`action: "backup_sheets"`）。
- **學習閉環強化**：
  - **一鍵口說對練 Prompt**：自動串聯最新輸入主題與今日／待複習／弱點單字，支援友善聊天夥伴／結構化面試官角色。
  - **美式 / 英式發音 (Web Speech API)**：可切換 US / UK 口音，於單字卡、完整單字庫、AI 審查視窗、測驗題目與錯題區即時朗讀。
  - **SRS 間隔重複測驗**：優先抽考到期與曾答錯的單字（最少 4 個單字即可開始），自動記錄 `mastery`（0–3）、`correct_count`、`wrong_count`、`next_review_date` 並提供錯題複習與單字庫篩選。

## Cloudflare Pages 環境變數設定

| 變數名稱 | 必要性 | 說明 |
| :--- | :---: | :--- |
| `DB` (D1 Binding) | **建議** | 綁定 Cloudflare D1 資料庫（對應 `schema.sql`，API 亦會在首次存取時冪等自動建表） |
| `JWT_SECRET` | **強烈建議** | 簽發 HMAC-SHA256 JWT 用的高強度隨機密鑰（建議 32+ 字元） |
| `AUTO_UPGRADE_PASSWORD_HASH` | 選填 | 設為 `"true"` 才會在登入時自動將舊版無鹽 SHA-256 升級為 PBKDF2-SHA256（預設關閉，避免 PR 預覽站共用正式 D1 時讓舊版 `main` 正式站暫時無法登入） |
| `GEMINI_API_KEY` | 必要 (AI) | Google Gemini API Key（支援逗號分隔多組，或另設 `GEMINI_API_KEY_1`..`N` 輪替） |
| `GEMINI_MODEL` | 選填 | 覆寫預設 Gemini 模型名稱（預設 `gemini-3.5-flash`） |
| `GAS_SECRET` | 選填 | 若有啟用 Google Sheets 備份/遷移，與 GAS 指令碼屬性 `GAS_SECRET` 配對的共用密鑰 |
| `GOOGLE_SCRIPT_URL` | 選填 | 當 D1 使用者未單獨設定 URL 時的預設 Google Apps Script Web App URL |
| `APP_USERNAME` / `APP_PASSWORD` | 選填 | 未綁定 D1 時的向下相容單人帳密（若同時未設 `GOOGLE_SCRIPT_URL`，自動進入友善的本機預覽模式 `storage: "local"`） |

## 多帳號建立範例 (D1)

在 Cloudflare D1 Console 或使用 `wrangler d1 execute` 新增多組帳號（每個帳號的學習紀錄、單字與 SRS 進度彼此完全隔離）：

```sql
-- 先執行 schema.sql 建立 5 張資料表與索引，再新增使用者：
-- 建議使用 Web Crypto PBKDF2-SHA256 (100000 次迭代) 產生 password_hash：
-- 格式：pbkdf2$100000$<16-byte-salt-hex>$<32-byte-derived-key-hex>
INSERT INTO users (username, password_hash, display_name, google_script_url, role)
VALUES ('brian', '<pbkdf2_hash>', 'Brian', '', 'admin');

INSERT INTO users (username, password_hash, display_name, google_script_url, role)
VALUES ('alice', '<pbkdf2_hash>', 'Alice', '', 'user');
```

## 本機開發與預覽

1. **僅預覽靜態頁面**（首頁、履歷、學習紀錄器介面）：
   ```bash
   python3 -m http.server 8000
   ```
2. **完整本機預覽（含 Cloudflare Pages Functions `/api/*` 與本機 D1）**：
   ```bash
   cp wrangler.toml.example wrangler.toml
   npx wrangler d1 execute english-tracker-db --local --file=./schema.sql
   npx wrangler pages dev .
   ```

