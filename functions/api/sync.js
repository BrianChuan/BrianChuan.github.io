/**
 * Cloudflare Pages Function - 英文沉浸式學習紀錄器 同步中繼 API
 * Endpoint: /api/sync
 * 支援：多帳號獨立 Google 試算表路由 (D1 Database Routing) + 授權驗證
 */

function decodeToken(clientToken) {
  try {
    const jsonStr = decodeURIComponent(atob(clientToken));
    return JSON.parse(jsonStr);
  } catch (e) {
    // 嘗試舊版 basic auth token (username:password)
    try {
      const raw = atob(clientToken);
      if (raw.includes(":")) {
        const parts = raw.split(":");
        return { username: parts[0], legacy: true };
      }
    } catch (e2) {}
    return null;
  }
}

export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    // 1. 讀取與驗證前端傳送的授權 Token
    const clientToken = request.headers.get("X-Sync-Token");
    if (!clientToken) {
      return new Response(JSON.stringify({
        status: "error",
        message: "未授權的存取，請先登入 (Missing Token)"
      }), {
        status: 401,
        headers: { "Content-Type": "application/json" }
      });
    }

    const tokenData = decodeToken(clientToken);
    if (!tokenData || !tokenData.username) {
      return new Response(JSON.stringify({
        status: "error",
        message: "無效的授權 Token，請重新登入"
      }), {
        status: 401,
        headers: { "Content-Type": "application/json" }
      });
    }

    // 2. 確定目標 Google Apps Script URL (依使用者路由)
    let targetGoogleScriptUrl = null;

    if (env.DB && tokenData.userId) {
      try {
        const userRow = await env.DB.prepare(
          "SELECT google_script_url FROM users WHERE id = ? OR username = ?"
        ).bind(tokenData.userId, tokenData.username).first();

        if (userRow && userRow.google_script_url) {
          targetGoogleScriptUrl = userRow.google_script_url;
        }
      } catch (dbErr) {
        console.error("Failed to query user script url from D1:", dbErr);
      }
    }

    // 若未在 D1 找到專屬網址，使用全域環境變數
    if (!targetGoogleScriptUrl) {
      targetGoogleScriptUrl = env.GOOGLE_SCRIPT_URL;
    }

    if (!targetGoogleScriptUrl) {
      return new Response(JSON.stringify({
        status: "error",
        message: "尚未為此帳號設定專屬的 Google Apps Script 同步網址。"
      }), {
        status: 500,
        headers: { "Content-Type": "application/json" }
      });
    }

    // 3. 讀取前端傳送的 payload
    const bodyText = await request.text();

    // 4. 以伺服器身分向該使用者專屬的 Google Apps Script 發送請求
    const response = await fetch(targetGoogleScriptUrl, {
      method: "POST",
      headers: {
        "Content-Type": "text/plain"
      },
      body: bodyText
    });

    const responseText = await response.text();

    // 5. 將 Google Sheets 回傳的結果傳回前端
    return new Response(responseText, {
      status: response.status,
      headers: {
        "Content-Type": "application/json"
      }
    });

  } catch (error) {
    return new Response(JSON.stringify({
      status: "error",
      message: "後端代理同步發生錯誤: " + error.message
    }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}
