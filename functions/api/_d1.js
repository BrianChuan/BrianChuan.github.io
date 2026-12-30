/**
 * Cloudflare D1 Data Layer for English Immersive Learning Tracker
 * - Multi-account isolation scoped strictly by user_id
 * - Idempotent table bootstrapping via WeakSet per DB instance
 * - One-time seamless migration from legacy Google Sheets when a user's D1 tables are empty
 * - SRS field persistence & tombstone deletion support
 */

const ensuredDbs = new WeakSet();

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT,
    display_name TEXT,
    google_script_url TEXT DEFAULT '',
    role TEXT DEFAULT 'user',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS learning_logs (
    id TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    type TEXT NOT NULL CHECK(type IN ('input', 'output')),
    date TEXT NOT NULL,
    duration INTEGER NOT NULL DEFAULT 0,
    source TEXT DEFAULT '',
    output_type TEXT DEFAULT '',
    title TEXT NOT NULL DEFAULT '',
    passive INTEGER NOT NULL DEFAULT 0,
    rating INTEGER DEFAULT 3,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_learning_logs_user_date ON learning_logs(user_id, date DESC)`,
  `CREATE TABLE IF NOT EXISTS vocab_items (
    id TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    word TEXT NOT NULL,
    word_key TEXT NOT NULL,
    definition TEXT DEFAULT '',
    count INTEGER NOT NULL DEFAULT 1,
    date TEXT DEFAULT '',
    first_date TEXT DEFAULT '',
    last_date TEXT DEFAULT '',
    source TEXT DEFAULT '',
    sentences_json TEXT NOT NULL DEFAULT '[]',
    mastery INTEGER NOT NULL DEFAULT 0,
    correct_count INTEGER NOT NULL DEFAULT 0,
    wrong_count INTEGER NOT NULL DEFAULT 0,
    last_reviewed TEXT DEFAULT '',
    next_review_date TEXT DEFAULT '',
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, word_key)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_vocab_items_user_review ON vocab_items(user_id, next_review_date)`,
  `CREATE TABLE IF NOT EXISTS checkpoints (
    id TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    date TEXT NOT NULL,
    hours REAL NOT NULL DEFAULT 0,
    score REAL NOT NULL DEFAULT 0,
    notes TEXT DEFAULT '',
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_checkpoints_user_date ON checkpoints(user_id, date DESC)`,
  `CREATE TABLE IF NOT EXISTS login_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL,
    ip TEXT DEFAULT '',
    user_agent TEXT DEFAULT '',
    status TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS idx_login_logs_user_time ON login_logs(username, created_at DESC)`
];

function sanitizeDate(val) {
  if (!val) return "";
  const str = String(val).trim();
  if (
    str === "NaN-aN-aN" ||
    str === "1899-12-31" ||
    str === "1970-01-01" ||
    str.includes("GMT") ||
    str.includes("NaN")
  ) {
    return "";
  }
  return str;
}

function normalizeSentences(raw) {
  let list = [];
  if (Array.isArray(raw.sentences)) {
    list = raw.sentences
      .map(s => (typeof s === "object" && s !== null ? s.text : s))
      .filter(Boolean)
      .map(s => String(s).trim())
      .filter(s => s && !s.includes("NaN") && !s.includes("GMT") && !s.includes("1899"));
  } else if (typeof raw.sentences_json === "string") {
    try {
      const parsed = JSON.parse(raw.sentences_json);
      if (Array.isArray(parsed)) {
        list = parsed
          .map(s => (typeof s === "object" && s !== null ? s.text : s))
          .filter(Boolean)
          .map(s => String(s).trim())
          .filter(Boolean);
      }
    } catch (e) {
      list = [];
    }
  } else if (raw.sentence) {
    list = String(raw.sentence)
      .split("\n")
      .map(s => s.trim())
      .filter(Boolean);
  }
  return [...new Set(list)];
}

function normalizeLogRecord(raw) {
  if (!raw || !raw.id) return null;
  const type = raw.type === "output" ? "output" : "input";
  return {
    id: String(raw.id).trim(),
    type,
    date: sanitizeDate(raw.date),
    duration: Math.max(0, Number(raw.duration) || 0),
    source: type === "input" ? String(raw.source || "").trim() : "",
    outputType: type === "output" ? String(raw.outputType || raw.output_type || "").trim() : "",
    title: String(raw.title || "").trim(),
    passive: type === "input" ? Boolean(raw.passive) : false,
    rating: type === "output" ? Math.max(1, Math.min(5, Number(raw.rating) || 3)) : 3,
    synced: Boolean(raw.synced)
  };
}

function normalizeVocabRecord(raw) {
  if (!raw || !raw.word) return null;
  const word = String(raw.word).trim();
  const wordKey = word.toLowerCase();
  if (!wordKey) return null;

  const sentences = normalizeSentences(raw);
  const d = sanitizeDate(raw.date);
  const firstDate = sanitizeDate(raw.firstDate || raw.first_date) || d;
  const lastDate = sanitizeDate(raw.lastDate || raw.last_date) || d || firstDate;
  const rawCount = Number(raw.count);
  const count = !isNaN(rawCount) && rawCount > 0 && rawCount <= 1000 ? Math.floor(rawCount) : 1;

  return {
    id: raw.id ? String(raw.id).trim() : `voc-${wordKey}`,
    word,
    wordKey,
    definition: String(raw.definition || "").trim(),
    count,
    date: lastDate || firstDate || "",
    firstDate: firstDate || lastDate || "",
    lastDate: lastDate || firstDate || "",
    source: String(raw.source || "").trim(),
    sentences,
    mastery: Math.max(0, Math.min(3, Number(raw.mastery) || 0)),
    correctCount: Math.max(0, Number(raw.correctCount ?? raw.correct_count) || 0),
    wrongCount: Math.max(0, Number(raw.wrongCount ?? raw.wrong_count) || 0),
    lastReviewed: sanitizeDate(raw.lastReviewed || raw.last_reviewed),
    nextReviewDate: sanitizeDate(raw.nextReviewDate || raw.next_review_date),
    synced: Boolean(raw.synced)
  };
}

function normalizeCheckpointRecord(raw) {
  if (!raw || !raw.id) return null;
  return {
    id: String(raw.id).trim(),
    date: sanitizeDate(raw.date),
    hours: Number(raw.hours) || 0,
    score: Number(raw.score) || 0,
    notes: String(raw.notes || "").trim(),
    synced: Boolean(raw.synced)
  };
}

export async function ensureD1Tables(db) {
  if (!db || ensuredDbs.has(db)) return;
  for (const sql of SCHEMA_STATEMENTS) {
    await db.prepare(sql).run();
  }
  ensuredDbs.add(db);
}

export async function recordLoginLogInD1(db, { username, ip, userAgent, status }) {
  if (!db) return;
  try {
    await ensureD1Tables(db);
    await db
      .prepare(
        "INSERT INTO login_logs (username, ip, user_agent, status) VALUES (?, ?, ?, ?)"
      )
      .bind(String(username || ""), String(ip || ""), String(userAgent || ""), String(status || ""))
      .run();
  } catch (err) {
    // Do not interrupt login flow if audit logging fails
    console.error("[D1] Failed to write login_log:", err);
  }
}

export async function getUserDataFromD1(db, userId) {
  await ensureD1Tables(db);

  const [logsRes, vocabRes, cpRes] = await Promise.all([
    db
      .prepare(
        `SELECT id, type, date, duration, source, output_type, title, passive, rating
         FROM learning_logs
         WHERE user_id = ?
         ORDER BY date DESC, id DESC`
      )
      .bind(userId)
      .all(),
    db
      .prepare(
        `SELECT id, word, definition, count, date, first_date, last_date, source,
                sentences_json, mastery, correct_count, wrong_count, last_reviewed, next_review_date
         FROM vocab_items
         WHERE user_id = ?
         ORDER BY word_key ASC`
      )
      .bind(userId)
      .all(),
    db
      .prepare(
        `SELECT id, date, hours, score, notes
         FROM checkpoints
         WHERE user_id = ?
         ORDER BY date DESC, id DESC`
      )
      .bind(userId)
      .all()
  ]);

  const logs = (logsRes.results || []).map(row => ({
    id: row.id,
    type: row.type,
    date: row.date,
    duration: Number(row.duration) || 0,
    source: row.source || "",
    outputType: row.output_type || "",
    title: row.title || "",
    passive: Boolean(row.passive),
    rating: Number(row.rating) || 3,
    synced: true
  }));

  const vocab = (vocabRes.results || []).map(row => {
    const sentences = normalizeSentences({ sentences_json: row.sentences_json });
    return {
      id: row.id,
      word: row.word,
      definition: row.definition || "",
      count: Number(row.count) || 1,
      date: row.date || row.last_date || row.first_date || "",
      firstDate: row.first_date || row.date || "",
      lastDate: row.last_date || row.date || "",
      source: row.source || "",
      sentence: sentences.join("\n"),
      sentences,
      mastery: Math.max(0, Math.min(3, Number(row.mastery) || 0)),
      correctCount: Math.max(0, Number(row.correct_count) || 0),
      wrongCount: Math.max(0, Number(row.wrong_count) || 0),
      lastReviewed: row.last_reviewed || "",
      nextReviewDate: row.next_review_date || "",
      synced: true
    };
  });

  const checkpoints = (cpRes.results || []).map(row => ({
    id: row.id,
    date: row.date,
    hours: Number(row.hours) || 0,
    score: Number(row.score) || 0,
    notes: row.notes || "",
    synced: true
  }));

  return { logs, vocab, checkpoints };
}

async function seedUserFromLegacySheets(db, authUser, env) {
  if (!authUser.googleScriptUrl) return;
  try {
    const reqBody = {
      action: "sync",
      logs: [],
      vocab: [],
      checkpoints: []
    };
    if (env.GAS_SECRET) reqBody.secret = env.GAS_SECRET;

    const signal =
      typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
        ? AbortSignal.timeout(8000)
        : undefined;

    const res = await fetch(authUser.googleScriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify(reqBody),
      signal
    });
    if (!res.ok) return;

    const legacy = await res.json();
    if (!legacy || legacy.status !== "success") return;

    await upsertRecords(db, authUser.id, {
      logs: Array.isArray(legacy.logs) ? legacy.logs.map(l => ({ ...l, synced: false })) : [],
      vocab: Array.isArray(legacy.vocab) ? legacy.vocab.map(v => ({ ...v, synced: false })) : [],
      checkpoints: Array.isArray(legacy.checkpoints)
        ? legacy.checkpoints.map(c => ({ ...c, synced: false }))
        : []
    });
  } catch (err) {
    // Gracefully ignore legacy import errors so D1 sync still succeeds
    console.warn("[D1] Legacy Google Sheets import skipped:", err.message);
  }
}

async function upsertRecords(db, userId, { logs = [], vocab = [], checkpoints = [] }, tombstones = {}) {
  const delLogs = tombstones.logs || new Set();
  const delVocab = tombstones.vocab || new Set();
  const delCheckpoints = tombstones.checkpoints || new Set();

  for (const rawLog of logs) {
    const log = normalizeLogRecord(rawLog);
    if (!log || delLogs.has(log.id)) continue;

    if (!log.synced) {
      await db
        .prepare(
          `INSERT INTO learning_logs
             (id, user_id, type, date, duration, source, output_type, title, passive, rating, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
           ON CONFLICT(user_id, id) DO UPDATE SET
             type = excluded.type,
             date = excluded.date,
             duration = excluded.duration,
             source = excluded.source,
             output_type = excluded.output_type,
             title = excluded.title,
             passive = excluded.passive,
             rating = excluded.rating,
             updated_at = CURRENT_TIMESTAMP`
        )
        .bind(
          log.id,
          userId,
          log.type,
          log.date,
          log.duration,
          log.source,
          log.outputType,
          log.title,
          log.passive ? 1 : 0,
          log.rating
        )
        .run();
    } else {
      await db
        .prepare(
          `INSERT INTO learning_logs
             (id, user_id, type, date, duration, source, output_type, title, passive, rating, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
           ON CONFLICT(user_id, id) DO NOTHING`
        )
        .bind(
          log.id,
          userId,
          log.type,
          log.date,
          log.duration,
          log.source,
          log.outputType,
          log.title,
          log.passive ? 1 : 0,
          log.rating
        )
        .run();
    }
  }

  for (const rawVocab of vocab) {
    const v = normalizeVocabRecord(rawVocab);
    if (!v || delVocab.has(v.wordKey)) continue;

    const sentencesJson = JSON.stringify(v.sentences);
    if (!v.synced) {
      await db
        .prepare(
          `INSERT INTO vocab_items
             (id, user_id, word, word_key, definition, count, date, first_date, last_date,
              source, sentences_json, mastery, correct_count, wrong_count, last_reviewed, next_review_date, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
           ON CONFLICT(user_id, word_key) DO UPDATE SET
             word = excluded.word,
             definition = excluded.definition,
             count = MAX(vocab_items.count, excluded.count),
             date = CASE WHEN excluded.date != '' THEN excluded.date ELSE vocab_items.date END,
             first_date = CASE
               WHEN vocab_items.first_date = '' THEN excluded.first_date
               WHEN excluded.first_date != '' AND excluded.first_date < vocab_items.first_date THEN excluded.first_date
               ELSE vocab_items.first_date
             END,
             last_date = CASE
               WHEN excluded.last_date > vocab_items.last_date THEN excluded.last_date
               ELSE vocab_items.last_date
             END,
             source = CASE WHEN excluded.source != '' THEN excluded.source ELSE vocab_items.source END,
             sentences_json = excluded.sentences_json,
             mastery = excluded.mastery,
             correct_count = MAX(vocab_items.correct_count, excluded.correct_count),
             wrong_count = MAX(vocab_items.wrong_count, excluded.wrong_count),
             last_reviewed = CASE
               WHEN excluded.last_reviewed >= vocab_items.last_reviewed THEN excluded.last_reviewed
               ELSE vocab_items.last_reviewed
             END,
             next_review_date = CASE
               WHEN excluded.last_reviewed >= vocab_items.last_reviewed AND excluded.next_review_date != '' THEN excluded.next_review_date
               ELSE vocab_items.next_review_date
             END,
             updated_at = CURRENT_TIMESTAMP`
        )
        .bind(
          v.id,
          userId,
          v.word,
          v.wordKey,
          v.definition,
          v.count,
          v.date,
          v.firstDate,
          v.lastDate,
          v.source,
          sentencesJson,
          v.mastery,
          v.correctCount,
          v.wrongCount,
          v.lastReviewed,
          v.nextReviewDate
        )
        .run();
    } else {
      await db
        .prepare(
          `INSERT INTO vocab_items
             (id, user_id, word, word_key, definition, count, date, first_date, last_date,
              source, sentences_json, mastery, correct_count, wrong_count, last_reviewed, next_review_date, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
           ON CONFLICT(user_id, word_key) DO UPDATE SET
             mastery = MAX(vocab_items.mastery, excluded.mastery),
             correct_count = MAX(vocab_items.correct_count, excluded.correct_count),
             wrong_count = MAX(vocab_items.wrong_count, excluded.wrong_count),
             last_reviewed = CASE
               WHEN excluded.last_reviewed > vocab_items.last_reviewed THEN excluded.last_reviewed
               ELSE vocab_items.last_reviewed
             END,
             next_review_date = CASE
               WHEN excluded.last_reviewed > vocab_items.last_reviewed THEN excluded.next_review_date
               ELSE vocab_items.next_review_date
             END`
        )
        .bind(
          v.id,
          userId,
          v.word,
          v.wordKey,
          v.definition,
          v.count,
          v.date,
          v.firstDate,
          v.lastDate,
          v.source,
          sentencesJson,
          v.mastery,
          v.correctCount,
          v.wrongCount,
          v.lastReviewed,
          v.nextReviewDate
        )
        .run();
    }
  }

  for (const rawCp of checkpoints) {
    const cp = normalizeCheckpointRecord(rawCp);
    if (!cp || delCheckpoints.has(cp.id)) continue;

    if (!cp.synced) {
      await db
        .prepare(
          `INSERT INTO checkpoints (id, user_id, date, hours, score, notes, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
           ON CONFLICT(user_id, id) DO UPDATE SET
             date = excluded.date,
             hours = excluded.hours,
             score = excluded.score,
             notes = excluded.notes,
             updated_at = CURRENT_TIMESTAMP`
        )
        .bind(cp.id, userId, cp.date, cp.hours, cp.score, cp.notes)
        .run();
    } else {
      await db
        .prepare(
          `INSERT INTO checkpoints (id, user_id, date, hours, score, notes, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
           ON CONFLICT(user_id, id) DO NOTHING`
        )
        .bind(cp.id, userId, cp.date, cp.hours, cp.score, cp.notes)
        .run();
    }
  }
}

export async function syncUserDataInD1(db, authUser, payload = {}, env = {}) {
  await ensureD1Tables(db);
  const userId = authUser.id;

  const delLogs = new Set(
    (payload.deletedLogIds || []).map(x => String(x || "").trim()).filter(Boolean)
  );
  const delVocab = new Set(
    (payload.deletedVocabWords || []).map(x => String(x || "").trim().toLowerCase()).filter(Boolean)
  );
  const delCheckpoints = new Set(
    (payload.deletedCheckpointIds || []).map(x => String(x || "").trim()).filter(Boolean)
  );

  // One-time seamless import from legacy Google Sheets if user's D1 storage is completely empty
  const [logCntRow, vocabCntRow, cpCntRow] = await Promise.all([
    db.prepare("SELECT COUNT(*) AS cnt FROM learning_logs WHERE user_id = ?").bind(userId).first(),
    db.prepare("SELECT COUNT(*) AS cnt FROM vocab_items WHERE user_id = ?").bind(userId).first(),
    db.prepare("SELECT COUNT(*) AS cnt FROM checkpoints WHERE user_id = ?").bind(userId).first()
  ]);

  const isEmpty =
    Number(logCntRow?.cnt || 0) === 0 &&
    Number(vocabCntRow?.cnt || 0) === 0 &&
    Number(cpCntRow?.cnt || 0) === 0;

  if (isEmpty && authUser.googleScriptUrl && delLogs.size === 0 && delVocab.size === 0) {
    await seedUserFromLegacySheets(db, authUser, env);
  }

  // Apply tombstone deletions strictly scoped to user_id
  for (const logId of delLogs) {
    await db
      .prepare("DELETE FROM learning_logs WHERE user_id = ? AND id = ?")
      .bind(userId, logId)
      .run();
  }
  for (const wordKey of delVocab) {
    await db
      .prepare("DELETE FROM vocab_items WHERE user_id = ? AND word_key = ?")
      .bind(userId, wordKey)
      .run();
  }
  for (const cpId of delCheckpoints) {
    await db
      .prepare("DELETE FROM checkpoints WHERE user_id = ? AND id = ?")
      .bind(userId, cpId)
      .run();
  }

  // Upsert client records
  await upsertRecords(
    db,
    userId,
    {
      logs: Array.isArray(payload.logs) ? payload.logs : [],
      vocab: Array.isArray(payload.vocab) ? payload.vocab : [],
      checkpoints: Array.isArray(payload.checkpoints) ? payload.checkpoints : []
    },
    { logs: delLogs, vocab: delVocab, checkpoints: delCheckpoints }
  );

  const merged = await getUserDataFromD1(db, userId);
  return {
    status: "success",
    storage: "d1",
    ...merged
  };
}

export async function backupUserDataToSheets(db, authUser, env = {}) {
  const data = await getUserDataFromD1(db, authUser.id);
  const body = {
    action: "sync",
    logs: data.logs,
    vocab: data.vocab,
    checkpoints: data.checkpoints
  };
  if (env.GAS_SECRET) body.secret = env.GAS_SECRET;

  const res = await fetch(authUser.googleScriptUrl, {
    method: "POST",
    headers: { "Content-Type": "text/plain" },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    throw new Error(`Google Apps Script 回應異常 (HTTP ${res.status})`);
  }

  const json = await res.json().catch(() => ({ status: "success" }));
  if (json.status && json.status !== "success") {
    throw new Error(json.message || "Google 試算表備份失敗");
  }
  return json;
}
