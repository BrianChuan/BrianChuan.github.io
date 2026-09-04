/**
 * Google Apps Script - 英文沉浸式學習紀錄器 後端同步服務 (v2.0 支援防重累計與歷史例句)
 * 
 * 部署指南：
 * 1. 在您的 Google 雲端硬碟建立一個新的「Google 試算表」(Spreadsheet)。
 * 2. 點擊頂部選單的「擴充功能」->「Apps Script」。
 * 3. 清空編輯器預設程式碼，並將此檔案內容完整複製貼上。
 * 4. 點擊上方的「儲存」(磁碟片圖示)。
 * 5. 點擊右上角「部署」->「新增部署」。
 * 6. 部署設定：
 *    - 類型：選取「網頁應用程式」(Web App)。
 *    - 說明：英文學習紀錄同步 API v2
 *    - 執行身分：選取「我」(您的 Google 帳號)。
 *    - 誰有權限存取：選取「任何人」(Anyone)。
 * 7. 點擊「部署」並授權存取權限。
 * 8. 將產生的 Web App 網址設定於 Cloudflare D1 資料庫使用者的 google_script_url 中。
 */

function doPost(e) {
  try {
    var jsonString = e.postData.contents;
    var data = JSON.parse(jsonString);
    
    if (data.action === "login_log") {
      var ss = SpreadsheetApp.getActiveSpreadsheet();
      var sheetName = "登入紀錄 (Login_Logs)";
      var sheet = ss.getSheetByName(sheetName);
      if (!sheet) {
        sheet = ss.insertSheet(sheetName);
        sheet.appendRow(["時間", "IP 位址", "裝置與瀏覽器 (User-Agent)", "狀態"]);
        sheet.getRange(1, 1, 1, 4).setFontWeight("bold").setBackground("#f3f4f6");
        sheet.setColumnWidth(1, 180);
        sheet.setColumnWidth(2, 150);
        sheet.setColumnWidth(3, 500);
      }
      sheet.appendRow([data.timestamp, data.ip, data.userAgent, data.status]);
      
      return ContentService.createTextOutput(JSON.stringify({
        status: "success",
        message: "Login logged"
      })).setMimeType(ContentService.MimeType.JSON);
    }
    
    if (data.action !== "sync") {
      return ContentService.createTextOutput(JSON.stringify({
        status: "error",
        message: "Invalid action"
      })).setMimeType(ContentService.MimeType.JSON);
    }
    
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    
    // 1. 同步「學習紀錄 (Logs)」
    var mergedLogs = syncLogsSheet(ss, data.logs || []);
    
    // 2. 同步「生字庫 (Vocabulary)」(含自動去重合併與遭遇次數)
    var mergedVocab = syncVocabSheet(ss, data.vocab || []);
    
    // 3. 同步「里程碑 (Checkpoints)」
    var mergedCheckpoints = syncCheckpointsSheet(ss, data.checkpoints || []);
    
    return ContentService.createTextOutput(JSON.stringify({
      status: "success",
      message: "Sync completed successfully",
      logs: mergedLogs,
      vocab: mergedVocab,
      checkpoints: mergedCheckpoints
    }))
    .setMimeType(ContentService.MimeType.JSON);
    
  } catch (error) {
    return ContentService.createTextOutput(JSON.stringify({
      status: "error",
      message: error.toString()
    }))
    .setMimeType(ContentService.MimeType.JSON);
  }
}

function getSheetData(ss, sheetName, headers) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
    sheet.appendRow(headers);
    return { sheet: sheet, rows: [] };
  }
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    return { sheet: sheet, rows: [] };
  }
  var lastCol = sheet.getLastColumn();
  var numCols = Math.max(lastCol, headers.length);
  var values = sheet.getRange(2, 1, lastRow - 1, numCols).getValues();
  return { sheet: sheet, rows: values };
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
  if (str.length >= 10 && str.charAt(4) === '-' && str.charAt(7) === '-') {
    return str.substring(0, 10);
  }
  try {
    var dObj = new Date(str);
    if (!isNaN(dObj.getTime())) {
      var y = dObj.getFullYear();
      var m = ("0" + (dObj.getMonth() + 1)).slice(-2);
      var d = ("0" + dObj.getDate()).slice(-2);
      return y + "-" + m + "-" + d;
    }
  } catch(e) {}
  return str;
}

function syncLogsSheet(ss, clientLogs) {
  var sheetName = "學習紀錄 (Logs)";
  var headers = ["唯一ID", "類型 (Input/Output)", "日期", "時長 (分鐘)", "來源/練習方式", "主題/標題", "是否為疲勞備案 (被動聽讀)", "流暢度自評"];
  var sheetInfo = getSheetData(ss, sheetName, headers);
  var sheet = sheetInfo.sheet;
  var sheetRows = sheetInfo.rows;
  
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
    if (sheetMap[id]) {
      mergedLogs.push(sheetMap[id]);
      delete sheetMap[id];
    } else {
      if (!clientLog.synced) {
        mergedLogs.push(clientLog);
      }
    }
  });
  
  for (var id in sheetMap) {
    mergedLogs.push(sheetMap[id]);
  }
  
  mergedLogs.sort(function(a, b) {
    return a.date.localeCompare(b.date) || a.id.localeCompare(b.id);
  });
  
  sheet.clear();
  sheet.appendRow(headers);
  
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
    sheet.getRange(2, 1, rowsToWrite.length, headers.length).setValues(rowsToWrite);
  }
  
  sheet.getRange(1, 1, 1, headers.length).setBackground("#06b6d4").setFontColor("#ffffff").setFontWeight("bold");
  sheet.setFrozenRows(1);
  sheet.autoResizeColumns(1, headers.length);
  
  return mergedLogs;
}

function syncVocabSheet(ss, clientVocab) {
  var sheetName = "生字庫 (Vocabulary)";
  var headers = ["英文單字", "中文定義", "遭遇次數", "最新遭遇日期", "首次遭遇日期", "字詞來源/上下文", "歷史例句清單"];
  var sheetInfo = getSheetData(ss, sheetName, headers);
  var sheet = sheetInfo.sheet;
  var sheetRows = sheetInfo.rows;
  
  var sheetMap = {};
  
  // 檢查既有試算表是否為舊版 5 欄結構
  sheetRows.forEach(function(row) {
    var word = row[0] ? row[0].toString().trim() : "";
    if (!word) return;
    
    var key = word.toLowerCase();
    var definition = row[1] ? row[1].toString().trim() : "";
    
    var count = 1;
    var lastDate = "";
    var firstDate = "";
    var source = "";
    var sentences = [];
    
    if (row.length >= 7 && !isNaN(Number(row[2])) && Number(row[2]) > 0) {
      // 新版 7 欄格式
      count = Number(row[2]) || 1;
      lastDate = formatDate(row[3]);
      firstDate = formatDate(row[4]) || lastDate;
      source = row[5] ? row[5].toString().trim() : "";
      var sText = row[6] ? row[6].toString().trim() : "";
      if (sText) {
        sText.split("\n").forEach(function(line) {
          if (line.trim()) sentences.push({ text: line.trim(), source: source, date: lastDate });
        });
      }
    } else {
      // 舊版 5 欄格式相容 ["英文單字", "中文定義", "加入日期", "字詞來源/上下文", "例句"]
      lastDate = formatDate(row[2]);
      firstDate = lastDate;
      source = row[3] ? row[3].toString().trim() : "";
      var sentenceStr = row[4] ? row[4].toString().trim() : "";
      if (sentenceStr) {
        sentences.push({ text: sentenceStr, source: source, date: lastDate });
      }
    }
    
    if (sheetMap[key]) {
      // 自動去重合併舊資料中重複的單字
      sheetMap[key].count += count;
      if (lastDate && (!sheetMap[key].lastDate || lastDate > sheetMap[key].lastDate)) {
        sheetMap[key].lastDate = lastDate;
      }
      if (firstDate && (!sheetMap[key].firstDate || firstDate < sheetMap[key].firstDate)) {
        sheetMap[key].firstDate = firstDate;
      }
      if (!sheetMap[key].definition && definition) {
        sheetMap[key].definition = definition;
      }
      // 合併例句
      sentences.forEach(function(s) {
        var exists = sheetMap[key].sentences.some(function(item) { return item.text === s.text; });
        if (!exists) sheetMap[key].sentences.push(s);
      });
    } else {
      sheetMap[key] = {
        word: word,
        definition: definition,
        count: count,
        lastDate: lastDate,
        firstDate: firstDate,
        source: source,
        sentences: sentences,
        synced: true
      };
    }
  });
  
  var mergedVocab = [];
  
  clientVocab.forEach(function(clientV) {
    var key = clientV.word.toString().trim().toLowerCase();
    var clientSentences = clientV.sentences || [];
    if (clientSentences.length === 0 && clientV.sentence) {
      clientSentences = [{ text: clientV.sentence, source: clientV.source || "", date: clientV.date || "" }];
    }
    
    if (sheetMap[key]) {
      var sItem = sheetMap[key];
      // 合併次數
      var finalCount = Math.max(sItem.count, clientV.count || 1);
      // 合併例句
      clientSentences.forEach(function(cs) {
        var exists = sItem.sentences.some(function(is) { return is.text === cs.text; });
        if (!exists) sItem.sentences.push(cs);
      });
      
      sItem.count = finalCount;
      sItem.definition = clientV.definition || sItem.definition;
      sItem.lastDate = clientV.lastDate || clientV.date || sItem.lastDate;
      sItem.firstDate = sItem.firstDate || clientV.firstDate || sItem.lastDate;
      sItem.synced = true;
      
      mergedVocab.push(sItem);
      delete sheetMap[key];
    } else {
      if (!clientV.synced) {
        clientV.count = clientV.count || 1;
        clientV.sentences = clientSentences;
        clientV.lastDate = clientV.lastDate || clientV.date || formatDate(new Date());
        clientV.firstDate = clientV.firstDate || clientV.lastDate;
        clientV.synced = true;
        mergedVocab.push(clientV);
      }
    }
  });
  
  for (var key in sheetMap) {
    mergedVocab.push(sheetMap[key]);
  }
  
  // 依單字字母排序
  mergedVocab.sort(function(a, b) {
    return a.word.localeCompare(b.word);
  });
  
  sheet.clear();
  sheet.appendRow(headers);
  
  if (mergedVocab.length > 0) {
    var rowsToWrite = [];
    mergedVocab.forEach(function(v) {
      var sFormatted = "";
      if (v.sentences && v.sentences.length > 0) {
        sFormatted = v.sentences.map(function(s) {
          var prefix = s.date ? "[" + s.date + "] " : "";
          return prefix + s.text;
        }).join("\n");
      } else if (v.sentence) {
        sFormatted = v.sentence;
      }
      
      rowsToWrite.push([
        v.word,
        v.definition || "",
        v.count || 1,
        v.lastDate || v.date || "",
        v.firstDate || v.date || "",
        v.source || "",
        sFormatted
      ]);
    });
    sheet.getRange(2, 1, rowsToWrite.length, headers.length).setValues(rowsToWrite);
  }
  
  sheet.getRange(1, 1, 1, headers.length).setBackground("#10b981").setFontColor("#ffffff").setFontWeight("bold");
  sheet.setFrozenRows(1);
  sheet.autoResizeColumns(1, headers.length);
  
  return mergedVocab;
}

function syncCheckpointsSheet(ss, clientCheckpoints) {
  var sheetName = "里程碑 (Checkpoints)";
  var headers = ["唯一ID", "日期", "累計時數 (小時)", "測驗/自評分數", "備註/教材調整心得"];
  var sheetInfo = getSheetData(ss, sheetName, headers);
  var sheet = sheetInfo.sheet;
  var sheetRows = sheetInfo.rows;
  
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
    if (sheetMap[id]) {
      mergedCheckpoints.push(sheetMap[id]);
      delete sheetMap[id];
    } else {
      if (!clientCp.synced) {
        mergedCheckpoints.push(clientCp);
      }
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
