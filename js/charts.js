/* =========================================================
   charts.js — обёртки над Chart.js.
   Если Chart.js не загрузился (нет интернета), используется
   встроенный упрощённый рендер на <canvas>, чтобы диаграммы
   продолжали работать с реальными данными.
   ========================================================= */
(function () {
  'use strict';
  const PT = (window.PT = window.PT || {});

  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const hasChartJs = () => typeof window.Chart === 'function';

  function baseTooltip() {
    return {
      backgroundColor: css('--surface-3') || '#222',
      titleColor: css('--fg') || '#fff',
      bodyColor: css('--fg') || '#fff',
      borderColor: css('--line') || '#333',
      borderWidth: 1,
      padding: 10,
      cornerRadius: 8,
      displayColors: true,
      boxPadding: 4,
      titleFont: { family: css('--font-body'), weight: '600' },
      bodyFont: { family: css('--font-body') },
    };
  }

  /* ---------- Кольцевая диаграмма ---------- */
  /**
   * createDonut(canvas, { colors, labels, tooltip(index, values) })
   * Возвращает { set(values) }. Последнее значение — «осталось» (цвет трека).
   */
  function createDonut(canvas, opts) {
    const track = css('--track');
    const colors = opts.colors.concat(track);
    let values = opts.labels.map(() => 0).concat(1);
    let empty = true;

    if (hasChartJs()) {
      const chart = new window.Chart(canvas, {
        type: 'doughnut',
        data: {
          labels: opts.labels.concat('Осталось'),
          datasets: [{
            data: values,
            backgroundColor: colors,
            hoverBackgroundColor: colors,
            borderWidth: 0,
            borderRadius: opts.rounded ? 6 : 0,
            spacing: opts.spacing || 0,
            hoverOffset: 6,
          }],
        },
        options: {
          cutout: opts.cutout || '78%',
          responsive: true,
          maintainAspectRatio: true,
          aspectRatio: 1,
          layout: { padding: 6 },
          animation: { duration: 650, easing: 'easeOutQuart' },
          plugins: {
            legend: { display: false },
            tooltip: Object.assign(baseTooltip(), {
              filter: (item) => !(empty && item.dataIndex !== values.length - 1) && (empty || item.raw > 0),
              callbacks: {
                label: (item) => empty ? ' Пока нет задач' : ' ' + opts.tooltip(item.dataIndex, values),
              },
            }),
          },
        },
      });
      return {
        set(next) {
          const total = next.reduce((a, b) => a + b, 0);
          empty = total === 0;
          values = empty ? next.map(() => 0).slice(0, -1).concat(1) : next;
          chart.data.datasets[0].data = values;
          chart.update();
        },
        chart,
      };
    }

    // ---- Запасной рендер без Chart.js ----
    const ctx = canvas.getContext('2d');
    let shown = values.slice();
    let raf = 0;
    function draw(vals) {
      const size = canvas.clientWidth || 160;
      const dpr = window.devicePixelRatio || 1;
      if (canvas.width !== size * dpr) { canvas.width = size * dpr; canvas.height = size * dpr; }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      const r = size / 2 - 6;
      const w = r * (1 - parseFloat(opts.cutout || '78%') / 100);
      const total = vals.reduce((a, b) => a + b, 0) || 1;
      let a = -Math.PI / 2;
      vals.forEach((v, i) => {
        if (v <= 0) return;
        const span = (v / total) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, r - w / 2, a, a + span);
        ctx.strokeStyle = colors[i];
        ctx.lineWidth = w;
        ctx.stroke();
        a += span;
      });
    }
    function animateTo(target) {
      cancelAnimationFrame(raf);
      const from = shown.slice();
      const t0 = performance.now();
      const step = (now) => {
        const k = Math.min(1, (now - t0) / 500);
        const e = 1 - Math.pow(1 - k, 3);
        shown = target.map((v, i) => from[i] + (v - from[i]) * e);
        draw(shown);
        if (k < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }
    canvas.title = '';
    draw(shown);
    window.addEventListener('resize', () => draw(shown));
    return {
      set(next) {
        const total = next.reduce((a, b) => a + b, 0);
        empty = total === 0;
        values = empty ? next.map(() => 0).slice(0, -1).concat(1) : next;
        canvas.title = empty ? 'Пока нет задач' : opts.labels.map((_, i) => opts.tooltip(i, values)).join('\n');
        animateTo(values);
      },
      chart: null,
    };
  }

  /* ---------- Линейная диаграмма истории ---------- */
  /** createLine(canvas, { color }) → { set(labels, values, details) } */
  function createLine(canvas, opts) {
    const color = opts.color;
    if (hasChartJs()) {
      let details = [];
      const chart = new window.Chart(canvas, {
        type: 'line',
        data: {
          labels: [],
          datasets: [{
            data: [],
            borderColor: color,
            borderWidth: 2,
            tension: 0.35,
            spanGaps: true,
            fill: true,
            backgroundColor: (ctx) => {
              const { chartArea, ctx: c } = ctx.chart;
              if (!chartArea) return 'transparent';
              const g = c.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
              g.addColorStop(0, color + '55');
              g.addColorStop(1, color + '00');
              return g;
            },
            pointRadius: (ctx) => (ctx.dataIndex === ctx.dataset.data.length - 1 ? 4 : 0),
            pointHoverRadius: 5,
            pointBackgroundColor: color,
            pointBorderWidth: 0,
          }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: { duration: 600 },
          interaction: { mode: 'index', intersect: false },
          scales: {
            y: {
              min: 0, max: 100,
              ticks: { stepSize: 50, color: css('--muted'), callback: (v) => v + '%', font: { family: css('--font-mono'), size: 11 } },
              grid: { color: css('--line') },
              border: { display: false },
            },
            x: {
              ticks: { color: css('--muted'), maxRotation: 0, autoSkip: true, maxTicksLimit: 7, font: { family: css('--font-mono'), size: 11 } },
              grid: { display: false },
              border: { color: css('--line') },
            },
          },
          plugins: {
            legend: { display: false },
            tooltip: Object.assign(baseTooltip(), {
              displayColors: false,
              callbacks: {
                label: (item) => details[item.dataIndex] || (item.raw == null ? 'Нет данных' : item.raw + '%'),
              },
            }),
          },
        },
      });
      return {
        set(labels, values, det) {
          details = det || [];
          chart.data.labels = labels;
          chart.data.datasets[0].data = values;
          chart.update();
        },
        chart,
      };
    }

    // ---- Запасной рендер ----
    const ctx = canvas.getContext('2d');
    let last = { labels: [], values: [] };
    function draw() {
      const { labels, values } = last;
      const w = canvas.clientWidth || 600, h = canvas.clientHeight || 200;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const L = 40, R = 10, T = 10, B = 24;
      ctx.font = `11px ${css('--font-mono') || 'monospace'}`;
      ctx.fillStyle = css('--muted');
      ctx.strokeStyle = css('--line');
      [0, 50, 100].forEach((v) => {
        const y = T + (h - T - B) * (1 - v / 100);
        ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(w - R, y); ctx.stroke();
        ctx.fillText(v + '%', 4, y + 4);
      });
      const n = values.length;
      if (!n) return;
      const x = (i) => L + (n === 1 ? 0 : (i / (n - 1)) * (w - L - R));
      const y = (v) => T + (h - T - B) * (1 - v / 100);
      const step = Math.ceil(n / 7);
      labels.forEach((lb, i) => { if (i % step === 0 || i === n - 1) ctx.fillText(lb, Math.min(x(i) - 12, w - 50), h - 6); });
      ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.beginPath();
      let started = false;
      values.forEach((v, i) => {
        if (v == null) return;
        if (!started) { ctx.moveTo(x(i), y(v)); started = true; } else ctx.lineTo(x(i), y(v));
      });
      ctx.stroke();
      const li = values.length - 1;
      if (values[li] != null) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x(li), y(values[li]), 4, 0, Math.PI * 2); ctx.fill(); }
    }
    window.addEventListener('resize', draw);
    return { set(labels, values) { last = { labels, values }; draw(); }, chart: null };
  }

  PT.charts = { createDonut, createLine, hasChartJs, css };
})();
