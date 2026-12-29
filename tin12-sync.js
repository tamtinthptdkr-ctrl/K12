// Module đồng bộ tiến độ, điểm và chi tiết hoạt động cho mọi bài học Tin học 12 (Bài 1–21)
(function (global) {
  'use strict';

  const DEFAULT_ENDPOINT =
    'https://script.google.com/macros/s/AKfycbwY9QuxSLBaNlkOOx34ZPLFPLxPNFmeY22xFsXuEtOPBdO-8TxlGVs46LI-udbgWgUn/exec';

  const KEYS = {
    session: 'tin12_session_v1',
    records: 'tin12_records_v1',
    endpoint: 'tin12_cloud_endpoint_v1'
  };

  function safeStorageGet(key) {
    try {
      if (!global.localStorage) return null;
      return global.localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function safeStorageSet(key, value) {
    try {
      if (!global.localStorage) return false;
      global.localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }

  function safeJsonParse(raw, fallback) {
    if (typeof raw !== 'string' || !raw.trim()) return fallback;
    try {
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  function toFiniteNumber(value, fallback, min, max) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    let out = n;
    if (typeof min === 'number') out = Math.max(min, out);
    if (typeof max === 'number') out = Math.min(max, out);
    return out;
  }

  function getSession() {
    try {
      const raw = global.localStorage && global.localStorage.getItem(KEYS.session);
      const parsed = safeJsonParse(raw, null);
      if (!parsed || parsed.role !== 'student') return null;
      const name = typeof parsed.name === 'string' ? parsed.name.trim() : '';
      const className = typeof parsed.className === 'string' ? parsed.className.trim() : '';
      return name && className ? { ...parsed, name, className } : null;
    } catch {
      return null;
    }
  }

  function getEndpoint() {
    try {
      const saved = global.localStorage && global.localStorage.getItem(KEYS.endpoint);
      const clean = typeof saved === 'string' ? saved.trim() : '';
      return clean || DEFAULT_ENDPOINT;
    } catch {
      return DEFAULT_ENDPOINT;
    }
  }

  function loadRecords() {
    try {
      const raw = global.localStorage && global.localStorage.getItem(KEYS.records);
      const arr = safeJsonParse(raw, []);
      return Array.isArray(arr) ? arr.filter((r) => r && typeof r === 'object') : [];
    } catch {
      return [];
    }
  }

  function saveRecords(records) {
    try {
      if (!global.localStorage || !Array.isArray(records)) return;
      global.localStorage.setItem(KEYS.records, JSON.stringify(records));
    } catch {}
  }

  function buildSummaryText(details) {
    if (!details || typeof details !== 'object') return '';
    const parts = [];
    if (Array.isArray(details.completedTabs)) {
      parts.push(`Tab: ${details.completedTabs.length}/4`);
    }
    if (details.warmup && typeof details.warmup.quizAttempts === 'number') {
      parts.push(`KĐ: ${details.warmup.quizCorrect ? '✓' : '✗'}(${details.warmup.quizAttempts} lần)`);
    }
    if (typeof details.rubikXp === 'number') {
      parts.push(`XP: ${details.rubikXp}`);
    }
    if (details.rubikStats && typeof details.rubikStats.totalAttempts === 'number') {
      parts.push(`Rubik: ${details.rubikStats.correctCount || 0}✓/${details.rubikStats.wrongCount || 0}✗`);
    }
    if (typeof details.exerciseCount === 'number') {
      parts.push(`Lab: ${details.exerciseCount}/4`);
    }
    if (Array.isArray(details.missingItems) && details.missingItems.length > 0) {
      parts.push(`Thiếu: ${details.missingItems.length}`);
    }
    if (typeof details.activeSeconds === 'number' && details.activeSeconds > 0) {
      parts.push(`${Math.round(details.activeSeconds / 60)}p`);
    }
    return parts.join(' • ');
  }

  function postWithTimeout(endpoint, bodyText, timeoutMs) {
    if (typeof global.fetch !== 'function') return;
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = controller
      ? setTimeout(() => {
          try {
            controller.abort();
          } catch {}
        }, timeoutMs)
      : null;

    const options = {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: bodyText
    };
    if (controller) options.signal = controller.signal;

    global
      .fetch(endpoint, options)
      .catch(() => {})
      .finally(() => {
        if (timer) clearTimeout(timer);
      });
  }

  function syncLesson(payload) {
    try {
      const session = getSession();
      if (!session) return null;

      const safePayload = payload && typeof payload === 'object' ? payload : {};
      const lessonNum = toFiniteNumber(safePayload.lessonNum, 14, 1, 99);
      const progress = toFiniteNumber(safePayload.progress, 0, 0, 100);
      const score = toFiniteNumber(safePayload.score, 0, 0, 100);
      const details =
        safePayload.details && typeof safePayload.details === 'object'
          ? safePayload.details
          : {};
      const updatedAt = new Date().toISOString();

      const entry = {
        studentName: session.name,
        className: session.className,
        lessonNum,
        progress,
        score,
        details,
        updatedAt
      };

      const records = loadRecords();
      const idx = records.findIndex(
        (r) =>
          String(r.studentName || '').trim() === entry.studentName &&
          String(r.className || '').trim() === entry.className &&
          Number(r.lessonNum) === lessonNum
      );
      if (idx >= 0) records[idx] = entry;
      else records.push(entry);
      saveRecords(records);

      const endpoint = getEndpoint();
      const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false;
      if (endpoint && isOnline) {
        let bodyText = '';
        try {
          bodyText = JSON.stringify(entry);
        } catch {
          bodyText = JSON.stringify({
            studentName: entry.studentName,
            className: entry.className,
            lessonNum: entry.lessonNum,
            progress: entry.progress,
            score: entry.score,
            details: {},
            updatedAt: entry.updatedAt
          });
        }

        const sig = `${entry.studentName}|${entry.className}|${entry.lessonNum}|${entry.progress}|${entry.score}|${bodyText.length}`;
        const now = Date.now();
        if (global.__tin12LastSig === sig && now - (global.__tin12LastAt || 0) < 5000) {
          return entry;
        }
        global.__tin12LastSig = sig;
        global.__tin12LastAt = now;

        postWithTimeout(endpoint, bodyText, 8000);
      }

      return entry;
    } catch {
      return null;
    }
  }

  global.Tin12Sync = {
    getSession,
    getEndpoint,
    syncLesson,
    buildSummaryText
  };
})(window);
