/**
 * Google Apps Script - 英文沉浸式學習紀錄器 後端同步服務
 *
 * 部署指南：
 * 1. 在您的 Google 雲端硬碟建立一個新的「Google 試算表」(Spreadsheet)。
 * 2. 點擊頂部選單的「擴充功能」->「Apps Script」。
 * 3. 清空編輯器預設程式碼，並將此檔案內容完整複製貼上。
 * 4. (建議安全強化) 在「專案設定」->「指令碼屬性」新增 `GAS_SECRET`，並與 Cloudflare 環境變數 `GAS_SECRET` 設為相同值。
 * 5. 點擊右上角「部署」->「新增部署」（或管理部署 -> 新版本）：
 *    - 類型：網頁應用程式 (Web App)
 *    - 執行身分：我
 *    - 誰有權限存取：任何人 (Anyone)
 */

function jsonOutput(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  var hasLock = false;
  try {
    var jsonString = e && e.postData ? e.postData.contents : "";
    var data = JSON.parse(jsonString);

    // 可選的共用密鑰驗證（若在 Script Properties 設定了 GAS_SECRET 則強制檢查）
    var expectedSecret = PropertiesService.getScriptProperties().getProperty("GAS_SECRET");
    if (expectedSecret && data.secret !== expectedSecret) {
      return jsonOutput({
        status: "error",
        message: "Unauthorized GAS request"
      });
    }

    hasLock = lock.tryLock(15000);
    if (!hasLock) {
      return jsonOutput({
        status: "error",
        message: "伺服器正在處理其他同步請求，請稍後再試"
      });
    }

    if (data.action === "login_log") {
      var ssLogin = SpreadsheetApp.getActiveSpreadsheet();
      var sheetName = "登入紀錄 (Login_Logs)";
      var sheet = ssLogin.getSheetByName(sheetName);
      if (!sheet) {
        sheet = ssLogin.insertSheet(sheetName);
        sheet.appendRow(["時間", "IP 位址", "裝置與瀏覽器 (User-Agent)", "狀態"]);
        sheet.getRange(1, 1, 1, 4).setFontWeight("bold").setBackground("#f3f4f6");
        sheet.setColumnWidth(1, 180);
        sheet.setColumnWidth(2, 150);
        sheet.setColumnWidth(3, 500);
      }
      sheet.appendRow([data.timestamp, data.ip, data.userAgent, data.status]);

      return jsonOutput({
        status: "success",
        message: "Login logged"
      });
    }

    if (data.action !== "sync") {
      return jsonOutput({
        status: "error",
        message: "Invalid action"
      });
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();

    // 1. 同步「學習紀錄 (Logs)」
    var mergedLogs = syncLogsSheet(ss, data.logs || [], data.deletedLogIds || []);

    // 2. 同步「生字庫 (Vocabulary)」
    var mergedVocab = syncVocabSheet(ss, data.vocab || [], data.deletedVocabWords || []);

    // 3. 同步「里程碑 (Checkpoints)」
    var mergedCheckpoints = syncCheckpointsSheet(ss, data.checkpoints || [], data.deletedCheckpointIds || []);

    return jsonOutput({
      status: "success",
      message: "Sync completed successfully",
      logs: mergedLogs,
      vocab: mergedVocab,
      checkpoints: mergedCheckpoints
    });
  } catch (error) {
    return jsonOutput({
      status: "error",
      message: error.toString()
    });
  } finally {
    if (hasLock) {
      lock.releaseLock();
    }
  }
}

function getSheetData(ss, sheetName, headers) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
    sheet.appendRow(headers);
    return { sheet: sheet, headers: headers, rows: [] };
  }
  var lastRow = sheet.getLastRow();
  var lastCol = Math.max(sheet.getLastColumn(), headers.length);

  var actualHeaders = [];
  if (lastRow >= 1) {
    actualHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  } else {
    sheet.appendRow(headers);
    actualHeaders = headers;
  }

  if (lastRow <= 1) {
    return { sheet: sheet, headers: actualHeaders, rows: [] };
  }
  var values = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
  return { sheet: sheet, headers: actualHeaders, rows: values };
}

function formatDate(dateVal) {
  if (!dateVal) return "";
  if (dateVal instanceof Date) {
    var y = dateVal.getFullYear();
    var m = ("0" + (dateVal.getMonth() + 1)).slice(-2);
    var d = ("0" + dateVal.getDate()).slice(-2);
    return y + "-" + m + "-" + d;
  }
  var str = dateVal.toString().trim();
  if (str === "NaN-aN-aN" || str === "1899-12-31" || str === "1970-01-01" || str.indexOf("NaN") !== -1 || str.indexOf("GMT") !== -1) return "";
  if (str.length >= 10 && str.charAt(4) === "-" && str.charAt(7) === "-") {
    return str.substring(0, 10);
  }
  try {
    var dObj = new Date(str);
    if (!isNaN(dObj.getTime())) {
      var y2 = dObj.getFullYear();
      var m2 = ("0" + (dObj.getMonth() + 1)).slice(-2);
      var d2 = ("0" + dObj.getDate()).slice(-2);
      return y2 + "-" + m2 + "-" + d2;
    }
  } catch (e) {}
  return str;
}

function toLookupSet(arr) {
  var set = {};
  (arr || []).forEach(function(item) {
    if (item !== undefined && item !== null && item !== "") {
      set[item.toString().trim()] = true;
    }
  });
  return set;
}

function syncLogsSheet(ss, clientLogs, deletedLogIds) {
  var sheetName = "學習紀錄 (Logs)";
  var targetHeaders = ["唯一ID", "類型 (Input/Output)", "日期", "時長 (分鐘)", "來源/練習方式", "主題/標題", "是否為疲勞備案 (被動聽讀)", "流暢度自評"];
  var sheetInfo = getSheetData(ss, sheetName, targetHeaders);
  var sheet = sheetInfo.sheet;
  var sheetRows = sheetInfo.rows;
  var deletedSet = toLookupSet(deletedLogIds);

  var sheetMap = {};

  sheetRows.forEach(function(row) {
    var id = row[0] ? row[0].toString().trim() : "";
    var typeStr = row[1] ? row[1].toString().trim() : "";
    var date = row[2] ? formatDate(row[2]) : "";
    var duration = row[3] ? Number(row[3]) : 0;
    var sourceOrType = row[4] ? row[4].toString().trim() : "";
    var title = row[5] ? row[5].toString().trim() : "";
    var passiveStr = row[6] ? row[6].toString().trim() : "";
    var ratingStr = row[7] ? row[7].toString().trim() : "";

    var type = "input";
    if (typeStr.indexOf("輸出") !== -1 || typeStr.toLowerCase() === "output") {
      type = "output";
    }

    var passive = (passiveStr === "是" || passiveStr === "true");
    var rating = ratingStr && ratingStr !== "無" ? Number(ratingStr) : 3;

    if (!id) {
      id = (type === "input" ? "in" : "out") + "-sheet-" + new Date().getTime() + "_" + Math.floor(Math.random() * 1000);
    }

    // 若使用者在前端明確刪除此紀錄，跳過不保留
    if (deletedSet[id]) return;

    var logObj = {
      id: id,
      type: type,
      date: date,
      duration: duration,
      title: title,
      synced: true
    };

    if (type === "input") {
      logObj.source = sourceOrType;
      logObj.passive = passive;
    } else {
      logObj.outputType = sourceOrType;
      logObj.rating = rating;
    }

    sheetMap[id] = logObj;
  });

  var mergedLogs = [];

  clientLogs.forEach(function(clientLog) {
    var id = clientLog.id;
    if (deletedSet[id]) return;

    if (sheetMap[id]) {
      mergedLogs.push(sheetMap[id]);
      delete sheetMap[id];
    } else if (!clientLog.synced) {
      mergedLogs.push(clientLog);
    }
  });

  for (var id in sheetMap) {
    mergedLogs.push(sheetMap[id]);
  }

  mergedLogs.sort(function(a, b) {
    return a.date.localeCompare(b.date) || a.id.localeCompare(b.id);
  });

  sheet.clear();
  sheet.appendRow(targetHeaders);

  if (mergedLogs.length > 0) {
    var rowsToWrite = [];
    mergedLogs.forEach(function(log) {
      rowsToWrite.push([
        log.id,
        log.type === "input" ? "輸入 (Input)" : "輸出 (Output)",
        log.date,
        log.duration,
        log.type === "input" ? (log.source || "") : (log.outputType || ""),
        log.title || "",
        log.type === "input" ? (log.passive ? "是" : "否") : "無",
        log.type === "output" ? (log.rating || 3) : "無"
      ]);
    });
    sheet.getRange(2, 1, rowsToWrite.length, targetHeaders.length).setValues(rowsToWrite);
  }

  sheet.getRange(1, 1, 1, targetHeaders.length).setBackground("#06b6d4").setFontColor("#ffffff").setFontWeight("bold");
  sheet.setFrozenRows(1);
  sheet.autoResizeColumns(1, targetHeaders.length);

  return mergedLogs;
}

function syncVocabSheet(ss, clientVocab, deletedVocabWords) {
  var sheetName = "生字庫 (Vocabulary)";
  var targetHeaders = ["英文單字", "中文定義", "遭遇次數", "最後遭遇日期", "首次加入日期", "字詞來源/上下文", "歷次例句 (JSON)"];
  var sheetInfo = getSheetData(ss, sheetName, targetHeaders);
  var sheet = sheetInfo.sheet;
  var actualHeaders = sheetInfo.headers;
  var sheetRows = sheetInfo.rows;

  var deletedSet = {};
  (deletedVocabWords || []).forEach(function(w) {
    if (w) deletedSet[w.toString().trim().toLowerCase()] = true;
  });

  var colMap = {};
  for (var i = 0; i < actualHeaders.length; i++) {
    var h = actualHeaders[i] ? actualHeaders[i].toString().trim() : "";
    colMap[h] = i;
  }

  var sheetMap = {};

  sheetRows.forEach(function(row) {
    var wordCol = colMap["英文單字"] !== undefined ? colMap["英文單字"] : 0;
    var word = row[wordCol] ? row[wordCol].toString().trim() : "";
    if (!word) return;

    var key = word.toLowerCase();
    if (deletedSet[key]) return;

    var defCol = colMap["中文定義"] !== undefined ? colMap["中文定義"] : 1;
    var definition = row[defCol] ? row[defCol].toString().trim() : "";

    var countCol = colMap["遭遇次數"];
    var count = 1;
    if (countCol !== undefined && row[countCol]) {
      var c = Number(row[countCol]);
      if (!isNaN(c)) count = c;
    }
    if (count > 1000) count = 1;

    var lastDateCol = colMap["最後遭遇日期"];
    var lastDate = lastDateCol !== undefined ? formatDate(row[lastDateCol]) : "";

    var firstDateCol = colMap["首次加入日期"];
    if (firstDateCol === undefined) firstDateCol = colMap["加入日期"];
    var firstDate = firstDateCol !== undefined ? formatDate(row[firstDateCol]) : "";

    if (!lastDate && firstDate) lastDate = firstDate;
    if (!firstDate && lastDate) firstDate = lastDate;

    var sourceCol = colMap["字詞來源/上下文"] !== undefined ? colMap["字詞來源/上下文"] : 3;
    var source = row[sourceCol] ? row[sourceCol].toString().trim() : "";

    var sentenceJSONCol = colMap["歷次例句 (JSON)"];
    var sentences = [];
    if (sentenceJSONCol !== undefined && row[sentenceJSONCol]) {
      try {
        var parsed = JSON.parse(row[sentenceJSONCol]);
        if (Array.isArray(parsed)) {
          parsed.forEach(function(s) {
            var str = (typeof s === "object" && s !== null) ? (s.text || "") : s;
            if (str && str.indexOf("NaN") === -1 && str.indexOf("1899-12-31") === -1 && str.indexOf("GMT") === -1) {
              sentences.push(str);
            }
          });
        }
      } catch (e) {}
    } else {
      var sentCol = colMap["例句"] !== undefined ? colMap["例句"] : 4;
      var singleSentence = row[sentCol] ? row[sentCol].toString().trim() : "";
      if (singleSentence) sentences.push(singleSentence);
    }

    if (sheetMap[key]) {
      sheetMap[key].count += count;
      sentences.forEach(function(s) {
        if (sheetMap[key].sentences.indexOf(s) === -1) sheetMap[key].sentences.push(s);
      });
      if (lastDate && lastDate > sheetMap[key].lastDate) sheetMap[key].lastDate = lastDate;
      if (firstDate && (!sheetMap[key].firstDate || firstDate < sheetMap[key].firstDate)) sheetMap[key].firstDate = firstDate;
      sheetMap[key].date = sheetMap[key].lastDate || sheetMap[key].firstDate;
      sheetMap[key].sentence = sheetMap[key].sentences.join("\n");
    } else {
      sheetMap[key] = {
        id: "voc-" + key,
        word: word,
        definition: definition,
        count: count,
        date: lastDate || firstDate,
        lastDate: lastDate,
        firstDate: firstDate,
        source: source,
        sentence: sentences.join("\n"),
        sentences: sentences,
        synced: true
      };
    }
  });

  var mergedVocab = [];

  clientVocab.forEach(function(clientV) {
    if (!clientV || !clientV.word) return;
    var key = clientV.word.toString().trim().toLowerCase();
    if (deletedSet[key]) return;

    if (clientV.count > 1000) clientV.count = 1;
    var cLastDate = formatDate(clientV.lastDate) || formatDate(clientV.date);
    var cFirstDate = formatDate(clientV.firstDate) || cLastDate || formatDate(new Date());
    if (!cLastDate) cLastDate = cFirstDate;

    var cSentences = [];
    if (Array.isArray(clientV.sentences)) {
      cSentences = clientV.sentences.filter(Boolean);
    } else if (clientV.sentence) {
      cSentences = clientV.sentence.toString().split("\n").map(function(s) { return s.trim(); }).filter(Boolean);
    }

    if (sheetMap[key]) {
      var target = sheetMap[key];
      target.count = Math.max(target.count || 1, clientV.count || 1);
      // 若前端有尚未同步的編輯，優先採用前端最新釋義與例句
      if (clientV.synced === false) {
        if (clientV.definition !== undefined) target.definition = clientV.definition;
        if (cSentences.length > 0) {
          target.sentences = cSentences;
        }
      } else {
        cSentences.forEach(function(s) {
          if (target.sentences.indexOf(s) === -1) target.sentences.push(s);
        });
      }
      if (cLastDate && cLastDate > target.lastDate) target.lastDate = cLastDate;
      if (cFirstDate && (!target.firstDate || cFirstDate < target.firstDate)) target.firstDate = cFirstDate;
      target.date = target.lastDate || target.firstDate;
      target.sentence = target.sentences.join("\n");
      if (clientV.id) target.id = clientV.id;

      mergedVocab.push(target);
      delete sheetMap[key];
    } else if (!clientV.synced) {
      mergedVocab.push({
        id: clientV.id || ("voc-" + key),
        word: clientV.word.toString().trim(),
        definition: clientV.definition || "",
        count: clientV.count || 1,
        date: cLastDate,
        lastDate: cLastDate,
        firstDate: cFirstDate,
        source: clientV.source || "",
        sentence: cSentences.join("\n"),
        sentences: cSentences,
        synced: true
      });
    }
  });

  for (var remainingKey in sheetMap) {
    mergedVocab.push(sheetMap[remainingKey]);
  }

  mergedVocab.sort(function(a, b) {
    return a.word.localeCompare(b.word);
  });

  sheet.clear();
  sheet.appendRow(targetHeaders);

  if (mergedVocab.length > 0) {
    var rowsToWrite = [];
    mergedVocab.forEach(function(v) {
      rowsToWrite.push([
        v.word,
        v.definition || "",
        v.count || 1,
        v.lastDate || "",
        v.firstDate || "",
        v.source || "",
        JSON.stringify(v.sentences || [])
      ]);
    });
    sheet.getRange(2, 1, rowsToWrite.length, targetHeaders.length).setValues(rowsToWrite);
  }

  sheet.getRange(1, 1, 1, targetHeaders.length).setBackground("#10b981").setFontColor("#ffffff").setFontWeight("bold");
  sheet.setFrozenRows(1);
  sheet.autoResizeColumns(1, targetHeaders.length);

  return mergedVocab;
}

function syncCheckpointsSheet(ss, clientCheckpoints, deletedCheckpointIds) {
  var sheetName = "里程碑 (Checkpoints)";
  var headers = ["唯一ID", "日期", "累計時數 (小時)", "測驗/自評分數", "備註/教材調整心得"];
  var sheetInfo = getSheetData(ss, sheetName, headers);
  var sheet = sheetInfo.sheet;
  var sheetRows = sheetInfo.rows;
  var deletedSet = toLookupSet(deletedCheckpointIds);

  var sheetMap = {};

  sheetRows.forEach(function(row) {
    var id = row[0] ? row[0].toString().trim() : "";
    var date = row[1] ? formatDate(row[1]) : "";
    var hours = row[2] ? Number(row[2]) : 0;
    var score = row[3] ? Number(row[3]) : 0;
    var notes = row[4] ? row[4].toString().trim() : "";

    if (!id) {
      id = "cp-sheet-" + new Date().getTime() + "_" + Math.floor(Math.random() * 1000);
    }

    if (deletedSet[id]) return;

    sheetMap[id] = {
      id: id,
      date: date,
      hours: hours,
      score: score,
      notes: notes,
      synced: true
    };
  });

  var mergedCheckpoints = [];

  clientCheckpoints.forEach(function(clientCp) {
    var id = clientCp.id;
    if (deletedSet[id]) return;

    if (sheetMap[id]) {
      mergedCheckpoints.push(sheetMap[id]);
      delete sheetMap[id];
    } else if (!clientCp.synced) {
      mergedCheckpoints.push(clientCp);
    }
  });

  for (var id in sheetMap) {
    mergedCheckpoints.push(sheetMap[id]);
  }

  mergedCheckpoints.sort(function(a, b) {
    return a.date.localeCompare(b.date) || a.id.localeCompare(b.id);
  });

  sheet.clear();
  sheet.appendRow(headers);

  if (mergedCheckpoints.length > 0) {
    var rowsToWrite = [];
    mergedCheckpoints.forEach(function(cp) {
      rowsToWrite.push([
        cp.id,
        cp.date,
        cp.hours,
        cp.score,
        cp.notes || ""
      ]);
    });
    sheet.getRange(2, 1, rowsToWrite.length, headers.length).setValues(rowsToWrite);
  }

  sheet.getRange(1, 1, 1, headers.length).setBackground("#3b82f6").setFontColor("#ffffff").setFontWeight("bold");
  sheet.setFrozenRows(1);
  sheet.autoResizeColumns(1, headers.length);

  return mergedCheckpoints;
}
