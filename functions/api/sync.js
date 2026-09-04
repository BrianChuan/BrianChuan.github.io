/**
 * Cloudflare Pages Function - 英文沉浸式學習紀錄器 同步中繼 API
 * Endpoint: /api/sync
 */

export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    // 1. 讀取與驗證前端傳送的授權 Token
    const clientToken = request.headers.get("X-Sync-Token");
    if (!clientToken) {
       return new Response(JSON.stringify({
         status: "error",
         message: "未授權的存取，請先登入 (Unauthorized)"
       }), {
         status: 401,
         headers: { "Content-Type": "application/json" },
       });
    }

    let decodedUser, decodedPass;
    try {
      const decoded = atob(clientToken);
      [decodedUser, decodedPass] = decoded.split(":");
    } catch (e) {
      return new Response(JSON.stringify({
        status: "error",
        message: "無效的 Token 格式"
      }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    let validUser = false;
    let googleScriptUrl = env.GOOGLE_SCRIPT_URL; // Fallback

    // 優先使用 D1 進行驗證並取得個人專屬 google_script_url
    if (env.DB) {
      const { results } = await env.DB.prepare(
        "SELECT password_hash, password_plain, google_script_url FROM users WHERE username = ?"
      ).bind(decodedUser).all();

      if (results.length > 0) {
        const user = results[0];
        
        if (user.password_hash) {
          const hashBuffer = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(decodedPass));
          const hashHex = Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, "0")).join("");
          if (hashHex === user.password_hash) validUser = true;
        } else if (user.password_plain) {
          if (decodedPass === user.password_plain) validUser = true;
        }

        if (validUser && user.google_script_url) {
          googleScriptUrl = user.google_script_url;
        }
      }
    }

    // 向下相容環境變數驗證
    if (!validUser && env.APP_USERNAME && env.APP_PASSWORD) {
      if (decodedUser === env.APP_USERNAME && decodedPass === env.APP_PASSWORD) {
        validUser = true;
      }
    }

    if (!validUser) {
      return new Response(JSON.stringify({
        status: "error",
        message: "未授權的存取或 Token 已失效 (Unauthorized)"
      }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (!googleScriptUrl) {
      return new Response(JSON.stringify({
        status: "error",
        message: "無法取得使用者的 Google Apps Script 網址設定"
      }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    // 2. 讀取前端傳送的 payload
    const bodyText = await request.text();

    // 3. 以後端伺服器身份向 Google Apps Script 發送請求 (避開瀏覽器 CORS 阻擋)
    const response = await fetch(googleScriptUrl, {
      method: "POST",
      headers: {
        "Content-Type": "text/plain", 
      },
      body: bodyText,
    });

    const responseText = await response.text();

    // 4. 將 Google Sheets 回傳的結果傳回前端瀏覽器
    return new Response(responseText, {
      status: response.status,
      headers: {
        "Content-Type": "application/json",
      },
    });

  } catch (error) {
    return new Response(JSON.stringify({
      status: "error",
      message: "後端代理發生錯誤: " + error.message,
    }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}
