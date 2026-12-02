/* =========================================================
   app.js — состояние приложения, рендер, события.

   Поток данных:
     действие пользователя → изменение state → commit()
       (снимок истории + сохранение в LocalStorage)
     → точечное обновление интерфейса и диаграмм.
   ========================================================= */
(function () {
  'use strict';
  const PT = window.PT;
  const D = PT.dates, S = PT.storage, C = PT.charts;

  /* ---------- Категории ---------- */
  const CATS = [
    { key: 'daily', title: 'Ежедневные задачи', nav: 'День', overview: 'Сегодня', pctLabel: 'за день', empty: 'Добавьте привычки, которые хотите выполнять каждый день.' },
    { key: 'weekly', title: 'Еженедельные задачи', nav: 'Неделя', overview: 'Неделя', pctLabel: 'за неделю', empty: 'Добавьте задачи на эту неделю.' },
    { key: 'monthly', title: 'Ежемесячные задачи', nav: 'Месяц', overview: 'Месяц', pctLabel: 'за месяц', empty: 'Добавьте задачи на этот месяц.' },
    { key: 'yearly', title: 'Годовые цели', nav: 'Год', overview: 'Год', pctLabel: 'за год', empty: 'Добавьте цели на этот год.' },
    { key: 'longterm', title: 'Долгосрочные цели', nav: 'Цели', overview: 'Долгосрочные', pctLabel: 'всего', empty: 'Добавьте большие цели на годы вперёд.' },
  ];
  const CAT = Object.fromEntries(CATS.map((c) => [c.key, c]));
  const RESETTABLE = ['daily', 'weekly', 'monthly', 'yearly'];

  /* ---------- Иконки ---------- */
  const I = {
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>',
    trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    cal: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>',
    sunrise: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 18h16M7 14a5 5 0 0 1 10 0M12 4v4M5.6 7.6l1.4 1.4M18.4 7.6L17 9"/></svg>',
  };

  /* ---------- Утилиты ---------- */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const pct = (d, t) => (t ? Math.round((d / t) * 100) : 0);
  const nowIso = () => new Date().toISOString();

  let state;
  const charts = {};
  let calMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  let selectedDay = D.dayKey();
  let saveWarned = false;

  /* =========================================================
     Состояние
     ========================================================= */

  /** День, к которому сейчас относятся ежедневные задачи (может быть «завтра» после «Завершить день») */
  function dailyDay() {
    const today = D.dayKey();
    const p = state && state.periods.daily;
    return p && p > today ? p : today;
  }

  function defaultDue(cat) {
    const now = new Date();
    if (cat === 'daily') return dailyDay();
    if (cat === 'weekly') return D.dayKey(D.addDays(D.weekStart(now), 6));
    if (cat === 'monthly') return D.dayKey(new Date(now.getFullYear(), now.getMonth() + 1, 0));
    if (cat === 'yearly') return `${now.getFullYear()}-12-31`;
    return '';
  }

  function sampleState() {
    const today = D.dayKey();
    const t = (cat, title, desc, done, due) => ({
      id: uid(), cat, title, desc, due: due === undefined ? defaultDue(cat) : due,
      done, doneAt: done ? nowIso() : null, createdAt: nowIso(), sample: true,
    });
    const tasks = [
      t('daily', 'Зарядка 20 минут', 'Разминка, планка, растяжка', true),
      t('daily', 'Прочитать 20 страниц', 'Текущая книга — до конца главы', true),
      t('daily', 'Выпить 2 литра воды', '', false),
      t('daily', 'Час английского', 'Слова в Anki + один урок', false),
      t('weekly', 'Три тренировки в зале', 'Пн, ср, пт', true),
      t('weekly', 'Спланировать следующую неделю', 'В воскресенье вечером, 30 минут', false),
      t('weekly', 'Позвонить родителям', '', false),
      t('monthly', 'Прочитать две книги', '', false),
      t('monthly', 'Отложить 10% дохода', 'Перевести на накопительный счёт', true),
      t('monthly', 'Пройти модуль онлайн-курса', '', false),
      t('yearly', 'Сдать IELTS на 7.0', 'Экзамен — до конца года', false),
      t('yearly', 'Пробежать полумарафон', '21,1 км, цель — быстрее 2 часов', false),
      t('yearly', 'Финансовая подушка на 6 месяцев', '', false),
      t('longterm', 'Свободно говорить на трёх языках', '', false, ''),
      t('longterm', 'Открыть своё дело', '', false, ''),
      t('longterm', 'Купить квартиру', '', false, ''),
    ];
    const log = tasks.filter((x) => x.done).map((x) => ({
      id: uid(), taskId: x.id, title: x.title, cat: x.cat, date: today, ts: Date.now(), sample: true,
    }));
    const now = new Date();
    const periods = {};
    RESETTABLE.forEach((c) => (periods[c] = D.periodKey(c, now)));
    return S.normalize({ tasks, log, history: {}, archive: [], periods, settings: {} });
  }

  function catStats(cat) {
    let done = 0, total = 0;
    for (const t of state.tasks) if (t.cat === cat) { total++; if (t.done) done++; }
    return { done, total, left: total - done, pct: pct(done, total) };
  }

  function overallStats() {
    const total = state.tasks.length;
    const done = state.tasks.filter((t) => t.done).length;
    return { done, total, left: total - done, pct: pct(done, total) };
  }

  /** Записывает текущие показатели в историю по дням */
  function snapshot() {
    const today = D.dayKey();
    const dd = dailyDay();
    const h = state.history;
    const entry = Object.assign({}, h[today]);
    ['weekly', 'monthly', 'yearly', 'longterm'].forEach((c) => {
      const s = catStats(c); entry[c] = [s.done, s.total];
    });
    const ds = catStats('daily');
    if (dd === today) entry.daily = [ds.done, ds.total];
    h[today] = entry;
    if (dd !== today) h[dd] = Object.assign({}, h[dd], { daily: [ds.done, ds.total] });
  }

  function commit() {
    snapshot();
    if (state.log.length > 5000) state.log = state.log.slice(-5000);
    if (state.archive.length > 300) state.archive = state.archive.slice(0, 300);
    const ok = S.save(state);
    if (!ok && !saveWarned) {
      saveWarned = true;
      toast('Не удалось сохранить: браузер запретил доступ к хранилищу. Сделайте экспорт, чтобы не потерять данные.', 'error');
    }
  }

  /** Переносит дату задачи в новый период (для повторяющихся задач) */
  function shiftDue(cat, due, now) {
    if (!due) return due;
    if (cat === 'daily') return dailyDay();
    let d = D.parseDay(due);
    if (cat === 'weekly') {
      const ws = D.weekStart(now);
      while (d < ws) d = D.addDays(d, 7);
      return D.dayKey(d);
    }
    if (cat === 'monthly') {
      const ms = new Date(now.getFullYear(), now.getMonth(), 1);
      if (d >= ms) return due;
      const last = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
      return D.dayKey(new Date(now.getFullYear(), now.getMonth(), Math.min(d.getDate(), last)));
    }
    if (cat === 'yearly') {
      if (d.getFullYear() >= now.getFullYear()) return due;
      const last = new Date(now.getFullYear(), d.getMonth() + 1, 0).getDate();
      return D.dayKey(new Date(now.getFullYear(), d.getMonth(), Math.min(d.getDate(), last)));
    }
    return due;
  }

  function resetCategory(cat, now) {
    state.tasks.forEach((t) => {
      if (t.cat !== cat) return;
      t.done = false; t.doneAt = null;
      t.due = shiftDue(cat, t.due, now);
    });
  }

  /**
   * Проверка смены периода: новый день, неделя, месяц, год.
   * Итог прошедшего периода сохраняется в архив, задачи сбрасываются
   * (если в настройках включён автосброс).
   */
  function rollover() {
    const now = new Date();
    const messages = [];
    let changed = false;
    for (const cat of RESETTABLE) {
      const cur = D.periodKey(cat, now);
      const prev = state.periods[cat];
      if (prev && prev >= cur) continue; // тот же период или день уже начат досрочно
      changed = true;
      if (prev) {
        const s = catStats(cat);
        if (s.total) state.archive.unshift({ cat, period: prev, done: s.done, total: s.total, closedAt: now.toISOString() });
        if (state.settings.autoReset[cat]) {
          state.periods[cat] = cur;
          resetCategory(cat, now);
          messages.push({ daily: 'Новый день', weekly: 'Новая неделя', monthly: 'Новый месяц', yearly: 'Новый год' }[cat]);
        }
      }
      state.periods[cat] = cur;
    }
    if (changed) {
      commit();
      if (messages.length) toast(`${messages.join(', ')} — отметки сброшены, итоги сохранены в истории.`);
    }
    return changed;
  }

  /* =========================================================
     Действия
     ========================================================= */

  function findTask(id) { return state.tasks.find((t) => t.id === id); }

  function logDate(cat) { return cat === 'daily' ? dailyDay() : D.dayKey(); }

  function toggleTask(id, checked) {
    const t = findTask(id);
    if (!t || t.done === checked) return;
    t.done = checked;
    t.doneAt = checked ? nowIso() : null;
    if (checked) {
      state.log.push({ id: uid(), taskId: t.id, title: t.title, cat: t.cat, date: logDate(t.cat), ts: Date.now(), sample: t.sample });
    } else {
      // убираем последнюю отметку этой задачи в текущем периоде
      const curKey = t.cat === 'daily' ? dailyDay() : D.periodKey(t.cat);
      for (let i = state.log.length - 1; i >= 0; i--) {
        const l = state.log[i];
        if (l.taskId !== t.id) continue;
        const k = t.cat === 'daily' ? l.date : D.periodKey(t.cat, D.parseDay(l.date));
        if (t.cat === 'longterm' || k === curKey) state.log.splice(i, 1);
        break;
      }
    }
    commit();

    const li = $(`.task[data-id="${CSS.escape(id)}"]`);
    if (li) {
      li.classList.toggle('is-done', checked);
      $('.task__meta', li).innerHTML = metaHtml(t);
      if (checked) { li.classList.remove('just-done'); void li.offsetWidth; li.classList.add('just-done'); }
    }
    updateCategoryStats(t.cat, true);
    updateOverview();
    renderCalendar();
    renderHistory();
  }

  function saveTask(data, id) {
    if (id) {
      const t = findTask(id);
      if (!t) return;
      const oldCat = t.cat;
      Object.assign(t, data, { sample: false });
      if (oldCat !== t.cat) {
        // при переносе в другую категорию отметка выполнения сохраняется
        renderCategory(oldCat);
      }
      toast('Задача обновлена');
    } else {
      state.tasks.push(Object.assign({ id: uid(), done: false, doneAt: null, createdAt: nowIso(), sample: false }, data));
      toast('Задача добавлена');
    }
    commit();
    renderCategory(data.cat);
    updateOverview();
    renderCalendar();
    renderHistory();
    renderBanner();
  }

  function deleteTask(id) {
    const t = findTask(id);
    if (!t) return;
    const li = $(`.task[data-id="${CSS.escape(id)}"]`);
    const finish = () => {
      state.tasks = state.tasks.filter((x) => x.id !== id);
      commit();
      renderCategory(t.cat);
      updateOverview();
      renderCalendar();
      renderHistory();
      renderBanner();
      toast('Задача удалена');
    };
    if (li && !reducedMotion()) { li.classList.add('is-leaving'); setTimeout(finish, 220); } else finish();
  }

  /** «Завершить день»: итог дня в архив, ежедневные задачи начинаются заново со следующего дня */
  function closeDay() {
    const dd = dailyDay();
    if (dd > D.dayKey()) return;
    const s = catStats('daily');
    snapshot();
    if (s.total) state.archive.unshift({ cat: 'daily', period: dd, done: s.done, total: s.total, closedAt: nowIso() });
    state.periods.daily = D.dayKey(D.addDays(D.parseDay(dd), 1));
    resetCategory('daily', new Date());
    commit();
    renderCategory('daily');
    updateOverview();
    renderCalendar();
    renderHistory();
    renderArchive();
    toast(`День закрыт: ${s.done} из ${s.total}. Ежедневные задачи готовы на завтра.`);
  }

  function clearSamples() {
    state.tasks = state.tasks.filter((t) => !t.sample);
    state.log = state.log.filter((l) => !l.sample);
    state.history = {};
    commit();
    renderAll();
    toast('Примеры удалены. Добавьте свои задачи.');
  }

  function wipeAll() {
    S.clear();
    state = S.normalize({ tasks: [], periods: Object.fromEntries(RESETTABLE.map((c) => [c, D.periodKey(c)])) });
    commit();
    renderAll();
    toast('Все данные удалены');
  }

  /* =========================================================
     Рендер
     ========================================================= */

  function reducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function metaHtml(t) {
    const parts = [];
    if (t.due) {
      const diff = D.diffDays(t.due, D.dayKey());
      let txt;
      if (diff === 0) txt = 'Сегодня';
      else if (diff === 1) txt = 'Завтра';
      else if (diff === -1) txt = 'Вчера';
      else {
        const d = D.parseDay(t.due);
        txt = D.shortDay(d) + (d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : '');
      }
      const late = !t.done && diff < 0;
      parts.push(`<span class="chip${late ? ' chip--late' : ''}" title="Дата выполнения">${I.cal}${late ? 'Просрочено · ' : ''}${esc(txt)}</span>`);
    }
    if (t.done && t.doneAt) {
      const d = new Date(t.doneAt);
      parts.push(`<span class="chip chip--done">${I.check}${D.shortDay(d)}, ${D.pad(d.getHours())}:${D.pad(d.getMinutes())}</span>`);
    }
    if (t.sample) parts.push('<span class="chip chip--sample">пример</span>');
    return parts.join('');
  }

  function taskHtml(t) {
    const cid = 'chk-' + t.id;
    return `
      <li class="task${t.done ? ' is-done' : ''}" data-id="${esc(t.id)}">
        <label class="check" for="${esc(cid)}">
          <input type="checkbox" class="task-check" id="${esc(cid)}" data-id="${esc(t.id)}" ${t.done ? 'checked' : ''}
                 aria-label="Отметить «${esc(t.title)}» выполненной">
          <span class="check__box">${I.check}</span>
        </label>
        <div class="task__main">
          <p class="task__title">${esc(t.title)}</p>
          ${t.desc ? `<p class="task__desc">${esc(t.desc)}</p>` : ''}
          <div class="task__meta">${metaHtml(t)}</div>
        </div>
        <div class="task__actions">
          <button class="icon-btn" type="button" data-edit="${esc(t.id)}" aria-label="Редактировать «${esc(t.title)}»" title="Редактировать">${I.edit}</button>
          <button class="icon-btn icon-btn--danger" type="button" data-delete="${esc(t.id)}" aria-label="Удалить «${esc(t.title)}»" title="Удалить">${I.trash}</button>
        </div>
      </li>`;
  }

  function buildCategories() {
    const root = $('#categories');
    root.innerHTML = CATS.map((c) => `
      <section class="cat" id="${c.key}" style="--c: var(--c-${c.key})" aria-labelledby="h-${c.key}">
        <header class="cat__head">
          <div class="cat__titles">
            <h2 id="h-${c.key}"><span class="cat__dot"></span>${c.title}</h2>
            <p class="cat__period" data-period></p>
          </div>
          <div class="cat__actions">
            ${c.key === 'daily' ? `<button class="btn btn--ghost" type="button" id="btn-close-day">${I.sunrise}<span>Завершить день</span></button>` : ''}
            <button class="btn btn--primary" type="button" data-add="${c.key}">${I.plus}<span>Задача</span></button>
          </div>
        </header>
        <div class="cat__body">
          <aside class="cat__stats">
            <div class="donut">
              <canvas id="chart-${c.key}" aria-label="Диаграмма выполнения: ${c.title}" role="img"></canvas>
              <div class="donut__center"><span class="donut__pct" data-pct>0%</span><span class="donut__label">${c.pctLabel}</span></div>
            </div>
            <div class="stats__side">
              <dl class="counters">
                <div><dt>Выполнено</dt><dd data-done>0</dd></div>
                <div><dt>Осталось</dt><dd data-left>0</dd></div>
                <div><dt>Всего</dt><dd data-total>0</dd></div>
              </dl>
              <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-label="Прогресс ${c.pctLabel}"><span class="bar__fill" data-bar></span></div>
            </div>
          </aside>
          <div class="cat__list">
            <ul class="tasks" data-list></ul>
            <div class="empty" data-empty hidden>
              <p>${c.empty}</p>
              <button class="btn btn--ghost" type="button" data-add="${c.key}">${I.plus}<span>Добавить первую задачу</span></button>
            </div>
          </div>
        </div>
      </section>`).join('');

    CATS.forEach((c) => {
      charts[c.key] = C.createDonut($('#chart-' + c.key), {
        colors: [C.css('--c-' + c.key)],
        labels: ['Выполнено'],
        cutout: '80%',
        rounded: true,
        tooltip: (i, v) => (i === 0 ? `Выполнено: ${v[0]}` : `Осталось: ${v[1]}`),
      });
    });
  }

  function renderCategory(cat) {
    const sec = $('#' + cat);
    if (!sec) return;
    const now = new Date();
    let label;
    if (cat === 'daily') {
      const dd = dailyDay();
      const ahead = dd > D.dayKey();
      label = (ahead ? 'Завтра · ' : '') + D.periodLabel('daily', D.parseDay(dd)) + (ahead ? '' : ' · ' + D.remainingLabel('daily', now));
      const btn = $('#btn-close-day');
      if (btn) {
        btn.disabled = ahead;
        btn.title = ahead ? 'Завтрашний день уже начат' : 'Сохранить итог дня и подготовить ежедневные задачи на завтра';
      }
    } else {
      label = D.periodLabel(cat, now);
      const rem = D.remainingLabel(cat, now);
      if (rem) label += ' · ' + rem;
    }
    $('[data-period]', sec).textContent = label;
    const tasks = state.tasks.filter((t) => t.cat === cat);
    $('[data-list]', sec).innerHTML = tasks.map(taskHtml).join('');
    $('[data-empty]', sec).hidden = tasks.length > 0;
    updateCategoryStats(cat, false);
  }

  function updateCategoryStats(cat, pulse) {
    const sec = $('#' + cat);
    const s = catStats(cat);
    $('[data-done]', sec).textContent = s.done;
    $('[data-left]', sec).textContent = s.left;
    $('[data-total]', sec).textContent = s.total;
    const pctEl = $('[data-pct]', sec);
    pctEl.textContent = s.pct + '%';
    $('[data-bar]', sec).style.width = s.pct + '%';
    $('.bar', sec).setAttribute('aria-valuenow', s.pct);
    sec.classList.toggle('is-complete', s.total > 0 && s.done === s.total);
    if (pulse) { pctEl.classList.remove('pulse'); void pctEl.offsetWidth; pctEl.classList.add('pulse'); }
    charts[cat].set([s.done, s.left]);
  }

  function streak() {
    let n = 0;
    let d = new Date();
    const today = D.dayKey(d);
    const h = state.history;
    const full = (k) => h[k] && h[k].daily && h[k].daily[1] > 0 && h[k].daily[0] === h[k].daily[1];
    if (!full(today)) d = D.addDays(d, -1);
    while (full(D.dayKey(d)) && n < 3650) { n++; d = D.addDays(d, -1); }
    return n;
  }

  function buildOverview() {
    $('#period-rows').innerHTML = CATS.map((c) => `
      <a class="prow" href="#${c.key}" style="--c: var(--c-${c.key})">
        <span class="prow__label">${c.overview}</span>
        <span class="bar bar--thin"><span class="bar__fill" data-obar="${c.key}"></span></span>
        <span class="prow__pct" data-opct="${c.key}">0%</span>
        <span class="prow__count" data-ocount="${c.key}">0/0</span>
      </a>`).join('');

    $('#overall-legend').innerHTML = CATS.map((c) => `
      <li style="--c: var(--c-${c.key})"><span class="dot"></span><span>${c.nav}</span><b data-leg="${c.key}">0/0</b></li>`).join('');

    charts.overall = C.createDonut($('#chart-overall'), {
      colors: CATS.map((c) => C.css('--c-' + c.key)),
      labels: CATS.map((c) => c.title),
      cutout: '74%',
      spacing: 2,
      tooltip: (i, v) => (i < CATS.length ? `${CATS[i].title}: ${v[i]} выполнено` : `Осталось: ${v[i]}`),
    });
    charts.history = C.createLine($('#chart-history'), { color: C.css('--c-daily') });
  }

  function updateOverview() {
    const o = overallStats();
    $('#overall-pct').textContent = o.pct + '%';
    $('#kpi-total').textContent = o.total;
    $('#kpi-done').textContent = o.done;
    $('#kpi-left').textContent = o.left;
    const st = streak();
    $('#kpi-streak').textContent = st;
    $('#kpi-streak-unit').textContent = D.plural(st, ['день подряд', 'дня подряд', 'дней подряд']);

    const values = [];
    CATS.forEach((c) => {
      const s = catStats(c.key);
      values.push(s.done);
      $(`[data-obar="${c.key}"]`).style.width = s.pct + '%';
      $(`[data-opct="${c.key}"]`).textContent = s.pct + '%';
      $(`[data-ocount="${c.key}"]`).textContent = `${s.done}/${s.total}`;
      $(`[data-leg="${c.key}"]`).textContent = `${s.done}/${s.total}`;
    });
    values.push(o.left);
    charts.overall.set(values);

    // история ежедневного выполнения за 14 дней
    const labels = [], vals = [], det = [];
    const end = D.parseDay(dailyDay() > D.dayKey() ? D.dayKey() : dailyDay());
    for (let i = 13; i >= 0; i--) {
      const d = D.addDays(end, -i);
      const k = D.dayKey(d);
      const e = state.history[k] && state.history[k].daily;
      labels.push(D.shortDay(d));
      if (e && e[1]) { vals.push(pct(e[0], e[1])); det.push(`Ежедневные: ${pct(e[0], e[1])}% (${e[0]} из ${e[1]})`); }
      else { vals.push(null); det.push('Нет данных'); }
    }
    charts.history.set(labels, vals, det);
    const tracked = vals.filter((v) => v != null);
    $('#history-avg').textContent = tracked.length
      ? `в среднем ${Math.round(tracked.reduce((a, b) => a + b, 0) / tracked.length)}% за ${tracked.length} ${D.plural(tracked.length, ['день', 'дня', 'дней'])}`
      : 'данные появятся по мере отметок';

    const now = new Date();
    $('#dateline').textContent = `${D.periodLabel('daily', now)} ${now.getFullYear()} · неделя ${D.isoWeek(now).week}`;
  }

  /* ---------- Календарь ---------- */
  function logByDay() {
    const m = {};
    for (const l of state.log) (m[l.date] = m[l.date] || []).push(l);
    return m;
  }

  function renderCalendar() {
    const byDay = logByDay();
    const y = calMonth.getFullYear(), m = calMonth.getMonth();
    $('#cal-title').textContent = D.monthYear(calMonth);
    const lead = (new Date(y, m, 1).getDay() + 6) % 7;
    const days = new Date(y, m + 1, 0).getDate();
    const today = D.dayKey();
    let html = '';
    for (let i = 0; i < lead; i++) html += '<span class="day day--blank" aria-hidden="true"></span>';
    for (let d = 1; d <= days; d++) {
      const k = D.dayKey(new Date(y, m, d));
      const e = state.history[k] && state.history[k].daily;
      const p = e && e[1] ? pct(e[0], e[1]) : null;
      const n = (byDay[k] || []).length;
      const cls = ['day'];
      if (k === today) cls.push('is-today');
      if (k === selectedDay) cls.push('is-selected');
      if (k > today) cls.push('is-future');
      if (p != null && p >= 60) cls.push('is-strong');
      const style = p != null ? ` style="--mix:${Math.max(14, Math.round(p * 0.9))}%"` : '';
      const aria = `${d} ${D.dayMonth(new Date(y, m, d)).split(' ')[1]}: ${p != null ? 'ежедневные ' + p + '%' : 'нет данных'}, отметок ${n}`;
      html += `<button type="button" class="${cls.join(' ')}${p != null ? ' has-data' : ''}" data-day="${k}"${style} aria-label="${aria}" aria-pressed="${k === selectedDay}">
        <span class="day__n">${d}</span>${n ? `<span class="day__count">${n}</span>` : ''}</button>`;
    }
    $('#cal-days').innerHTML = html;
    renderDayDetail(byDay);
  }

  function renderDayDetail(byDay) {
    byDay = byDay || logByDay();
    const k = selectedDay;
    const d = D.parseDay(k);
    const e = state.history[k] || {};
    const items = (byDay[k] || []).slice().sort((a, b) => a.ts - b.ts);
    const cats = CATS.filter((c) => e[c.key] && e[c.key][1]).map((c) => {
      const [dn, tt] = e[c.key];
      return `<li style="--c: var(--c-${c.key})"><span class="dd__cat">${c.overview}</span>
        <span class="bar bar--thin"><span class="bar__fill" style="width:${pct(dn, tt)}%"></span></span>
        <span class="dd__num">${pct(dn, tt)}%</span></li>`;
    }).join('');
    $('#day-detail').innerHTML = `
      <p class="eyebrow">${k === D.dayKey() ? 'Сегодня' : D.cap(D.weekdayLong(d))}</p>
      <h3>${D.dayMonth(d)} ${d.getFullYear()}</h3>
      ${cats ? `<ul class="dd__cats">${cats}</ul>` : '<p class="muted">Нет снимка прогресса за этот день.</p>'}
      <h4>Отмечено выполненным · ${items.length}</h4>
      ${items.length ? `<ul class="dd__log">${items.map((l) => {
        const t = new Date(l.ts);
        return `<li style="--c: var(--c-${l.cat})"><span class="dot"></span><span class="dd__title">${esc(l.title)}</span><time>${D.pad(t.getHours())}:${D.pad(t.getMinutes())}</time></li>`;
      }).join('')}</ul>` : '<p class="muted">В этот день задачи не отмечались.</p>'}`;
  }

  function renderHistory() {
    const byDay = logByDay();
    const keys = Object.keys(state.history).sort().reverse().slice(0, 30);
    const list = $('#history-list');
    if (!keys.length) {
      list.innerHTML = '<li class="muted">История начнёт заполняться, как только вы отметите первую задачу.</li>';
      return;
    }
    list.innerHTML = keys.map((k) => {
      const e = state.history[k].daily;
      const p = e && e[1] ? pct(e[0], e[1]) : null;
      const n = (byDay[k] || []).length;
      const d = D.parseDay(k);
      return `<li>
        <button type="button" class="hrow" data-day="${k}">
          <span class="hrow__date">${D.cap(new Intl.DateTimeFormat('ru-RU', { weekday: 'short' }).format(d))}, ${D.shortDay(d)}</span>
          <span class="bar bar--thin" style="--c: var(--c-daily)"><span class="bar__fill" style="width:${p || 0}%"></span></span>
          <span class="hrow__pct">${p == null ? '—' : p + '%'}</span>
          <span class="hrow__n">${e && e[1] ? `${e[0]}/${e[1]}` : ''}</span>
          <span class="hrow__log">${n} ${D.plural(n, ['отметка', 'отметки', 'отметок'])}</span>
        </button></li>`;
    }).join('');
  }

  function renderArchive() {
    const list = $('#archive-list');
    if (!state.archive.length) {
      list.innerHTML = '<li class="muted">Здесь появятся итоги прошедших дней, недель и месяцев.</li>';
      return;
    }
    list.innerHTML = state.archive.slice(0, 24).map((a) => {
      const p = pct(a.done, a.total);
      return `<li style="--c: var(--c-${a.cat})">
        <span class="dot"></span>
        <span class="arc__period">${esc(D.periodKeyLabel(a.cat, a.period))}</span>
        <span class="arc__cat">${CAT[a.cat].nav}</span>
        <span class="arc__val">${p}% <small>${a.done}/${a.total}</small></span>
      </li>`;
    }).join('');
  }

  function renderBanner() {
    $('#sample-banner').hidden = !state.tasks.some((t) => t.sample);
  }

  function renderAll() {
    CATS.forEach((c) => renderCategory(c.key));
    updateOverview();
    renderCalendar();
    renderHistory();
    renderArchive();
    renderBanner();
  }

  /* =========================================================
     Модальные окна
     ========================================================= */
  let lastFocus = null;

  function openModal(html, onReady) {
    const modal = $('#modal');
    lastFocus = document.activeElement;
    $('#modal-card').innerHTML = html;
    modal.hidden = false;
    document.body.classList.add('modal-open');
    requestAnimationFrame(() => modal.classList.add('is-open'));
    if (onReady) onReady($('#modal-card'));
    const first = $('#modal-card [autofocus]') || $('#modal-card input, #modal-card button');
    if (first) first.focus();
  }

  function closeModal() {
    const modal = $('#modal');
    if (modal.hidden) return;
    modal.classList.remove('is-open');
    document.body.classList.remove('modal-open');
    setTimeout(() => { modal.hidden = true; $('#modal-card').innerHTML = ''; }, reducedMotion() ? 0 : 180);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  function confirmDialog({ title, text, ok, danger, onOk }) {
    openModal(`
      <h3 class="modal__title" id="modal-title">${esc(title)}</h3>
      <p class="modal__text">${esc(text)}</p>
      <div class="modal__actions">
        <button type="button" class="btn btn--ghost" data-close>Отмена</button>
        <button type="button" class="btn ${danger ? 'btn--danger' : 'btn--primary'}" id="confirm-ok" autofocus>${esc(ok)}</button>
      </div>`, (card) => {
      $('#confirm-ok', card).addEventListener('click', () => { closeModal(); onOk(); });
    });
  }

  function openTaskForm(id, cat) {
    const t = id ? findTask(id) : null;
    const c = t ? t.cat : cat || 'daily';
    const v = t || { title: '', desc: '', due: defaultDue(c), cat: c };
    openModal(`
      <form id="task-form" novalidate>
        <h3 class="modal__title" id="modal-title">${t ? 'Редактировать задачу' : 'Новая задача'}</h3>
        <div class="field">
          <label for="f-title">Название</label>
          <input id="f-title" name="title" type="text" maxlength="200" required value="${esc(v.title)}" placeholder="Например: прочитать 20 страниц" autofocus>
          <p class="field__error" id="f-title-err" hidden>Введите название задачи.</p>
        </div>
        <div class="field">
          <label for="f-desc">Описание <span class="muted">— необязательно</span></label>
          <textarea id="f-desc" name="desc" rows="3" maxlength="1000" placeholder="Детали, шаги или критерий выполнения">${esc(v.desc)}</textarea>
        </div>
        <div class="field-row">
          <div class="field">
            <label for="f-cat">Категория</label>
            <select id="f-cat" name="cat">
              ${CATS.map((x) => `<option value="${x.key}"${x.key === v.cat ? ' selected' : ''}>${x.title}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="f-due">Дата выполнения</label>
            <input id="f-due" name="due" type="date" value="${esc(v.due)}">
          </div>
        </div>
        <div class="modal__actions">
          <button type="button" class="btn btn--ghost" data-close>Отмена</button>
          <button type="submit" class="btn btn--primary">${t ? 'Сохранить' : 'Добавить'}</button>
        </div>
      </form>`, (card) => {
      const form = $('#task-form', card);
      const due = $('#f-due', card);
      let dueTouched = !!t;
      due.addEventListener('input', () => { dueTouched = true; });
      $('#f-cat', card).addEventListener('change', (e) => { if (!dueTouched) due.value = defaultDue(e.target.value); });
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const title = $('#f-title', card).value.trim();
        $('#f-title-err', card).hidden = !!title;
        $('#f-title', card).setAttribute('aria-invalid', title ? 'false' : 'true');
        if (!title) { $('#f-title', card).focus(); return; }
        saveTask({
          title,
          desc: $('#f-desc', card).value.trim(),
          cat: $('#f-cat', card).value,
          due: /^\d{4}-\d{2}-\d{2}$/.test(due.value) ? due.value : '',
        }, id);
        closeModal();
      });
    });
  }

  function openSettings() {
    const ar = state.settings.autoReset;
    const row = (k, label, hint) => `
      <label class="switch-row" for="s-${k}">
        <span><b>${label}</b><small>${hint}</small></span>
        <input type="checkbox" class="switch" id="s-${k}" data-setting="${k}" ${ar[k] ? 'checked' : ''}>
      </label>`;
    openModal(`
      <h3 class="modal__title" id="modal-title">Настройки</h3>
      <p class="modal__text">Автосброс снимает отметки, когда начинается новый период. Итог прошедшего периода сохраняется в истории.</p>
      <div class="switches">
        ${row('daily', 'Ежедневные', 'каждый день в 00:00')}
        ${row('weekly', 'Еженедельные', 'в понедельник')}
        ${row('monthly', 'Ежемесячные', '1-го числа')}
        ${row('yearly', 'Годовые', '1 января')}
      </div>
      <div class="settings__danger">
        <button type="button" class="btn btn--ghost" id="s-clear-samples" ${state.tasks.some((t) => t.sample) ? '' : 'disabled'}>Удалить примеры</button>
        <button type="button" class="btn btn--danger-ghost" id="s-wipe">Стереть все данные</button>
      </div>
      <div class="modal__actions"><button type="button" class="btn btn--primary" data-close>Готово</button></div>`, (card) => {
      $$('[data-setting]', card).forEach((inp) => inp.addEventListener('change', () => {
        state.settings.autoReset[inp.dataset.setting] = inp.checked;
        commit();
      }));
      $('#s-clear-samples', card).addEventListener('click', () => { closeModal(); clearSamples(); });
      $('#s-wipe', card).addEventListener('click', () => {
        confirmDialog({
          title: 'Стереть все данные?',
          text: 'Будут удалены все задачи, история и календарь. Перед этим лучше сделать экспорт.',
          ok: 'Стереть', danger: true, onOk: wipeAll,
        });
      });
    });
  }

  function backupFileName() { return `progress-backup-${D.dayKey()}.json`; }

  function openExport() {
    const json = S.toBackup(state);
    openModal(`
      <h3 class="modal__title" id="modal-title">Экспорт резервной копии</h3>
      <p class="modal__text">Файл содержит все задачи, отметки, историю и настройки. Храните его отдельно — по нему можно восстановить данные на любом устройстве.</p>
      <div class="field">
        <label for="export-json">JSON · ${state.tasks.length} ${D.plural(state.tasks.length, ['задача', 'задачи', 'задач'])}, ${Object.keys(state.history).length} ${D.plural(Object.keys(state.history).length, ['день', 'дня', 'дней'])} истории</label>
        <textarea id="export-json" class="code" rows="8" readonly>${esc(json)}</textarea>
      </div>
      <div class="modal__actions">
        <button type="button" class="btn btn--ghost" id="export-copy">Скопировать</button>
        <button type="button" class="btn btn--primary" id="export-download" autofocus>${window.PTNative ? 'Сохранить файл…' : 'Скачать ' + backupFileName()}</button>
      </div>`, (card) => {
      // во встроенном просмотре (веб-версия) скачивание файлов запрещено — остаётся копирование
      if (window.PT_EMBED) {
        $('#export-download', card).hidden = true;
        $('.modal__text', card).textContent += ' В этой веб-версии скачивание недоступно: скопируйте JSON и сохраните его в файл .json.';
      }
      $('#export-download', card).addEventListener('click', () => {
        // Android-приложение: скачивание через <a download> в WebView не работает —
        // сохраняем файл и открываем системное меню «Поделиться» (js/native.js)
        if (window.PTNative) {
          window.PTNative.saveBackup(backupFileName(), json).then(
            (shared) => { if (shared) toast('Резервная копия готова'); },
            () => toast('Не удалось сохранить файл — скопируйте текст и сохраните его вручную.', 'error'),
          );
          return;
        }
        try {
          const blob = new Blob([json], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url; a.download = backupFileName();
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 2000);
          toast('Файл резервной копии сохранён');
        } catch (e) {
          toast('Скачивание недоступно здесь — скопируйте текст и сохраните его в файл .json.', 'error');
        }
      });
      $('#export-copy', card).addEventListener('click', () => {
        const ta = $('#export-json', card);
        const fallback = () => { ta.focus(); ta.select(); toast('Текст выделен — нажмите Ctrl+C (или «Копировать» на телефоне).'); };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(json).then(() => toast('JSON скопирован в буфер обмена'), fallback);
        } else fallback();
      });
    });
  }

  function openImport() {
    openModal(`
      <h3 class="modal__title" id="modal-title">Импорт резервной копии</h3>
      <p class="modal__text">Выберите файл, сохранённый кнопкой «Экспорт», или вставьте его содержимое. Текущие данные будут заменены.</p>
      <div class="field">
        <label for="import-file">Файл .json</label>
        <input id="import-file" type="file" accept=".json,application/json">
      </div>
      <div class="field">
        <label for="import-text">или вставьте JSON</label>
        <textarea id="import-text" class="code" rows="6" placeholder='{"app": "personal-progress-tracker", ...}'></textarea>
        <p class="field__error" id="import-err" hidden></p>
      </div>
      <div class="modal__actions">
        <button type="button" class="btn btn--ghost" data-close>Отмена</button>
        <button type="button" class="btn btn--primary" id="import-go">Импортировать</button>
      </div>`, (card) => {
      const err = $('#import-err', card);
      const showErr = (m) => { err.textContent = m; err.hidden = false; };
      $('#import-file', card).addEventListener('change', (e) => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        const r = new FileReader();
        r.onload = () => { $('#import-text', card).value = r.result; err.hidden = true; };
        r.onerror = () => showErr('Не удалось прочитать файл. Попробуйте выбрать его ещё раз.');
        r.readAsText(f);
      });
      $('#import-go', card).addEventListener('click', () => {
        const text = $('#import-text', card).value.trim();
        if (!text) { showErr('Выберите файл или вставьте JSON.'); return; }
        let next;
        try { next = S.fromBackup(text); } catch (e) { showErr(e.message); return; }
        closeModal();
        state = next;
        rollover();
        commit();
        renderAll();
        toast(`Импортировано: ${state.tasks.length} ${D.plural(state.tasks.length, ['задача', 'задачи', 'задач'])}`);
      });
    });
  }

  /* ---------- Уведомления ---------- */
  function toast(msg, type) {
    const el = document.createElement('div');
    el.className = 'toast' + (type === 'error' ? ' toast--error' : '');
    el.setAttribute('role', type === 'error' ? 'alert' : 'status');
    el.textContent = msg;
    $('#toasts').appendChild(el);
    requestAnimationFrame(() => el.classList.add('is-in'));
    setTimeout(() => { el.classList.remove('is-in'); setTimeout(() => el.remove(), 300); }, type === 'error' ? 6000 : 3200);
  }

  /* =========================================================
     События
     ========================================================= */
  function bindEvents() {
    document.addEventListener('change', (e) => {
      if (e.target.classList.contains('task-check')) toggleTask(e.target.dataset.id, e.target.checked);
    });

    document.addEventListener('click', (e) => {
      const el = e.target.closest('button, a, [data-close]');
      if (!el) return;
      if (el.hasAttribute('data-close')) { if (e.target === el || el.tagName === 'BUTTON') closeModal(); return; }
      if (el.dataset.add) return openTaskForm(null, el.dataset.add);
      if (el.dataset.edit) return openTaskForm(el.dataset.edit);
      if (el.dataset.delete) {
        const t = findTask(el.dataset.delete);
        if (!t) return;
        return confirmDialog({
          title: 'Удалить задачу?',
          text: `«${t.title}» будет удалена. Прошлые отметки останутся в истории.`,
          ok: 'Удалить', danger: true, onOk: () => deleteTask(t.id),
        });
      }
      if (el.dataset.day) {
        selectedDay = el.dataset.day;
        const d = D.parseDay(selectedDay);
        calMonth = new Date(d.getFullYear(), d.getMonth(), 1);
        renderCalendar();
        if (el.classList.contains('hrow')) $('#calendar-panel').scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
        return;
      }
      switch (el.id) {
        case 'btn-close-day': {
          const s = catStats('daily');
          return confirmDialog({
            title: 'Завершить день?',
            text: `Итог дня (${s.done} из ${s.total}, ${s.pct}%) сохранится в истории, а ежедневные задачи начнутся заново на завтра.`,
            ok: 'Завершить день', onOk: closeDay,
          });
        }
        case 'cal-prev': calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1); return renderCalendar();
        case 'cal-next': calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1); return renderCalendar();
        case 'cal-today': calMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1); selectedDay = D.dayKey(); return renderCalendar();
        case 'btn-export': return openExport();
        case 'btn-import': return openImport();
        case 'btn-settings': return openSettings();
        case 'btn-clear-samples': return clearSamples();
        case 'btn-add-main': return openTaskForm(null, 'daily');
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeModal();
      if (e.key === 'Tab' && !$('#modal').hidden) {
        const f = $$('#modal-card button, #modal-card input, #modal-card select, #modal-card textarea').filter((x) => !x.disabled);
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });

    // активный пункт навигации
    if ('IntersectionObserver' in window) {
      const nav = $('.nav');
      const links = new Map($$('.nav a').map((a) => [a.getAttribute('href').slice(1), a]));
      let activeId = null;
      const io = new IntersectionObserver((entries) => {
        entries.forEach((en) => {
          if (!en.isIntersecting || en.target.id === activeId) return;
          activeId = en.target.id;
          links.forEach((a) => a.classList.remove('is-active'));
          const a = links.get(activeId);
          if (!a) return;
          a.classList.add('is-active');
          // прокручиваем только само меню по горизонтали (на узких экранах),
          // не трогая вертикальную прокрутку страницы — иначе она дёргается
          if (nav.scrollWidth > nav.clientWidth) {
            const left = a.offsetLeft - nav.offsetLeft;
            if (left < nav.scrollLeft || left + a.offsetWidth > nav.scrollLeft + nav.clientWidth) {
              nav.scrollTo({ left: left - 8, behavior: 'auto' });
            }
          }
        });
      }, { rootMargin: '-45% 0px -50% 0px' });
      links.forEach((_, id) => { const s = document.getElementById(id); if (s) io.observe(s); });
    }

    // смена периода, пока страница открыта
    const tick = () => {
      if (rollover()) renderAll();
      else CATS.forEach((c) => {
        const sec = $('#' + c.key);
        if (sec) renderPeriodOnly(c.key);
      });
    };
    setInterval(tick, 60 * 1000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });

    // данные изменены в другой вкладке
    window.addEventListener('storage', (e) => {
      if (e.key !== S.KEY) return;
      const next = S.load();
      if (next) { state = next; renderAll(); }
    });
  }

  function renderPeriodOnly(cat) {
    const now = new Date();
    const sec = $('#' + cat);
    if (cat === 'daily') {
      const dd = dailyDay();
      const ahead = dd > D.dayKey();
      $('[data-period]', sec).textContent = (ahead ? 'Завтра · ' : '') + D.periodLabel('daily', D.parseDay(dd)) + (ahead ? '' : ' · ' + D.remainingLabel('daily', now));
    } else {
      const rem = D.remainingLabel(cat, now);
      $('[data-period]', sec).textContent = D.periodLabel(cat, now) + (rem ? ' · ' + rem : '');
    }
  }

  /* =========================================================
     Запуск
     ========================================================= */
  function init() {
    state = S.load();
    if (!state) state = sampleState();
    buildCategories();
    buildOverview();
    bindEvents();
    rollover();
    commit();
    renderAll();
    if (!C.hasChartJs()) document.documentElement.classList.add('no-chartjs');
    // для отладки из консоли
    window.PT.app = { get state() { return state; }, toggleTask, rollover, renderAll, catStats, overallStats };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
