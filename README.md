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
├── english-learning/             # 英文沉浸式學習紀錄器前端與 GAS 腳本
│   ├── index.html
│   ├── app.js
│   ├── styles.css
│   └── GoogleAppsScript.js       # Google Sheets 雙向同步後端 (含 LockService 與軟刪除)
├── functions/api/                # Cloudflare Pages Functions Serverless API
│   ├── _auth.js                  # 共用認證模組 (PBKDF2-SHA256 + HMAC-SHA256 JWT)
│   ├── login.js                  # POST /api/login
│   ├── sync.js                   # POST /api/sync
│   ├── extract-vocab.js          # POST /api/extract-vocab (Gemini 單字萃取/補全 + Key 輪替)
│   └── change-password.js        # POST /api/change-password
├── schema.sql                    # Cloudflare D1 users 資料表結構
└── wrangler.toml.example         # Cloudflare Pages / D1 本機開發設定範本
```

## Cloudflare Pages 環境變數設定

| 變數名稱 | 必要性 | 說明 |
| :--- | :---: | :--- |
| `DB` (D1 Binding) | 建議 | 綁定 Cloudflare D1 資料庫（對應 `schema.sql`） |
| `JWT_SECRET` | **強烈建議** | 簽發 HMAC-SHA256 JWT 用的高強度隨機密鑰（建議 32+ 字元） |
| `GEMINI_API_KEY` | 必要 (AI) | Google Gemini API Key（支援逗號分隔多組，或另設 `GEMINI_API_KEY_1`..`N` 輪替） |
| `GEMINI_MODEL` | 選填 | 覆寫預設 Gemini 模型名稱（預設 `gemini-3.5-flash`） |
| `GAS_SECRET` | 建議 | 與 Google Apps Script 指令碼屬性 `GAS_SECRET` 配對的共用密鑰，防止未授權寫入試算表 |
| `GOOGLE_SCRIPT_URL` | 選填 | 當 D1 使用者未單獨設定 URL 時的預設 Google Apps Script Web App URL |
| `APP_USERNAME` / `APP_PASSWORD` | 選填 | 未綁定 D1 時的向下相容單人帳密 |

> **密碼安全自動升級**：舊有 D1 帳號若仍為無鹽 SHA-256 雜湊，使用者下次成功登入時系統會自動透明升級為加鹽 **PBKDF2-SHA256（100,000 次迭代）**，無需手動重設密碼。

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
