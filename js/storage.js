/* =========================================================
   storage.js — сохранение в LocalStorage, проверка данных,
   экспорт и импорт резервной копии JSON.
   ========================================================= */
(function () {
  'use strict';
  const PT = (window.PT = window.PT || {});

  const KEY = 'personal-progress-tracker.v1';
  const VERSION = 1;
  const CAT_KEYS = ['daily', 'weekly', 'monthly', 'yearly', 'longterm'];
  const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      return normalize(JSON.parse(raw));
    } catch (e) {
      console.warn('Не удалось прочитать данные:', e);
      return null;
    }
  }

  function save(state) {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      console.warn('Не удалось сохранить данные:', e);
      return false;
    }
  }

  function clear() {
    try { localStorage.removeItem(KEY); } catch (e) { /* хранилище недоступно */ }
  }

  const str = (v, max) => (typeof v === 'string' ? v : v == null ? '' : String(v)).slice(0, max);
  const pair = (v) => Array.isArray(v) && v.length === 2 ? [Math.max(0, v[0] | 0), Math.max(0, v[1] | 0)] : null;

  /**
   * Приводит любые входные данные (из хранилища или файла импорта)
   * к корректной структуре. Бросает ошибку, если данные не похожи на трекер.
   */
  function normalize(input) {
    let data = input;
    if (data && data.app === 'personal-progress-tracker' && data.data) data = data.data;
    if (!data || typeof data !== 'object' || !Array.isArray(data.tasks)) {
      throw new Error('В файле нет списка задач (tasks).');
    }

    const tasks = data.tasks
      .filter((t) => t && CAT_KEYS.includes(t.cat) && str(t.title, 200).trim())
      .map((t) => ({
        id: str(t.id, 40) || Math.random().toString(36).slice(2, 10),
        cat: t.cat,
        title: str(t.title, 200).trim(),
        desc: str(t.desc, 1000),
        due: DAY_RE.test(t.due) ? t.due : '',
        done: !!t.done,
        doneAt: t.done && t.doneAt ? str(t.doneAt, 40) : null,
        createdAt: str(t.createdAt, 40) || new Date().toISOString(),
        sample: !!t.sample,
      }));

    const history = {};
    if (data.history && typeof data.history === 'object') {
      for (const [day, entry] of Object.entries(data.history)) {
        if (!DAY_RE.test(day) || !entry || typeof entry !== 'object') continue;
        const clean = {};
        for (const c of CAT_KEYS) { const p = pair(entry[c]); if (p) clean[c] = p; }
        history[day] = clean;
      }
    }

    const log = (Array.isArray(data.log) ? data.log : [])
      .filter((l) => l && DAY_RE.test(l.date) && CAT_KEYS.includes(l.cat))
      .map((l) => ({
        id: str(l.id, 40) || Math.random().toString(36).slice(2, 10),
        taskId: str(l.taskId, 40),
        title: str(l.title, 200),
        cat: l.cat,
        date: l.date,
        ts: Number(l.ts) || Date.now(),
        sample: !!l.sample,
      }));

    const archive = (Array.isArray(data.archive) ? data.archive : [])
      .filter((a) => a && CAT_KEYS.includes(a.cat) && a.period)
      .map((a) => ({
        cat: a.cat, period: str(a.period, 20),
        done: Math.max(0, a.done | 0), total: Math.max(0, a.total | 0),
        closedAt: str(a.closedAt, 40),
      }));

    const periods = {};
    if (data.periods && typeof data.periods === 'object') {
      for (const c of ['daily', 'weekly', 'monthly', 'yearly']) {
        if (typeof data.periods[c] === 'string') periods[c] = data.periods[c];
      }
    }

    const ar = (data.settings && data.settings.autoReset) || {};
    const settings = {
      autoReset: {
        daily: ar.daily !== false,
        weekly: ar.weekly !== false,
        monthly: ar.monthly !== false,
        yearly: ar.yearly === true,
      },
    };

    return { version: VERSION, tasks, history, log, archive, periods, settings };
  }

  /** Строка JSON резервной копии */
  function toBackup(state) {
    return JSON.stringify({
      app: 'personal-progress-tracker',
      version: VERSION,
      exportedAt: new Date().toISOString(),
      data: state,
    }, null, 2);
  }

  /** Разбор строки резервной копии (ошибка с понятным текстом) */
  function fromBackup(text) {
    let parsed;
    try { parsed = JSON.parse(text); } catch (e) {
      throw new Error('Это не JSON. Выберите файл, сохранённый кнопкой «Экспорт».');
    }
    return normalize(parsed);
  }

  PT.storage = { KEY, VERSION, CAT_KEYS, load, save, clear, normalize, toBackup, fromBackup };
})();
