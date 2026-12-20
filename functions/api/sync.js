/**
 * Cloudflare Pages Function - 英文沉浸式學習紀錄器 同步中繼 API
 * Endpoint: /api/sync
 */

import { authenticateRequest, jsonResponse } from "./_auth.js";

export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    // 1. 驗證 JWT 並解析使用者專屬 Google Apps Script URL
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

    if (!authUser.googleScriptUrl) {
      return jsonResponse(
        {
          status: "error",
          message: "無法取得使用者的 Google Apps Script 網址設定"
        },
        500
      );
    }

    // 2. 讀取並附加可選的 GAS_SECRET 保護
    const payload = await request.json();
    if (env.GAS_SECRET) {
      payload.secret = env.GAS_SECRET;
    }

    // 3. 以後端伺服器身份向 Google Apps Script 發送請求
    const response = await fetch(authUser.googleScriptUrl, {
      method: "POST",
      headers: {
        "Content-Type": "text/plain"
      },
      body: JSON.stringify(payload)
    });

    const responseText = await response.text();

    // 4. 將 Google Sheets 回傳的結果傳回前端瀏覽器
    return new Response(responseText, {
      status: response.status,
      headers: {
        "Content-Type": "application/json"
      }
    });
  } catch (error) {
    return jsonResponse(
      {
        status: "error",
        message: "後端代理發生錯誤: " + error.message
      },
      500
    );
  }
}
