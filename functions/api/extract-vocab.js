/**
 * Cloudflare Pages Function - 英文沉浸式學習紀錄器
 * AI 單字自動萃取與補全 API
 * Endpoint: /api/extract-vocab
 */

import { authenticateRequest, jsonResponse } from "./_auth.js";

function collectGeminiKeys(env) {
  const keys = [];
  if (env.GEMINI_API_KEY) {
    env.GEMINI_API_KEY.split(",")
      .map(k => k.trim())
      .filter(Boolean)
      .forEach(k => keys.push(k));
  }
  let i = 1;
  while (env[`GEMINI_API_KEY_${i}`]) {
    const k = env[`GEMINI_API_KEY_${i}`].trim();
    if (k && !keys.includes(k)) keys.push(k);
    i++;
  }
  return keys;
}

function parseJsonArraySafely(rawText) {
  const cleaned = rawText.replace(/```json/gi, "").replace(/```/g, "").trim();
  try {
    const parsed = JSON.parse(cleaned);
    if (Array.isArray(parsed)) return parsed;
  } catch (e) {
    const startIdx = cleaned.indexOf("[");
    const endIdx = cleaned.lastIndexOf("]");
    if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
      const sliced = JSON.parse(cleaned.substring(startIdx, endIdx + 1));
      if (Array.isArray(sliced)) return sliced;
    }
  }
  throw new Error("無法解析 AI 回傳之 JSON 陣列格式");
}

export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    // 1. 驗證登入授權
    const authUser = await authenticateRequest(request, env);
    if (!authUser) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    // 2. 取得前端傳送的 payload
    const body = await request.json();
    const mode = body.mode || "extract"; // "extract" or "enrich"

    // 3. 收集 Gemini API Keys (同時支援逗號分隔與 GEMINI_API_KEY_1..N 輪替)
    const apiKeys = collectGeminiKeys(env);
    if (apiKeys.length === 0) {
      return jsonResponse({ error: "Cloudflare 後台尚未設定 GEMINI_API_KEY 環境變數" }, 500);
    }

    // 4. 準備 Prompt
    let prompt = "";
    if (mode === "enrich") {
      const word = (body.word || "").trim();
      const contextText = (body.context || "").trim();
      if (!word) {
        return jsonResponse({ error: "No word provided for enrichment" }, 400);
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
      const textToExtract = (body.text || "").trim();
      if (!textToExtract) {
        return jsonResponse({ error: "No text provided" }, 400);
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

    const geminiModel = (env.GEMINI_MODEL || "gemini-3.5-flash").trim();
    const geminiPayload = {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: "application/json"
      }
    };

    // 5. 執行 Rotation 呼叫
    let lastError = "";
    let data = null;

    for (const key of apiKeys) {
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel)}:generateContent?key=${encodeURIComponent(key)}`;
      try {
        const response = await fetch(geminiUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(geminiPayload)
        });

        if (response.ok) {
          data = await response.json();
          break;
        }

        lastError = await response.text();
        if (response.status !== 429 && response.status !== 403 && response.status !== 503) {
          break;
        }
      } catch (err) {
        lastError = err.message;
      }
    }

    if (!data) {
      return jsonResponse({ error: "Gemini API 呼叫失敗: " + lastError }, 502);
    }

    const resultText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!resultText) {
      return jsonResponse({ error: "Gemini 未回傳有效內容" }, 502);
    }

    const vocabList = parseJsonArraySafely(resultText);

    // 6. 將結果回傳給前端
    return jsonResponse({ status: "success", vocab: vocabList }, 200);
  } catch (error) {
    return jsonResponse({ error: "系統錯誤: " + error.message }, 500);
  }
}
