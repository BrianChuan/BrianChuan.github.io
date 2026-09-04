/**
 * Cloudflare Pages Function - 英文沉浸式學習紀錄器 修改密碼 API
 * Endpoint: /api/change-password
 */

export async function onRequestPost(context) {
  const { request, env } = context;

  // 確認是否有 D1 資料庫綁定
  if (!env.DB) {
    return new Response(JSON.stringify({ 
      status: "error", 
      message: "系統尚未綁定 D1 資料庫 (DB)" 
    }), { status: 500, headers: { "Content-Type": "application/json" } });
  }

  try {
    const authHeader = request.headers.get("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ status: "error", message: "未提供有效的授權 Token" }), { 
        status: 401, headers: { "Content-Type": "application/json" } 
      });
    }

    const token = authHeader.split(" ")[1];
    let decodedUser, decodedPass;
    try {
      const decoded = atob(token);
      [decodedUser, decodedPass] = decoded.split(":");
    } catch(e) {
      return new Response(JSON.stringify({ status: "error", message: "無效的 Token 格式" }), { 
        status: 401, headers: { "Content-Type": "application/json" } 
      });
    }

    const body = await request.json();
    const { oldPassword, newPassword } = body;

    if (!oldPassword || !newPassword) {
      return new Response(JSON.stringify({ status: "error", message: "請提供舊密碼與新密碼" }), { 
        status: 400, headers: { "Content-Type": "application/json" } 
      });
    }

    // 1. 驗證使用者與舊密碼
    const { results } = await env.DB.prepare(
      "SELECT id, password_hash, password_plain FROM users WHERE username = ?"
    ).bind(decodedUser).all();

    if (results.length === 0) {
      return new Response(JSON.stringify({ status: "error", message: "找不到該使用者" }), { 
        status: 404, headers: { "Content-Type": "application/json" } 
      });
    }

    const user = results[0];
    let isOldPasswordValid = false;

    if (user.password_hash) {
      // 驗證 SHA-256 hash
      const oldHashBuffer = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(oldPassword));
      const oldHashHex = Array.from(new Uint8Array(oldHashBuffer)).map(b => b.toString(16).padStart(2, "0")).join("");
      if (oldHashHex === user.password_hash) {
        isOldPasswordValid = true;
      }
    } else if (user.password_plain) {
      if (oldPassword === user.password_plain) {
        isOldPasswordValid = true;
      }
    }

    // 檢查舊密碼是否也等於原本 token 裡的 decodedPass，確保授權一致性
    if (!isOldPasswordValid || oldPassword !== decodedPass) {
      return new Response(JSON.stringify({ status: "error", message: "舊密碼不正確" }), { 
        status: 401, headers: { "Content-Type": "application/json" } 
      });
    }

    // 2. 產生新密碼的 SHA-256 Hash
    const newHashBuffer = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(newPassword));
    const newHashHex = Array.from(new Uint8Array(newHashBuffer)).map(b => b.toString(16).padStart(2, "0")).join("");

    // 3. 更新資料庫
    await env.DB.prepare(
      "UPDATE users SET password_hash = ?, password_plain = NULL WHERE id = ?"
    ).bind(newHashHex, user.id).run();

    // 簽發新 Token
    const newToken = btoa(`${decodedUser}:${newPassword}`);

    return new Response(JSON.stringify({ 
      status: "success", 
      message: "密碼修改成功",
      token: newToken
    }), { 
      status: 200, headers: { "Content-Type": "application/json" } 
    });

  } catch (error) {
    return new Response(JSON.stringify({ status: "error", message: "處理請求時發生錯誤: " + error.message }), { 
      status: 500, headers: { "Content-Type": "application/json" } 
    });
  }
}
