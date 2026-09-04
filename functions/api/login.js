/**
 * Cloudflare Pages Function - 英文沉浸式學習紀錄器 登入驗證 API
 * Endpoint: /api/login
 * 支援：Cloudflare D1 資料庫查表 (多帳號) + 環境變數向下相容
 */

async function hashPassword(password) {
  const msgUint8 = new TextEncoder().encode(password);
  const hashBuffer = await crypto.subtle.digest("SHA-256", msgUint8);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
}

export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    const body = await request.json();
    const { username, password } = body;

    if (!username || !password) {
      return new Response(JSON.stringify({ 
        status: "error", 
        message: "請輸入帳號與密碼" 
      }), { 
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    const ip = request.headers.get("cf-connecting-ip") || "Unknown IP";
    const userAgent = request.headers.get("user-agent") || "Unknown Device";
    const googleScriptUrl = env.GOOGLE_SCRIPT_URL;

    // 輔助函式：發送登入日誌
    const sendLoginLog = async (statusMsg, targetUrl) => {
      // 1. 若有 D1 綁定，寫入 D1 login_logs 表
      if (env.DB) {
        try {
          await env.DB.prepare(
            "INSERT INTO login_logs (username, ip_address, user_agent, status) VALUES (?, ?, ?, ?)"
          ).bind(username, ip, userAgent, statusMsg).run();
        } catch (e) {
          console.error("D1 login log error:", e);
        }
      }
      // 2. 若有 Google Apps Script URL，發送至 Google 試算表
      const scriptUrl = targetUrl || googleScriptUrl;
      if (scriptUrl) {
        try {
          await fetch(scriptUrl, {
            method: "POST",
            headers: { "Content-Type": "text/plain" },
            body: JSON.stringify({
              action: "login_log",
              timestamp: new Date().toISOString(),
              ip: ip,
              userAgent: userAgent,
              status: statusMsg
            })
          });
        } catch (e) {
          // 忽略寫入失敗
        }
      }
    };

    let authenticatedUser = null;
    const pwdHash = await hashPassword(password);

    // 優先使用 Cloudflare D1 資料庫查表
    if (env.DB) {
      try {
        const query = await env.DB.prepare(
          "SELECT id, username, password_hash, display_name, google_script_url, role FROM users WHERE username = ?"
        ).bind(username).first();

        if (query) {
          // 支援 SHA-256 雜湊比對或純文字比對 (方便初期直接設定)
          if (query.password_hash === pwdHash || query.password_hash === password) {
            authenticatedUser = {
              id: query.id,
              username: query.username,
              displayName: query.display_name || query.username,
              googleScriptUrl: query.google_script_url || null,
              role: query.role || "user"
            };
          }
        }
      } catch (dbErr) {
        console.error("D1 Database Query Error:", dbErr);
      }
    }

    // 若 D1 未綁定或查無結果，回退至環境變數 (向下相容既有單帳號)
    if (!authenticatedUser && env.APP_USERNAME && env.APP_PASSWORD) {
      if (username === env.APP_USERNAME && password === env.APP_PASSWORD) {
        authenticatedUser = {
          id: 1,
          username: env.APP_USERNAME,
          displayName: env.APP_USERNAME,
          googleScriptUrl: env.GOOGLE_SCRIPT_URL || null,
          role: "admin"
        };
      }
    }

    if (authenticatedUser) {
      // 登入成功
      context.waitUntil(sendLoginLog("登入成功 (Success)", authenticatedUser.googleScriptUrl));
      
      // 產生包含使用者身分與時戳的 Token
      const tokenPayload = {
        userId: authenticatedUser.id,
        username: authenticatedUser.username,
        displayName: authenticatedUser.displayName,
        time: Date.now()
      };
      const token = btoa(encodeURIComponent(JSON.stringify(tokenPayload)));

      return new Response(JSON.stringify({ 
        status: "success", 
        token: token,
        user: {
          id: authenticatedUser.id,
          username: authenticatedUser.username,
          displayName: authenticatedUser.displayName,
          role: authenticatedUser.role
        }
      }), { 
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    } else {
      // 驗證失敗
      context.waitUntil(sendLoginLog("登入失敗 (Failed) - " + username, null));
      return new Response(JSON.stringify({ 
        status: "error", 
        message: "帳號或密碼錯誤" 
      }), { 
        status: 401,
        headers: { "Content-Type": "application/json" }
      });
    }

  } catch (error) {
    return new Response(JSON.stringify({ 
      status: "error", 
      message: "登入處理發生錯誤: " + error.message 
    }), { 
      status: 400,
      headers: { "Content-Type": "application/json" }
    });
  }
}
