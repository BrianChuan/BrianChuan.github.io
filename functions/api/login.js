/**
 * Cloudflare Pages Function - 英文沉浸式學習紀錄器 登入驗證 API
 * Endpoint: /api/login
 */

export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    const body = await request.json();
    const { username, password } = body;

    let validUser = false;
    let googleScriptUrl = env.GOOGLE_SCRIPT_URL; // Fallback to env

    // 優先使用 D1 資料庫進行驗證
    if (env.DB) {
      const { results } = await env.DB.prepare(
        "SELECT id, password_hash, password_plain, google_script_url FROM users WHERE username = ?"
      ).bind(username).all();

      if (results.length > 0) {
        const user = results[0];
        
        if (user.password_hash) {
          // 驗證 SHA-256 hash
          const hashBuffer = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(password));
          const hashHex = Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, "0")).join("");
          if (hashHex === user.password_hash) {
            validUser = true;
          }
        } else if (user.password_plain) {
          if (password === user.password_plain) {
            validUser = true;
          }
        }

        if (validUser && user.google_script_url) {
          googleScriptUrl = user.google_script_url;
        }
      }
    }

    // 若 D1 找不到或未綁定，且提供了環境變數，向下相容使用環境變數
    if (!validUser && env.APP_USERNAME && env.APP_PASSWORD) {
      if (username === env.APP_USERNAME && password === env.APP_PASSWORD) {
        validUser = true;
      }
    }

    if (!validUser) {
      // 找不到或未設定任何有效登入方式
      if (!env.DB && (!env.APP_USERNAME || !env.APP_PASSWORD)) {
        return new Response(JSON.stringify({ 
          status: "error", 
          message: "系統尚未綁定 D1 資料庫，或未設定 APP_USERNAME / APP_PASSWORD 環境變數" 
        }), { 
          status: 500,
          headers: { "Content-Type": "application/json" }
        });
      }
    }

    // 抓取資安資訊
    const ip = request.headers.get("cf-connecting-ip") || "Unknown IP";
    const userAgent = request.headers.get("user-agent") || "Unknown Device";

    // 非同步發送登入紀錄的輔助函式
    const sendLoginLog = async (statusMsg) => {
      if (!googleScriptUrl) return;
      try {
        await fetch(googleScriptUrl, {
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
      } catch(e) {
        // 忽略寫入失敗，不影響登入主流程
      }
    };

    if (validUser) {
      // 驗證成功
      context.waitUntil(sendLoginLog("登入成功 (Success)"));
      const token = btoa(`${username}:${password}`);
      return new Response(JSON.stringify({ 
        status: "success", 
        token: token 
      }), { 
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    } else {
      // 驗證失敗
      context.waitUntil(sendLoginLog("登入失敗 (Failed) - " + username));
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
      message: "無效的請求格式" 
    }), { 
      status: 400,
      headers: { "Content-Type": "application/json" }
    });
  }
}
