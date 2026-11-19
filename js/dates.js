/* =========================================================
   dates.js — работа с датами и периодами (день / неделя / месяц / год)
   Все ключи считаются в локальном времени пользователя.
   ========================================================= */
(function () {
  'use strict';
  const PT = (window.PT = window.PT || {});

  const pad = (n) => String(n).padStart(2, '0');

  /** 'YYYY-MM-DD' для даты */
  function dayKey(d = new Date()) {
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  /** Date из 'YYYY-MM-DD' (полночь по локальному времени) */
  function parseDay(key) {
    const [y, m, d] = String(key).split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
  }

  function addDays(d, n) {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    x.setDate(x.getDate() + n);
    return x;
  }

  /** Разница в днях: a - b (ключи 'YYYY-MM-DD') */
  function diffDays(a, b) {
    return Math.round((parseDay(a) - parseDay(b)) / 86400000);
  }

  /** ISO-неделя (понедельник — первый день) */
  function isoWeek(d) {
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const day = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - day);
    const year = t.getUTCFullYear();
    const yearStart = new Date(Date.UTC(year, 0, 1));
    const week = Math.ceil(((t - yearStart) / 86400000 + 1) / 7);
    return { year, week };
  }

  const weekKey = (d) => {
    const { year, week } = isoWeek(d);
    return `${year}-W${pad(week)}`;
  };
  const monthKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  const yearKey = (d) => String(d.getFullYear());

  /** Ключ текущего периода категории */
  function periodKey(cat, d = new Date()) {
    switch (cat) {
      case 'daily': return dayKey(d);
      case 'weekly': return weekKey(d);
      case 'monthly': return monthKey(d);
      case 'yearly': return yearKey(d);
      default: return 'all';
    }
  }

  /** Понедельник недели, в которую попадает дата */
  function weekStart(d) {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
    return x;
  }

  const fmt = (opts) => new Intl.DateTimeFormat('ru-RU', opts);
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  /** Склонение: plural(3, ['день','дня','дней']) */
  function plural(n, forms) {
    const a = Math.abs(n) % 100, b = a % 10;
    if (a > 10 && a < 20) return forms[2];
    if (b > 1 && b < 5) return forms[1];
    if (b === 1) return forms[0];
    return forms[2];
  }

  const dayMonth = (d) => fmt({ day: 'numeric', month: 'long' }).format(d);
  const shortDay = (d) => fmt({ day: 'numeric', month: 'short' }).format(d).replace('.', '');
  const weekdayLong = (d) => fmt({ weekday: 'long' }).format(d);
  const monthYear = (d) => cap(fmt({ month: 'long', year: 'numeric' }).format(d).replace(/\s*г\.?$/, ''));
  const monthName = (d) => cap(fmt({ month: 'long' }).format(d));

  /** Подпись периода для заголовка категории */
  function periodLabel(cat, d = new Date()) {
    switch (cat) {
      case 'daily':
        return cap(`${weekdayLong(d)}, ${dayMonth(d)}`);
      case 'weekly': {
        const s = weekStart(d), e = addDays(s, 6);
        const range = s.getMonth() === e.getMonth()
          ? `${s.getDate()}–${dayMonth(e)}`
          : `${dayMonth(s)} – ${dayMonth(e)}`;
        return `Неделя ${isoWeek(d).week} · ${range}`;
      }
      case 'monthly':
        return monthYear(d);
      case 'yearly':
        return `${d.getFullYear()} год`;
      default:
        return 'Без срока';
    }
  }

  /** Сколько осталось до конца периода */
  function remainingLabel(cat, now = new Date()) {
    let end;
    if (cat === 'daily') {
      end = addDays(now, 1);
      const h = Math.max(0, Math.ceil((end - now) / 3600000));
      return `осталось ${h} ${plural(h, ['час', 'часа', 'часов'])}`;
    }
    if (cat === 'weekly') end = addDays(weekStart(now), 7);
    else if (cat === 'monthly') end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    else if (cat === 'yearly') end = new Date(now.getFullYear() + 1, 0, 1);
    else return '';
    const days = Math.max(0, Math.round((end - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000));
    return `осталось ${days} ${plural(days, ['день', 'дня', 'дней'])}`;
  }

  /** Человекочитаемое имя прошедшего периода по ключу */
  function periodKeyLabel(cat, key) {
    if (cat === 'daily') return cap(`${fmt({ weekday: 'short' }).format(parseDay(key))}, ${dayMonth(parseDay(key))}`);
    if (cat === 'weekly') {
      const [y, w] = key.split('-W');
      return `Неделя ${Number(w)}, ${y}`;
    }
    if (cat === 'monthly') {
      const [y, m] = key.split('-').map(Number);
      return monthYear(new Date(y, m - 1, 1));
    }
    if (cat === 'yearly') return `${key} год`;
    return key;
  }

  PT.dates = {
    pad, dayKey, parseDay, addDays, diffDays, isoWeek, weekKey, monthKey, yearKey,
    periodKey, weekStart, plural, dayMonth, shortDay, weekdayLong, monthYear, monthName,
    periodLabel, remainingLabel, periodKeyLabel, cap,
  };
})();
