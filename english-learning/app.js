/**
 * English Immersive Learning Tracker - Logic and Syncing
 */

// Local Storage Keys
const LOGS_KEY = "brian_english_logs";
const VOCAB_KEY = "brian_english_vocab";
const CHECKPOINTS_KEY = "brian_english_checkpoints";
const DELETED_STATE_KEY = "brian_english_deleted";
const SESSION_KEY = "brian_session_token";
const SETTINGS_KEY = "brian_english_settings";

// HTML Escaping helper to prevent DOM XSS
function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getAuthHeaders(token) {
  const headers = { "Content-Type": "application/json" };
  if (token) {
    headers["Authorization"] = "Bearer " + token;
  }
  return headers;
}

// In-Memory Database State
let logs = [];
let vocab = [];
let checkpoints = [];
let deletedState = { logs: [], vocab: [], checkpoints: [] };
// Timer State Variables
let activeTimerType = null; // 'input' or 'output' or null

function recordDeleted(type, identifier) {
  if (!identifier) return;
  const val = type === "vocab" ? String(identifier).trim().toLowerCase() : String(identifier).trim();
  if (!val) return;
  if (!deletedState[type]) deletedState[type] = [];
  if (!deletedState[type].includes(val)) {
    deletedState[type].push(val);
  }
}

function clearDeletedState() {
  deletedState = { logs: [], vocab: [], checkpoints: [] };
}

function sanitizeDateField(val) {
  if (!val) return "";
  const str = String(val).trim();
  if (
    str === "NaN-aN-aN" ||
    str === "1899-12-31" ||
    str === "1970-01-01" ||
    str.indexOf("GMT") !== -1 ||
    str.indexOf("NaN") !== -1
  ) {
    return "";
  }
  return str;
}

function normalizeVocabList(rawVocab, previousVocab = []) {
  const prevIdMap = new Map();
  (previousVocab || []).forEach(pv => {
    if (pv && pv.word && pv.id) {
      prevIdMap.set(String(pv.word).toLowerCase().trim(), pv.id);
    }
  });

  const vocabMap = new Map();
  (rawVocab || []).forEach(raw => {
    if (!raw || !raw.word) return;
    const v = { ...raw };
    const word = String(v.word).trim();
    const key = word.toLowerCase();
    if (!key) return;

    v.word = word;
    v.definition = v.definition ? String(v.definition).trim() : "";
    v.source = v.source ? String(v.source).trim() : "";

    // Normalize dates
    const d = sanitizeDateField(v.date);
    const firstDate = sanitizeDateField(v.firstDate) || d;
    const lastDate = sanitizeDateField(v.lastDate) || d || firstDate;
    v.firstDate = firstDate || lastDate || "";
    v.lastDate = lastDate || firstDate || "";
    v.date = v.lastDate || v.firstDate || "";

    // Normalize sentences array & single sentence string
    let sentencesArr = [];
    if (Array.isArray(v.sentences)) {
      sentencesArr = v.sentences
        .map(s => (typeof s === "object" && s !== null ? s.text : s))
        .filter(s => s && String(s).indexOf("NaN") === -1 && String(s).indexOf("GMT") === -1 && String(s).indexOf("1899") === -1)
        .map(s => String(s).trim())
        .filter(Boolean);
    } else if (v.sentence) {
      sentencesArr = String(v.sentence)
        .split("\n")
        .map(s => s.trim())
        .filter(Boolean);
    }
    v.sentences = [...new Set(sentencesArr)];
    v.sentence = v.sentences.join("\n");

    // Ensure stable ID survives cloud sync
    if (!v.id) {
      v.id = prevIdMap.get(key) || ("voc-" + key);
    }

    // Fix anomalous counts
    if (v.count !== undefined && (isNaN(Number(v.count)) || Number(v.count) > 1000)) {
      v.count = 1;
    } else {
      v.count = Number(v.count) || 1;
    }

    if (!vocabMap.has(key)) {
      vocabMap.set(key, v);
    } else {
      const existing = vocabMap.get(key);
      if (!existing.definition && v.definition) existing.definition = v.definition;
      if (v.sentences.length > 0) {
        existing.sentences = [...new Set([...existing.sentences, ...v.sentences])];
        existing.sentence = existing.sentences.join("\n");
      }
      existing.count = (existing.count || 1) + (v.count || 1);
      if (v.lastDate && v.lastDate > existing.lastDate) {
        existing.lastDate = v.lastDate;
        existing.date = v.lastDate;
      }
      if (v.firstDate && (!existing.firstDate || v.firstDate < existing.firstDate)) {
        existing.firstDate = v.firstDate;
      }
      if (v.synced === false) existing.synced = false;
    }
  });

  return Array.from(vocabMap.values());
}

class CustomDialog {
  static show({ title, message, inputs = [], confirmText = '確定', cancelText = '取消', onConfirm }) {
    const modal = document.getElementById('customDialogModal');
    document.getElementById('customDialogTitle').innerHTML = title;
    
    const msgEl = document.getElementById('customDialogMessage');
    if (message) {
      msgEl.innerText = message;
      msgEl.style.display = 'block';
    } else {
      msgEl.style.display = 'none';
    }
    
    const inputsContainer = document.getElementById('customDialogInputs');
    inputsContainer.innerHTML = '';
    const inputElements = [];
    
    inputs.forEach(inp => {
      const wrapper = document.createElement('div');
      wrapper.style.marginBottom = '10px';
      
      const label = document.createElement('label');
      label.innerText = inp.label;
      label.className = 'form-label';
      wrapper.appendChild(label);
      
      let input;
      if (inp.type === 'textarea') {
        input = document.createElement('textarea');
        input.rows = 5;
        input.style.resize = 'vertical';
      } else {
        input = document.createElement('input');
        input.type = inp.type || 'text';
      }
      input.className = 'form-control-custom';
      input.placeholder = inp.placeholder || '';
      input.value = inp.value || '';
      wrapper.appendChild(input);
      inputElements.push(input);
      inputsContainer.appendChild(wrapper);
    });
    
    const confirmBtn = document.getElementById('customDialogConfirmBtn');
    const cancelBtn = document.getElementById('customDialogCancelBtn');
    confirmBtn.innerText = confirmText;
    cancelBtn.innerText = cancelText;
    
    const cleanup = () => {
      modal.classList.remove('show');
      confirmBtn.onclick = null;
      cancelBtn.onclick = null;
    };
    
    confirmBtn.onclick = () => {
      const values = inputElements.map(el => el.value);
      cleanup();
      if (onConfirm) onConfirm(values);
    };
    
    cancelBtn.onclick = () => {
      cleanup();
    };
    
    modal.classList.add('show');
    if (inputElements.length > 0) {
      setTimeout(() => inputElements[0].focus(), 100);
    }
  }

  static confirm(title, message, callback) {
    this.show({
      title: `<i class="fas fa-exclamation-triangle text-orange"></i> ${escapeHtml(title)}`,
      message,
      confirmText: '確認',
      onConfirm: () => callback(true)
    });
  }
}

function showAuthenticatedControls() {
  document.getElementById("loginOverlay").classList.add("hidden");
  document.getElementById("logoutBtn").style.display = "block";
  document.getElementById("changePasswordBtn").style.display = "block";
  const mobilePwd = document.getElementById("mobileMenuChangePwdBtn");
  const mobileLogout = document.getElementById("mobileMenuLogoutBtn");
  if (mobilePwd) mobilePwd.style.display = "flex";
  if (mobileLogout) mobileLogout.style.display = "flex";
}

// Initialize App
document.addEventListener("DOMContentLoaded", () => {
  const token = localStorage.getItem(SESSION_KEY);
  if (token) {
    // 已登入 (不自動同步)
    showAuthenticatedControls();
    initApp(false);
  } else {
    // 未登入
    setupLoginListeners();
  }
});

function initApp(isFirstLogin = false) {
  loadData();
  setupEventListeners();
  renderAll();
  
  // 首次登入時才執行自動同步，後續依賴行為驅動
  if (isFirstLogin) {
    syncWithGoogleSheets();
  }
}

// 切換密碼顯示狀態
window.togglePasswordVisibility = function(inputId, iconElement) {
  const input = document.getElementById(inputId);
  if (input.type === "password") {
    input.type = "text";
    iconElement.classList.remove("fa-eye");
    iconElement.classList.add("fa-eye-slash");
  } else {
    input.type = "password";
    iconElement.classList.remove("fa-eye-slash");
    iconElement.classList.add("fa-eye");
  }
};

/* ==========================================================================
   Toast Notification System
   ========================================================================== */
function showToast(message, type = "success") {
  const container = document.getElementById("toastContainer");
  if (!container) return;

  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  
  let iconClass = "fas fa-info-circle";
  if (type === "success") iconClass = "fas fa-check-circle";
  if (type === "error") iconClass = "fas fa-exclamation-circle";

  toast.innerHTML = `
    <i class="${iconClass} toast-icon"></i>
    <div class="toast-content">${escapeHtml(message)}</div>
    <button class="toast-close" onclick="this.parentElement.remove()"><i class="fas fa-times"></i></button>
  `;

  container.appendChild(toast);

  // Trigger animation
  setTimeout(() => toast.classList.add("show"), 10);

  // Auto remove after 3s
  setTimeout(() => {
    toast.classList.remove("show");
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

function setupLoginListeners() {
  const form = document.getElementById("loginForm");
  const errorMsg = document.getElementById("loginErrorMsg");
  const submitBtn = document.getElementById("loginSubmitBtn");

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    errorMsg.style.display = "none";
    
    const u = document.getElementById("loginUsername").value.trim();
    const p = document.getElementById("loginPassword").value.trim();

    submitBtn.disabled = true;
    submitBtn.innerHTML = `<i class="fas fa-spinner fa-spin"></i> 驗證中...`;

    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: u, password: p })
      });
      
      const data = await res.json();
      
      if (res.ok && data.status === "success") {
        // 驗證成功，儲存無狀態 JWT Token
        localStorage.setItem(SESSION_KEY, data.token);
        
        // 隱藏登入畫面並啟動系統 (傳入 true 觸發首次同步)
        showAuthenticatedControls();
        initApp(true);
      } else {
        errorMsg.querySelector("span").innerText = data.message || "登入失敗";
        errorMsg.style.display = "block";
      }
    } catch (err) {
      errorMsg.querySelector("span").innerText = "伺服器無回應，請確認 Cloudflare 狀態";
      errorMsg.style.display = "block";
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = `<i class="fas fa-sign-in-alt"></i> 登入系統`;
    }
  });
}

class AppStore {
  static get logs() { return logs; }
  static set logs(val) { logs = val; this.save(); }
  
  static get vocab() { return vocab; }
  static set vocab(val) { vocab = val; this.save(); }
  
  static get checkpoints() { return checkpoints; }
  static set checkpoints(val) { checkpoints = val; this.save(); }

  static load() {
    try {
      logs = JSON.parse(localStorage.getItem(LOGS_KEY)) || [];
    } catch (e) {
      console.warn("Failed to parse logs from localStorage, resetting to empty array.");
      logs = [];
    }
    try {
      const rawVocab = JSON.parse(localStorage.getItem(VOCAB_KEY)) || [];
      vocab = normalizeVocabList(rawVocab);
    } catch (e) {
      console.warn("Failed to parse vocab from localStorage, resetting to empty array.");
      vocab = [];
    }
    try {
      checkpoints = JSON.parse(localStorage.getItem(CHECKPOINTS_KEY)) || [];
    } catch (e) {
      console.warn("Failed to parse checkpoints from localStorage, resetting to empty array.");
      checkpoints = [];
    }
    try {
      const parsedDel = JSON.parse(localStorage.getItem(DELETED_STATE_KEY));
      deletedState = {
        logs: Array.isArray(parsedDel?.logs) ? parsedDel.logs : [],
        vocab: Array.isArray(parsedDel?.vocab) ? parsedDel.vocab : [],
        checkpoints: Array.isArray(parsedDel?.checkpoints) ? parsedDel.checkpoints : []
      };
    } catch (e) {
      deletedState = { logs: [], vocab: [], checkpoints: [] };
    }
  }

  static save() {
    try {
      localStorage.setItem(LOGS_KEY, JSON.stringify(logs));
      localStorage.setItem(VOCAB_KEY, JSON.stringify(vocab));
      localStorage.setItem(CHECKPOINTS_KEY, JSON.stringify(checkpoints));
      localStorage.setItem(DELETED_STATE_KEY, JSON.stringify(deletedState));
    } catch (e) {
      console.error("Local storage quota exceeded or unavailable.", e);
      showToast("儲存失敗：本機空間不足或瀏覽器設定阻擋", "error");
    }
  }
}

// Helper aliases to maintain compatibility with existing codebase
function loadData() { AppStore.load(); }
function saveData() { AppStore.save(); }

// Event Listeners Routing
function setupEventListeners() {
  // Tab buttons
  const tabButtons = document.querySelectorAll(".tab-btn");
  tabButtons.forEach(btn => {
    btn.addEventListener("click", () => {
      tabButtons.forEach(b => b.classList.remove("active"));
      document.querySelectorAll(".tab-content").forEach(c => c.classList.remove("active"));
      
      btn.classList.add("active");
      const tabId = btn.getAttribute("data-tab");
      document.getElementById(tabId).classList.add("active");
    });
  });

  // Forms
  document.getElementById("inputLogForm").addEventListener("submit", handleInputLog);
  document.getElementById("outputLogForm").addEventListener("submit", handleOutputLog);
  document.getElementById("checkpointForm").addEventListener("submit", handleCheckpointAdd);



  // Exporters
  document.getElementById("exportAnkiBtn").addEventListener("click", exportAnkiCSV);

  // Sync settings
  document.getElementById("syncNowBtn").addEventListener("click", syncWithGoogleSheets);

  // Change Password
  document.getElementById("changePasswordBtn").addEventListener("click", () => {
    document.getElementById("changePasswordModal").classList.add("show");
  });
  window.closeChangePasswordModal = function() {
    document.getElementById("changePasswordModal").classList.remove("show");
    document.getElementById("changePasswordErrorMsg").style.display = "none";
    document.getElementById("changePasswordForm").reset();
  };
  document.getElementById("changePasswordForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const oldP = document.getElementById("oldPassword").value;
    const newP = document.getElementById("newPassword").value;
    const confP = document.getElementById("confirmNewPassword").value;
    const errMsg = document.getElementById("changePasswordErrorMsg");
    
    if (newP !== confP) {
      errMsg.innerText = "新密碼與確認密碼不相符";
      errMsg.style.display = "block";
      return;
    }
    
    const submitBtn = e.target.querySelector("button[type='submit']");
    const originalText = submitBtn.innerHTML;
    submitBtn.disabled = true;
    submitBtn.innerHTML = `<i class="fas fa-spinner fa-spin"></i> 修改中...`;
    
    try {
      const token = localStorage.getItem(SESSION_KEY);
      const res = await fetch("/api/change-password", {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          "Authorization": "Bearer " + token
        },
        body: JSON.stringify({ oldPassword: oldP, newPassword: newP })
      });
      const data = await res.json();
      
      if (res.ok && data.status === "success") {
        showToast("密碼修改成功！", "success");
        localStorage.setItem(SESSION_KEY, data.token); // update token
        closeChangePasswordModal();
      } else {
        errMsg.innerText = data.message || "修改失敗";
        errMsg.style.display = "block";
      }
    } catch (err) {
      errMsg.innerText = "伺服器錯誤，請稍後再試";
      errMsg.style.display = "block";
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalText;
    }
  });

  // Logout
  document.getElementById("logoutBtn").addEventListener("click", () => {
    localStorage.removeItem(SESSION_KEY);
    location.reload();
  });

  // Checkpoint Modal
  document.getElementById("addCheckpointBtn").addEventListener("click", openCheckpointModal);
  
  // Clear Logs
  document.getElementById("clearAllLogsBtn").addEventListener("click", clearAllLogs);

  // Timer Actions
  document.getElementById("toggleInputTimerBtn").addEventListener("click", () => TimerManager.toggleUI("input"));
  document.getElementById("startInputTimerBtn").addEventListener("click", () => TimerManager.handleAction("input"));
  document.getElementById("pauseInputTimerBtn").addEventListener("click", () => TimerManager.handlePause());
  document.getElementById("toggleOutputTimerBtn").addEventListener("click", () => TimerManager.toggleUI("output"));
  document.getElementById("startOutputTimerBtn").addEventListener("click", () => TimerManager.handleAction("output"));
  document.getElementById("pauseOutputTimerBtn").addEventListener("click", () => TimerManager.handlePause());

  // Zone Mode Controls
  document.getElementById("zonePauseBtn").addEventListener("click", () => TimerManager.handlePause());
  document.getElementById("zoneStopBtn").addEventListener("click", () => {
    if (activeTimerType) TimerManager.handleAction(activeTimerType);
  });
  document.getElementById("zoneMinimizeBtn").addEventListener("click", () => {
    document.getElementById("zoneOverlay").classList.remove("show");
    document.getElementById("zoneFloatingBadge").style.display = "block";
  });
  document.getElementById("zoneFloatingBadge").addEventListener("click", () => {
    document.getElementById("zoneOverlay").classList.add("show");
    document.getElementById("zoneFloatingBadge").style.display = "none";
  });

  // Page Visibility listeners
  document.addEventListener("visibilitychange", handleVisibilityChange);
  window.addEventListener("focus", handleVisibilityChange);

  // ESC key and backdrop click to close modals
  const dismissibleModals = [
    "checkpointModal",
    "dayHistoryModal",
    "vocabReviewModal",
    "vocabLibraryModal",
    "customDialogModal",
    "changePasswordModal",
    "mobileAccountSheet"
  ];
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    dismissibleModals.forEach(id => {
      const m = document.getElementById(id);
      if (m && m.classList.contains("show")) {
        if (id === "changePasswordModal" && typeof window.closeChangePasswordModal === "function") {
          window.closeChangePasswordModal();
        } else {
          m.classList.remove("show");
        }
      }
    });
  });
  dismissibleModals.forEach(id => {
    const m = document.getElementById(id);
    if (!m) return;
    m.addEventListener("click", (e) => {
      if (e.target === m) {
        if (id === "changePasswordModal" && typeof window.closeChangePasswordModal === "function") {
          window.closeChangePasswordModal();
        } else {
          m.classList.remove("show");
        }
      }
    });
  });

  setupMobileNavigation();
}

function setupMobileNavigation() {
  const tabBar = document.getElementById("mobileAppTabBar");
  const tabButtons = tabBar ? tabBar.querySelectorAll(".mobile-tab-item") : [];

  const switchMobileTab = (tabName) => {
    if (!tabName) return;
    document.body.dataset.mobileTab = tabName;
    try {
      sessionStorage.setItem("brian_mobile_tab", tabName);
    } catch (e) {}

    tabButtons.forEach(btn => {
      btn.classList.toggle("active", btn.getAttribute("data-tab-target") === tabName);
    });

    if (tabName === "overview") {
      requestAnimationFrame(() => {
        const wrapper = document.querySelector(".heatmap-wrapper");
        if (wrapper) wrapper.scrollLeft = wrapper.scrollWidth;
      });
    }

    window.scrollTo({ top: 0, behavior: "instant" });
  };

  // Restore last active mobile tab in session
  try {
    const savedTab = sessionStorage.getItem("brian_mobile_tab");
    if (savedTab && ["overview", "log", "vocab", "quiz"].includes(savedTab)) {
      switchMobileTab(savedTab);
    }
  } catch (e) {}

  tabButtons.forEach(btn => {
    btn.addEventListener("click", () => {
      switchMobileTab(btn.getAttribute("data-tab-target"));
    });
  });

  // Mobile More / Account Action Sheet
  const accountSheet = document.getElementById("mobileAccountSheet");
  const closeAccountSheet = () => {
    if (accountSheet) accountSheet.classList.remove("show");
  };

  document.getElementById("mobileMoreMenuBtn")?.addEventListener("click", () => {
    if (accountSheet) accountSheet.classList.add("show");
  });
  document.getElementById("closeMobileAccountSheetBtn")?.addEventListener("click", closeAccountSheet);

  document.getElementById("mobileMenuVocabBtn")?.addEventListener("click", () => {
    closeAccountSheet();
    document.getElementById("openVocabLibraryBtn")?.click();
  });
  document.getElementById("mobileMenuExportBtn")?.addEventListener("click", () => {
    closeAccountSheet();
    exportAnkiCSV();
  });
  document.getElementById("mobileMenuChangePwdBtn")?.addEventListener("click", () => {
    closeAccountSheet();
    document.getElementById("changePasswordBtn")?.click();
  });
  document.getElementById("mobileMenuLogoutBtn")?.addEventListener("click", () => {
    closeAccountSheet();
    document.getElementById("logoutBtn")?.click();
  });

  // Mobile Vocab Tab quick actions
  document.getElementById("mobileOpenVocabLibBtn")?.addEventListener("click", () => {
    document.getElementById("openVocabLibraryBtn")?.click();
  });
  document.getElementById("mobileQuickAddVocabBtn")?.addEventListener("click", () => {
    document.getElementById("manualAddVocabLibBtn")?.click();
  });
}

/* ==========================================================================
   Rendering Controls
   ========================================================================== */
function renderAll() {
  renderStats();
  renderHeatmap();
  renderHistory();
  renderVocab();
  renderCheckpoints();
  updateSyncStatusText();
}

// Render Header Statistics
function renderStats() {
  // 1. Total Hours (Apply 0.33x multiplier for passive fatigue backup)
  let totalMinutes = 0;
  logs.forEach(l => {
    if (l.passive) {
      totalMinutes += Number(l.duration) * 0.33;
    } else {
      totalMinutes += Number(l.duration);
    }
  });
  const totalHrs = (totalMinutes / 60).toFixed(1);
  document.getElementById("totalHours").innerText = totalHrs;

  // Daily Goal Progress
  renderDailyGoal();

  // Milestone Progress (Goal: 100 Hours)
  const progressPct = Math.min(100, Math.round((totalHrs / 100) * 100));
  const progressBar = document.getElementById("hoursProgressBar");
  if (progressBar) progressBar.style.width = `${progressPct}%`;
  document.getElementById("progressPctText").innerText = `已完成 ${progressPct}% 的里程碑目標 (100 小時)`;

  // 2. Streak Days
  const streak = calculateStreak();
  document.getElementById("streakDays").innerText = streak;

  // 3. Last Test Score
  if (checkpoints.length > 0) {
    // Sort by date descending
    const sorted = [...checkpoints].sort((a, b) => new Date(b.date) - new Date(a.date));
    document.getElementById("lastTestScore").innerText = sorted[0].score;
  } else {
    document.getElementById("lastTestScore").innerText = "N/A";
  }
}

// Calculate and render Daily Goal progress
function renderDailyGoal() {
  const todayStr = getLocalDateString(new Date());
  const todayLogs = logs.filter(l => l.date === todayStr);
  const todayMins = todayLogs.reduce((sum, l) => sum + Number(l.duration), 0);
  const todayHrs = (todayMins / 60).toFixed(1);
  
  const dailyHoursEl = document.getElementById("dailyHoursLogged");
  const progressBar = document.getElementById("dailyProgressBar");
  const pctText = document.getElementById("dailyGoalPctText");
  
  if (!dailyHoursEl) return;
  
  dailyHoursEl.innerText = todayHrs;
  
  // Max cap the progress bar at 100% (2 hours = 120 mins)
  const progressPct = Math.min(100, Math.round((todayMins / 120) * 100));
  progressBar.style.width = `${progressPct}%`;
  
  if (todayMins >= 120) {
    pctText.innerHTML = `<span style="color: var(--accent-emerald); font-weight: bold;"><i class="fas fa-star"></i> 完美達標！今日學習 ${todayHrs} 小時</span>`;
    progressBar.style.background = "linear-gradient(90deg, #10b981, #34d399)";
  } else if (todayMins >= 60) {
    pctText.innerHTML = `<span style="color: var(--accent-emerald); font-weight: bold;"><i class="fas fa-check-circle"></i> 已達低標！距離完美還差 ${(120 - todayMins)} 分鐘</span>`;
    progressBar.style.background = "var(--accent-emerald)";
  } else {
    pctText.innerHTML = `距離最低標準 1 小時還差 ${60 - todayMins} 分鐘`;
    progressBar.style.background = "var(--accent-cyan)";
  }
}

// Calculate Streak Days
function calculateStreak() {
  if (logs.length === 0) return 0;

  // Extract unique dates of logs
  const logDates = [...new Set(logs.map(l => l.date))].sort().reverse();
  
  // Get local date representation
  const todayStr = getLocalDateString(new Date());
  
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = getLocalDateString(yesterday);

  // If no logs today and no logs yesterday, streak is broken
  if (!logDates.includes(todayStr) && !logDates.includes(yesterdayStr)) {
    return 0;
  }

  let streak = 0;
  let checkDate = new Date();
  
  // If no log today but there is one yesterday, start checking from yesterday
  if (!logDates.includes(todayStr) && logDates.includes(yesterdayStr)) {
    checkDate = yesterday;
  }

  while (true) {
    const checkDateStr = getLocalDateString(checkDate);
    if (logDates.includes(checkDateStr)) {
      streak++;
      // Go back one day
      checkDate.setDate(checkDate.getDate() - 1);
    } else {
      break;
    }
  }

  return streak;
}

// Render GitHub-Style Contribution Heatmap
function renderHeatmap() {
  const grid = document.getElementById("heatmapGrid");
  if (!grid) return;
  grid.innerHTML = "";

  // Always render exactly the last 364 days (~1 year, 52 weeks)
  const endDate = new Date();
  let startDate = new Date();
  startDate.setDate(endDate.getDate() - 364);

  // Calculate day-of-week offset for row align
  const startDay = isNaN(startDate.getDay()) ? 0 : startDate.getDay(); // 0 is Sunday, 1 is Monday...
  
  // Add empty placeholders for grid alignment so columns represent weeks (Sun-Sat)
  for (let i = 0; i < startDay; i++) {
    const placeholder = document.createElement("div");
    placeholder.className = "heatmap-cell level-0";
    placeholder.style.visibility = "hidden";
    grid.appendChild(placeholder);
  }

  // Map logs by date for efficient lookup
  const dateMap = {};
  logs.forEach(log => {
    if (!dateMap[log.date]) {
      dateMap[log.date] = { input: 0, output: 0, passive: 0 };
    }
    if (log.type === "input") {
      if (log.passive) {
        dateMap[log.date].passive += Number(log.duration);
      } else {
        dateMap[log.date].input += Number(log.duration);
      }
    } else if (log.type === "output") {
      dateMap[log.date].output += Number(log.duration);
    }
  });

  // Calculate total days to render
  const timeDiff = endDate.getTime() - startDate.getTime();
  const totalDays = Math.max(0, Math.floor(timeDiff / (1000 * 3600 * 24)));

  // Render cells from startDate to endDate
  const tempDate = new Date(startDate);
  for (let d = 0; d <= totalDays; d++) {
    const dateStr = getLocalDateString(tempDate);
    const dayLog = dateMap[dateStr] || { input: 0, output: 0, passive: 0 };

    const cell = document.createElement("div");
    cell.className = "heatmap-cell";
    cell.setAttribute("data-date", dateStr);

    // Determine Heatmap Color Level
    let level = 0;
    const totalActiveMins = dayLog.input + dayLog.output;
    const totalPassiveMins = dayLog.passive;

    if (dayLog.input >= 60 && dayLog.output >= 60) {
      level = 4; // Perfect Day (Reached both goals)
    } else if (dayLog.input >= 60 || dayLog.output >= 60 || totalActiveMins >= 90) {
      level = 3; // Reached one side goal or high activity
    } else if (totalActiveMins > 0 && totalActiveMins < 90) {
      level = 2; // Moderate activity
    } else if (totalPassiveMins > 0) {
      level = 1; // Passive background listening only
    } else {
      level = 0; // Empty day
    }

    cell.classList.add(`level-${level}`);
    
    // Formatting tooltip text
    const labelDate = tempDate.toLocaleDateString('zh-TW', { month: 'short', day: 'numeric', year: 'numeric' });
    let tooltip = `${labelDate}: `;
    if (level === 0) {
      tooltip += "無學習紀錄";
    } else {
      const items = [];
      if (dayLog.input > 0) items.push(`輸入 ${dayLog.input} 分鐘`);
      if (dayLog.passive > 0) items.push(`背景聽讀 ${dayLog.passive} 分鐘`);
      if (dayLog.output > 0) items.push(`輸出 ${dayLog.output} 分鐘`);
      tooltip += items.join(", ");
    }
    
    // Custom cursor-following tooltip events and click history modal
    cell.addEventListener("mouseenter", (e) => {
      showTooltip(e, tooltip);
    });
    cell.addEventListener("mousemove", (e) => {
      moveTooltip(e);
    });
    cell.addEventListener("mouseleave", () => {
      hideTooltip();
    });
    cell.addEventListener("click", () => {
      openHistoryModal(dateStr);
    });

    grid.appendChild(cell);
    tempDate.setDate(tempDate.getDate() + 1);
  }

  // On narrow screens, auto-scroll heatmap to the right so recent weeks/today are immediately visible
  const wrapper = grid.parentElement;
  if (wrapper && wrapper.scrollWidth > wrapper.clientWidth) {
    requestAnimationFrame(() => {
      wrapper.scrollLeft = wrapper.scrollWidth;
    });
  }
}

// Render History Log List
function renderHistory() {
  const historyList = document.getElementById("historyList");
  if (!historyList) return;
  historyList.innerHTML = "";

  if (logs.length === 0) {
    historyList.innerHTML = `<div class="text-muted" style="text-align:center; padding: 20px;">尚無學習紀錄，快去新增一筆吧！</div>`;
    return;
  }

  // Sort logs by date descending, then id descending
  const sortedLogs = [...logs].sort((a, b) => {
    if (a.date !== b.date) {
      return new Date(b.date) - new Date(a.date);
    }
    return String(b.id || "").localeCompare(String(a.id || ""));
  });

  // Display top 10 logs in history list
  sortedLogs.slice(0, 10).forEach(log => {
    const item = document.createElement("div");
    item.className = "history-item";

    const badgeClass = log.type === "output" ? "output" : "input";
    const badgeExtra = log.passive ? " passive" : "";
    const badgeText = log.type === "input" ? (log.passive ? "背景" : "輸入") : "輸出";
    
    // Icon representations
    const icon = log.type === "input" ? '<i class="fas fa-headphones"></i>' : '<i class="fas fa-comment"></i>';
    const detailMeta = log.type === "input" ? `來源: ${escapeHtml(log.source)}` : `方式: ${escapeHtml(log.outputType)}`;
    const dateFormatted = new Date(log.date).toLocaleDateString('zh-TW', { month: '2-digit', day: '2-digit' });

    const detailsDiv = document.createElement("div");
    detailsDiv.className = "history-item-details";
    detailsDiv.style.cursor = "pointer";
    detailsDiv.addEventListener("click", () => openHistoryModal(log.date));
    detailsDiv.innerHTML = `
      <span class="badge-log ${badgeClass}${badgeExtra}">${badgeText}</span>
      <h4>${escapeHtml(log.title)}</h4>
      <div class="history-item-meta">
        <span>${icon} ${escapeHtml(log.duration)} 分鐘</span>
        <span><i class="far fa-calendar"></i> ${escapeHtml(dateFormatted)}</span>
        <span><i class="fas fa-info-circle"></i> ${detailMeta}</span>
      </div>
    `;

    const actionsDiv = document.createElement("div");
    actionsDiv.style.cssText = "display: flex; gap: 6px; align-items: center;";

    const aiBtn = document.createElement("button");
    aiBtn.className = "btn-text-only";
    aiBtn.title = "AI 萃取單字";
    aiBtn.style.cssText = "color: var(--accent-cyan); padding: 4px;";
    aiBtn.innerHTML = `<i class="fas fa-magic"></i>`;
    aiBtn.addEventListener("click", (ev) => window.openAiExtractForLog(log.id, ev));

    const delBtn = document.createElement("button");
    delBtn.className = "btn-delete-log";
    delBtn.title = "刪除此紀錄";
    delBtn.style.margin = "0";
    delBtn.innerHTML = `<i class="fas fa-trash-alt"></i>`;
    delBtn.addEventListener("click", () => window.deleteLog(log.id));

    actionsDiv.appendChild(aiBtn);
    actionsDiv.appendChild(delBtn);

    item.appendChild(detailsDiv);
    item.appendChild(actionsDiv);
    historyList.appendChild(item);
  });
}

// Render Anki Vocabulary chips list
function renderVocab() {
  const vocabList = document.getElementById("vocabList");
  const countSpan = document.getElementById("vocabCount");
  if (!vocabList || !countSpan) return;

  vocabList.innerHTML = "";
  countSpan.innerText = vocab.length;

  if (vocab.length === 0) {
    vocabList.innerHTML = `<div class="text-muted" style="font-size:12px; padding: 10px; width:100%; text-align:center;">生字庫為空</div>`;
    return;
  }

  // Display all vocabularies
  vocab.forEach((item, index) => {
    const chip = document.createElement("span");
    chip.className = "vocab-chip";
    chip.title = `${item.definition || "尚未填寫定義"} (${item.source || "自訂"})`;

    const strong = document.createElement("strong");
    strong.textContent = item.word || "";

    const removeSpan = document.createElement("span");
    removeSpan.className = "vocab-chip-remove";
    removeSpan.innerHTML = "&times;";
    removeSpan.addEventListener("click", () => window.deleteVocab(index));

    chip.appendChild(strong);
    chip.appendChild(removeSpan);
    vocabList.appendChild(chip);
  });
}

// Render Checkpoint Milestone Table
function renderCheckpoints() {
  const tbody = document.getElementById("checkpointTableBody");
  if (!tbody) return;
  tbody.innerHTML = "";

  if (checkpoints.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" class="text-muted" style="text-align:center; padding: 20px;">尚無檢核點</td></tr>`;
    return;
  }

  // Sort by date descending
  const sortedCheckpoints = [...checkpoints].sort((a, b) => new Date(b.date) - new Date(a.date));

  sortedCheckpoints.forEach((item) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escapeHtml(item.date)}</td>
      <td>${escapeHtml(item.hours)} h</td>
      <td>${escapeHtml(item.score)}</td>
      <td></td>
    `;
    const delBtn = document.createElement("button");
    delBtn.className = "btn-delete-log";
    delBtn.title = "刪除";
    delBtn.innerHTML = `<i class="fas fa-trash-alt"></i>`;
    delBtn.addEventListener("click", () => window.deleteCheckpoint(item.id));
    tr.lastElementChild.appendChild(delBtn);
    tbody.appendChild(tr);
  });
}

/* ==========================================================================
   Data Logs Form Handlers
   ========================================================================== */
function handleInputLog(e) {
  if (e) e.preventDefault();
  submitInputLog();
}

function submitInputLog() {
  const source = document.getElementById("inputSource").value;
  const durationStr = document.getElementById("inputDuration").value;
  const duration = timeToMins(durationStr);
  const title = document.getElementById("inputTitle").value.trim();
  const passive = document.getElementById("inputPassive").checked;

  if (!duration || Number(duration) <= 0) {
    showToast("請輸入或計時有效的學習時間！", "error");
    return;
  }
  if (!title) {
    showToast("請輸入素材主題！", "error");
    return;
  }

  const logId = "in-" + Date.now();
  const customDateInput = document.getElementById("customLogDate");
  const dateStr = (customDateInput && customDateInput.style.display !== "none" && customDateInput.value) 
    ? customDateInput.value 
    : getLocalDateString(new Date());

  const newLog = {
    id: logId,
    type: "input",
    date: dateStr,
    duration: Number(duration),
    source,
    title,
    passive,
    synced: false
  };

  logs.push(newLog);

  // 處理本次生字
  if (confirmedPendingVocabs && confirmedPendingVocabs.length > 0) {
    let addedVocabCount = 0;
    confirmedPendingVocabs.forEach(item => {
      const sentenceList = item.sentence ? [item.sentence] : [];
      const newVocab = {
        id: "v-" + Date.now() + Math.floor(Math.random() * 1000) + addedVocabCount,
        date: dateStr,
        firstDate: dateStr,
        lastDate: dateStr,
        count: 1,
        word: item.word,
        definition: item.definition,
        sentence: item.sentence || "",
        sentences: sentenceList,
        source: title, // 自動設定為本次學習的素材主題
        synced: false
      };
      vocab.push(newVocab);
      addedVocabCount++;
    });

    vocab = normalizeVocabList(vocab, vocab);
    showToast(`已隨紀錄新增 ${addedVocabCount} 個生字！`, "success");

    // 清空暫存
    confirmedPendingVocabs = [];
    renderPendingVocabChips();
    renderVocab();
  }

  saveData();
  renderStats();
  renderHistory();
  renderHeatmap();

  // Reset Form
  document.getElementById("inputLogForm").reset();
  
  // Clear Drafts
  const inputFields = ["inputSource", "inputDuration", "inputTitle", "inputPassive", "aiVocabInputText"];
  inputFields.forEach(id => localStorage.removeItem('draft_' + id));
  
  // Hide timer alert if visible
  const alertEl = document.getElementById("inputTimerAlert");
  if (alertEl) alertEl.style.display = "none";
  
  // Auto-sync
  syncWithGoogleSheets();
}

function handleOutputLog(e) {
  if (e) e.preventDefault();
  submitOutputLog();
}

function submitOutputLog() {
  const outputType = document.getElementById("outputType").value;
  const durationStr = document.getElementById("outputDuration").value;
  const duration = timeToMins(durationStr);
  const title = document.getElementById("outputTitle").value.trim();
  const ratingEl = document.querySelector('input[name="rating"]:checked');
  const rating = ratingEl ? ratingEl.value : 3;

  if (!duration || Number(duration) <= 0) {
    showToast("請輸入或計時有效的練習時間！", "error");
    return;
  }
  if (!title) {
    showToast("請輸入對話主題！", "error");
    return;
  }

  const logId = "out-" + Date.now();
  const customDateInput = document.getElementById("customLogDate");
  const dateStr = (customDateInput && customDateInput.style.display !== "none" && customDateInput.value) 
    ? customDateInput.value 
    : getLocalDateString(new Date());

  const newLog = {
    id: logId,
    type: "output",
    date: dateStr,
    duration: Number(duration),
    outputType,
    title,
    rating: Number(rating),
    synced: false
  };

  logs.push(newLog);
  saveData();
  renderStats();
  renderHistory();
  renderHeatmap();

  // Reset Form
  document.getElementById("outputLogForm").reset();

  // Clear Drafts
  const outputFields = ["outputType", "outputDuration", "outputTitle"];
  outputFields.forEach(id => localStorage.removeItem('draft_' + id));

  // Hide timer alert
  const alertEl = document.getElementById("outputTimerAlert");
  if (alertEl) alertEl.style.display = "none";

  // Auto-sync
  syncWithGoogleSheets();
}

window.deleteLog = function(id) {
  CustomDialog.confirm("刪除紀錄", "確定要刪除此筆學習紀錄嗎？", (confirmed) => {
    if (confirmed) {
      recordDeleted("logs", id);
      logs = logs.filter(l => l.id !== id);
      saveData();
      renderStats();
      renderHistory();
      renderHeatmap();
      syncWithGoogleSheets();
    }
  });
};

window.deleteVocab = function(index) {
  const target = vocab[index];
  if (!target) return;
  recordDeleted("vocab", target.word);
  vocab.splice(index, 1);
  saveData();
  renderVocab();
  renderFullVocabList();
  syncWithGoogleSheets();
};

/* ==========================================================================
   Anki CSV Exporter
   ========================================================================== */
function exportAnkiCSV() {
  if (vocab.length === 0) {
    showToast("生字庫目前沒有資料可匯出！", "error");
    return;
  }

  // Generate CSV Headers and Rows
  // Anki supports importing comma-separated values: Front, Back, Tags
  let csvContent = "\uFEFF"; // 加入 UTF-8 BOM 避免 Excel 中文亂碼
  csvContent += "Front,Back,Tags\n";

  vocab.forEach(v => {
    const source = escapeHtml(v.source || '沈浸式英文');
    const word = escapeHtml(v.word || '');
    const definition = escapeHtml(v.definition || '');
    const sentenceItems = Array.isArray(v.sentences) && v.sentences.length > 0
      ? v.sentences
      : String(v.sentence || '').split('\n');
    
    // Format sentences
    const sentenceHtml = sentenceItems
      .map(s => String(s || '').trim())
      .filter(s => s.length > 0)
      .map(s => `<div style="margin-bottom: 10px;"><span style="color: #888; margin-right: 10px;">[例]</span>${escapeHtml(s)}</div>`)
      .join('');

    const frontHtml = `
<div style="background-color: #2b2b2b; color: #d4d4d4; font-family: sans-serif; border-radius: 8px 8px 0 0; border: 1px solid #444; border-bottom: none; padding: 20px; max-width: 600px; margin: 0 auto; text-align: left; box-sizing: border-box;">
  <div style="display: flex; justify-content: space-between; font-size: 14px; color: #888; border-bottom: 1px solid #444; padding-bottom: 10px; margin-bottom: 20px;">
    <span>${source}</span>
    <span>🎉 Immersive English</span>
  </div>
  <div style="display: flex; justify-content: space-between; align-items: center;">
    <div style="width: 40px; height: 40px; border-radius: 50%; border: 2px solid #d4d4d4; display: flex; justify-content: center; align-items: center;">
      <div style="width: 0; height: 0; border-top: 10px solid transparent; border-bottom: 10px solid transparent; border-left: 15px solid #d4d4d4; margin-left: 5px;"></div>
    </div>
    <div style="font-size: 48px; color: #fff; font-weight: bold; text-align: center; flex: 1;">${word}</div>
    <div style="font-size: 28px;">🔍</div>
  </div>
</div>
    `.replace(/"/g, '""').replace(/\n/g, '');

    const backHtml = `
<div style="background-color: #2b2b2b; color: #d4d4d4; font-family: sans-serif; border-radius: 0 0 8px 8px; border: 1px solid #444; border-top: 1px solid #444; padding: 20px; max-width: 600px; margin: 0 auto; text-align: left; box-sizing: border-box;">
  <div style="font-size: 20px; line-height: 1.6;">
    ${definition ? `<div style="margin-bottom: 15px;"><span style="color: #888; margin-right: 10px;">[義]</span>${definition}</div>` : ''}
    ${sentenceHtml}
  </div>
</div>
<script>
  setTimeout(function() {
    var hrs = document.querySelectorAll('hr');
    if(hrs) {
      hrs.forEach(function(hr) { hr.style.display = 'none'; });
    }
    document.body.style.backgroundColor = '#2b2b2b';
  }, 0);
</script>
    `.replace(/"/g, '""').replace(/\n/g, '');

    const tag = "Brian_Immersion_Tracker";

    csvContent += `"${frontHtml}","${backHtml}","${tag}"\n`;
  });

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  
  const downloadAnchor = document.createElement("a");
  downloadAnchor.setAttribute("href", url);
  downloadAnchor.setAttribute("download", `anki_english_cards_${getLocalDateString(new Date())}.csv`);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
  
  URL.revokeObjectURL(url);
}

/* ==========================================================================
   Milestones & Checkpoints Modals
   ========================================================================== */
function openCheckpointModal() {
  document.getElementById("checkpointDate").value = getLocalDateString(new Date());
  
  // Calculate total logged hours so far to pre-fill
  let totalMinutes = 0;
  logs.forEach(l => totalMinutes += Number(l.duration));
  const currentHours = (totalMinutes / 60).toFixed(1);
  document.getElementById("checkpointHours").value = currentHours;

  document.getElementById("checkpointModal").classList.add("show");
}

window.closeCheckpointModal = function() {
  document.getElementById("checkpointModal").classList.remove("show");
};

function handleCheckpointAdd(e) {
  e.preventDefault();

  const date = document.getElementById("checkpointDate").value;
  const hours = document.getElementById("checkpointHours").value;
  const score = document.getElementById("checkpointScore").value;
  const notes = document.getElementById("checkpointNotes").value.trim();

  const newCheckpoint = {
    id: "cp-" + Date.now(),
    date,
    hours: Number(hours),
    score: Number(score),
    notes,
    synced: false
  };

  checkpoints.push(newCheckpoint);
  saveData();
  renderCheckpoints();
  
  closeCheckpointModal();
  document.getElementById("checkpointForm").reset();

  // Auto-sync
  syncWithGoogleSheets();
}

window.deleteCheckpoint = function(id) {
  CustomDialog.confirm("刪除檢核點", "確定要刪除此筆里程碑檢核紀錄嗎？", (confirmed) => {
    if (confirmed) {
      recordDeleted("checkpoints", id);
      checkpoints = checkpoints.filter(c => c.id !== id);
      saveData();
      renderStats();
      renderCheckpoints();
      syncWithGoogleSheets();
    }
  });
};

/* ==========================================================================
   JSON Import/Export Local Backup
   ========================================================================== */
function exportLocalBackup() {
  const backupData = {
    logs,
    vocab,
    checkpoints
  };

  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(backupData, null, 2));
  const downloadAnchor = document.createElement("a");
  downloadAnchor.setAttribute("href", dataStr);
  downloadAnchor.setAttribute("download", `english_tracker_backup_${getLocalDateString(new Date())}.json`);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
}

function importLocalBackup(e) {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function(evt) {
    CustomDialog.confirm("警告", "匯入備份將會覆蓋您目前的本地資料，確定要繼續嗎？", (confirmed) => {
      if (confirmed) {
        try {
          const backupData = JSON.parse(evt.target.result);
          if (backupData && backupData.logs) {
            logs = backupData.logs;
            vocab = normalizeVocabList(backupData.vocab || [], vocab);
            checkpoints = backupData.checkpoints || [];
            saveData();
            renderStats();
            renderHistory();
            renderHeatmap();
            renderVocab();
            renderCheckpoints();
            showToast("資料備份匯入成功！", "success");
            syncWithGoogleSheets();
          } else {
            CustomDialog.show({ title: "錯誤", message: "格式錯誤：此檔案不包含合法的學習紀錄備份資料。" });
          }
        } catch (err) {
          CustomDialog.show({ title: "錯誤", message: "讀取檔案失敗：" + err.message });
        }
      }
    });
  };
  reader.readAsText(file);
  // Reset input value to allow triggering change on same file
  e.target.value = "";
}

function clearAllLogs() {
  CustomDialog.confirm("警告", "⚠️ 警告：這將徹底清除您本機與雲端上的所有學習紀錄與單字庫！確定要全部刪除嗎？", (confirmed) => {
    if (confirmed) {
      logs.forEach(l => recordDeleted("logs", l.id));
      vocab.forEach(v => recordDeleted("vocab", v.word));
      checkpoints.forEach(c => recordDeleted("checkpoints", c.id));
      logs = [];
      vocab = [];
      checkpoints = [];
      saveData();
      renderStats();
      renderHistory();
      renderHeatmap();
      renderVocab();
      renderFullVocabList();
      renderCheckpoints();
      showToast("已清空所有紀錄", "success");
      syncWithGoogleSheets();
    }
  });
}

/* ==========================================================================
   Cloudflare Pages Function Sync Integration
   ========================================================================== */
async function syncWithGoogleSheets() {
  const url = "/api/sync";
  const token = localStorage.getItem(SESSION_KEY);

  const syncBtn = document.getElementById("syncNowBtn");
  const originalBtnHtml = syncBtn ? syncBtn.innerHTML : "";

  try {
    if (syncBtn) {
      syncBtn.disabled = true;
      syncBtn.innerHTML = `<i class="fas fa-spinner fa-spin"></i> 同步中...`;
    }

    // Package the full database state + tombstone deletions to push
    const payload = {
      action: "sync",
      logs: logs,
      vocab: vocab,
      checkpoints: checkpoints,
      deletedLogIds: deletedState.logs || [],
      deletedVocabWords: deletedState.vocab || [],
      deletedCheckpointIds: deletedState.checkpoints || []
    };

    const res = await fetch(url, {
      method: "POST",
      headers: getAuthHeaders(token),
      body: JSON.stringify(payload)
    });
    
    if (res.status === 401) {
      showToast("授權已過期或密碼錯誤，請重新登入！", "error");
      localStorage.removeItem(SESSION_KEY);
      setTimeout(() => location.reload(), 1500);
      return;
    }
    
    if (!res.ok) throw new Error(`HTTP ${res.status} 錯誤。伺服器或代理端回傳異常。`);
    
    const responseJson = await res.json();
    if (responseJson.status === "success") {
      // Update local storage with merged & normalized lists
      if (responseJson.logs) {
        logs = responseJson.logs;
        logs.forEach(l => l.synced = true);
      }
      if (responseJson.vocab) {
        vocab = normalizeVocabList(responseJson.vocab, vocab);
        vocab.forEach(v => v.synced = true);
      }
      if (responseJson.checkpoints) {
        checkpoints = responseJson.checkpoints;
        checkpoints.forEach(c => c.synced = true);
      }

      clearDeletedState();
      saveData();
      renderStats();
      renderHeatmap();
      renderHistory();
      renderVocab();
      renderFullVocabList();
      renderCheckpoints();

      showToast("雲端雙向同步完成！", "success");
    } else {
      throw new Error(responseJson.message || "未知伺服器錯誤");
    }
  } catch (error) {
    console.error("Sync Error:", error);
    showToast(`雲端同步失敗！錯誤原因：${error.message}`, "error");
  } finally {
    if (syncBtn) {
      syncBtn.disabled = false;
      syncBtn.innerHTML = originalBtnHtml;
    }
  }
}

function updateSyncStatusText() {
  // Sync status is now handled purely by toast notifications.
  return;
}

/* ==========================================================================
   Helper Utilities
   ========================================================================== */
// Get date represented in "YYYY-MM-DD" local timezone string
function getLocalDateString(date) {
  const offset = date.getTimezoneOffset();
  const localDate = new Date(date.getTime() - (offset * 60 * 1000));
  return localDate.toISOString().split('T')[0];
}

/* ==========================================================================
   4. Immersion Timers / Stopwatch Logic & Zone Overlay
   ========================================================================== */

class TimerManager {
  static getTimerState(type) {
    if (!this.state) this.state = { input: { seconds: 0, interval: null, startTime: null, isPaused: false }, output: { seconds: 0, interval: null, startTime: null, isPaused: false } };
    return this.state[type];
  }

  static toggleUI(type) {
    const manualBox = document.getElementById(`${type}ManualTimeBox`);
    const timerBox = document.getElementById(`${type}TimerBox`);
    const btn = document.getElementById(`toggle${type === 'input' ? 'Input' : 'Output'}TimerBtn`);
    const durationInput = document.getElementById(`${type}Duration`);
    const state = this.getTimerState(type);

    if (timerBox.style.display === "none") {
      manualBox.style.display = "none";
      timerBox.style.display = "flex";
      btn.innerHTML = `<i class="fas fa-keyboard"></i> 手動輸入`;
      durationInput.removeAttribute("required");
    } else {
      if (state.interval) {
        CustomDialog.confirm("警告", "計時器正在運作中，切換模式會中斷計時，確定嗎？", (confirmed) => {
          if (confirmed) {
            this.reset(type);
            this.showManualUI(type);
          }
        });
        return;
      }
      this.showManualUI(type);
    }
  }

  static showManualUI(type) {
    const manualBox = document.getElementById(`${type}ManualTimeBox`);
    const timerBox = document.getElementById(`${type}TimerBox`);
    const btn = document.getElementById(`toggle${type === 'input' ? 'Input' : 'Output'}TimerBtn`);
    const durationInput = document.getElementById(`${type}Duration`);
    manualBox.style.display = "block";
    timerBox.style.display = "none";
    btn.innerHTML = `<i class="fas fa-stopwatch"></i> 啟動計時器`;
    durationInput.setAttribute("required", "required");
  }

  static handleAction(type) {
    const capType = type === 'input' ? 'Input' : 'Output';
    const startBtn = document.getElementById(`start${capType}TimerBtn`);
    const state = this.getTimerState(type);
    
    if (!state.interval) {
      // Start Timer
      state.seconds = 0;
      state.startTime = Date.now();
      state.isPaused = false;
      activeTimerType = type;
      
      const pauseBtn = document.getElementById(`pause${capType}TimerBtn`);
      pauseBtn.style.display = "block";
      pauseBtn.innerHTML = `<i class="fas fa-pause"></i> 暫停`;
      
      const titleField = document.getElementById(`${type}Title`);
      const focusTitle = titleField.value.trim() || (type === 'input' ? "未命名沉浸影片/素材" : "未命名口說對練主題");
      
      const zoneOverlay = document.getElementById("zoneOverlay");
      if (type === 'output') zoneOverlay.classList.add("output-mode");
      else zoneOverlay.classList.remove("output-mode");
      
      document.getElementById("zoneBadgeType").innerText = type === 'input' ? "輸入沉浸中" : "口說輸出中";
      document.getElementById("zoneFocusTitle").innerText = focusTitle;
      
      this.updateDisplay(type);
      
      zoneOverlay.classList.add("show");
      document.getElementById("zoneFloatingBadge").style.display = "none";
      
      startBtn.innerHTML = `<i class="fas fa-stop"></i> 結束沉浸`;
      startBtn.classList.add("active");
      
      document.getElementById(`${type}TimerAlert`).style.display = "none";

      state.interval = setInterval(() => {
        if (state.startTime) {
          state.seconds = Math.floor((Date.now() - state.startTime) / 1000);
        }
        this.updateDisplay(type);
      }, 1000);
    } else {
      // Stop Timer
      clearInterval(state.interval);
      state.interval = null;
      document.getElementById(`pause${capType}TimerBtn`).style.display = "none";
      
      document.getElementById("zoneOverlay").classList.remove("show");
      document.getElementById("zoneFloatingBadge").style.display = "none";
      activeTimerType = null;
      
      const mins = Math.max(1, Math.round(state.seconds / 60));
      document.getElementById(`${type}Duration`).value = minsToTime(mins);
      this.showManualUI(type);
      
      const todayStr = getLocalDateString(new Date());
      const todayLogs = logs.filter(l => l.date === todayStr); // 計算當日所有目標時長
      const todayMins = todayLogs.reduce((sum, l) => sum + l.duration, 0);
      const totalMins = todayMins + mins;
      
      let alertHtml = `<i class="fas fa-info-circle"></i> 本次${type === 'input'?'':'口說'}計時 <strong>${mins}</strong> 分鐘。請填寫完下方資訊後手動新增紀錄。`;
      if (totalMins >= 120) {
        alertHtml += ` <span style="color:var(--accent-emerald);font-weight:bold;margin-left:10px;">🌟 恭喜！加上本次，已達標 2 小時完美目標！</span>`;
      } else if (totalMins >= 60) {
        alertHtml += ` <span style="color:var(--accent-emerald);font-weight:bold;margin-left:10px;">🎉 恭喜！加上本次，已達標 1 小時最低標準！</span>`;
      } else {
        alertHtml += ` <span style="margin-left:10px;">(今日預估累計 ${totalMins} 分鐘，距離 1 小時還差 ${60 - totalMins} 分鐘)</span>`;
      }
      
      const alertEl = document.getElementById(`${type}TimerAlert`);
      alertEl.style.display = "flex";
      alertEl.innerHTML = alertHtml;
      
      this.reset(type);
    }
  }

  static handlePause() {
    if (!activeTimerType) return;
    const type = activeTimerType;
    const capType = type === 'input' ? 'Input' : 'Output';
    const state = this.getTimerState(type);
    const badgeType = type === 'input' ? "輸入沉浸中" : "口說輸出中";
    
    const pauseBtn = document.getElementById(`pause${capType}TimerBtn`);
    const zonePauseBtn = document.getElementById("zonePauseBtn");
    
    if (state.isPaused) {
      state.startTime = Date.now() - (state.seconds * 1000);
      state.isPaused = false;
      state.interval = setInterval(() => {
        state.seconds = Math.floor((Date.now() - state.startTime) / 1000);
        this.updateDisplay(type);
      }, 1000);
      
      pauseBtn.innerHTML = `<i class="fas fa-pause"></i> 暫停`;
      zonePauseBtn.innerHTML = `<i class="fas fa-pause"></i> 暫停`;
      document.getElementById("zoneBadgeType").innerText = badgeType;
    } else {
      clearInterval(state.interval);
      state.isPaused = true;
      pauseBtn.innerHTML = `<i class="fas fa-play"></i> 繼續`;
      zonePauseBtn.innerHTML = `<i class="fas fa-play"></i> 繼續`;
      document.getElementById("zoneBadgeType").innerText = "暫停中";
    }
  }

  static updateDisplay(type) {
    const state = this.getTimerState(type);
    const mins = Math.floor(state.seconds / 60).toString().padStart(2, '0');
    const secs = (state.seconds % 60).toString().padStart(2, '0');
    const timeStr = `${mins}:${secs}`;
    
    document.getElementById(`${type}TimerDisplay`).innerText = timeStr;
    document.getElementById("zoneTimerDisplay").innerText = timeStr;
    document.getElementById("floatingBadgeTimer").innerText = timeStr;
  }

  static reset(type) {
    const state = this.getTimerState(type);
    const capType = type === 'input' ? 'Input' : 'Output';
    
    if (state.interval) {
      clearInterval(state.interval);
      state.interval = null;
    }
    state.seconds = 0;
    state.startTime = null;
    state.isPaused = false;
    
    document.getElementById(`pause${capType}TimerBtn`).style.display = "none";
    this.updateDisplay(type);
    
    const startBtn = document.getElementById(`start${capType}TimerBtn`);
    startBtn.innerHTML = `<i class="fas fa-play"></i> 開始沉浸`;
    startBtn.classList.remove("active");
  }
}

/* ==========================================================================
   5. Interactive Heatmap Tooltip & History Modal
   ========================================================================== */

function showTooltip(e, text) {
  const tooltip = document.getElementById("heatmapTooltip");
  tooltip.innerHTML = text;
  tooltip.style.display = "block";
  moveTooltip(e);
}

function moveTooltip(e) {
  const tooltip = document.getElementById("heatmapTooltip");
  tooltip.style.left = (e.pageX + 10) + "px";
  tooltip.style.top = (e.pageY - 40) + "px";
}

function hideTooltip() {
  const tooltip = document.getElementById("heatmapTooltip");
  tooltip.style.display = "none";
}

function openHistoryModal(dateStr) {
  const modal = document.getElementById("dayHistoryModal");
  document.getElementById("historyModalDate").innerText = dateStr;
  
  // Find data for this specific day
  const dayLogs = logs.filter(l => l.date === dateStr);
  const dayVocabs = vocab.filter(v => v.date === dateStr || v.lastDate === dateStr || v.firstDate === dateStr);
  const dayCps = checkpoints.filter(c => c.date === dateStr);
  
  let html = "";
  
  if (dayLogs.length === 0 && dayVocabs.length === 0 && dayCps.length === 0) {
    html = `<div class="text-muted" style="text-align:center; padding: 20px;">當天無任何學習或里程碑紀錄。</div>`;
  } else {
    // Render Logs
    if (dayLogs.length > 0) {
      html += `<h5 style="margin-top:0; margin-bottom:10px; font-weight:600; color:var(--accent-cyan); border-color:var(--accent-cyan);"><i class="fas fa-book-open"></i> 學習紀錄</h5>`;
      html += `<div style="display:flex; flex-direction:column; gap:10px; margin-bottom:20px;">`;
      dayLogs.forEach(log => {
        const isInput = log.type === "input";
        const icon = isInput ? `<i class="fas fa-sign-in-alt text-cyan"></i>` : `<i class="fas fa-sign-out-alt text-emerald"></i>`;
        const typeLabel = isInput ? `輸入 (${escapeHtml(log.source)})` : `輸出 (${escapeHtml(log.outputType)})`;
        const passiveLabel = isInput && log.passive ? ` <span class="badge" style="background:#edf2f7; color:#4a5568; font-size:10px; padding:2px 6px; border-radius:4px; margin-left:5px;">被動聽讀</span>` : "";
        
        let detailHtml = "";
        if (!isInput && log.rating) {
          const rating = Math.max(0, Math.min(5, Number(log.rating) || 0));
          detailHtml += `<span style="color:#eab308; margin-left:10px;">${"★".repeat(rating)}${"☆".repeat(5 - rating)}</span>`;
        }
        
        html += `
          <div style="background:#f8fafc; border:1px solid var(--border-color); border-radius:8px; padding:10px; font-size:13px; color:var(--text-primary);">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
              <strong>${icon} ${typeLabel}${passiveLabel}</strong>
              <span class="text-muted" style="font-size:11px;">${escapeHtml(log.duration)} 分鐘</span>
            </div>
            <div style="color:var(--text-secondary);">${escapeHtml(log.title)}${detailHtml}</div>
          </div>
        `;
      });
      html += `</div>`;
    }
    
    // Render Vocab
    if (dayVocabs.length > 0) {
      html += `<h5 style="margin-bottom:10px; font-weight:600; color:var(--accent-emerald); border-color:var(--accent-emerald);"><i class="fas fa-brain"></i> 新增生字</h5>`;
      html += `<div style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:20px;">`;
      dayVocabs.forEach(v => {
        html += `
          <div style="background:var(--accent-emerald-glow); border:1px solid rgba(44,62,80,0.15); border-radius:20px; padding:4px 12px; font-size:12px; display:inline-flex; align-items:center; gap:6px; color:var(--text-primary);">
            <strong>${escapeHtml(v.word)}</strong>: <span style="font-size:11px; color:var(--text-secondary);">${escapeHtml(v.definition || '未填寫定義')}</span>
          </div>
        `;
      });
      html += `</div>`;
    }
    
    // Render Checkpoints
    if (dayCps.length > 0) {
      html += `<h5 style="margin-bottom:10px; font-weight:600; color:var(--accent-blue); border-color:var(--accent-blue);"><i class="fas fa-flag"></i> 里程碑紀錄</h5>`;
      html += `<div style="display:flex; flex-direction:column; gap:10px;">`;
      dayCps.forEach(cp => {
        html += `
          <div style="background:#eff6ff; border:1px solid rgba(59,130,246,0.15); border-radius:8px; padding:10px; font-size:13px; color:var(--text-primary);">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
              <strong><i class="fas fa-trophy text-orange"></i> 測驗/自評成績: ${escapeHtml(cp.score)} 分</strong>
              <span class="text-muted" style="font-size:11px;">累計 ${escapeHtml(cp.hours)} 小時</span>
            </div>
            <div style="color:var(--text-secondary); font-style:italic;">"${escapeHtml(cp.notes || '無備註')}"</div>
          </div>
        `;
      });
      html += `</div>`;
    }
  }
  
  document.getElementById("historyModalContent").innerHTML = html;
  modal.classList.add("show");
}

function closeHistoryModal() {
  document.getElementById("dayHistoryModal").classList.remove("show");
}

function handleVisibilityChange() {
  if (document.visibilityState === "visible" && activeTimerType) {
    const state = TimerManager.getTimerState(activeTimerType);
    if (state.startTime && !state.isPaused) {
      state.seconds = Math.floor((Date.now() - state.startTime) / 1000);
      TimerManager.updateDisplay(activeTimerType);
    }
  }
}

/* ==========================================================================
   AI Vocab Extraction & Review Modal
   ========================================================================== */
let pendingAiVocabList = [];
let confirmedPendingVocabs = [];
let activeHistoryLogForAi = null; // Track which historical log is being extracted for

let aiExtractAbortController = null;

window.openAiExtractForLog = function(logId, event) {
  event.stopPropagation();
  const log = logs.find(l => l.id === logId);
  if (!log) return;
  
  activeHistoryLogForAi = log;
  
  CustomDialog.show({
    title: "AI 萃取專屬單字",
    message: `請貼上與「${log.title}」相關的英文文章或對話，系統將自動為您萃取單字，並記錄來源為此事件：`,
    inputs: [
      { label: "英文內容", placeholder: "貼上內文...", type: "textarea" }
    ],
    confirmText: "開始萃取",
    onConfirm: (values) => {
      const text = values[0]?.trim();
      if (!text) return;
      triggerAiExtraction(text);
    }
  });
};

document.getElementById("aiExtractVocabBtn").addEventListener("click", () => {
  const textInput = document.getElementById("aiVocabInputText");
  const text = textInput.value.trim();
  const btn = document.getElementById("aiExtractVocabBtn");

  if (!text) {
    showToast("請先貼上英文文章、對話或字幕！", "error");
    return;
  }
  
  activeHistoryLogForAi = null; // Normal flow, not attached to history yet
  triggerAiExtraction(text, btn);
});

async function triggerAiExtraction(text, btnElement = null) {
  aiExtractAbortController = new AbortController();
  const signal = aiExtractAbortController.signal;

  const modal = document.getElementById("aiExtractProgressModal");
  if (modal) modal.classList.add("show");
  
  const timerDisplay = document.getElementById("aiExtractTimerDisplay");
  const cancelBtn = document.getElementById("cancelAiExtractBtn");
  if (cancelBtn) cancelBtn.style.display = "none";
  if (timerDisplay) timerDisplay.innerText = "0s";
  
  let seconds = 0;
  const timerInterval = setInterval(() => {
    seconds++;
    if (timerDisplay) timerDisplay.innerText = seconds + "s";
    if (seconds >= 10 && cancelBtn) {
      cancelBtn.style.display = "block";
    }
  }, 1000);

  let originalHtml = "";
  if (btnElement) {
    originalHtml = btnElement.innerHTML;
    btnElement.disabled = true;
    btnElement.innerHTML = `<i class="fas fa-spinner fa-spin"></i> AI 萃取中...`;
  }

  try {
    const token = localStorage.getItem(SESSION_KEY);
    const res = await fetch("/api/extract-vocab", {
      method: "POST",
      headers: getAuthHeaders(token),
      body: JSON.stringify({ text }),
      signal
    });

    if (res.status === 401) {
      showToast("登入已過期，請重新登入", "error");
      localStorage.removeItem(SESSION_KEY);
      setTimeout(() => location.reload(), 1500);
      return;
    }

    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || "未知錯誤");
    }

    const data = await res.json();
    if (data.status === "success" && data.vocab && data.vocab.length > 0) {
      pendingAiVocabList = data.vocab;
      renderVocabReviewModal(pendingAiVocabList);
      document.getElementById("vocabReviewModal").classList.add("show");
    } else {
      showToast("AI 無法萃取出任何單字，請嘗試提供更多上下文。", "info");
    }
  } catch (err) {
    if (err.name === 'AbortError') {
      showToast("已取消 AI 萃取。", "info");
    } else {
      showToast("AI 萃取失敗：" + err.message, "error");
    }
  } finally {
    clearInterval(timerInterval);
    if (modal) modal.classList.remove("show");
    if (btnElement) {
      btnElement.disabled = false;
      btnElement.innerHTML = originalHtml;
    }
  }
}

document.getElementById("cancelAiExtractBtn")?.addEventListener("click", () => {
  if (aiExtractAbortController) {
    aiExtractAbortController.abort();
  }
});


function renderVocabReviewModal(vocabItems) {
  const listContainer = document.getElementById("vocabReviewList");
  listContainer.innerHTML = "";

  vocabItems.forEach((item, index) => {
    const defaultDef = `${item.pos || ''} ${item.chinese || ''}`.trim();
    const sentence = item.sentence || "";
    
    const div = document.createElement("div");
    div.className = "vocab-review-item";
    div.style.flexDirection = "column";
    div.style.alignItems = "flex-start";
    div.style.gap = "10px";
    div.innerHTML = `
      <div style="display:flex; width: 100%; align-items:center; gap: 10px;">
        <input type="checkbox" id="review_check_${index}" checked>
        <label for="review_check_${index}" style="min-width: 120px; font-weight: bold; margin-bottom: 0; color:var(--text-primary); font-size:16px;">${escapeHtml(item.word)}</label>
        <input type="text" id="review_def_${index}" value="${escapeHtml(defaultDef)}" style="flex:1;">
      </div>
      ${sentence ? `<div style="display:flex; width: 100%; align-items:center; gap: 10px; margin-top: 5px;">
          <span style="font-size: 13px; color: var(--text-secondary); white-space: nowrap;">例句:</span>
          <input type="text" id="review_sent_${index}" value="${escapeHtml(sentence)}" style="flex:1; font-size: 13px; padding: 4px 8px; border: 1px solid var(--border-color); border-radius: 4px;">
      </div>` : ''}
    `;
    listContainer.appendChild(div);
  });
}

document.getElementById("confirmVocabBtn").addEventListener("click", () => {
  let addedCount = 0;
  pendingAiVocabList.forEach((item, index) => {
    const checkbox = document.getElementById(`review_check_${index}`);
    if (checkbox && checkbox.checked) {
      const word = item.word;
      const def = document.getElementById(`review_def_${index}`).value.trim();
      const sentInput = document.getElementById(`review_sent_${index}`);
      const sentence = sentInput ? sentInput.value.trim() : (item.sentence || "");
      
      confirmedPendingVocabs.push({
        word: word,
        definition: def,
        sentence: sentence
      });
      addedCount++;
    }
  });

  if (addedCount > 0) {
    if (activeHistoryLogForAi) {
      // Historical extraction: push directly to vocab array
      confirmedPendingVocabs.forEach(item => {
        const sentenceList = item.sentence ? [item.sentence] : [];
        vocab.push({
          id: "voc-" + Date.now() + Math.floor(Math.random() * 1000),
          word: item.word,
          definition: item.definition,
          sentence: item.sentence,
          sentences: sentenceList,
          count: 1,
          source: (activeHistoryLogForAi.type === "input" ? "輸入學習: " : "輸出練習: ") + activeHistoryLogForAi.title,
          date: activeHistoryLogForAi.date,
          firstDate: activeHistoryLogForAi.date,
          lastDate: activeHistoryLogForAi.date,
          synced: false
        });
      });
      vocab = normalizeVocabList(vocab, vocab);
      confirmedPendingVocabs = []; // clear it since we saved directly
      saveData();
      renderVocab();
      renderFullVocabList();
      syncWithGoogleSheets();
      showToast(`已成功萃取 ${addedCount} 個單字並存入單字庫！`, "success");
    } else {
      // Normal extraction: save in pending queue for new log
      showToast(`已保留 ${addedCount} 個單字，將隨紀錄一起存入！`, "success");
      document.getElementById("aiVocabInputText").value = "";
      renderPendingVocabChips();
    }
  }
  
  closeVocabReviewModal();
});

// AI 補全 (Enrichment)
document.getElementById("enrichVocabBtn")?.addEventListener("click", async () => {
  const selectedWords = [];
  pendingAiVocabList.forEach((item, index) => {
    const checkbox = document.getElementById(`review_check_${index}`);
    if (checkbox && checkbox.checked) {
      selectedWords.push({ index, word: item.word });
    }
  });

  if (selectedWords.length === 0) {
    showToast("請至少勾選一個單字以進行 AI 補全", "info");
    return;
  }

  const btn = document.getElementById("enrichVocabBtn");
  const originalHtml = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = `<i class="fas fa-spinner fa-spin"></i> 補全中...`;

  try {
    const contextText = document.getElementById("aiVocabInputText")?.value || "";
    const token = localStorage.getItem(SESSION_KEY);
    
    // Process words in parallel or one big request
    const wordQuery = selectedWords.map(w => w.word).join(", ");
    const res = await fetch("/api/extract-vocab", {
      method: "POST",
      headers: getAuthHeaders(token),
      body: JSON.stringify({ mode: "enrich", word: wordQuery, context: contextText })
    });

    if (!res.ok) throw new Error("AI 補全失敗");
    
    const data = await res.json();
    if (data.status === "success" && data.vocab) {
      data.vocab.forEach(enriched => {
        // Find the index in our selected list
        const match = selectedWords.find(w => w.word.toLowerCase() === enriched.word.toLowerCase());
        if (match) {
          const idx = match.index;
          document.getElementById(`review_def_${idx}`).value = `${enriched.pos || ''} ${enriched.chinese || ''}`.trim();
          const sentInput = document.getElementById(`review_sent_${idx}`);
          if (sentInput) sentInput.value = enriched.sentence || "";
        }
      });
      showToast("AI 補全完成！", "success");
    }
  } catch (err) {
    showToast("AI 補全發生錯誤：" + err.message, "error");
  } finally {
    btn.disabled = false;
    btn.innerHTML = originalHtml;
  }
});

window.closeVocabReviewModal = function() {
  document.getElementById("vocabReviewModal").classList.remove("show");
};

function renderPendingVocabChips() {
  const container = document.getElementById("pendingVocabContainer");
  const chipsDiv = document.getElementById("pendingVocabChips");
  
  if (confirmedPendingVocabs.length === 0) {
    container.style.display = "none";
    chipsDiv.innerHTML = "";
    return;
  }
  
  container.style.display = "block";
  chipsDiv.innerHTML = "";
  
  confirmedPendingVocabs.forEach((item, index) => {
    const chip = document.createElement("span");
    chip.className = "vocab-chip";
    chip.style.background = "var(--accent-emerald-glow)";
    chip.style.borderColor = "var(--accent-emerald)";
    chip.title = item.definition || "";

    const strong = document.createElement("strong");
    strong.textContent = item.word || "";

    const editSpan = document.createElement("span");
    editSpan.className = "vocab-chip-edit";
    editSpan.style.cssText = "color:var(--text-secondary); cursor: pointer; font-size: 10px; margin-left: 4px;";
    editSpan.innerHTML = `<i class="fas fa-edit"></i>`;
    editSpan.addEventListener("click", () => window.editPendingVocab(index));

    const removeSpan = document.createElement("span");
    removeSpan.className = "vocab-chip-remove";
    removeSpan.style.cssText = "color:var(--text-secondary); cursor: pointer; margin-left: 4px;";
    removeSpan.innerHTML = "&times;";
    removeSpan.addEventListener("click", () => window.removePendingVocab(index));

    chip.appendChild(strong);
    chip.appendChild(editSpan);
    chip.appendChild(removeSpan);
    chipsDiv.appendChild(chip);
  });
}

window.removePendingVocab = function(index) {
  confirmedPendingVocabs.splice(index, 1);
  renderPendingVocabChips();
};

// ==========================================
// Utils
// ==========================================
function timeToMins(timeStr) {
  if (!timeStr) return 0;
  const parts = timeStr.split(':');
  if (parts.length !== 2) return 0;
  const h = parseInt(parts[0], 10) || 0;
  const m = parseInt(parts[1], 10) || 0;
  return (h * 60) + m;
}

function minsToTime(totalMins) {
  if (isNaN(totalMins) || totalMins < 0) return "00:00";
  const h = Math.floor(totalMins / 60).toString().padStart(2, '0');
  const m = (totalMins % 60).toString().padStart(2, '0');
  return `${h}:${m}`;
}

// ==========================================
// Enhancements: Form Persistence, Quiz, Lib
// ==========================================
(function initEnhancements() {
  // 1. Custom Log Date
  const dateBtn = document.getElementById("toggleCustomDateBtn");
  const dateInput = document.getElementById("customLogDate");
  if (dateBtn && dateInput) {
    dateInput.value = getLocalDateString(new Date());
    dateBtn.addEventListener("click", () => {
      if (dateInput.style.display === "none") {
        dateInput.style.display = "inline-block";
      } else {
        dateInput.style.display = "none";
        dateInput.value = getLocalDateString(new Date()); // Reset
      }
    });
  }

  // 2. Form Persistence
  const formFields = ["inputSource", "inputDuration", "inputTitle", "aiVocabInputText", "outputType", "outputDuration", "outputTitle"];
  formFields.forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      const saved = localStorage.getItem('draft_' + id);
      if (saved) el.value = saved;
      el.addEventListener("input", () => localStorage.setItem('draft_' + id, el.value));
    }
  });

  const checkbox = document.getElementById("inputPassive");
  if (checkbox) {
    const saved = localStorage.getItem('draft_inputPassive');
    if (saved === 'true') checkbox.checked = true;
    checkbox.addEventListener("change", () => localStorage.setItem('draft_inputPassive', checkbox.checked));
  }

  // 3. Vocab Library UI bindings
  document.getElementById("openVocabLibraryBtn")?.addEventListener("click", () => {
    document.getElementById("vocabLibraryModal").classList.add("show");
    renderFullVocabList();
  });
  
  document.getElementById("vocabSearchInput")?.addEventListener("input", renderFullVocabList);

  window.closeVocabLibraryModal = function() {
    document.getElementById("vocabLibraryModal").classList.remove("show");
  };

  document.getElementById("manualAddVocabLibBtn")?.addEventListener("click", () => {
    CustomDialog.show({
      title: "新增單字",
      inputs: [
        { label: "英文單字", placeholder: "例如: apple" },
        { label: "中文解釋", placeholder: "例如: 蘋果" },
        { label: "例句 (選填)", placeholder: "例如: I eat an apple." }
      ],
      onConfirm: (values) => {
        const word = values[0]?.trim();
        if (!word) return;
        const meaning = values[1]?.trim() || "";
        const sentence = values[2]?.trim() || "";
        const todayStr = getLocalDateString(new Date());
        
        vocab.push({
          id: "v-" + Date.now(),
          date: todayStr,
          firstDate: todayStr,
          lastDate: todayStr,
          count: 1,
          word: word,
          definition: meaning,
          sentence: sentence,
          sentences: sentence ? [sentence] : [],
          source: "Manual",
          synced: false
        });
        vocab = normalizeVocabList(vocab, vocab);
        saveData();
        renderVocab();
        renderFullVocabList();
        showToast("單字已新增至單字庫", "success");
        syncWithGoogleSheets();
      }
    });
  });

  // 4. Pending Vocab Edit & Add
  window.editPendingVocab = function(index) {
    const item = confirmedPendingVocabs[index];
    if (!item) return;
    CustomDialog.show({
      title: "編輯單字",
      inputs: [
        { label: "英文單字", value: item.word },
        { label: "中文解釋", value: item.definition }
      ],
      onConfirm: (values) => {
        const newWord = values[0]?.trim();
        if (!newWord) return;
        item.word = newWord;
        item.definition = values[1]?.trim() || "";
        renderPendingVocabChips();
      }
    });
  };

  document.getElementById("addPendingVocabBtn")?.addEventListener("click", () => {
    CustomDialog.show({
      title: "加入待寫入單字",
      inputs: [
        { label: "英文單字", placeholder: "例如: banana" },
        { label: "中文解釋", placeholder: "例如: 香蕉" }
      ],
      onConfirm: (values) => {
        const word = values[0]?.trim();
        if (!word) return;
        confirmedPendingVocabs.push({ word: word, definition: values[1]?.trim() || "", sentence: "" });
        renderPendingVocabChips();
      }
    });
  });

  // 5. Daily Quiz Setup
  checkDailyQuizState();
  document.getElementById("startQuizBtn")?.addEventListener("click", startDailyQuiz);
})();

// ==========================================
// Daily Quiz Logic
// ==========================================
let currentQuizIndex = 0;
let currentQuizScore = 0;
let currentQuizQuestions = [];

function checkDailyQuizState() {
  const badge = document.getElementById("quizStatusBadge");
  const startBtn = document.getElementById("startQuizBtn");
  const today = getLocalDateString(new Date());
  
  let savedState = {};
  try {
    savedState = JSON.parse(localStorage.getItem("dailyQuizState")) || {};
  } catch (e) {
    savedState = {};
  }
  
  if (savedState.date === today && savedState.completed) {
    if (badge) {
      badge.innerText = "今日已完成";
      badge.style.background = "rgba(16, 185, 129, 0.2)";
      badge.style.color = "#10b981";
    }
    if (startBtn) startBtn.disabled = true;
  }
}

function startDailyQuiz() {
  if (vocab.length < 5) {
    showToast("單字庫中少於 5 個單字，無法進行測驗！請先多多累積單字喔！", "error");
    return;
  }

  // Randomly select 5 words
  const shuffledVocab = [...vocab].sort(() => 0.5 - Math.random());
  const selectedVocab = shuffledVocab.slice(0, 5);
  
  currentQuizQuestions = selectedVocab.map(v => {
    // Generate 3 distractors (compare by word as well as id so synced items never collide)
    const distractors = [...vocab]
      .filter(dist => dist.id !== v.id && (dist.word || "").toLowerCase() !== (v.word || "").toLowerCase())
      .sort(() => 0.5 - Math.random())
      .slice(0, 3);
    const options = [v.definition, ...distractors.map(d => d.definition)];
    const genericDistractors = [
      "v. 放棄、遺棄", "n. 過程、進程", "adj. 重要的、關鍵的", "adv. 經常地、頻繁地",
      "n. 機會、時機", "v. 建立、創立", "adj. 複雜的、錯綜的", "n. 發展、進步",
      "v. 包含、包括", "adj. 明顯的、顯著的", "n. 影響、作用", "v. 提供、供應",
      "n. 環境、周遭", "adj. 傳統的、慣例的", "v. 考慮、思考", "n. 系統、制度"
    ];
    // Ensure unique options if possible, fallback to generic if definition is empty
    const uniqueOptions = [...new Set(options.map(opt => opt || ""))].filter(o => o !== "");
    
    // Always ensure the correct answer is in the set
    if (!uniqueOptions.includes(v.definition || "(無定義)")) {
      uniqueOptions.unshift(v.definition || "(無定義)");
    }

    let genericIdx = 0;
    while (uniqueOptions.length < 4) {
      const fallback = genericDistractors[genericIdx % genericDistractors.length];
      if (!uniqueOptions.includes(fallback)) {
        uniqueOptions.push(fallback);
      }
      genericIdx++;
    }
    const finalOptions = uniqueOptions.slice(0, 4).sort(() => 0.5 - Math.random());
    
    return {
      word: v.word,
      correct: v.definition || "(無定義)",
      options: finalOptions
    };
  });

  currentQuizIndex = 0;
  currentQuizScore = 0;
  document.getElementById("startQuizBtn").style.display = "none";
  document.getElementById("quizContainer").style.display = "block";
  document.getElementById("quizIntroText").style.display = "none";
  
  renderQuizQuestion();
}

function renderQuizQuestion() {
  if (currentQuizIndex >= currentQuizQuestions.length) {
    finishDailyQuiz();
    return;
  }

  const q = currentQuizQuestions[currentQuizIndex];
  document.getElementById("quizCurrentQ").innerText = currentQuizIndex + 1;
  document.getElementById("quizQuestionText").innerText = q.word;
  
  const optsContainer = document.getElementById("quizOptionsContainer");
  optsContainer.innerHTML = "";
  
  q.options.forEach(opt => {
    const btn = document.createElement("button");
    btn.className = "quiz-option-btn";
    btn.innerText = opt;
    btn.onclick = () => handleQuizAnswer(btn, opt, q.correct);
    optsContainer.appendChild(btn);
  });
}

function handleQuizAnswer(btn, selected, correct) {
  const allBtns = document.querySelectorAll(".quiz-option-btn");
  allBtns.forEach(b => b.disabled = true);
  
  if (selected === correct) {
    currentQuizScore++;
    btn.classList.add("correct");
  } else {
    btn.classList.add("wrong");
    // highlight correct
    allBtns.forEach(b => {
      if (b.innerText === correct) b.classList.add("correct");
    });
  }
  
  setTimeout(() => {
    currentQuizIndex++;
    renderQuizQuestion();
  }, 1000);
}

function finishDailyQuiz() {
  document.getElementById("quizContainer").style.display = "none";
  document.getElementById("quizIntroText").style.display = "block";
  document.getElementById("quizIntroText").innerText = `恭喜完成今日的 ${currentQuizQuestions.length} 題單字測驗！答對 ${currentQuizScore} / ${currentQuizQuestions.length} 題。`;
  
  const today = getLocalDateString(new Date());
  localStorage.setItem("dailyQuizState", JSON.stringify({ date: today, completed: true, score: currentQuizScore }));
  checkDailyQuizState();
}

// ==========================================
// Vocab Library Logic
// ==========================================
function renderFullVocabList() {
  const container = document.getElementById("fullVocabList");
  if (!container) return;
  
  const searchInput = document.getElementById("vocabSearchInput");
  const searchTxt = ((searchInput && searchInput.value) || "").toLowerCase();
  container.innerHTML = "";
  
  const filtered = vocab.filter(v => 
    (v.word && v.word.toLowerCase().includes(searchTxt)) || 
    (v.definition && v.definition.toLowerCase().includes(searchTxt))
  );
  
  if (filtered.length === 0) {
    container.innerHTML = `<div class="text-muted" style="text-align:center; padding:20px;">找不到符合的單字</div>`;
    return;
  }
  
  filtered
    .sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0))
    .forEach(v => {
      const div = document.createElement("div");
      div.style.background = "#f8fafc";
      div.style.border = "1px solid var(--border-color)";
      div.style.borderRadius = "8px";
      div.style.padding = "12px 16px";
      div.style.display = "flex";
      div.style.flexDirection = "column";
      div.style.gap = "6px";

      const sentencePreview = v.sentence || (Array.isArray(v.sentences) ? v.sentences.join(" / ") : "");

      div.innerHTML = `
        <div style="display:flex; justify-content: space-between; align-items: flex-start;">
          <h4 style="color:var(--accent-cyan); margin:0; font-size: 16px;">${escapeHtml(v.word)}</h4>
          <div class="vocab-item-actions"></div>
        </div>
        <div style="font-size: 14px; font-weight: 500;">${escapeHtml(v.definition || '(無定義)')}</div>
        ${sentencePreview ? `<div style="font-size: 12px; color: var(--text-secondary); background: rgba(0,0,0,0.03); padding: 6px; border-radius: 4px;"><em>"${escapeHtml(sentencePreview)}"</em></div>` : ''}
        <div style="font-size: 11px; color: var(--text-muted); text-align: right; margin-top: 4px;">來源: ${escapeHtml(v.source || '手動加入')} | ${escapeHtml(v.date || '')}</div>
      `;

      const actionsEl = div.querySelector(".vocab-item-actions");
      const editBtn = document.createElement("button");
      editBtn.className = "btn-text-only";
      editBtn.style.padding = "4px";
      editBtn.title = "編輯單字";
      editBtn.innerHTML = `<i class="fas fa-edit"></i>`;
      editBtn.addEventListener("click", () => window.editVocabLib(v.id));

      const delBtn = document.createElement("button");
      delBtn.className = "btn-text-only";
      delBtn.style.padding = "4px";
      delBtn.title = "刪除單字";
      delBtn.innerHTML = `<i class="fas fa-trash-alt"></i>`;
      delBtn.addEventListener("click", () => window.deleteVocabLib(v.id));

      actionsEl.appendChild(editBtn);
      actionsEl.appendChild(delBtn);
      container.appendChild(div);
    });
}

window.editVocabLib = function(id) {
  const v = vocab.find(x => x.id === id);
  if (!v) return;
  
  CustomDialog.show({
    title: "編輯單字庫",
    inputs: [
      { label: "英文單字", value: v.word },
      { label: "中文解釋", value: v.definition },
      { label: "例句", value: v.sentence || (Array.isArray(v.sentences) ? v.sentences.join("\n") : "") }
    ],
    onConfirm: (values) => {
      const newWord = values[0]?.trim();
      if (!newWord) return;
      if (newWord.toLowerCase() !== (v.word || "").toLowerCase()) {
        recordDeleted("vocab", v.word);
      }
      const newSentence = values[2]?.trim() || "";
      v.word = newWord;
      v.definition = values[1]?.trim() || "";
      v.sentence = newSentence;
      v.sentences = newSentence ? newSentence.split("\n").map(s => s.trim()).filter(Boolean) : [];
      v.synced = false;
      saveData();
      renderVocab();
      renderFullVocabList();
      showToast("單字已更新", "success");
      syncWithGoogleSheets();
    }
  });
};

window.deleteVocabLib = function(id) {
  const target = vocab.find(x => x.id === id);
  if (!target) return;
  CustomDialog.confirm("刪除單字", `確定要刪除「${target.word}」嗎？`, (confirmed) => {
    if (confirmed) {
      recordDeleted("vocab", target.word);
      vocab = vocab.filter(x => x.id !== id);
      saveData();
      renderVocab();
      renderFullVocabList();
      syncWithGoogleSheets();
    }
  });
};
