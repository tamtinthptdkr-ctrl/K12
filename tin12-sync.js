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

  function getSession() {
    try {
      const raw = localStorage.getItem(KEYS.session);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && parsed.role === 'student' ? parsed : null;
    } catch {
      return null;
    }
  }

  function getEndpoint() {
    try {
      const saved = (localStorage.getItem(KEYS.endpoint) || '').trim();
      return saved || DEFAULT_ENDPOINT;
    } catch {
      return DEFAULT_ENDPOINT;
    }
  }

  function loadRecords() {
    try {
      const raw = localStorage.getItem(KEYS.records);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  function saveRecords(records) {
    try {
      localStorage.setItem(KEYS.records, JSON.stringify(records));
    } catch {}
  }

  function buildSummaryText(details) {
    if (!details || typeof details !== 'object') return '';
    const parts = [];
    if (Array.isArray(details.completedTabs)) {
      parts.push(`Tab: ${details.completedTabs.length}/4`);
    }
    if (typeof details.rubikXp === 'number') {
      parts.push(`XP: ${details.rubikXp}`);
    }
    if (typeof details.exerciseCount === 'number') {
      parts.push(`BT: ${details.exerciseCount}`);
    }
    if (details.labUsed) parts.push('Lab');
    if (details.quizDone) parts.push('Quiz');
    if (typeof details.activeSeconds === 'number') {
      parts.push(`${Math.round(details.activeSeconds / 60)}p`);
    }
    return parts.join(' • ');
  }

  function syncLesson(payload) {
    const session = getSession();
    if (!session || !session.name || !session.className) return null;

    const lessonNum = Number(payload && payload.lessonNum ? payload.lessonNum : 14);
    const progress = Math.max(0, Math.min(100, Number((payload && payload.progress) || 0)));
    const score = Math.max(0, Math.min(100, Number((payload && payload.score) || 0)));
    const details = payload && payload.details && typeof payload.details === 'object' ? payload.details : {};
    const updatedAt = new Date().toISOString();

    const entry = {
      studentName: String(session.name).trim(),
      className: String(session.className).trim(),
      lessonNum,
      progress,
      score,
      details,
      updatedAt
    };

    const records = loadRecords();
    const idx = records.findIndex(
      (r) =>
        String(r.studentName).trim() === entry.studentName &&
        String(r.className).trim() === entry.className &&
        Number(r.lessonNum) === lessonNum
    );
    if (idx >= 0) records[idx] = entry;
    else records.push(entry);
    saveRecords(records);

    const endpoint = getEndpoint();
    if (endpoint && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      const sig = JSON.stringify({
        n: entry.studentName,
        c: entry.className,
        l: entry.lessonNum,
        p: entry.progress,
        s: entry.score,
        d: entry.details
      });
      const now = Date.now();
      if (global.__tin12LastSig === sig && now - (global.__tin12LastAt || 0) < 5000) {
        return entry;
      }
      global.__tin12LastSig = sig;
      global.__tin12LastAt = now;

      fetch(endpoint, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(entry)
      }).catch(() => {});
    }

    return entry;
  }

  global.Tin12Sync = {
    getSession,
    getEndpoint,
    syncLesson,
    buildSummaryText
  };
})(window);
