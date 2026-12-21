/**
 * Cloudflare Pages Function - 英文沉浸式學習紀錄器 同步 API (D1 主存儲 + 選用 Google Sheets 備份)
 * Endpoint: POST /api/sync
 */

import { authenticateRequest, jsonResponse } from "./_auth.js";
import { syncUserDataInD1, backupUserDataToSheets } from "./_d1.js";

export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    // 1. 驗證 JWT 並解析使用者身分
    const authUser = await authenticateRequest(request, env);
    if (!authUser) {
      return jsonResponse(
        {
          status: "error",
          message: "未授權的存取或 Token 已失效，請重新登入 (Unauthorized)"
        },
        401
      );
    }

    // 2. 讀取前端請求內容
    const payload = await request.json();

    // 3. 選用動作：一鍵備份 D1 資料至 Google 試算表
    if (payload.action === "backup_sheets") {
      if (!authUser.googleScriptUrl) {
        return jsonResponse(
          {
            status: "error",
            message: "此帳號尚未設定 Google Apps Script 網址，無法備份至試算表"
          },
          400
        );
      }

      if (env.DB && authUser.id) {
        await backupUserDataToSheets(env.DB, authUser, env);
        return jsonResponse(
          {
            status: "success",
            message: "已成功將 D1 資料備份至 Google 試算表"
          },
          200
        );
      }

      return jsonResponse(
        {
          status: "error",
          message: "尚未綁定 D1 資料庫，無法執行 D1 備份"
        },
        400
      );
    }

    // 4. 主要路徑：Cloudflare D1 多帳戶同步
    if (env.DB && authUser.id) {
      const result = await syncUserDataInD1(env.DB, authUser, payload, env);
      return jsonResponse(result, 200);
    }

    // 5. 向下相容：未綁定 D1 但有設定 Google Apps Script URL 時，代理至 GAS
    if (authUser.googleScriptUrl) {
      const gasPayload = { ...payload };
      if (env.GAS_SECRET) {
        gasPayload.secret = env.GAS_SECRET;
      }

      const response = await fetch(authUser.googleScriptUrl, {
        method: "POST",
        headers: {
          "Content-Type": "text/plain"
        },
        body: JSON.stringify(gasPayload)
      });

      const responseText = await response.text();
      try {
        const parsed = JSON.parse(responseText);
        if (parsed && typeof parsed === "object" && !parsed.storage) {
          parsed.storage = "sheets";
        }
        return jsonResponse(parsed, response.status);
      } catch (e) {
        return new Response(responseText, {
          status: response.status,
          headers: { "Content-Type": "application/json" }
        });
      }
    }

    // 6. 預覽環境友善模式：僅使用 APP_USERNAME/APP_PASSWORD（無 D1 也無 GAS）時維持本機模式
    return jsonResponse(
      {
        status: "success",
        storage: "local",
        logs: Array.isArray(payload.logs) ? payload.logs : [],
        vocab: Array.isArray(payload.vocab) ? payload.vocab : [],
        checkpoints: Array.isArray(payload.checkpoints) ? payload.checkpoints : []
      },
      200
    );
  } catch (error) {
    return jsonResponse(
      {
        status: "error",
        message: "後端同步發生錯誤: " + error.message
      },
      500
    );
  }
}
