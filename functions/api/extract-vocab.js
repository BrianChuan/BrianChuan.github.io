/**
 * Cloudflare Pages Function - 英文沉浸式學習紀錄器
 * AI 單字自動萃取 & 定向補全 API
 * Endpoint: /api/extract-vocab
 * 支援：多組 GEMINI_API_KEY 自動輪詢容錯 (Failover) + mode: 'auto' | 'enrich'
 */

function decodeToken(clientToken) {
  try {
    const jsonStr = decodeURIComponent(atob(clientToken));
    return JSON.parse(jsonStr);
  } catch (e) {
    try {
      const raw = atob(clientToken);
      if (raw.includes(":")) return { username: raw.split(":")[0], legacy: true };
    } catch (e2) {}
    return null;
  }
}

export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    // 1. 驗證登入授權 Token
    const clientToken = request.headers.get("X-Sync-Token");
    if (!clientToken) {
      return new Response(JSON.stringify({ error: "Unauthorized (Missing Token)" }), {
        status: 401,
        headers: { "Content-Type": "application/json" }
      });
    }

    const tokenData = decodeToken(clientToken);
    if (!tokenData || !tokenData.username) {
      return new Response(JSON.stringify({ error: "Unauthorized (Invalid Token)" }), {
        status: 401,
        headers: { "Content-Type": "application/json" }
      });
    }

    // 2. 取得前端傳送的 payload
    const body = await request.json();
    const mode = body.mode || "auto"; // 'auto' (自動萃取) 或 'enrich' (針對指定單字定向補全)
    const textToExtract = body.text || "";
    const targetWords = body.words || []; // 當 mode === 'enrich' 時指定之單字清單

    if (mode === "auto" && !textToExtract) {
      return new Response(JSON.stringify({ error: "請提供要萃取單字的文本內容" }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    if (mode === "enrich" && (!targetWords || targetWords.length === 0)) {
      return new Response(JSON.stringify({ error: "請提供需要補全釋義的單字清單" }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    // 3. 解析環境變數中的多組 Gemini API Key (支援逗號分隔)
    const rawKeys = env.GEMINI_API_KEY || "";
    const apiKeys = rawKeys.split(",").map(k => k.trim()).filter(Boolean);

    if (apiKeys.length === 0) {
      return new Response(JSON.stringify({
        error: "Cloudflare 後台尚未設定 GEMINI_API_KEY 環境變數"
      }), {
        status: 500,
        headers: { "Content-Type": "application/json" }
      });
    }

    // 4. 構建 Prompt
    let prompt = "";
    if (mode === "enrich") {
      prompt = `你是一個專業的英文學習助手。使用者指定了以下英文單字或片語清單：
${JSON.stringify(targetWords)}

${textToExtract ? `請結合以下提供的文章上下文：\n"""\n${textToExtract}\n"""\n` : ''}
請為清單中的「每一個單字或片語」，分析其在上下文中的詞性 (pos)、精準繁體中文釋義 (chinese)，以及上下文中的原句或高水準例句 (sentence)。
請以嚴格的 JSON 陣列格式回傳，不要包含任何 Markdown 標記，直接回傳乾淨的 JSON 陣列。
範例格式：
[
  {"word": "bottleneck", "pos": "n.", "chinese": "瓶頸", "sentence": "This module is the bottleneck of the entire system."},
  {"word": "down the road", "pos": "idiom", "chinese": "在未來；日後", "sentence": "We might encounter issues down the road."}
]`;
    } else {
      prompt = `你是一個專業的英文學習助手。使用者會貼上一段包含多個句子的英文學習筆記。
請為筆記當中的「每一句完整句子」，挑選出 1 到 2 個最值得學習的高頻單字或實用片語。
請務必將該單字所屬的「完整原句」保留在 sentence 欄位中，以利後續情境回憶。
請以嚴格的 JSON 陣列格式回傳，請不要包含任何 Markdown 標記，直接回傳乾淨的 JSON 陣列。
範例格式：
[
  {"word": "persistent", "pos": "adj.", "chinese": "堅持不懈的", "sentence": "He has been persistent in his studies despite the difficulties."},
  {"word": "bottleneck", "pos": "n.", "chinese": "瓶頸", "sentence": "This module is the bottleneck of the entire system."}
]

以下是要分析的內容：
${textToExtract}`;
    }

    const geminiPayload = {
      contents: [{
        parts: [{ text: prompt }]
      }],
      generationConfig: {
        temperature: 0.2
      }
    };

    // 5. 輪詢呼叫 Gemini API (容錯輪替 Failover)
    let lastError = null;
    let successfulData = null;

    for (let i = 0; i < apiKeys.length; i++) {
      const currentKey = apiKeys[i];
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${currentKey}`;

      try {
        const response = await fetch(geminiUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(geminiPayload)
        });

        if (response.status === 429 || response.status === 403 || response.status === 503) {
          // 當前 Key 配額超限或受限，嘗試下一組 Key
          const errBody = await response.text();
          console.warn(`Gemini API Key index ${i} failed with status ${response.status}: ${errBody}`);
          lastError = `Key #${i + 1} 配額不足或被拒 (${response.status})`;
          continue;
        }

        if (!response.ok) {
          const errText = await response.text();
          lastError = `Gemini API 呼叫失敗 (${response.status}): ${errText}`;
          continue;
        }

        const data = await response.json();
        if (data.candidates && data.candidates[0]?.content?.parts?.[0]?.text) {
          successfulData = data.candidates[0].content.parts[0].text;
          break; // 呼叫成功，結束輪詢
        } else {
          lastError = "Gemini 未回傳有效文字內容";
        }
      } catch (reqErr) {
        lastError = `連線異常: ${reqErr.message}`;
      }
    }

    if (!successfulData) {
      return new Response(JSON.stringify({
        error: `所有 Gemini API Key 均無法使用或配額已滿。最後錯誤: ${lastError}`
      }), {
        status: 502,
        headers: { "Content-Type": "application/json" }
      });
    }

    // 6. 解析並清理 JSON 結果
    let resultText = successfulData.replace(/```json/g, "").replace(/```/g, "").trim();
    let vocabList = [];
    try {
      vocabList = JSON.parse(resultText);
    } catch (parseErr) {
      // 容錯擷取 JSON 陣列
      const startIdx = resultText.indexOf("[");
      const endIdx = resultText.lastIndexOf("]");
      if (startIdx !== -1 && endIdx !== -1) {
        vocabList = JSON.parse(resultText.substring(startIdx, endIdx + 1));
      } else {
        throw new Error("無法解析 AI 回傳之 JSON 格式");
      }
    }

    return new Response(JSON.stringify({
      status: "success",
      mode: mode,
      vocab: vocabList
    }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });

  } catch (error) {
    return new Response(JSON.stringify({ error: "系統錯誤: " + error.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}
