/**
 * Cloudflare Pages Function - 英文沉浸式學習紀錄器 取得目前登入者資訊 API
 * Endpoint: GET /api/me
 */

import { authenticateRequest, jsonResponse } from "./_auth.js";

export async function onRequestGet(context) {
  const { request, env } = context;

  try {
    const authUser = await authenticateRequest(request, env);
    if (!authUser) {
      return jsonResponse({ status: "error", message: "Unauthorized" }, 401);
    }

    return jsonResponse(
      {
        status: "success",
        user: {
          username: authUser.username,
          displayName: authUser.displayName,
          role: authUser.role,
          hasGoogleSheets: authUser.hasGoogleSheets,
          storage: authUser.storage
        }
      },
      200
    );
  } catch (error) {
    return jsonResponse({ status: "error", message: "伺服器錯誤: " + error.message }, 500);
  }
}
