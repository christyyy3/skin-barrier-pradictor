/* ==========================================================
   Skin Barrier Predictor — application script
   ----------------------------------------------------------
   1. Model      – the original prediction formula (unchanged;
                   now evaluated on exact decimal inputs)
   2. Interface  – renders inputs, results and explanations
   3. Charts     – Chart.js weight and radar charts
   4. Dataset    – optional preview of skin_barrier_dataset.csv
   ========================================================== */
(function () {
  'use strict';

  /* ---------------------------------------------------------
     1. MODEL — identical to the original implementation:
        score = 30 + 1·water + 3·sleep + 2·spf − 3·stress − 3·sugar + 2·routine
        rounded, then clamped to 0–100.
     --------------------------------------------------------- */
  const INTERCEPT = 30;

  // Order matches the original formula and equation display.
  const FACTORS = [
    {
      key: 'hydration', label: 'Water intake', icon: 'f-water', group: 'daily', coef: 1,
      min: 4, max: 16, step: 0.5, def: 10, unit: 'per glass', suffix: 'glasses',
      fmt: (v) => fmtNum(v) + (v === 1 ? ' glass' : ' glasses'), minLabel: '4 glasses', maxLabel: '16 glasses',
      help: 'How many glasses of water you usually drink in a day, at roughly 250 ml each.',
      about: 'Counts the glasses of water you typically drink in a day. In this model each extra glass adds a little to the score.',
      action: (d) => 'Add ' + fmtNum(d) + (d === 1 ? ' more glass' : ' more glasses') + ' of water',
      tip: 'A glass with each meal and one between meals is an easy rhythm to follow.'
    },
    {
      key: 'sleep', label: 'Sleep', icon: 'f-sleep', group: 'daily', coef: 3,
      min: 4, max: 10, step: 0.5, def: 7, unit: 'per hour', suffix: 'hrs',
      fmt: (v) => fmtNum(v) + ' hrs', minLabel: '4 hrs', maxLabel: '10 hrs',
      help: 'The hours you usually sleep on a normal night.',
      about: 'The hours of sleep you typically get. It carries the largest positive weight in this model.',
      action: (d) => 'Add ' + fmtNum(d) + (d === 1 ? ' more hour' : ' more hours') + ' of sleep',
      tip: 'Moving bedtime earlier by 15 minutes every few days is gentler than changing it all at once.'
    },
    {
      key: 'spf', label: 'Sun protection', icon: 'f-sun', group: 'care', coef: 2,
      min: 1, max: 10, step: 0.1, def: 6, unit: 'per point', suffix: '/ 10',
      fmt: (v) => fmtNum(v) + ' / 10', minLabel: '1 · Rarely', maxLabel: '10 · Every day',
      help: 'How consistently you apply sunscreen or protect your skin from the sun.',
      about: 'A rating of how consistently you protect your skin from the sun, from rarely to every day.',
      action: (d) => 'Raise your sun protection rating by ' + fmtNum(d) + (d === 1 ? ' point' : ' points'),
      tip: 'Keeping sunscreen next to your toothbrush or keys makes it easier to remember.'
    },
    {
      key: 'stress', label: 'Stress', icon: 'f-stress', group: 'pressures', coef: -3, negative: true,
      min: 1, max: 10, step: 0.1, def: 5, unit: 'per point', suffix: '/ 10',
      fmt: (v) => fmtNum(v) + ' / 10', minLabel: '1 · Very calm', maxLabel: '10 · Overwhelmed',
      help: 'How stressed you feel on a typical day. Lower is better for your score.',
      about: 'How stressed you generally feel. Along with sugar, it carries the largest negative weight in this model.',
      action: (d) => 'Lower your stress by ' + fmtNum(d) + (d === 1 ? ' point' : ' points'),
      tip: 'Short breaks, a walk outdoors or a few minutes of slow breathing can all help day to day.'
    },
    {
      key: 'sugar', label: 'Refined sugar', icon: 'f-sugar', group: 'pressures', coef: -3, negative: true,
      min: 0, max: 6, step: 0.5, def: 2, unit: 'per serving', suffix: 'servings',
      fmt: (v) => fmtNum(v) + (v === 1 ? ' serving' : ' servings'), minLabel: '0 · None', maxLabel: '6 · Six or more',
      help: 'Servings of sweets, sugary drinks or desserts per day. Lower is better for your score.',
      about: 'Daily servings of sweets, sugary drinks and similar foods. Each extra serving takes points away in this model.',
      action: (d) => 'Cut back by ' + fmtNum(d) + (d === 1 ? ' sugary serving' : ' sugary servings'),
      tip: 'Fruit, yoghurt or unsweetened drinks can replace a sweet snack without feeling like a sacrifice.'
    },
    {
      key: 'routine', label: 'Skincare routine', icon: 'f-routine', group: 'care', coef: 2,
      min: 1, max: 10, step: 0.1, def: 6, unit: 'per point', suffix: '/ 10',
      fmt: (v) => fmtNum(v) + ' / 10', minLabel: '1 · Basic rinse', maxLabel: '10 · Full routine',
      help: 'How complete and regular your cleansing and moisturising routine is.',
      about: 'How complete and regular your skincare routine is, from a basic rinse to a full cleanse and moisturise routine.',
      action: (d) => 'Raise your routine rating by ' + fmtNum(d) + (d === 1 ? ' point' : ' points'),
      tip: 'Cleanse gently and moisturise at the same two times each day so it becomes automatic.'
    }
  ];

  const GROUPS = [
    { id: 'daily', title: 'Daily habits', sub: 'The basics you do without thinking.' },
    { id: 'care', title: 'Skin care', sub: 'How you look after your skin.' },
    { id: 'pressures', title: 'Lifestyle pressures', sub: 'Things that can work against you. Lower values score better.' }
  ];

  // Order of values: hydration, sleep, spf, stress, sugar, routine (same as original applyPreset)
  const PRESETS = {
    peak:       { hydration: 14, sleep: 9, spf: 9, stress: 2, sugar: 0, routine: 9 },
    allnighter: { hydration: 5,  sleep: 4, spf: 2, stress: 9, sugar: 5, routine: 2 },
    baseline:   { hydration: 10, sleep: 7, spf: 6, stress: 5, sugar: 2, routine: 6 }
  };

  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

  // Display helper: one decimal at most, no trailing ".0" (8.5 → "8.5", 6 → "6").
  function fmtNum(n) {
    return (Math.round(n * 10) / 10).toFixed(1).replace(/\.0$/, '');
  }

  // Keeps a value inside its original limits and on its step grid (e.g. 0.1),
  // so slider and number input always agree and float noise (6.300000001) never appears.
  function snap(f, value) {
    const v = clamp(value, f.min, f.max);
    const decimals = (String(f.step).split('.')[1] || '').length;
    return Number((Math.round((v - f.min) / f.step) * f.step + f.min).toFixed(decimals));
  }

  // Exact decimal inputs are used as-is. Only the final score is rounded (as in the original).
  // The tiny toFixed guards against binary floating-point noise such as 64.49999999999999.
  function computeScore(values) {
    let raw = INTERCEPT;
    FACTORS.forEach((f) => { raw += f.coef * values[f.key]; });
    raw = Number(raw.toFixed(6));
    return { raw: raw, score: clamp(Math.round(raw), 0, 100) };
  }

  // Same normalisation as the original radar chart (higher = better on every axis).
  function radarValues(v) {
    return [
      Math.round(((v.hydration - 4) / 12) * 100),
      Math.round(((v.sleep - 4) / 6) * 100),
      Math.round(v.spf * 10),
      Math.round((11 - v.stress) * 10),
      Math.round(((6 - v.sugar) / 6) * 100),
      Math.round(v.routine * 10)
    ];
  }
  const RADAR_LABELS = ['Hydration', 'Sleep', 'Sun protection', 'Calm', 'Low sugar', 'Routine'];
  const RADAR_TARGET = [90, 85, 90, 80, 85, 90];

  // Tiers keep the original thresholds (75 and 55).
  function tierFor(score) {
    if (score >= 75) {
      return {
        label: 'Strong barrier habits', color: '#5f7358', text: '#4a5c45',
        copy: 'Your habits point to a well-supported skin barrier. Keep up your sun protection and sleep to maintain it.'
      };
    }
    if (score >= 55) {
      return {
        label: 'Room to improve', color: '#b08a3e', text: '#8a6a24',
        copy: 'Your habits are a mixed picture. Stress or sugar may be holding your score back. A little more water and less sugar would help in this model.'
      };
    }
    return {
      label: 'Barrier under strain', color: '#b0705a', text: '#97543f',
      copy: 'Several habits are pulling your score down. Prioritise sleep, ease off sugar and keep your routine gentle. If your skin is irritated, a dermatologist can help.'
    };
  }

  /* ---------------------------------------------------------
     2. INTERFACE
     --------------------------------------------------------- */
  const $ = (id) => document.getElementById(id);
  const state = {};
  FACTORS.forEach((f) => { state[f.key] = f.def; });

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function icon(id) {
    const wrap = el('span');
    wrap.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#' + id + '"/></svg>';
    return wrap.firstChild;
  }
  const signed = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + fmtNum(Math.abs(n));

  const sliders = {};
  const numInputs = {};

  function renderInputs() {
    const host = $('inputGroups');
    GROUPS.forEach((g) => {
      const section = el('section', 'input-group');
      section.setAttribute('aria-labelledby', 'grp-' + g.id);
      const head = el('div', 'group-head');
      const h = el('h3', null, g.title);
      h.id = 'grp-' + g.id;
      head.append(h, el('p', null, g.sub));
      section.appendChild(head);

      FACTORS.filter((f) => f.group === g.id).forEach((f) => {
        const field = el('div', 'field' + (f.negative ? ' is-negative' : ''));
        const top = el('div', 'field-top');
        const label = el('label', 'field-label');
        label.htmlFor = 'input_' + f.key;
        label.append(icon(f.icon), document.createTextNode(f.label));

        // Editable numeric value
        const numWrap = el('div', 'num-field');
        const num = document.createElement('input');
        num.type = 'number';
        num.className = 'num-input';
        num.id = 'num_' + f.key;
        num.min = f.min; num.max = f.max; num.step = f.step;
        num.inputMode = 'decimal';
        num.setAttribute('aria-label', f.label + ' exact value, between ' + f.min + ' and ' + f.max);
        numWrap.append(num, el('span', 'num-unit', f.suffix));
        top.append(label, numWrap);

        const help = el('p', 'field-help', f.help);
        help.id = 'help_' + f.key;

        const input = document.createElement('input');
        input.type = 'range';
        input.id = 'input_' + f.key;
        input.min = f.min; input.max = f.max; input.step = f.step;
        input.setAttribute('aria-describedby', 'help_' + f.key);

        const bottom = el('div', 'field-bottom');
        bottom.append(el('span', null, f.minLabel), el('span', null, f.maxLabel));
        const effect = el('p', 'field-effect',
          (f.coef > 0 ? 'Adds ' : 'Takes away ') + Math.abs(f.coef) + (Math.abs(f.coef) === 1 ? ' point ' : ' points ') + f.unit);

        field.append(top, help, input, bottom, effect);
        section.appendChild(field);
        sliders[f.key] = input;
        numInputs[f.key] = num;

        // Slider → state (clicking the track or dragging both fire "input")
        input.addEventListener('input', () => {
          const raw = parseFloat(input.value);
          if (!Number.isFinite(raw)) return;
          state[f.key] = snap(f, raw);
          update();
        });

        // Number box → state. In-range values apply immediately while typing;
        // out-of-range or empty values are flagged and fixed when the box is left.
        num.addEventListener('input', () => {
          const raw = parseFloat(num.value);
          const valid = Number.isFinite(raw) && raw >= f.min && raw <= f.max;
          num.classList.toggle('is-invalid', num.value !== '' && !valid);
          num.setAttribute('aria-invalid', num.value !== '' && !valid ? 'true' : 'false');
          if (valid) { state[f.key] = snap(f, raw); update(); }
        });
        const commit = () => {
          const raw = parseFloat(num.value);
          if (Number.isFinite(raw)) state[f.key] = snap(f, raw); // clamps; empty/invalid keeps the last good value
          num.classList.remove('is-invalid');
          num.removeAttribute('aria-invalid');
          update();
          num.value = fmtNum(state[f.key]);
        };
        num.addEventListener('change', commit);
        num.addEventListener('blur', commit);
        num.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } });
      });
      host.appendChild(section);
    });
  }

  function renderStaticExplainers() {
    // Weights table
    const tbody = $('weightsTable');
    FACTORS.forEach((f) => {
      const tr = el('tr');
      tr.append(
        el('th', null, f.label),
        el('td', f.coef > 0 ? 'pos' : 'neg', signed(f.coef) + (Math.abs(f.coef) === 1 ? ' point' : ' points')),
        el('td', null, f.unit.replace('per ', 'Per '))
      );
      tr.firstChild.setAttribute('scope', 'row');
      tr.firstChild.style.textTransform = 'none';
      tr.firstChild.style.letterSpacing = '0';
      tr.firstChild.style.fontSize = 'inherit';
      tr.firstChild.style.color = 'inherit';
      tr.firstChild.style.fontWeight = '500';
      tbody.appendChild(tr);
    });

    // Live formula line
    const line = $('formulaLine');
    line.appendChild(el('span', 'base', 'Score = ' + INTERCEPT));
    FACTORS.forEach((f) => {
      const t = el('span', 't');
      t.append(el('span', 'op', f.coef > 0 ? '+' : '−'), document.createTextNode('(' + Math.abs(f.coef) + ' × '));
      const v = el('span', 'val' + (f.negative ? ' neg' : ''));
      v.id = 'eq_' + f.key;
      t.append(v, document.createTextNode(')'));
      line.append(' ', t);
    });

    // Factor cards
    const grid = $('factorGrid');
    FACTORS.forEach((f) => {
      const card = el('article', 'factor-card' + (f.negative ? ' is-negative' : ''));
      const ic = el('div', 'factor-icon');
      ic.appendChild(icon(f.icon));
      card.append(ic, el('h3', null, f.label), el('p', null, f.about),
        el('span', 'factor-weight', (f.coef > 0 ? 'Adds ' : 'Takes away ') + Math.abs(f.coef) + (Math.abs(f.coef) === 1 ? ' point ' : ' points ') + f.unit));
      grid.appendChild(card);
    });
  }

  let shownScore = null;
  let animFrame = null;
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function showScore(target) {
    const node = $('scoreValue');
    const mini = $('miniScoreValue');
    if (animFrame) cancelAnimationFrame(animFrame);
    if (shownScore === null || reduceMotion) {
      shownScore = target;
      node.textContent = mini.textContent = target;
      return;
    }
    const from = shownScore;
    const start = performance.now();
    const dur = 350;
    (function tick(now) {
      const t = Math.min(1, (now - start) / dur);
      const cur = Math.round(from + (target - from) * (1 - Math.pow(1 - t, 3)));
      node.textContent = mini.textContent = cur;
      if (t < 1) animFrame = requestAnimationFrame(tick);
      else shownScore = target;
    })(start);
  }

  function renderBreakdown(values, result) {
    const list = $('breakdown');
    list.textContent = '';

    const base = el('li', 'bk-base');
    const baseName = el('span', 'bk-name', 'Starting point');
    baseName.appendChild(el('small', null, 'Where every estimate begins'));
    base.append(baseName, el('span', 'bk-pts', '+' + INTERCEPT));
    list.appendChild(base);

    let help = 0;
    let hold = 0;
    FACTORS.forEach((f) => {
      const pts = f.coef * values[f.key];
      if (pts > 0) help += pts; else hold += -pts;
      const li = el('li');
      const name = el('span', 'bk-name', f.label);
      name.appendChild(el('small', null, f.fmt(values[f.key])));
      const cls = pts > 0 ? 'pos' : pts < 0 ? 'neg' : '';
      // Diverging bar: negative grows left from the centre line, positive grows right (30 points = half width).
      const track = el('span', 'dv-track');
      const fill = el('i', 'dv-fill ' + cls);
      fill.style.width = clamp(Math.abs(pts) / 30 * 50, 0, 50) + '%';
      track.appendChild(fill);
      li.append(name, el('span', 'bk-pts ' + cls, signed(pts)), track);
      list.appendChild(li);
    });

    $('helpTotal').textContent = '+' + fmtNum(help);
    $('holdTotal').textContent = hold ? '−' + fmtNum(hold) : '0';
    $('totalValue').textContent = result.score + ' / 100';
    const note = $('clampNote');
    if (result.raw !== result.score) {
      note.hidden = false;
      note.textContent = 'The points add up to ' + fmtNum(result.raw) + (result.raw > 100 || result.raw < 0 ? ', which the model keeps within 0 to 100.' : ', rounded to the nearest whole number.');
    } else {
      note.hidden = true;
    }
  }

  function renderRecommendations(values) {
    const list = $('recoList');
    list.textContent = '';
    // One step of up to 1 unit towards the healthier end of each range (a smaller step if less than 1 remains).
    const options = FACTORS.map((f) => {
      const best = f.coef > 0 ? f.max : f.min;
      const dir = f.coef > 0 ? 1 : -1;
      const remaining = Number(Math.abs(best - values[f.key]).toFixed(1));
      const d = Math.min(1, remaining);
      return { f: f, remaining: remaining, d: d, next: Number((values[f.key] + dir * d).toFixed(1)), gain: Math.abs(f.coef) * d };
    }).filter((o) => o.remaining > 0)
      .sort((a, b) => (b.gain - a.gain) || (b.remaining - a.remaining))
      .slice(0, 3);

    if (!options.length) {
      list.appendChild(el('li', 'reco-empty', 'Every habit is at its best setting in this model. Keep it up, and remember this is only an estimate.'));
      return;
    }
    options.forEach((o) => {
      const li = el('li');
      const body = el('div');
      body.append(
        el('h4', null, o.f.action(o.d)),
        el('p', null, o.f.label + ' now: ' + o.f.fmt(values[o.f.key]) + ' → ' + o.f.fmt(o.next) + '. ' + o.f.tip)
      );
      const g = fmtNum(o.gain);
      li.append(body, el('span', 'reco-gain', '+' + g + (g === '1' ? ' point' : ' points')));
      list.appendChild(li);
    });
  }

  function syncPresetButtons() {
    document.querySelectorAll('[data-preset]').forEach((btn) => {
      const p = PRESETS[btn.dataset.preset];
      const match = FACTORS.every((f) => p[f.key] === state[f.key]);
      btn.setAttribute('aria-pressed', match ? 'true' : 'false');
    });
  }

  function update() {
    const result = computeScore(state);
    const tier = tierFor(result.score);

    FACTORS.forEach((f) => {
      const v = state[f.key];
      const input = sliders[f.key];
      input.value = v;
      input.style.setProperty('--fill', ((v - f.min) / (f.max - f.min) * 100) + '%');
      input.setAttribute('aria-valuetext', f.fmt(v));
      // Don't rewrite the text of a box the user is currently typing in.
      if (document.activeElement !== numInputs[f.key]) numInputs[f.key].value = fmtNum(v);
      $('eq_' + f.key).textContent = fmtNum(v);
    });

    // Ring
    const ring = $('ring');
    ring.style.setProperty('--tier', tier.color);
    $('ringBar').style.strokeDashoffset = (326.73 * (1 - result.score / 100)).toFixed(2);
    const card = ring.closest('.score-card');
    card.style.setProperty('--tier-text', tier.text);
    card.style.setProperty('--tier', tier.color);
    $('tierLabel').textContent = tier.label;
    $('tierText').textContent = tier.copy;
    showScore(result.score);

    $('tierPin').style.left = result.score + '%';
    const key = result.score >= 75 ? 'high' : result.score >= 55 ? 'mid' : 'low';
    document.querySelectorAll('.tier-card').forEach((c) => {
      const current = c.dataset.tier === key;
      c.classList.toggle('is-current', current);
      if (current) c.setAttribute('aria-current', 'true'); else c.removeAttribute('aria-current');
    });

    renderBreakdown(state, result);
    renderRecommendations(state);
    updateRadar();
    syncPresetButtons();
  }

  function applyValues(values) {
    FACTORS.forEach((f) => { state[f.key] = values[f.key]; });
    update();
  }

  function bindControls() {
    document.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => applyValues(PRESETS[btn.dataset.preset]));
    });
    $('resetBtn').addEventListener('click', () => applyValues(PRESETS.baseline));
  }

  /* ---------------------------------------------------------
     3. CHARTS (Chart.js, as in the original)
     --------------------------------------------------------- */
  let radarChart = null;

  function initCharts() {
    if (typeof Chart === 'undefined') {
      document.querySelectorAll('.chart-box').forEach((box) => {
        box.textContent = '';
        box.appendChild(el('p', 'chart-fallback', 'Charts could not load. Check your internet connection and refresh the page. The score and breakdown still work.'));
      });
      return;
    }
    Chart.defaults.font.family = '"DM Sans", system-ui, sans-serif';
    Chart.defaults.color = '#7a766b';

    const tooltip = {
      backgroundColor: '#2a2c28', titleColor: '#fff', bodyColor: '#e8e4d9',
      padding: 10, cornerRadius: 8, displayColors: false
    };

    const sorted = FACTORS.slice().sort((a, b) => b.coef - a.coef);
    new Chart($('weightsChart').getContext('2d'), {
      type: 'bar',
      data: {
        labels: sorted.map((f) => f.label + ' (' + signed(f.coef) + ')'),
        datasets: [{
          data: sorted.map((f) => f.coef),
          backgroundColor: sorted.map((f) => (f.coef > 0 ? '#7d9273' : '#b0705a')),
          borderRadius: 4, borderSkipped: false, barThickness: 20
        }]
      },
      options: {
        indexAxis: 'y', responsive: true, maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: Object.assign({}, tooltip, {
            callbacks: { label: (c) => signed(c.parsed.x) + (Math.abs(c.parsed.x) === 1 ? ' point' : ' points') + ' per step' }
          })
        },
        scales: {
          x: { min: -4, max: 4, grid: { color: '#ece6d8' }, border: { display: false }, ticks: { stepSize: 1, callback: (v) => signed(v) || '0' } },
          y: { grid: { display: false }, border: { display: false }, ticks: { color: '#2a2c28', font: { weight: 500 } } }
        }
      }
    });

    radarChart = new Chart($('radarChart').getContext('2d'), {
      type: 'radar',
      data: {
        labels: RADAR_LABELS,
        datasets: [
          {
            label: 'Your habits', data: radarValues(state),
            backgroundColor: 'rgba(125, 146, 115, .22)', borderColor: '#5f7358', borderWidth: 2,
            pointBackgroundColor: '#5f7358', pointRadius: 3, pointHoverRadius: 5
          },
          {
            label: 'Target', data: RADAR_TARGET,
            borderColor: '#b9b3a5', borderDash: [5, 4], borderWidth: 1.5,
            backgroundColor: 'transparent', pointRadius: 0
          }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 10, boxHeight: 10, usePointStyle: true, padding: 18 } },
          tooltip: tooltip
        },
        scales: {
          r: {
            min: 0, max: 100, ticks: { display: false, stepSize: 25 },
            pointLabels: { color: '#2a2c28', font: { size: 12, weight: 500 } },
            grid: { color: '#e6dfd0' }, angleLines: { color: '#e6dfd0' }
          }
        }
      }
    });
  }

  function updateRadar() {
    if (!radarChart) return;
    radarChart.data.datasets[0].data = radarValues(state);
    radarChart.update('none');
  }

  /* ---------------------------------------------------------
     4. DATASET PREVIEW (reads the existing CSV when served over http)
     --------------------------------------------------------- */
  const DATA_COLUMNS = [
    ['hydration_liters', 'Water (L)'], ['sleep_hours', 'Sleep (hrs)'], ['spf_consistency', 'Sun protection'],
    ['stress_level', 'Stress'], ['refined_sugar_servings', 'Sugar'], ['routine_discipline', 'Routine'],
    ['skin_health_score', 'Score']
  ];

  function loadDataset() {
    const status = $('datasetStatus');
    const fail = () => {
      status.textContent = 'The dataset preview needs the page to be served from a local web server. See the README steps (python3 -m http.server), then reload.';
    };
    if (!window.fetch) { fail(); return; }
    fetch('skin_barrier_dataset.csv')
      .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
      .then((text) => {
        const lines = text.trim().split(/\r?\n/);
        const header = lines.shift().split(',');
        const rows = lines.map((l) => l.split(',').map(Number)).filter((r) => r.length === header.length && r.every((n) => !isNaN(n)));
        if (!rows.length) throw new Error('empty');

        const stats = DATA_COLUMNS.map(([key]) => {
          const i = header.indexOf(key);
          const col = rows.map((r) => r[i]);
          return { min: Math.min.apply(null, col), max: Math.max.apply(null, col), avg: col.reduce((a, b) => a + b, 0) / col.length };
        });

        const hr = el('tr');
        hr.appendChild(el('th', null, ''));
        DATA_COLUMNS.forEach(([, name]) => { const th = el('th', null, name); th.scope = 'col'; hr.appendChild(th); });
        $('datasetHead').appendChild(hr);

        [['Lowest', 'min'], ['Average', 'avg'], ['Highest', 'max']].forEach(([name, k]) => {
          const tr = el('tr');
          const th = el('th', null, name); th.scope = 'row'; tr.appendChild(th);
          stats.forEach((s) => tr.appendChild(el('td', null, s[k].toFixed(1))));
          $('datasetBody').appendChild(tr);
        });

        let msg = 'Summary of ' + rows.length + ' rows loaded from skin_barrier_dataset.csv.';
        if (rows.length !== 200) msg += ' The generator script produces 200 rows, so this file is a shorter sample.';
        status.textContent = msg;
        $('datasetWrap').hidden = false;
      })
      .catch(fail);
  }

  /* ---------------------------------------------------------
     Page behaviour: nav, scroll states, mobile score bar
     --------------------------------------------------------- */
  function initNav() {
    const toggle = $('navToggle');
    const nav = $('mainNav');
    const setOpen = (open) => {
      nav.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    };
    toggle.addEventListener('click', () => setOpen(!nav.classList.contains('is-open')));
    nav.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => setOpen(false)));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });

    const header = document.querySelector('.site-header');
    const onScroll = () => header.classList.toggle('is-scrolled', window.scrollY > 8);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    if (!('IntersectionObserver' in window)) return;

    // Active nav link
    const links = Array.from(document.querySelectorAll('[data-nav]'));
    const spy = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          links.forEach((a) => a.classList.toggle('is-active', a.getAttribute('href') === '#' + entry.target.id));
        }
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    links.forEach((a) => { const s = document.querySelector(a.getAttribute('href')); if (s) spy.observe(s); });

    // Mobile mini score bar: visible while editing inputs, hidden once the full score is on screen
    const vis = { predictor: false, card: false, results: false };
    const mini = $('miniScore');
    const refresh = () => mini.classList.toggle('is-visible', vis.predictor && !vis.card && !vis.results);
    [['predictor', $('inputGroups')], ['card', document.querySelector('.score-card')], ['results', $('results')]].forEach(([k, node]) => {
      new IntersectionObserver((es) => { vis[k] = es[0].isIntersecting; refresh(); }).observe(node);
    });
  }

  /* ---------- Start ---------- */
  renderInputs();
  renderStaticExplainers();
  bindControls();
  initCharts();
  update();
  initNav();
  loadDataset();
})();
