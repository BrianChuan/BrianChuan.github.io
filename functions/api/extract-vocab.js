/**
 * Cloudflare Pages Function - 英文沉浸式學習紀錄器
 * AI 單字自動萃取與補全 API
 * Endpoint: /api/extract-vocab
 */

export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    // 1. 驗證登入授權
    const clientToken = request.headers.get("X-Sync-Token");
    if (!clientToken) {
       return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { "Content-Type": "application/json" } });
    }

    let decodedUser, decodedPass;
    try {
      const decoded = atob(clientToken);
      [decodedUser, decodedPass] = decoded.split(":");
    } catch (e) {
      return new Response(JSON.stringify({ error: "Invalid Token format" }), { status: 401, headers: { "Content-Type": "application/json" } });
    }

    let validUser = false;
    if (env.DB) {
      const { results } = await env.DB.prepare(
        "SELECT password_hash, password_plain FROM users WHERE username = ?"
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
      }
    }

    if (!validUser && env.APP_USERNAME && env.APP_PASSWORD) {
      if (decodedUser === env.APP_USERNAME && decodedPass === env.APP_PASSWORD) {
        validUser = true;
      }
    }

    if (!validUser) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { "Content-Type": "application/json" } });
    }

    // 2. 取得前端傳送的 payload
    const body = await request.json();
    const mode = body.mode || "extract"; // "extract" or "enrich"

    // 3. 收集 Gemini API Keys (Rotation 機制)
    const apiKeys = [];
    if (env.GEMINI_API_KEY) apiKeys.push(env.GEMINI_API_KEY.trim());
    let i = 1;
    while (env[`GEMINI_API_KEY_${i}`]) {
      apiKeys.push(env[`GEMINI_API_KEY_${i}`].trim());
      i++;
    }

    if (apiKeys.length === 0) {
      return new Response(JSON.stringify({ error: "Cloudflare 後台尚未設定 GEMINI_API_KEY 環境變數" }), { status: 500, headers: { "Content-Type": "application/json" } });
    }

    // 4. 準備 Prompt
    let prompt = "";
    if (mode === "enrich") {
      const word = body.word || "";
      const contextText = body.context || "";
      if (!word) {
        return new Response(JSON.stringify({ error: "No word provided for enrichment" }), { status: 400, headers: { "Content-Type": "application/json" } });
      }
      prompt = `你是一個專業的英文學習助手。請為以下單字/片語提供完整的釋義與例句。
請以嚴格的 JSON 陣列格式回傳（即使只有一個單字也要用陣列包裝），不要包含任何 Markdown 標記，直接回傳乾淨的 JSON。
範例格式：
[
  {"word": "persistent", "pos": "adj.", "chinese": "堅持不懈的", "sentence": "He has been persistent in his studies despite the difficulties."}
]

單字/片語：${word}
上下文參考：${contextText}`;
    } else {
      const textToExtract = body.text;
      if (!textToExtract) {
        return new Response(JSON.stringify({ error: "No text provided" }), { status: 400, headers: { "Content-Type": "application/json" } });
      }
      prompt = `你是一個專業的英文學習助手。使用者會貼上一段包含多個句子的英文學習筆記。
請為筆記當中的「每一句完整句子」，挑選出至少 1 個（也可多個）最值得學習的高頻單字或片語。
請務必將該單字所屬的「完整原句」保留在 sentence 欄位中，以利後續情境回憶。
請以嚴格的 JSON 陣列格式回傳，請不要包含任何 Markdown 標記，直接回傳乾淨的 JSON。
範例格式：
[
  {"word": "persistent", "pos": "adj.", "chinese": "堅持不懈的", "sentence": "He has been persistent in his studies despite the difficulties."},
  {"word": "bottleneck", "pos": "n.", "chinese": "瓶頸", "sentence": "This module is the bottleneck of the entire system."}
]

以下是要分析的內容：
${textToExtract}`;
    }

    const geminiPayload = {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.2 }
    };

    // 5. 執行 Rotation 呼叫
    let response;
    let lastError = "";
    let data;
    
    for (const key of apiKeys) {
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent?key=${key}`;
      try {
        response = await fetch(geminiUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(geminiPayload)
        });

        if (response.ok) {
          data = await response.json();
          break; // 成功則跳出迴圈
        } else {
          // 如果是 429 或 403 就記錄並嘗試下一把 Key
          lastError = await response.text();
          if (response.status !== 429 && response.status !== 403) {
            // 其他錯誤不輪替，直接報錯
            break; 
          }
        }
      } catch (err) {
        lastError = err.message;
      }
    }

    if (!data) {
      return new Response(JSON.stringify({ error: "Gemini API 呼叫失敗: " + lastError }), { status: 502, headers: { "Content-Type": "application/json" } });
    }

    let resultText = data.candidates[0].content.parts[0].text;
    resultText = resultText.replace(/```json/g, "").replace(/```/g, "").trim();
    const vocabList = JSON.parse(resultText);

    // 6. 將結果回傳給前端
    return new Response(JSON.stringify({ status: "success", vocab: vocabList }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });

  } catch (error) {
    return new Response(JSON.stringify({ error: "系統錯誤: " + error.message }), { status: 500, headers: { "Content-Type": "application/json" } });
  }
}
