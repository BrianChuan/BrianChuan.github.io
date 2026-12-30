/**
 * Custom JS for Brian's Developer Portfolio
 * Handles:
 * - Dynamic project loading (fetch from JSON / local fallback)
 * - Portfolio category filtering
 * - Interactive Terminal CLI
 * - Blog-style Project Details Panel (Slide-over presentation with video embeds)
 * - Lightweight custom ScrollSpy for Sidebar Active State highlighting
 */

// Global Variables
let projects = [];
const JSON_PATH = "js/projects.json";

// Default fallback projects in case browser blocks local JSON fetch (e.g. file:/// protocol security)
const DEFAULT_PROJECTS = [
  {
    "id": "triz-motorcycle-safety",
    "title": "TRIZ機車安全研究：機車主動式輔助駕駛與守衛防盜系統 (樹莓派5與ESP32)",
    "semester": "113學年度實務專題",
    "category": "contest",
    "description": "榮獲台北科技大學學生實務專題競賽【第二名】。個人負責程式實作，於樹莓派 5 佈署輕量化 MobileNet-SSD 進行影像辨識，並整合 ESP32 與 MPU6050 陀螺儀打造防盜警備系統。",
    "details": "<h3>專案起源與系統痛點</h3><p>本專題針對機車行車與防盜安全需求，設計一套輔助駕駛與防盜系統。傳統機車後照鏡存在視覺盲區，且停放時易遭竊或傾倒。我們採用樹莓派 5（Raspberry Pi 5）與 ESP32 進行分工協作，個人於專題中負責程式實作。</p><h3>核心技術與架構</h3><ul><li><strong>邊緣運算與感測器整合</strong>：於樹莓派 5 載入輕量化 <strong>MobileNet-SSD</strong> 進行即時目標辨識（偵測車輛、行人），並透過 I2C 傳訊至 ESP32，由 ESP32 控制 <strong>HC-SR04 超音波模組</strong> 進行測距與距離警示。</li><li><strong>藍牙自動個人化對鏡</strong>：利用 ESP32 掃描車主手機藍牙 MAC，自動驅動伺服馬達調整後照鏡角度。</li><li><strong>守衛防盜模式</strong>：利用 <strong>MPU6050</strong> 偵測車體異常傾斜或位移，觸發樹莓派 5 錄影並透過 <strong>LINE Messaging API</strong> 非同步發送警報至車主手機。</li></ul><h3>技術挑戰與排除</h3><p>開發中遭遇多工資源競爭與 PWM 訊號干擾，透過 Python <code>threading</code>（multi-threading）進行多執行緒處理，並調整 ESP32 GPIO 狀態降低訊號干擾。</p>",
    "githubUrl": "https://github.com/BrianChuan",
    "videoUrl": "",
    "reportUrl": "",
    "tags": ["Raspberry Pi 5", "ESP32", "MobileNet-SSD", "LINE Messaging API", "MPU6050"]
  },
  {
    "id": "wro-soccer-robot",
    "title": "WRO 自主足球機器人 - 決策與控制系統開發",
    "semester": "WRO 競賽專案",
    "category": "contest",
    "description": "榮獲多項國際與全國機器人足球競賽獎項。負責核心軟體架構，基於 LEGO Mindstorms EV3 實作多感測器資料整合與 PID 移動修正控制。",
    "details": "<h3>專案起源與競賽挑戰</h3><p>自主足球機器人競賽要求兩台機器人在全自主（無人干涉）的情況下，於球場中尋找球、進行防守、進攻射門並避開對手。</p><h3>控制系統開發與演算法</h3><ul><li><strong>多感測器資料整合</strong>：基於 <strong>LEGO Mindstorms EV3</strong> 平台，即時讀取紅外線尋球、超音波邊界判斷與電子羅盤方向校正等感測器資訊，並統籌核心軟體架構與場上行動決策（尋球、防守、射門）。</li><li><strong>PID 移動控制修正</strong>：透過 <strong>PID 控制</strong> 修正機器人移動與轉向時的軌跡偏移，提升行進與控球穩定度。</li></ul><h3>國際與全國競賽佳績</h3><ul><li><strong>2019 WRO Macau International Meeting</strong> - 足球組 Football Merit Prize</li><li><strong>2019 WRO 奧林匹亞智能機器人聯盟賽-足球組</strong> - 全國第三名</li><li><strong>2018 WRO 奧林匹亞機器人全國總決賽-足球組</strong> - 佳作</li><li><strong>2018 全能機器人國際邀請賽-自主足球</strong> - 第二名</li></ul>",
    "githubUrl": "https://github.com/BrianChuan",
    "videoUrl": "",
    "reportUrl": "",
    "tags": ["Lego Mindstorms EV3", "Robotics", "PID Control", "Sensor Fusion"]
  },
  {
    "id": "ai-mood-diner",
    "title": "AI心情食堂「呷飽沒!!!?」- 智慧人機對話與美食推薦系統",
    "semester": "114-1 智慧人機互動",
    "category": "course",
    "description": "為解決現代人決策疲勞痛點所開發之 RAG 對話推薦系統，整合類 RPG 情境對話、本地知識庫檢索與多模態 LLM 推薦流程。",
    "details": "<h3>解決青年族群「選擇困難症」</h3><p>本系統旨在解決日常決定「吃什麼」的選擇困難。透過對話式介面引導，以情境化、遊戲化的方式，根據使用者當前的心情與喜好，推薦周邊美食餐廳並提供導航連結。</p><h3>關鍵技術架構</h3><ul><li><strong>類 RPG 互動測試與自評</strong>：設計心理情境問題，由使用者決定故事走向，從中評估當下的情緒狀態與飲食偏好。</li><li><strong>RAG 本地美食知識庫</strong>：建置餐廳與情緒特徵對應的本地知識庫，結合檢索增強生成（RAG）技術，配對出符合使用者當下需求的特色餐廳。</li><li><strong>多模態 AI 整合</strong>：使用 <strong>FastAPI</strong> 串接 <strong>Hugging Face API (Diffusion Model)</strong> 生成美食示意圖，並透過 <strong>Groq API</strong> 呼叫 LLM 生成有趣的餐廳介紹與推薦理由。</li><li><strong>導航整合</strong>：提供一鍵導向 Google Maps 路線規劃，串接「心情評測 → AI 推薦 → 地圖導航」的使用流程。</li></ul>",
    "githubUrl": "https://github.com/BrianChuan",
    "videoUrl": "https://youtu.be/pCONBIM6OEc",
    "reportUrl": "",
    "tags": ["RAG", "Groq API", "FastAPI", "Stable Diffusion", "HCI"]
  },
  {
    "id": "common-enemy-bot",
    "title": "使用 LLM 促進融洽關係 - Common Enemy Effect Line Bot",
    "semester": "114-2 AI進階課程",
    "category": "course",
    "description": "基於社會心理學「共同敵人效應」設計的社群互動機器人。導入 FastAPI 背景任務、Gemini 雙金鑰備援與語料降級機制，協助活絡群組氣氛。",
    "details": "<h3>社群群組冷場的破冰嘗試</h3><p>根據 Jakob Nielsen (2006) 提出的「90-9-1 參與不均法則（Participation Inequality）」，線上社群中約有 90% 的成員傾向潛水觀察、較少主動發言。本專案以「共同對立面（無害敵人）」為設計理念，開發一個自戀風格的 Line 機器人，引導群組成員一起吐槽互動、活絡氣氛。</p><h3>核心技術實作與決策</h3><ul><li><strong>FastAPI BackgroundTasks 逾時防禦</strong>：因應 Line Webhook 需快速回應的限制，本系統在簽章驗證後立即回傳 HTTP 200，將 LLM 推理與圖像生成移至<strong>背景執行（Background Tasks）</strong>，避免 Webhook 逾時。</li><li><strong>Gemini 2.5 Flash 雙金鑰備援與降級機制</strong>：在 API 呼叫失敗時自動切換至第二組備用金鑰；若仍無法取得回應，則降級改用本地靜態語料庫，降低單一金鑰失效導致服務中斷的風險。</li><li><strong>三大觸發模式</strong>：支援「指令觸發（呼叫 Diffusion 生成早安圖）」、「主動觸發（排程隨機推播）」與「被動觸發（即時 Gemini 搞笑回應）」。</li></ul>",
    "githubUrl": "https://github.com/BrianChuan",
    "videoUrl": "https://youtu.be/7k81M81tYGI",
    "reportUrl": "",
    "tags": ["FastAPI", "Line Bot SDK", "Gemini 2.5 Flash", "Threading", "SD"]
  },
  {
    "id": "adapt-gear",
    "title": "Adapt Gear 運動裝備顧問系統",
    "semester": "114-1 核心專案",
    "category": "course",
    "description": "運動與戶外行程裝備建議系統，根據不同的行程類型與地點條件，提供對應的攜帶裝備建議清單。",
    "details": "<h3>依據行程與地點提供裝備建議</h3><p>本專案針對不同運動與戶外活動的準備需求，設計一套裝備顧問系統，協助使用者依實際情境快速整理應攜帶的裝備。</p><h3>核心功能</h3><ul><li><strong>行程類型與地點判斷</strong>：根據使用者選擇的行程類型與目的地條件，整理對應的裝備需求。</li><li><strong>客製化攜帶建議</strong>：輸出相應的攜帶裝備建議清單，減少行前遺漏或裝備準備不足的情況。</li></ul>",
    "githubUrl": "https://github.com/BrianChuan",
    "videoUrl": "https://youtu.be/ruAyYM8yXS8",
    "reportUrl": "",
    "tags": ["Python", "Equipment Advisor", "Course Project"]
  },
  {
    "id": "digital-system-design",
    "title": "數位系統設計：Verilog 模組化電路設計與 FPGA 實作",
    "semester": "113-2 專業課程",
    "category": "course",
    "description": "硬體描述語言與數位邏輯電路設計。實作模組化乘法器、有限狀態機（FSM）時脈控制電路，並於 FPGA 開發板上完成硬體測試與佈署。",
    "details": "<h3>Verilog 電路描述與邏輯優化</h3><p>深入數位系統設計之實務。包含設計可參數化配置的管線化（Pipelined）乘法器，並透過 ModelSim 進行時脈波形模擬。</p>",
    "githubUrl": "https://github.com/BrianChuan",
    "videoUrl": "",
    "reportUrl": "",
    "tags": ["Verilog", "FPGA", "ModelSim", "Logic Optimization"]
  },
  {
    "id": "smart-factory-warehouse",
    "title": "智慧工廠：AGV 自動導引車與智能倉儲管理系統",
    "semester": "113學年度",
    "category": "course",
    "description": "整合 AGV 小車自動尋跡、RFID 棧板標籤識別與物聯網 MQTT 通訊，打造低延遲的自動化工業倉儲調度模擬系統。",
    "details": "<h3>智慧倉儲工業 4.0 模擬</h3><p>本專案旨在實現工廠自動化貨物搬運。整合嵌入式硬體小車與物聯網雲端控制台，完成自動搬運與智能庫存盤點。</p><h3>技術點與系統實作</h3><ul><li><strong>AGV 小車自動循跡與避障</strong>：小車底層搭載感測器，透過紅外線循跡電路實作 PID 糾偏軌跡行駛，並以紅外線/超音波避障模組避免碰撞。</li><li><strong>RFID 物料標記與物聯網通訊</strong>：車體搭載 RFID 讀卡模組，搬運時自動刷讀棧板標籤確認品項；透過 <strong>Wi-Fi (MQTT 通訊協定)</strong> 將倉儲位置與物料狀態即時上傳至中央控制台。</li></ul>",
    "githubUrl": "https://github.com/BrianChuan",
    "videoUrl": "https://youtu.be/l9m94xXhNb4",
    "reportUrl": "",
    "tags": ["AGV", "MQTT", "RFID", "Embedded C", "IoT"]
  },
  {
    "id": "wuling-kom",
    "title": "武嶺 KOM 證書製作工具 (WuLing KOM Certificate)",
    "semester": "113-2 個人專案",
    "category": "side-project",
    "description": "專為自行車愛好者設計的個人 Side Project。使用者輸入騎乘完成時間與上傳登頂照片，即可在網頁端利用 Canvas 技術一鍵渲染生成客製化的精美「武嶺登頂紀念證書」，支持下載保存。",
    "details": "<h3>開發動機 (Side Project for Hobby)</h3><p>作為一名熱愛公路車運動的騎士，爬上台灣公路最高點「武嶺」是所有車友的夢想。為了記錄與紀念這一刻，我開發了這款網頁證書產生器，提供騎乘時間輸入、姓名填寫、登頂照自由縮放剪裁，並一鍵渲染 Canvas 下載功能，供車友們在社群分享。</p><h3>前端 Canvas 技術實作</h3><p>使用純 HTML5 Canvas 搭配 JavaScript，動態處理照片的載入、旋轉、縮放，並將特定字體與背景模版合成，最終產出超高解析度的 PNG 證書檔案。</p>",
    "githubUrl": "https://brianchuan.github.io/WuLing-KOM-certificate/",
    "videoUrl": "",
    "reportUrl": "",
    "tags": ["HTML5 Canvas", "Web App", "Side Project", "Cycling"]
  },
  {
    "id": "english-learning-tracker",
    "title": "英文沉浸式學習紀錄器 (Side Project)",
    "semester": "個人 Side Project",
    "category": "side-project",
    "description": "自用英文聽讀與口說練習紀錄工具，採用 Cloudflare D1 多帳號架構，整合 AI 單字萃取、SRS 間隔重複測驗、美式／英式發音與手機版 4 分頁介面。",
    "details": "<h3>開發動機</h3><p>為了追蹤每日英文聽讀與口說練習進度並管理學習過程中累積的單字與例句，自行開發這套網頁學習紀錄工具。基於隱私考量，此專案採帳號登入隔離，作品集頁面僅介紹功能架構。</p><h3>核心功能與技術架構</h3><ul><li><strong>Cloudflare D1 儲存與多帳號隔離登入</strong>：使用 Cloudflare Pages Functions 搭配 D1 資料庫儲存學習紀錄、單字庫與檢核點，並以帳號命名空間隔離不同使用者的資料與本機快取。</li><li><strong>AI 單字萃取與語音輔助</strong>：支援透過 AI 輔助萃取單字與例句，並結合瀏覽器 Web Speech API 提供美式（US）／英式（UK）發音切換。</li><li><strong>SRS 間隔重複測驗</strong>：依據複習狀態與答題紀錄安排測驗順序與熟練度標記，並支援單字篩選複習。</li><li><strong>Google Sheets 選用備份</strong>：保留與 Google Apps Script 串接之選用備份功能，降低單一儲存來源的資料遺失風險。</li><li><strong>行動端使用體驗</strong>：手機版採底部 4 分頁切換（總覽／紀錄／單字／測驗），方便單手紀錄與複習。</li></ul>",
    "githubUrl": "",
    "videoUrl": "",
    "reportUrl": "",
    "tags": ["Cloudflare D1", "SRS Quiz", "AI Vocab", "Web Speech API", "Side Project"]
  },
  {
    "id": "stm32-rps-game",
    "title": "微算機原理與應用：STM32 猜拳機「拳利遊戲」",
    "semester": "112-1 微算機課程",
    "category": "course",
    "description": "應用 STMicroelectronics STM32 微控制器進行義法半導體 Lab 實作，期末專案結合硬體電路、紅外線/按鍵感測與核心控制邏輯，完成實體猜拳互動遊戲機開發。",
    "details": "<h3>實體微算機專案</h3><p>本專案名為「拳利遊戲」，利用 STM32 微控制器，結合硬體七段顯示器、多個物理按鍵、紅外線偵測器，實作出一個具備計分、玩家對戰與 AI 對戰模式的實體猜拳互動遊戲機。</p><h3>硬體與嵌入式 C 整合</h3><p>使用 Keil C 進行暫存器級及 HAL 庫的程式撰寫，透過 NVIC 中斷管理按鍵輸入，並控制 GPIO 以驅動顯示器及音效輸出裝置。</p>",
    "githubUrl": "https://github.com/BrianChuan",
    "videoUrl": "",
    "reportUrl": "",
    "tags": ["STM32", "C/C++", "Embedded", "MCU"]
  },
  {
    "id": "java-oop-tetris",
    "title": "物件導向程式設計：AI 俄羅斯方塊競賽",
    "semester": "111-2 物件導向",
    "category": "course",
    "description": "主要使用 Java 進行實作，運用物件導向三大特性封裝與多型，並自主研發啟發式評估函數 AI，實現自動玩俄羅斯方塊，於期末課程競賽獲 Kaggle 前列排名。",
    "details": "<h3>Java 物件導向與 AI 自動控制</h3><p>設計具備優良軟體工程架構的俄羅斯方塊程式。為了參加課程的 AI 自動玩方塊競賽，自主實作了以 Pierre Dellacherie 演算法為基礎的啟發式評估函數，對每一落下方塊的可能擺放位置進行即時評分，達到極高消除數。</p>",
    "githubUrl": "https://github.com/BrianChuan",
    "videoUrl": "",
    "reportUrl": "",
    "tags": ["Java", "OOP", "AI Heuristics", "Kaggle"]
  },
  {
    "id": "boolean-simplifier",
    "title": "高階語言程式實習：布林代數化簡器",
    "semester": "111-1 語言程式",
    "category": "course",
    "description": "C 語言程式開發與演算法實踐。期末專題自主開發「布林代數化簡器」終端軟體，可依據卡諾圖與布林定理將輸入之布林運算式化簡至最簡項，並進行步驟解析。",
    "details": "<h3>布林代數化簡演算法</h3><p>使用 C 語言實現 Quine-McCluskey 演算法與 Petrick 法，對輸入之 minterms 進行化簡，產出最簡布林積之和（SOP）結果，並提供詳細的計算合併步驟圖解。</p>",
    "githubUrl": "https://github.com/BrianChuan",
    "videoUrl": "",
    "reportUrl": "",
    "tags": ["C", "Discrete Math", "CLI Tool"]
  }
];

document.addEventListener("DOMContentLoaded", () => {
  initThemeToggle();
  initQuickActions();
  initProjects();
  initTerminal();
  initFilters();
  initViewModeAndExpand();
  initFocusToggle();
  initBlogPanelNavAndSwipe();
  initCustomScrollSpy();
});

/* ==========================================================================
   0. Toast, Copy, Share & Dark/Light Theme Helpers
   ========================================================================== */
let uxToastTimer = null;
function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function showUxToast(message) {
  const toast = document.getElementById("uxToast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(uxToastTimer);
  uxToastTimer = setTimeout(() => {
    toast.classList.remove("show");
  }, 2300);
}

function copyToClipboard(text, successMessage) {
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(() => {
      showUxToast(successMessage);
    }).catch(() => {
      fallbackCopyText(text, successMessage);
    });
  } else {
    fallbackCopyText(text, successMessage);
  }
}

function fallbackCopyText(text, successMessage) {
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand("copy");
    showUxToast(successMessage);
  } catch (e) {}
  document.body.removeChild(ta);
}

function initThemeToggle() {
  function syncThemeControls() {
    const current = document.documentElement.getAttribute("data-theme") || "light";
    const isDark = current === "dark";
    const mobileBtn = document.getElementById("mobileThemeToggle");
    if (mobileBtn) {
      mobileBtn.innerHTML = isDark ? '<i class="fas fa-sun"></i>' : '<i class="fas fa-moon"></i>';
      mobileBtn.setAttribute("aria-label", isDark ? "切換為淺色主題" : "切換為深色主題");
    }
    const desktopBtn = document.getElementById("desktopThemeToggle");
    if (desktopBtn) {
      desktopBtn.innerHTML = isDark
        ? '<i class="fas fa-sun me-1"></i> <span id="desktopThemeLabel">淺色模式</span>'
        : '<i class="fas fa-moon me-1"></i> <span id="desktopThemeLabel">深色模式</span>';
    }
    const meta = document.getElementById("metaThemeColor");
    if (meta) {
      meta.setAttribute("content", isDark ? "#0b1220" : "#2c3e50");
    }
  }

  function toggleTheme() {
    const current = document.documentElement.getAttribute("data-theme") || "light";
    const next = current === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem("brian_portfolio_theme", next);
    } catch (e) {}
    syncThemeControls();
    showUxToast(next === "dark" ? "已切換為深色模式" : "已切換為淺色模式");
  }

  syncThemeControls();
  const mobileBtn = document.getElementById("mobileThemeToggle");
  const desktopBtn = document.getElementById("desktopThemeToggle");
  if (mobileBtn) mobileBtn.addEventListener("click", toggleTheme);
  if (desktopBtn) desktopBtn.addEventListener("click", toggleTheme);
}

function initQuickActions() {
  const copyEmailBtn = document.getElementById("copyEmailBtn");
  if (copyEmailBtn) {
    copyEmailBtn.addEventListener("click", () => {
      copyToClipboard("0103.brian@gmail.com", "已複製 Email：0103.brian@gmail.com");
    });
  }

  function triggerShare() {
    const shareData = {
      title: document.title,
      text: "謝進權 Brian — 個人簡歷與專案作品集",
      url: window.location.href.split("#")[0]
    };
    if (navigator.share) {
      navigator.share(shareData).catch(() => {});
    } else {
      copyToClipboard(shareData.url, "已複製個人簡歷連結");
    }
  }

  const shareResumeBtn = document.getElementById("shareResumeBtn");
  const mobileShareBtn = document.getElementById("mobileShareBtn");
  if (shareResumeBtn) shareResumeBtn.addEventListener("click", triggerShare);
  if (mobileShareBtn) mobileShareBtn.addEventListener("click", triggerShare);

  document.querySelectorAll(".cred-copy-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const cred = btn.getAttribute("data-cred");
      if (cred) {
        copyToClipboard(cred, `已複製 Credential ID：${cred}`);
      }
    });
  });
}

/* ==========================================================================
   1. Projects Loading & Rendering
   ========================================================================== */
async function initProjects() {
  try {
    const response = await fetch(JSON_PATH);
    if (!response.ok) throw new Error("Failed to fetch projects.json");
    projects = await response.json();
    localStorage.setItem("brian_portfolio_projects", JSON.stringify(projects));
  } catch (error) {
    console.warn("Could not load projects.json, using local/cache fallback.", error);
    const cached = localStorage.getItem("brian_portfolio_projects");
    if (cached) {
      try {
        projects = JSON.parse(cached);
      } catch (e) {
        projects = DEFAULT_PROJECTS;
      }
    } else {
      projects = DEFAULT_PROJECTS;
    }
  }
  updateFilterCounts();
  renderProjects();
}

let currentFilter = "all";
let currentFocus = "all";
let viewMode = "cards"; // "cards" | "compact"
let mobileProjectsExpanded = false;
const MOBILE_INITIAL_PROJECT_COUNT = 4;

function getFilteredProjects() {
  const softwareTags = ['FastAPI', 'PHP', 'RAG', 'Line Bot', 'Python', 'Web App', 'HTML5 Canvas', 'Java', 'Groq'];
  const hardwareTags = ['STM32', 'Raspberry Pi', 'Verilog', 'FPGA', 'AGV', 'Embedded', 'MCU', 'PID Control', 'IoT'];

  let list = projects.filter(p => {
    if (currentFilter === "all") return true;
    return p.category === currentFilter;
  });

  if (currentFocus !== "all") {
    const targetTags = currentFocus === "software" ? softwareTags : hardwareTags;
    list.sort((a, b) => {
      const aMatch = (a.tags || []).some(t => targetTags.some(target => t.includes(target))) ? 1 : 0;
      const bMatch = (b.tags || []).some(t => targetTags.some(target => t.includes(target))) ? 1 : 0;
      return bMatch - aMatch;
    });
  }
  return list;
}

function updateFilterCounts() {
  document.querySelectorAll(".filter-btn").forEach((btn) => {
    const filter = btn.getAttribute("data-filter");
    const baseLabel = btn.getAttribute("data-label") || btn.textContent.trim();
    const count = filter === "all"
      ? projects.length
      : projects.filter(p => p.category === filter).length;
    btn.innerHTML = `<span>${baseLabel}</span><span class="filter-count-badge">${count}</span>`;
  });
}

function renderProjects() {
  const grid = document.getElementById("projectsGrid");
  if (!grid) return;
  grid.innerHTML = "";
  grid.classList.toggle("compact-view", viewMode === "compact");

  const filteredProjects = getFilteredProjects();
  const isMobileViewport = window.innerWidth < 768;
  const shouldLimitMobile =
    isMobileViewport &&
    currentFilter === "all" &&
    viewMode === "cards" &&
    filteredProjects.length > MOBILE_INITIAL_PROJECT_COUNT;

  const visibleProjects = (shouldLimitMobile && !mobileProjectsExpanded)
    ? filteredProjects.slice(0, MOBILE_INITIAL_PROJECT_COUNT)
    : filteredProjects;

  const softwareTags = ['FastAPI', 'PHP', 'RAG', 'Line Bot', 'Python', 'Web App', 'HTML5 Canvas', 'Java', 'Groq'];
  const hardwareTags = ['STM32', 'Raspberry Pi', 'Verilog', 'FPGA', 'AGV', 'Embedded', 'MCU', 'PID Control', 'IoT'];

  visibleProjects.forEach(project => {
    const card = document.createElement("div");
    card.className = "project-card";
    card.setAttribute("data-id", project.id);
    card.setAttribute("tabindex", "0");
    card.setAttribute("role", "button");
    card.setAttribute("aria-label", `開啟專案詳情：${project.title}`);
    
    // Opacity based on focus
    if (currentFocus !== "all") {
      const isSoftware = (project.tags || []).some(t => softwareTags.some(target => t.includes(target)));
      const isHardware = (project.tags || []).some(t => hardwareTags.some(target => t.includes(target)));
      if (currentFocus === "software" && !isSoftware) card.style.opacity = "0.35";
      if (currentFocus === "hardware" && !isHardware) card.style.opacity = "0.35";
    }
    
    let categoryClass = "course";
    let categoryText = "課程專案";
    if (project.category === "side-project") {
      categoryClass = "side-project";
      categoryText = "Side Project";
    } else if (project.category === "contest") {
      categoryClass = "contest";
      categoryText = "競賽專案";
    }
    const tagsHtml = (project.tags || []).map(t => `<span class="project-tag">${escapeHtml(t)}</span>`).join("");

    // Links HTML
    let linksHtml = "";
    if (project.githubUrl) {
      linksHtml += `<a href="${escapeHtml(project.githubUrl)}" target="_blank" rel="noopener noreferrer" class="project-link-btn" title="GitHub"><i class="fab fa-github"></i></a>`;
    }
    if (project.videoUrl) {
      linksHtml += `<a href="${escapeHtml(project.videoUrl)}" target="_blank" rel="noopener noreferrer" class="project-link-btn" title="影片展示"><i class="fas fa-play"></i></a>`;
    }
    if (project.reportUrl) {
      linksHtml += `<a href="${escapeHtml(project.reportUrl)}" target="_blank" rel="noopener noreferrer" class="project-link-btn" title="專案報告"><i class="fas fa-file-pdf"></i></a>`;
    }

    // Extract YouTube ID for Cover Image
    const youtubeId = getYoutubeId(project.videoUrl);
    let coverHtml = "";
    if (youtubeId) {
      coverHtml = `
        <div class="project-card-cover">
          <img src="https://img.youtube.com/vi/${escapeHtml(youtubeId)}/mqdefault.jpg" alt="${escapeHtml(project.title)}" loading="lazy">
          <div class="video-play-indicator"><i class="fas fa-play-circle"></i> 影音介紹</div>
        </div>
      `;
    } else {
      const isHardware = (project.tags || []).some(t => ['STM32', 'Raspberry Pi', 'Robotics', 'AGV', 'Verilog', 'FPGA'].includes(t) || t.includes('Pi'));
      const demoImgUrl = isHardware ? 'assets/img/demo-robotics.webp' : 'assets/img/demo-coding.webp';
      const bannerIcon = isHardware ? 'fa-microchip' : 'fa-code';
      const leadTag = (project.tags && project.tags[0]) ? project.tags[0] : categoryText;
      coverHtml = `
        <div class="project-card-cover demo-fallback-cover">
          <img src="${demoImgUrl}" alt="${escapeHtml(project.title)}" loading="lazy" style="opacity: 0.8; filter: grayscale(20%);">
          <div class="video-play-indicator" style="background: rgba(44, 62, 80, 0.7);"><i class="fas fa-image"></i> 示意圖 (Demo)</div>
        </div>
        <div class="project-compact-banner" aria-hidden="true">
          <span class="project-compact-banner-left"><i class="fas ${bannerIcon}"></i> ${escapeHtml(leadTag)}</span>
          <span><i class="fas fa-book-open"></i> 專題紀錄</span>
        </div>
      `;
    }

    card.innerHTML = `
      ${coverHtml}
      <div class="project-header">
        <span class="project-date">${escapeHtml(project.semester)}</span>
        <span class="project-category ${categoryClass}">${categoryText}</span>
      </div>
      <h3 class="project-title">${escapeHtml(project.title)}</h3>
      <p class="project-description">${escapeHtml(project.description || "尚無詳細介紹。")}</p>
      <div class="project-tags">
        ${tagsHtml}
      </div>
      <div class="project-footer">
        ${linksHtml ? `<div class="project-links">${linksHtml}</div>` : '<div></div>'}
        <span class="project-read-more">查看詳情 <i class="fas fa-arrow-right"></i></span>
      </div>
    `;

    card.addEventListener("click", (e) => {
      if (e.target.closest(".project-links")) {
        return;
      }
      openProjectBlog(project.id);
    });

    card.addEventListener("keydown", (e) => {
      if ((e.key === "Enter" || e.key === " ") && !e.target.closest(".project-links")) {
        e.preventDefault();
        openProjectBlog(project.id);
      }
    });

    grid.appendChild(card);
  });

  // Update mobile Expand / Collapse button
  const expandWrap = document.getElementById("projectsExpandWrap");
  const expandBtn = document.getElementById("toggleMoreProjectsBtn");
  if (expandWrap && expandBtn) {
    if (shouldLimitMobile) {
      const remaining = filteredProjects.length - MOBILE_INITIAL_PROJECT_COUNT;
      expandWrap.style.display = "block";
      if (mobileProjectsExpanded) {
        expandBtn.innerHTML = `<span>收合至精選 ${MOBILE_INITIAL_PROJECT_COUNT} 個專案</span> <i class="fas fa-chevron-up"></i>`;
      } else {
        expandBtn.innerHTML = `<span>展開其餘 ${remaining} 個專案 (共 ${filteredProjects.length} 個)</span> <i class="fas fa-chevron-down"></i>`;
      }
    } else {
      expandWrap.style.display = "none";
    }
  }
}

function initFilters() {
  const buttons = document.querySelectorAll(".filter-btn");
  buttons.forEach(btn => {
    btn.addEventListener("click", () => {
      buttons.forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      currentFilter = btn.getAttribute("data-filter");
      btn.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
      renderProjects();

      const projectsSection = document.getElementById("projects");
      if (projectsSection) {
        const rect = projectsSection.getBoundingClientRect();
        if (rect.top < -80) {
          projectsSection.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }
    });
  });
}

function initViewModeAndExpand() {
  const viewBtn = document.getElementById("viewModeToggle");
  if (viewBtn) {
    viewBtn.addEventListener("click", () => {
      viewMode = viewMode === "cards" ? "compact" : "cards";
      const isCompact = viewMode === "compact";
      viewBtn.classList.toggle("active", isCompact);
      viewBtn.innerHTML = isCompact
        ? '<i class="fas fa-th-large"></i> <span>圖卡模式</span>'
        : '<i class="fas fa-list-ul"></i> <span>精簡列表</span>';
      renderProjects();
    });
  }

  const expandBtn = document.getElementById("toggleMoreProjectsBtn");
  if (expandBtn) {
    expandBtn.addEventListener("click", () => {
      mobileProjectsExpanded = !mobileProjectsExpanded;
      renderProjects();
      if (!mobileProjectsExpanded) {
        const projectsSection = document.getElementById("projects");
        if (projectsSection) {
          projectsSection.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }
    });
  }

  let wasMobile = window.innerWidth < 768;
  window.addEventListener("resize", () => {
    const nowMobile = window.innerWidth < 768;
    if (nowMobile !== wasMobile) {
      wasMobile = nowMobile;
      renderProjects();
    }
  });
}

function initFocusToggle() {
  const toggles = document.querySelectorAll('input[name="focus-toggle"]');
  toggles.forEach(toggle => {
    toggle.addEventListener("change", (e) => {
      currentFocus = e.target.value;
      renderProjects();
    });
  });
}

/* ==========================================================================
   2. Interactive Terminal CLI (Mobile Collapsible & Touch-Safe Input)
   ========================================================================== */
function initTerminal() {
  const input = document.getElementById("terminalInput");
  const output = document.getElementById("terminalOutput");
  const wrapper = document.getElementById("terminalWrapper");
  const container = document.getElementById("terminalContainer");
  const mobileToggle = document.getElementById("terminalMobileToggle");
  const foldBtn = document.getElementById("terminalFoldBtn");
  const promptRow = document.getElementById("terminalPromptRow");
  if (!input || !output) return;

  output.innerHTML = `
    <p>Welcome to Brian's shell [Version 1.0.0]</p>
    <p>Type <span style="color:#8e6e66">help</span> to list available commands or click shortcut buttons below.</p>
    <br>
  `;

  function setTerminalMobileExpanded(expanded) {
    if (!wrapper || !container || !mobileToggle) return;
    wrapper.classList.toggle("expanded", expanded);
    container.classList.toggle("mobile-collapsed", !expanded);
    mobileToggle.setAttribute("aria-expanded", expanded ? "true" : "false");
  }

  if (mobileToggle) {
    mobileToggle.addEventListener("click", () => setTerminalMobileExpanded(true));
  }
  if (foldBtn) {
    foldBtn.addEventListener("click", () => {
      input.blur();
      setTerminalMobileExpanded(false);
    });
  }

  // Prevent accidental virtual keyboard popup on mobile touch scrolls; unlock on intentional tap
  const isCoarsePointer = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
  if (isCoarsePointer) {
    input.setAttribute("readonly", "readonly");
    const unlockInput = () => {
      if (input.hasAttribute("readonly")) {
        input.removeAttribute("readonly");
        input.focus();
      }
    };
    if (promptRow) promptRow.addEventListener("click", unlockInput);
    input.addEventListener("blur", () => {
      input.setAttribute("readonly", "readonly");
    });
  }

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      const command = input.value.trim();
      executeCommand(command);
      input.value = "";
    }
  });

  // Event delegation for terminal shortcut buttons
  document.querySelectorAll(".terminal-shortcut-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const command = btn.getAttribute("data-cmd");
      executeCommand(command);
    });
  });
}

function executeCommand(cmd) {
  const output = document.getElementById("terminalOutput");
  const body = document.getElementById("terminalBody");
  if (!output || !body) return;

  const safeCmd = escapeHtml(cmd);
  const userLine = document.createElement("div");
  userLine.className = "terminal-prompt";
  userLine.innerHTML = `<span class="terminal-prompt-symbol">guest@brianchuan:~$</span> <span>${safeCmd}</span>`;
  output.appendChild(userLine);

  const cleanCmd = cmd.toLowerCase().trim();
  const responseLine = document.createElement("div");
  responseLine.className = "terminal-output";

  switch (cleanCmd) {
    case "help":
      responseLine.innerHTML = `
        <p>Available commands:</p>
        <p>&nbsp;&nbsp;<span style="color:#8e6e66">about</span>&nbsp;&nbsp;&nbsp;&nbsp;- Learn more about Brian</p>
        <p>&nbsp;&nbsp;<span style="color:#8e6e66">skills</span>&nbsp;&nbsp;&nbsp;- Display programming skills</p>
        <p>&nbsp;&nbsp;<span style="color:#8e6e66">projects</span>&nbsp;- Print highlights of top projects</p>
        <p>&nbsp;&nbsp;<span style="color:#8e6e66">contact</span>&nbsp;&nbsp;- Get contact links & social details</p>
        <p>&nbsp;&nbsp;<span style="color:#8e6e66">clear</span>&nbsp;&nbsp;&nbsp;&nbsp;- Clear the screen</p>
      `;
      break;
    case "about":
      responseLine.innerHTML = `
        <p style="color:#8e6e66">謝進權 (Brian Hsieh)</p>
        <p>臺北科技大學 電子工程系 畢業 (2022 - 2026)，目前服役中</p>
        <p>一位對知識抱持高度熱情，具備軟硬體整合能力的工程師。曾實習於桃園捷運數位發展中心，協助資料庫維護與網頁開發，並獲得多次國際及全國機器人足球競賽佳績。</p>
      `;
      break;
    case "skills":
      responseLine.innerHTML = `
        <p><span style="color:#8e6e66">Programming Languages:</span> Python, C, C++, Java, HTML/CSS</p>
        <p><span style="color:#8e6e66">Tools & Platforms:</span> Git, GitHub</p>
        <p><span style="color:#8e6e66">Certificates:</span> iPAS Information Security Engineer (Beginner), iPAS AI Application Planner (Beginner), AMA Advanced Microcontroller, Computer Hardware Repair (Class C)</p>
      `;
      break;
    case "projects":
      responseLine.innerHTML = `
        <p><span style="color:#ef4444">[競賽]</span> TRIZ機車安全研究 - NTUT Competition 2nd Place</p>
        <p><span style="color:#f59e0b">[競賽]</span> WRO 自主足球機器人 - EV3 multi-sensor & PID control</p>
        <p><span style="color:#3b82f6">[課程]</span> AI心情食堂「呷飽沒!!!?」- RAG & LLM food recommender</p>
        <p><span style="color:#10b981">[個人]</span> 武嶺 KOM 證書製作工具 - Side Project (Canvas generator)</p>
        <p>Type <span style="color:#8e6e66">projects</span> filter on the portfolio grid below to explore more!</p>
      `;
      break;
    case "contact":
      responseLine.innerHTML = `
        <p>Email: <a href="mailto:0103.brian@gmail.com" style="color:#8e6e66">0103.brian@gmail.com</a></p>
        <p>GitHub: <a href="https://github.com/BrianChuan" target="_blank" style="color:#8e6e66">https://github.com/BrianChuan</a></p>
        <p>LinkedIn: <a href="https://www.linkedin.com/in/brian-hsieh0103/" target="_blank" style="color:#8e6e66">brian-hsieh0103</a></p>
      `;
      break;
    case "clear":
      output.innerHTML = "";
      return;
    default:
      if (cleanCmd !== "") {
        responseLine.innerHTML = `<p style="color:#ef4444">Command not found: "${safeCmd}". Type <span style="color:#8e6e66">help</span> for assistance.</p>`;
      }
  }

  output.appendChild(responseLine);
  body.scrollTop = body.scrollHeight;
}

/* ==========================================================================
   3. Blog-style Project Details Panel (Slide-over + Prev/Next + Swipe-to-Close)
   ========================================================================== */
let blogHistoryPushed = false;
let lastFocusedElement = null;
let currentBlogProjectId = null;

window.openProjectBlog = function(id) {
  const project = projects.find(p => p.id === id);
  if (!project) return;

  const panel = document.getElementById("projectBlogPanel");
  const wasOpen = panel && panel.classList.contains("show");
  if (!wasOpen) {
    lastFocusedElement = document.activeElement;
  }
  currentBlogProjectId = id;

  // If navigating on mobile beyond initial 4, expand grid in background so return position exists
  const activeList = getFilteredProjects();
  const idx = activeList.findIndex(p => p.id === id);
  if (idx >= MOBILE_INITIAL_PROJECT_COUNT && !mobileProjectsExpanded) {
    mobileProjectsExpanded = true;
    renderProjects();
  }

  document.getElementById("blogProjectTitle").innerText = project.title;
  document.getElementById("blogProjectSemester").innerText = project.semester;

  const indexBadge = document.getElementById("blogProjectIndex");
  if (indexBadge && idx !== -1) {
    indexBadge.innerText = `${idx + 1} / ${activeList.length}`;
  }

  const prevBtn = document.getElementById("blogPrevBtn");
  const nextBtn = document.getElementById("blogNextBtn");
  if (prevBtn) prevBtn.disabled = idx <= 0;
  if (nextBtn) nextBtn.disabled = idx === -1 || idx >= activeList.length - 1;
  
  let categoryText = "課程專案";
  let categoryClass = "course";
  if (project.category === "side-project") {
    categoryText = "Side Project (個人興趣)";
    categoryClass = "side-project";
  } else if (project.category === "contest") {
    categoryText = "競賽專案";
    categoryClass = "contest";
  }
  
  const catEl = document.getElementById("blogProjectCategory");
  catEl.innerHTML = `<span class="project-category ${categoryClass}">${categoryText}</span>`;

  // Parse and set Video Embed URL
  const videoContainer = document.getElementById("blogVideoContainer");
  const iframe = document.getElementById("blogIframeVideo");
  const embedUrl = getYoutubeEmbedUrl(project.videoUrl);

  if (embedUrl) {
    iframe.src = embedUrl;
    videoContainer.style.display = "block";
  } else {
    iframe.src = "";
    videoContainer.style.display = "none";
  }

  // Set blog content details
  document.getElementById("blogProjectContent").innerHTML = project.details || `<h3>專案簡介</h3><p>${project.description}</p>`;

  // Render links
  const linksEl = document.getElementById("blogProjectLinks");
  linksEl.innerHTML = "";
  if (project.githubUrl) {
    linksEl.innerHTML += `<a href="${project.githubUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-outline-dark me-2 mb-2"><i class="fab fa-github"></i> GitHub 連結</a>`;
  }
  if (project.reportUrl) {
    linksEl.innerHTML += `<a href="${project.reportUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-outline-dark me-2 mb-2"><i class="fas fa-file-pdf"></i> 專案報告</a>`;
  }

  panel.style.transform = "";
  panel.classList.remove("swiping");
  panel.classList.add("show");
  panel.setAttribute("aria-hidden", "false");
  document.documentElement.classList.add("blog-open");
  document.querySelector(".blog-panel-container").scrollTop = 0;

  if (!wasOpen && window.history && typeof window.history.pushState === "function") {
    try {
      window.history.pushState({ projectBlogOpen: true, projectId: id }, "");
      blogHistoryPushed = true;
    } catch (e) {
      blogHistoryPushed = false;
    }
  } else if (wasOpen && blogHistoryPushed && window.history && typeof window.history.replaceState === "function") {
    try {
      window.history.replaceState({ projectBlogOpen: true, projectId: id }, "");
    } catch (e) {}
  }
};

function navigateBlogAdjacent(direction) {
  if (!currentBlogProjectId) return;
  const activeList = getFilteredProjects();
  const idx = activeList.findIndex(p => p.id === currentBlogProjectId);
  if (idx === -1) return;
  const targetIdx = idx + direction;
  if (targetIdx >= 0 && targetIdx < activeList.length) {
    window.openProjectBlog(activeList[targetIdx].id);
  }
}

function initBlogPanelNavAndSwipe() {
  const prevBtn = document.getElementById("blogPrevBtn");
  const nextBtn = document.getElementById("blogNextBtn");
  if (prevBtn) prevBtn.addEventListener("click", () => navigateBlogAdjacent(-1));
  if (nextBtn) nextBtn.addEventListener("click", () => navigateBlogAdjacent(1));

  const panel = document.getElementById("projectBlogPanel");
  if (!panel) return;

  let startX = 0;
  let startY = 0;
  let currentDx = 0;
  let tracking = false;
  let swipingHorizontal = false;

  panel.addEventListener("touchstart", (e) => {
    if (!panel.classList.contains("show") || e.touches.length !== 1) return;
    if (e.target.closest("pre, table, iframe")) return;
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
    currentDx = 0;
    tracking = true;
    swipingHorizontal = false;
  }, { passive: true });

  panel.addEventListener("touchmove", (e) => {
    if (!tracking || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - startX;
    const dy = e.touches[0].clientY - startY;

    if (!swipingHorizontal) {
      if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 10) {
        tracking = false;
        return;
      }
      if (dx > 14 && dx > Math.abs(dy) * 1.25) {
        swipingHorizontal = true;
        panel.classList.add("swiping");
      }
    }

    if (swipingHorizontal) {
      currentDx = Math.max(0, dx);
      panel.style.transform = `translateX(${currentDx}px)`;
    }
  }, { passive: true });

  function finishTouch() {
    if (!tracking) return;
    tracking = false;
    if (swipingHorizontal) {
      panel.classList.remove("swiping");
      panel.style.transform = "";
      if (currentDx > 85) {
        window.closeProjectBlog(false);
      }
    }
    swipingHorizontal = false;
    currentDx = 0;
  }

  panel.addEventListener("touchend", finishTouch, { passive: true });
  panel.addEventListener("touchcancel", finishTouch, { passive: true });
}

function hideProjectBlogDom() {
  const iframe = document.getElementById("blogIframeVideo");
  if (iframe) iframe.src = ""; // Stop video playback
  const panel = document.getElementById("projectBlogPanel");
  if (panel) {
    panel.style.transform = "";
    panel.classList.remove("swiping");
    panel.classList.remove("show");
    panel.setAttribute("aria-hidden", "true");
  }
  currentBlogProjectId = null;
  document.documentElement.classList.remove("blog-open");
  if (lastFocusedElement && typeof lastFocusedElement.focus === "function") {
    lastFocusedElement.focus();
    lastFocusedElement = null;
  }
}

window.closeProjectBlog = function(fromPopState) {
  const panel = document.getElementById("projectBlogPanel");
  if (!panel || !panel.classList.contains("show")) return;

  if (!fromPopState && blogHistoryPushed && window.history && typeof window.history.back === "function") {
    blogHistoryPushed = false;
    hideProjectBlogDom();
    window.history.back();
    return;
  }

  blogHistoryPushed = false;
  hideProjectBlogDom();
};

window.addEventListener("popstate", () => {
  const panel = document.getElementById("projectBlogPanel");
  if (panel && panel.classList.contains("show")) {
    window.closeProjectBlog(true);
  }
});

document.addEventListener("keydown", (e) => {
  const panel = document.getElementById("projectBlogPanel");
  if (!panel || !panel.classList.contains("show")) return;
  if (e.key === "Escape") {
    window.closeProjectBlog(false);
  } else if (e.key === "ArrowLeft") {
    navigateBlogAdjacent(-1);
  } else if (e.key === "ArrowRight") {
    navigateBlogAdjacent(1);
  }
});

// Helper: Extracts 11-char Video ID from YouTube link
function getYoutubeId(url) {
  if (!url) return "";
  let videoId = "";
  if (url.includes("youtu.be/")) {
    videoId = url.split("youtu.be/")[1].split(/[?#]/)[0];
  } else if (url.includes("watch?v=")) {
    videoId = url.split("watch?v=")[1].split("&")[0];
  } else if (url.includes("embed/")) {
    videoId = url.split("embed/")[1].split(/[?#]/)[0];
  } else if (url.length === 11) {
    videoId = url;
  }
  return videoId;
}

// Helper: Converts standard YouTube share link to embeddable link format
function getYoutubeEmbedUrl(url) {
  const videoId = getYoutubeId(url);
  if (videoId) {
    return `https://www.youtube.com/embed/${videoId}`;
  }
  return url;
}

/* ==========================================================================
   4. Custom ScrollSpy (SideNav + Mobile Bottom Tab Bar + Reading Progress)
   ========================================================================== */
function initCustomScrollSpy() {
  const navLinks = document.querySelectorAll("#sideNav .nav-link");
  const bottomTabs = document.querySelectorAll("#mobileBottomNav .mobile-tab-item[data-section]");
  const sections = document.querySelectorAll(".resume-section");
  const progressBar = document.getElementById("readingProgressBar");

  function spy() {
    let currentId = "";
    const scrollPosition = window.scrollY + 180;

    sections.forEach(sec => {
      const top = sec.offsetTop;
      const height = sec.offsetHeight;
      const id = sec.getAttribute("id");
      
      if (scrollPosition >= top && scrollPosition < (top + height)) {
        currentId = id;
      }
    });

    if (window.scrollY < 100) {
      currentId = "about";
    }

    if (currentId) {
      navLinks.forEach(link => {
        link.classList.remove("active");
        if (link.getAttribute("href") === `#${currentId}`) {
          link.classList.add("active");
        }
      });

      bottomTabs.forEach(tab => {
        tab.classList.toggle("active", tab.getAttribute("data-section") === currentId);
      });
    }

    if (progressBar) {
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = docHeight > 0 ? Math.min(1, Math.max(0, window.scrollY / docHeight)) : 0;
      progressBar.style.transform = `scaleX(${ratio.toFixed(4)})`;
    }
  }

  window.addEventListener("scroll", spy, { passive: true });
  window.addEventListener("resize", spy, { passive: true });
  spy();
  setTimeout(() => {
    if (window.bootstrap && window.bootstrap.ScrollSpy) {
      const existingSpy = window.bootstrap.ScrollSpy.getInstance(document.body);
      if (existingSpy) existingSpy.dispose();
    }
    spy();
  }, 50);
}
