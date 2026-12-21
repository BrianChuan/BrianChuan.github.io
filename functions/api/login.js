/**
 * Cloudflare Pages Function - 英文沉浸式學習紀錄器 登入驗證 API
 * Endpoint: /api/login
 */

import {
  hashPassword,
  verifyPassword,
  timingSafeEqual,
  signToken,
  jsonResponse
} from "./_auth.js";
import { recordLoginLogInD1 } from "./_d1.js";

export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    const body = await request.json();
    const username = typeof body.username === "string" ? body.username.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!username || !password) {
      return jsonResponse({ status: "error", message: "請輸入帳號與密碼" }, 400);
    }

    let validUser = false;
    let userRole = "user";
    let displayName = username;
    let googleScriptUrl = env.GOOGLE_SCRIPT_URL || "";
    let storage = "local";

    // 優先使用 D1 資料庫進行驗證
    if (env.DB) {
      const { results } = await env.DB.prepare(
        "SELECT id, username, display_name, password_hash, google_script_url, role FROM users WHERE username = ?"
      ).bind(username).all();

      if (results.length > 0) {
        const user = results[0];
        const check = await verifyPassword(password, user.password_hash);
        if (check.valid) {
          validUser = true;
          userRole = user.role || "user";
          displayName = user.display_name || user.username || username;
          storage = "d1";
          if (user.google_script_url) {
            googleScriptUrl = user.google_script_url;
          }

          // 僅在明確設定 AUTO_UPGRADE_PASSWORD_HASH=true 時才自動升級舊版 SHA-256 雜湊，
          // 避免 PR 預覽站共用正式 D1 時意外讓舊版 main 正式站無法登入。
          const shouldAutoUpgrade =
            check.needsUpgrade &&
            String(env.AUTO_UPGRADE_PASSWORD_HASH || "").toLowerCase() === "true";

          if (shouldAutoUpgrade) {
            context.waitUntil(
              (async () => {
                try {
                  const upgradedHash = await hashPassword(password);
                  await env.DB.prepare(
                    "UPDATE users SET password_hash = ? WHERE id = ?"
                  ).bind(upgradedHash, user.id).run();
                } catch (err) {
                  console.error("[Login] Failed to upgrade password hash:", err);
                }
              })()
            );
          }
        }
      }
    }

    // 若 D1 找不到或未綁定，向下相容環境變數驗證
    if (!validUser && env.APP_USERNAME && env.APP_PASSWORD) {
      if (timingSafeEqual(username, env.APP_USERNAME) && timingSafeEqual(password, env.APP_PASSWORD)) {
        validUser = true;
        userRole = "admin";
        displayName = env.APP_DISPLAY_NAME || username;
        storage = googleScriptUrl ? "sheets" : "local";
      }
    }

    if (!validUser && !env.DB && (!env.APP_USERNAME || !env.APP_PASSWORD)) {
      return jsonResponse(
        {
          status: "error",
          message: "系統尚未綁定 D1 資料庫，或未設定 APP_USERNAME / APP_PASSWORD 環境變數"
        },
        500
      );
    }

    const ip = request.headers.get("cf-connecting-ip") || "Unknown IP";
    const userAgent = request.headers.get("user-agent") || "Unknown Device";

    const sendLoginLog = async (statusMsg) => {
      if (env.DB) {
        await recordLoginLogInD1(env.DB, {
          username,
          ip,
          userAgent,
          status: statusMsg
        });
      }
      if (!googleScriptUrl) return;
      try {
        const logPayload = {
          action: "login_log",
          timestamp: new Date().toISOString(),
          ip,
          userAgent,
          status: statusMsg
        };
        if (env.GAS_SECRET) {
          logPayload.secret = env.GAS_SECRET;
        }
        await fetch(googleScriptUrl, {
          method: "POST",
          headers: { "Content-Type": "text/plain" },
          body: JSON.stringify(logPayload)
        });
      } catch (e) {
        // 忽略 Google Sheets 登入紀錄寫入失敗，不影響登入主流程
      }
    };

    if (validUser) {
      context.waitUntil(sendLoginLog("登入成功 (Success)"));
      const token = await signToken(username, env, { role: userRole });
      return jsonResponse(
        {
          status: "success",
          token,
          user: {
            username,
            displayName,
            role: userRole,
            hasGoogleSheets: Boolean(googleScriptUrl),
            storage
          }
        },
        200
      );
    }

    context.waitUntil(sendLoginLog("登入失敗 (Failed) - " + username));
    return jsonResponse({ status: "error", message: "帳號或密碼錯誤" }, 401);
  } catch (error) {
    return jsonResponse({ status: "error", message: "無效的請求格式" }, 400);
  }
}
