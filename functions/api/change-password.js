/**
 * Cloudflare Pages Function - 英文沉浸式學習紀錄器 修改密碼 API
 * Endpoint: /api/change-password
 */

import {
  authenticateRequest,
  verifyPassword,
  hashPassword,
  signToken,
  jsonResponse
} from "./_auth.js";

export async function onRequestPost(context) {
  const { request, env } = context;

  // 確認是否有 D1 資料庫綁定
  if (!env.DB) {
    return jsonResponse({ status: "error", message: "系統尚未綁定 D1 資料庫 (DB)" }, 500);
  }

  try {
    // 1. 驗證 JWT 授權
    const authUser = await authenticateRequest(request, env);
    if (!authUser) {
      return jsonResponse({ status: "error", message: "未提供有效的授權 Token 或登入已過期" }, 401);
    }

    const body = await request.json();
    const oldPassword = typeof body.oldPassword === "string" ? body.oldPassword : "";
    const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";

    if (!oldPassword || !newPassword) {
      return jsonResponse({ status: "error", message: "請提供舊密碼與新密碼" }, 400);
    }

    if (newPassword.length < 6) {
      return jsonResponse({ status: "error", message: "新密碼長度至少需 6 個字元" }, 400);
    }

    // 2. 查詢並驗證舊密碼 (支援 PBKDF2 與舊版 SHA-256)
    const { results } = await env.DB.prepare(
      "SELECT id, password_hash, role FROM users WHERE username = ?"
    ).bind(authUser.username).all();

    if (results.length === 0) {
      return jsonResponse({ status: "error", message: "找不到該使用者" }, 404);
    }

    const user = results[0];
    const check = await verifyPassword(oldPassword, user.password_hash);
    if (!check.valid) {
      return jsonResponse({ status: "error", message: "舊密碼不正確" }, 401);
    }

    // 3. 產生新密碼的 PBKDF2-SHA256 加鹽雜湊並更新 D1
    const newHash = await hashPassword(newPassword);
    await env.DB.prepare(
      "UPDATE users SET password_hash = ? WHERE id = ?"
    ).bind(newHash, user.id).run();

    // 4. 簽發新 JWT
    const newToken = await signToken(authUser.username, env, { role: user.role || "user" });

    return jsonResponse(
      {
        status: "success",
        message: "密碼修改成功",
        token: newToken
      },
      200
    );
  } catch (error) {
    return jsonResponse({ status: "error", message: "處理請求時發生錯誤: " + error.message }, 500);
  }
}
