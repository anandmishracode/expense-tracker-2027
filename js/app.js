/* SpendLens 2027 — Main UI Controller */
(function () {
  'use strict';

  const { DEFAULT_YEAR, DEFAULT_CATEGORIES, MONTHS_SHORT, MONTHS_FULL, CURRENCIES, categoryIconSvg, buildSampleData } = window.SPEND_CONFIG;
  const storage = new window.StorageEngine();

  let state = window.SPEND_DEFAULTS.makeEmptyState();
  let selectedYear = DEFAULT_YEAR;
  let selectedMonth = 0; // 0..11, or -1 for All Year
  let activeTab = 'expenses';
  let activeCategoryFilter = null; // null = all
  let pieSelectedCat = null;
  let pieMode = 'donut'; // 'donut' | 'pie'
  let searchQuery = '';
  let sortMode = 'date-desc';
  let pendingRestore = null;
  let toastTimer = null;

  // Helpers
  const $ = (id) => document.getElementById(id);

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getCurrency() {
    return CURRENCIES.find(c => c.code === state.settings.currency) || CURRENCIES[0];
  }

  function fmtMoney(val, allowDecimals) {
    const cur = getCurrency();
    const num = Number(val) || 0;
    const hasDec = allowDecimals && Math.abs(num % 1) > 0.004;
    try {
      const formatted = new Intl.NumberFormat(cur.locale, {
        minimumFractionDigits: hasDec ? 2 : 0,
        maximumFractionDigits: hasDec ? 2 : 0
      }).format(num);
      return `${cur.symbol}${formatted}`;
    } catch (_) {
      return `${cur.symbol}${hasDec ? num.toFixed(2) : Math.round(num)}`;
    }
  }

  function getAllCategories() {
    const customs = Array.isArray(state.settings.customCategories) ? state.settings.customCategories : [];
    return DEFAULT_CATEGORIES.concat(customs);
  }

  function getCategory(id) {
    const all = getAllCategories();
    return all.find(c => c.id === id) || all[all.length - 1] || DEFAULT_CATEGORIES[DEFAULT_CATEGORIES.length - 1];
  }

  function getCategoryName(id) {
    return getCategory(id).name;
  }

  function showToast(msg) {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-show'), 2600);
  }

  function parseExpenseDate(dateStr) {
    const parts = String(dateStr || '').split('-');
    return {
      y: parseInt(parts[0], 10) || DEFAULT_YEAR,
      m: (parseInt(parts[1], 10) || 1) - 1,
      d: parseInt(parts[2], 10) || 1
    };
  }

  function getYearExpenses(year) {
    return state.expenses.filter(e => parseExpenseDate(e.date).y === year);
  }

  function getPeriodExpenses(year, month) {
    if (month === -1) return getYearExpenses(year);
    return state.expenses.filter(e => {
      const p = parseExpenseDate(e.date);
      return p.y === year && p.m === month;
    });
  }

  function computeCategoryTotals(list) {
    const map = new Map();
    for (const e of list) {
      const cat = getCategory(e.category);
      const existing = map.get(cat.id) || { id: cat.id, name: cat.name, color: cat.color, icon: cat.icon, amount: 0, count: 0 };
      existing.amount += e.amount;
      existing.count += 1;
      map.set(cat.id, existing);
    }
    return Array.from(map.values()).sort((a, b) => b.amount - a.amount);
  }

  function computeMonthlyTotals(year) {
    const arr = new Array(12).fill(0);
    for (const e of getYearExpenses(year)) {
      const p = parseExpenseDate(e.date);
      if (p.m >= 0 && p.m < 12) arr[p.m] += e.amount;
    }
    return arr;
  }

  function periodLabel() {
    return selectedMonth === -1 ? `All ${selectedYear}` : `${MONTHS_FULL[selectedMonth]} ${selectedYear}`;
  }

  function formatRelTime(iso) {
    if (!iso) return 'Never';
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return 'Unknown';
    const diffSec = Math.floor((Date.now() - dt.getTime()) / 1000);
    if (diffSec < 15) return 'Just now';
    if (diffSec < 60) return `${diffSec}s ago`;
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    return dt.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function applyTheme(theme) {
    const t = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', t);
    const meta = $('theme-color-meta');
    if (meta) meta.setAttribute('content', t === 'dark' ? '#090d16' : '#f2f2f7');
    const icon = $('theme-icon');
    if (icon) {
      icon.innerHTML = t === 'dark'
        ? '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>'
        : '<path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z"/>';
    }
    const sel = $('setting-theme');
    if (sel) sel.value = t;
  }

  // Persistence helper
  async function commitSave(toastMsg, opts) {
    await storage.save(state, opts);
    renderAll();
    if (toastMsg) showToast(toastMsg);
  }

  // Navigation
  function switchTab(tab) {
    activeTab = tab;
    document.querySelectorAll('.view-panel').forEach(p => {
      p.classList.toggle('is-active', p.id === 'view-' + tab);
    });
    document.querySelectorAll('[data-tab]').forEach(btn => {
      btn.classList.toggle('is-active', btn.getAttribute('data-tab') === tab);
    });
    window.scrollTo({ top: 0, behavior: 'auto' });
    renderAll();
  }

  // Renderers
  function renderHeader() {
    $('header-year-badge').textContent = String(selectedYear);
    $('year-label').textContent = String(selectedYear);

    const status = storage.getStatus();
    const dot = $('header-sync-dot');
    const txt = $('header-sync-text');
    if (status.serverAvailable) {
      dot.classList.remove('is-warn');
      txt.textContent = 'Synced to Mac + Device';
    } else if (status.persisted) {
      dot.classList.remove('is-warn');
      txt.textContent = 'Protected on Device';
    } else if ((state.settings.changesSinceExport || 0) >= 8) {
      dot.classList.add('is-warn');
      txt.textContent = 'Backup recommended';
    } else {
      dot.classList.remove('is-warn');
      txt.textContent = 'Saved on Device';
    }

    // Month strip
    const yearTotals = computeMonthlyTotals(selectedYear);
    const pills = [
      `<button type="button" class="month-pill ${selectedMonth === -1 ? 'is-active' : ''}" data-month="-1">All Year</button>`
    ];
    for (let m = 0; m < 12; m++) {
      const hasData = yearTotals[m] > 0;
      pills.push(
        `<button type="button" class="month-pill ${selectedMonth === m ? 'is-active' : ''}" data-month="${m}">` +
        `${hasData ? '<span class="dot-has-data"></span>' : ''}${MONTHS_SHORT[m]}</button>`
      );
    }
    const strip = $('month-strip');
    strip.innerHTML = pills.join('');
    strip.querySelectorAll('[data-month]').forEach(btn => {
      btn.addEventListener('click', () => {
        selectedMonth = Number(btn.getAttribute('data-month'));
        pieSelectedCat = null;
        renderAll();
        // keep selected pill in view
        btn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      });
    });
  }

  function renderBanner() {
    const slot = $('banner-slot');
    const hasSamples = state.expenses.some(e => e.isSample);
    const unexported = state.settings.changesSinceExport || 0;
    const realCount = state.expenses.filter(e => !e.isSample).length;

    if (hasSamples && activeTab === 'expenses') {
      slot.innerHTML = `
        <div class="banner banner-info">
          <span>Previewing <strong>sample 2027 &amp; 2026 data</strong>. Clear it anytime when you're ready to track real expenses.</span>
          <div class="banner-actions">
            <button type="button" class="btn btn-secondary btn-sm" id="banner-clear-sample">Clear Sample</button>
          </div>
        </div>`;
      $('banner-clear-sample').addEventListener('click', clearSampleData);
      return;
    }

    if (!storage.serverAvailable && realCount >= 10 && unexported >= 10 && activeTab !== 'backup') {
      slot.innerHTML = `
        <div class="banner banner-warn">
          <span><strong>${unexported} new changes</strong> since your last iCloud/Files backup.</span>
          <div class="banner-actions">
            <button type="button" class="btn btn-primary btn-sm" id="banner-quick-backup">Backup Now</button>
          </div>
        </div>`;
      $('banner-quick-backup').addEventListener('click', handleExportJSON);
      return;
    }

    slot.innerHTML = '';
  }

  function renderHero(periodList, catTotals) {
    const total = periodList.reduce((s, e) => s + e.amount, 0);
    const budgetBase = Number(state.settings.monthlyBudget || 0);
    const budget = selectedMonth === -1 ? budgetBase * 12 : budgetBase;

    $('hero-period-label').textContent = `${periodLabel()} Spent`;
    $('hero-total-amount').textContent = fmtMoney(total, true);

    const chip = $('hero-budget-chip');
    const progWrap = $('hero-progress-wrap');
    const progFill = $('hero-progress-fill');

    if (budget > 0) {
      const pct = (total / budget) * 100;
      const remain = budget - total;
      chip.style.display = '';
      progWrap.style.display = '';
      chip.classList.toggle('is-over', remain < 0);
      chip.textContent = remain >= 0
        ? `${fmtMoney(remain)} left of ${fmtMoney(budget)}`
        : `Over by ${fmtMoney(Math.abs(remain))}`;
      progFill.style.width = `${Math.min(100, pct).toFixed(1)}%`;
      progFill.classList.toggle('is-warn', pct >= 80 && pct <= 100);
      progFill.classList.toggle('is-over', pct > 100);
    } else {
      chip.style.display = 'none';
      progWrap.style.display = 'none';
    }

    $('hero-entry-count').textContent = String(periodList.length);
    $('hero-top-cat').textContent = catTotals.length ? catTotals[0].name : '—';

    if (selectedMonth === -1) {
      const activeMonths = computeMonthlyTotals(selectedYear).filter(v => v > 0).length || 1;
      $('hero-avg-label').textContent = 'Monthly Avg';
      $('hero-avg-val').textContent = fmtMoney(total / activeMonths);
    } else {
      const daysInMonth = new Date(selectedYear, selectedMonth + 1, 0).getDate();
      $('hero-avg-label').textContent = 'Daily Avg';
      $('hero-avg-val').textContent = fmtMoney(total / daysInMonth);
    }
  }

  function renderExpensesView() {
    const periodList = getPeriodExpenses(selectedYear, selectedMonth);
    const catTotals = computeCategoryTotals(periodList);
    renderHero(periodList, catTotals);

    $('grid-title').textContent = `${periodLabel()} Expense Grid`;
    $('grid-sub').textContent = 'Date · Category · Description · Amount (tap any row to edit)';

    // Category filter chips
    const filterStrip = $('cat-filter-strip');
    const chips = [
      `<button type="button" class="chip ${activeCategoryFilter === null ? 'is-active' : ''}" data-filter-cat="">All (${periodList.length})</button>`
    ];
    for (const ct of catTotals) {
      chips.push(
        `<button type="button" class="chip ${activeCategoryFilter === ct.id ? 'is-active' : ''}" data-filter-cat="${esc(ct.id)}">` +
        `<span class="legend-dot" style="background:${esc(ct.color)}"></span>${esc(ct.name)} (${ct.count})</button>`
      );
    }
    filterStrip.innerHTML = chips.join('');
    filterStrip.querySelectorAll('[data-filter-cat]').forEach(btn => {
      btn.addEventListener('click', () => {
        const val = btn.getAttribute('data-filter-cat');
        activeCategoryFilter = val || null;
        pieSelectedCat = activeCategoryFilter;
        renderExpensesView();
      });
    });

    // Apply search + category filter
    const q = searchQuery.trim().toLowerCase();
    let rows = periodList.filter(e => {
      if (activeCategoryFilter && e.category !== activeCategoryFilter) return false;
      if (q) {
        const catName = getCategoryName(e.category).toLowerCase();
        return e.description.toLowerCase().includes(q) || catName.includes(q) || e.date.includes(q) || String(e.amount).includes(q);
      }
      return true;
    });

    // Sort
    rows = rows.slice().sort((a, b) => {
      switch (sortMode) {
        case 'date-asc': return a.date.localeCompare(b.date);
        case 'amt-desc': return b.amount - a.amount;
        case 'amt-asc':  return a.amount - b.amount;
        case 'cat-asc':  return getCategoryName(a.category).localeCompare(getCategoryName(b.category)) || b.date.localeCompare(a.date);
        case 'date-desc':
        default:         return b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt);
      }
    });

    const container = $('expense-grid-container');
    if (!rows.length) {
      const noExpensesAtAll = state.expenses.length === 0;
      container.innerHTML = `
        <div class="grid-empty">
          <div class="grid-empty-icon">
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 10v10"/></svg>
          </div>
          <h3>${noExpensesAtAll ? 'Start Tracking 2027' : 'No matching expenses'}</h3>
          <p>${noExpensesAtAll
            ? 'Add your first Rent, EMI, Grocery or Bill Payment entry — or load sample data to explore all charts.'
            : 'No entries found for this filter in ' + esc(periodLabel()) + '.'}</p>
          <div class="grid-empty-actions">
            <button type="button" class="btn btn-primary btn-sm" id="empty-add-btn">+ Add Expense</button>
            ${noExpensesAtAll ? '<button type="button" class="btn btn-secondary btn-sm" id="empty-sample-btn">Load Sample Data</button>' : ''}
            ${(activeCategoryFilter || q) ? '<button type="button" class="btn btn-secondary btn-sm" id="empty-reset-btn">Clear Filter</button>' : ''}
          </div>
        </div>
      `;
      const addB = $('empty-add-btn');
      if (addB) addB.addEventListener('click', () => openExpenseSheet(null));
      const sampB = $('empty-sample-btn');
      if (sampB) sampB.addEventListener('click', loadSampleData);
      const rstB = $('empty-reset-btn');
      if (rstB) rstB.addEventListener('click', () => {
        activeCategoryFilter = null;
        pieSelectedCat = null;
        searchQuery = '';
        $('search-input').value = '';
        renderExpensesView();
      });
    } else {
      const filteredTotal = rows.reduce((s, e) => s + e.amount, 0);
      const tbody = rows.map(e => {
        const p = parseExpenseDate(e.date);
        const cat = getCategory(e.category);
        const dayStr = String(p.d).padStart(2, '0');
        return `
          <tr data-exp-id="${esc(e.id)}">
            <td class="td-date">${dayStr} ${MONTHS_SHORT[p.m]}${selectedMonth === -1 ? `<small>${p.y}</small>` : ''}</td>
            <td>
              <span class="cat-badge" style="background:${esc(cat.color)}1a;color:${esc(cat.color)}">
                <span class="legend-dot" style="background:${esc(cat.color)}"></span>
                <span>${esc(cat.name)}</span>
              </span>
            </td>
            <td class="td-desc">${esc(e.description)}${e.isSample ? '<span class="sample-tag">DEMO</span>' : ''}</td>
            <td class="td-amt">${esc(fmtMoney(e.amount, true))}</td>
          </tr>
        `;
      }).join('');

      container.innerHTML = `
        <table class="expense-table" aria-label="Expense grid">
          <colgroup>
            <col class="col-date">
            <col class="col-cat">
            <col class="col-desc">
            <col class="col-amt">
          </colgroup>
          <thead>
            <tr>
              <th class="sortable" data-sort="date">Date</th>
              <th class="sortable" data-sort="cat">Category</th>
              <th>Description</th>
              <th class="th-amt sortable" data-sort="amt">Amount</th>
            </tr>
          </thead>
          <tbody>${tbody}</tbody>
          <tfoot>
            <tr>
              <td colspan="3">Total (${rows.length} ${rows.length === 1 ? 'item' : 'items'})</td>
              <td class="td-amt">${esc(fmtMoney(filteredTotal, true))}</td>
            </tr>
          </tfoot>
        </table>
      `;

      container.querySelectorAll('tbody tr[data-exp-id]').forEach(tr => {
        tr.addEventListener('click', () => {
          const id = tr.getAttribute('data-exp-id');
          const found = state.expenses.find(x => x.id === id);
          if (found) openExpenseSheet(found);
        });
      });

      container.querySelectorAll('thead th.sortable').forEach(th => {
        th.addEventListener('click', () => {
          const key = th.getAttribute('data-sort');
          if (key === 'date') sortMode = sortMode === 'date-desc' ? 'date-asc' : 'date-desc';
          if (key === 'amt')  sortMode = sortMode === 'amt-desc' ? 'amt-asc' : 'amt-desc';
          if (key === 'cat')  sortMode = 'cat-asc';
          $('sort-select').value = sortMode;
          renderExpensesView();
        });
      });
    }

    // Mini Donut/Pie Preview
    window.SpendCharts.renderDonutChart($('mini-donut-container'), catTotals, {
      formatMoney: (v) => fmtMoney(v, false),
      pieMode: pieMode === 'pie',
      selectedId: activeCategoryFilter,
      centerLabel: selectedMonth === -1 ? `${selectedYear} Total` : MONTHS_SHORT[selectedMonth] + ' Total',
      onSelect: (catId) => {
        activeCategoryFilter = catId;
        pieSelectedCat = catId;
        renderExpensesView();
      }
    });
  }

  function renderChartsView() {
    const periodList = getPeriodExpenses(selectedYear, selectedMonth);
    const catTotals = computeCategoryTotals(periodList);
    const monthlyTotals = computeMonthlyTotals(selectedYear);
    const cur = getCurrency();

    $('pie-chart-title').textContent = `${periodLabel()} — ${pieMode === 'pie' ? 'Pie' : 'Donut'} Chart`;
    $('pie-chart-sub').textContent = 'Tap any slice to inspect its share';
    $('cat-bar-title').textContent = `${periodLabel()} — Category Bar Chart`;
    $('monthly-bar-title').textContent = `${selectedYear} — Monthly Bar Chart`;

    window.SpendCharts.renderDonutChart($('main-donut-container'), catTotals, {
      formatMoney: (v) => fmtMoney(v, false),
      pieMode: pieMode === 'pie',
      selectedId: pieSelectedCat,
      centerLabel: periodLabel(),
      onSelect: (catId) => {
        pieSelectedCat = catId;
        renderChartsView();
      }
    });

    window.SpendCharts.renderCategoryBarChart($('cat-bar-container'), catTotals, {
      formatMoney: (v) => fmtMoney(v, false),
      onSelect: (catId) => {
        activeCategoryFilter = catId;
        pieSelectedCat = catId;
        switchTab('expenses');
      }
    });

    window.SpendCharts.renderMonthlyBarChart($('monthly-bar-container'), monthlyTotals, {
      formatMoney: (v) => fmtMoney(v, false),
      symbol: cur.symbol,
      locale: cur.locale,
      activeMonth: selectedMonth,
      budget: Number(state.settings.monthlyBudget || 0),
      onSelectMonth: (mIdx) => {
        selectedMonth = mIdx;
        pieSelectedCat = null;
        renderAll();
      }
    });
  }

  function renderHistoryView() {
    const yearsSet = new Set([2027, selectedYear]);
    for (const e of state.expenses) yearsSet.add(parseExpenseDate(e.date).y);
    const years = Array.from(yearsSet).sort((a, b) => b - a);

    const yearsEl = $('history-years-list');
    yearsEl.innerHTML = years.map(y => {
      const ySum = getYearExpenses(y).reduce((s, e) => s + e.amount, 0);
      return `<button type="button" class="chip ${y === selectedYear ? 'is-active' : ''}" data-yr="${y}">
        ${y} · ${esc(fmtMoney(ySum, false))}
      </button>`;
    }).join('');
    yearsEl.querySelectorAll('[data-yr]').forEach(btn => {
      btn.addEventListener('click', () => {
        selectedYear = Number(btn.getAttribute('data-yr'));
        renderAll();
      });
    });

    const allTotal = state.expenses.reduce((s, e) => s + e.amount, 0);
    const yearList = getYearExpenses(selectedYear);
    const yearTotal = yearList.reduce((s, e) => s + e.amount, 0);
    const monthlyTotals = computeMonthlyTotals(selectedYear);
    const activeMonths = monthlyTotals.filter(v => v > 0).length;

    $('history-summary-stats').innerHTML = `
      <div class="status-row">
        <div>
          <div class="status-label">All-Time Saved Total (${years.length} ${years.length === 1 ? 'year' : 'years'})</div>
          <div class="status-desc">${state.expenses.length} total entries preserved across all months</div>
        </div>
        <strong class="tabular">${esc(fmtMoney(allTotal, false))}</strong>
      </div>
      <div class="status-row">
        <div>
          <div class="status-label">${selectedYear} Total Spend</div>
          <div class="status-desc">${yearList.length} entries across ${activeMonths} active ${activeMonths === 1 ? 'month' : 'months'}</div>
        </div>
        <strong class="tabular">${esc(fmtMoney(yearTotal, false))}</strong>
      </div>
    `;

    // Month-by-month matrix
    $('matrix-title').textContent = `${selectedYear} Month-by-Month Summary`;
    const budget = Number(state.settings.monthlyBudget || 0);
    const maxM = Math.max(...monthlyTotals, budget, 1);

    const rowsHtml = MONTHS_FULL.map((mName, m) => {
      const mList = getPeriodExpenses(selectedYear, m);
      const mTotal = monthlyTotals[m];
      const topCat = computeCategoryTotals(mList)[0];
      const pct = Math.min(100, (mTotal / maxM) * 100);
      const over = budget > 0 && mTotal > budget;
      return `
        <tr data-jump-month="${m}">
          <td class="matrix-month-cell">
            <strong>${mName}</strong>
            <div class="matrix-bar"><span class="${over ? 'is-over' : ''}" style="width:${pct.toFixed(1)}%"></span></div>
          </td>
          <td class="num">${mList.length}</td>
          <td class="matrix-cat-cell">${topCat ? `<span class="legend-dot" style="background:${esc(topCat.color)};margin-right:5px;"></span>${esc(topCat.name)}` : '<span style="color:var(--text-muted)">—</span>'}</td>
          <td class="num"><strong>${mTotal > 0 ? esc(fmtMoney(mTotal, false)) : '—'}</strong></td>
        </tr>
      `;
    }).join('');

    $('history-matrix-container').innerHTML = `
      <table class="matrix-table">
        <thead>
          <tr>
            <th>Month</th>
            <th class="num">Items</th>
            <th>Top Category</th>
            <th class="num">Total</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    `;
    $('history-matrix-container').querySelectorAll('[data-jump-month]').forEach(tr => {
      tr.addEventListener('click', () => {
        selectedMonth = Number(tr.getAttribute('data-jump-month'));
        activeCategoryFilter = null;
        switchTab('expenses');
      });
    });

    // Yearly category totals
    $('history-cat-matrix-title').textContent = `${selectedYear} Category Totals (Full Year)`;
    const yearCats = computeCategoryTotals(yearList);
    window.SpendCharts.renderCategoryBarChart($('history-cat-container'), yearCats, {
      formatMoney: (v) => fmtMoney(v, false),
      onSelect: (catId) => {
        selectedMonth = -1;
        activeCategoryFilter = catId;
        switchTab('expenses');
      }
    });
  }

  function renderBackupView() {
    const status = storage.getStatus();
    const list = $('storage-status-list');
    const unexported = state.settings.changesSinceExport || 0;

    list.innerHTML = `
      <div class="status-row">
        <div>
          <div class="status-label">Device Database (IndexedDB + Mirror)</div>
          <div class="status-desc">Last saved: ${esc(formatRelTime(state.settings.lastSavedAt))} · ${state.expenses.length} entries</div>
        </div>
        <span class="pill-status ${status.idbOk || status.mirrorOk ? 'pill-ok' : 'pill-warn'}">${status.idbOk ? 'Active' : 'Fallback'}</span>
      </div>
      <div class="status-row">
        <div>
          <div class="status-label">iOS Persistent Storage Protection</div>
          <div class="status-desc">${status.persisted ? 'Browser granted permanent storage protection' : 'Add to Home Screen on iPhone for strongest persistence'}</div>
        </div>
        <span class="pill-status ${status.persisted ? 'pill-ok' : 'pill-neutral'}">${status.persisted ? 'Protected' : 'Home Screen'}</span>
      </div>
      <div class="status-row">
        <div>
          <div class="status-label">Mac Auto-Backup Server</div>
          <div class="status-desc">${status.serverAvailable
            ? `Auto-saving to ${esc(status.serverBackupPath)} (${status.serverBackupCount} snapshots)`
            : 'Offline / Static mode — use iCloud JSON backup below'}</div>
        </div>
        <span class="pill-status ${status.serverAvailable ? 'pill-ok' : 'pill-neutral'}">${status.serverAvailable ? 'Connected' : 'Local Only'}</span>
      </div>
      <div class="status-row">
        <div>
          <div class="status-label">iCloud Drive / File Backup</div>
          <div class="status-desc">Last export: ${esc(formatRelTime(state.settings.lastExportedAt))}${unexported > 0 ? ` · ${unexported} new changes` : ''}</div>
        </div>
        <span class="pill-status ${unexported === 0 && state.settings.lastExportedAt ? 'pill-ok' : 'pill-warn'}">${unexported === 0 && state.settings.lastExportedAt ? 'Up to date' : 'Export soon'}</span>
      </div>
    `;

    // Server snapshots panel
    const serverPanel = $('server-backups-panel');
    if (status.serverAvailable) {
      serverPanel.style.display = 'block';
      storage.listServerBackups().then(backups => {
        const el = $('server-backups-list');
        if (!backups.length) {
          el.innerHTML = '<div class="status-desc">First snapshot will appear automatically after your first entry.</div>';
          return;
        }
        el.innerHTML = backups.slice(0, 5).map(b => `
          <div class="status-row" style="padding:7px 10px;">
            <div>
              <div class="status-label" style="font-size:12px;">${esc(b.name)}</div>
              <div class="status-desc">${esc(formatRelTime(b.mtime))} · ${(b.size / 1024).toFixed(1)} KB</div>
            </div>
            <span class="pill-status pill-ok">Safe</span>
          </div>
        `).join('');
      });
    } else {
      serverPanel.style.display = 'none';
    }

    // Currency dropdown
    const curSel = $('setting-currency');
    curSel.innerHTML = CURRENCIES.map(c => `<option value="${c.code}" ${c.code === state.settings.currency ? 'selected' : ''}>${esc(c.label)}</option>`).join('');
    $('setting-budget').value = state.settings.monthlyBudget || '';
    $('setting-theme').value = state.settings.theme || 'light';

    // Categories management
    const customIds = new Set((state.settings.customCategories || []).map(c => c.id));
    const catList = $('cat-manage-list');
    catList.innerHTML = getAllCategories().map(c => `
      <span class="cat-pill-item">
        <span class="legend-dot" style="background:${esc(c.color)}"></span>
        ${esc(c.name)}
        ${customIds.has(c.id) ? `<button type="button" class="cat-del-btn" data-del-cat="${esc(c.id)}" aria-label="Delete ${esc(c.name)}">×</button>` : ''}
      </span>
    `).join('');
    catList.querySelectorAll('[data-del-cat]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-del-cat');
        state.settings.customCategories = (state.settings.customCategories || []).filter(c => c.id !== id);
        commitSave('Category removed');
      });
    });

    // Clear samples button visibility
    $('btn-clear-samples').style.display = state.expenses.some(e => e.isSample) ? '' : 'none';
  }

  function renderAll() {
    renderHeader();
    renderBanner();
    if (activeTab === 'expenses') renderExpensesView();
    if (activeTab === 'charts')   renderChartsView();
    if (activeTab === 'history')  renderHistoryView();
    if (activeTab === 'backup')   renderBackupView();
  }

  // Add / Edit Expense Sheet
  function renderCategoryPicker(selectedId) {
    const grid = $('cat-picker-grid');
    grid.innerHTML = getAllCategories().map(c => `
      <button type="button" class="cat-pick-btn ${c.id === selectedId ? 'is-active' : ''}" data-pick-cat="${esc(c.id)}">
        <span class="cat-pick-ico" style="background:${esc(c.color)}1f;color:${esc(c.color)}">${categoryIconSvg(c.icon, 16)}</span>
        <span>${esc(c.name)}</span>
      </button>
    `).join('');
    grid.querySelectorAll('[data-pick-cat]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-pick-cat');
        $('exp-category').value = id;
        grid.querySelectorAll('[data-pick-cat]').forEach(b => b.classList.toggle('is-active', b === btn));
      });
    });
  }

  function defaultDateForSelectedPeriod() {
    const now = new Date();
    const m = selectedMonth === -1 ? (selectedYear === now.getFullYear() ? now.getMonth() : 0) : selectedMonth;
    const maxDay = new Date(selectedYear, m + 1, 0).getDate();
    const d = (selectedYear === now.getFullYear() && m === now.getMonth()) ? now.getDate() : Math.min(now.getDate(), maxDay);
    return `${selectedYear}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  function openExpenseSheet(expense) {
    const isEdit = Boolean(expense);
    $('sheet-title').textContent = isEdit ? 'Edit Expense' : 'Add Expense';
    $('btn-save-exp').textContent = isEdit ? 'Update Expense' : 'Save Expense';
    $('btn-delete-exp').style.display = isEdit ? '' : 'none';
    $('exp-currency-sym').textContent = getCurrency().symbol;

    if (isEdit) {
      $('exp-id').value = expense.id;
      $('exp-amount').value = String(expense.amount);
      $('exp-date').value = expense.date;
      $('exp-category').value = expense.category;
      $('exp-desc').value = expense.description;
      renderCategoryPicker(expense.category);
    } else {
      $('exp-id').value = '';
      $('exp-amount').value = '';
      $('exp-date').value = defaultDateForSelectedPeriod();
      const defCat = activeCategoryFilter || 'grocery';
      $('exp-category').value = defCat;
      $('exp-desc').value = '';
      renderCategoryPicker(defCat);
    }

    const sheet = $('expense-sheet');
    sheet.classList.add('is-open');
    sheet.setAttribute('aria-hidden', 'false');
    setTimeout(() => $('exp-amount').focus(), 180);
  }

  function closeExpenseSheet() {
    const sheet = $('expense-sheet');
    sheet.classList.remove('is-open');
    sheet.setAttribute('aria-hidden', 'true');
  }

  async function handleSaveExpense(ev) {
    ev.preventDefault();
    const id = $('exp-id').value;
    const amount = Math.round(Number($('exp-amount').value) * 100) / 100;
    const date = $('exp-date').value;
    const category = $('exp-category').value || 'other';
    const description = $('exp-desc').value.trim();

    if (!date || Number.isNaN(amount) || amount <= 0 || !description) {
      showToast('Please enter a valid amount, date & description');
      return;
    }

    const now = new Date().toISOString();
    if (id) {
      const idx = state.expenses.findIndex(e => e.id === id);
      if (idx >= 0) {
        state.expenses[idx] = Object.assign({}, state.expenses[idx], {
          amount, date, category, description, isSample: false, updatedAt: now
        });
      }
    } else {
      state.expenses.push({
        id: 'exp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
        date, category, description, amount, isSample: false, createdAt: now, updatedAt: now
      });
    }

    // Jump view to the saved expense's year & month if different
    const p = parseExpenseDate(date);
    selectedYear = p.y;
    if (selectedMonth !== -1) selectedMonth = p.m;

    closeExpenseSheet();
    await commitSave(id ? 'Expense updated' : 'Expense saved safely');
  }

  async function handleDeleteExpense() {
    const id = $('exp-id').value;
    if (!id) return;
    if (!window.confirm('Delete this expense entry?')) return;
    state.expenses = state.expenses.filter(e => e.id !== id);
    closeExpenseSheet();
    await commitSave('Expense deleted');
  }

  // Backup / Sample actions
  async function handleExportJSON() {
    const res = await window.SpendExport.exportJSON(state);
    if (res.result !== 'cancelled') {
      state.settings.lastExportedAt = new Date().toISOString();
      state.settings.changesSinceExport = 0;
      await storage.save(state, { markChange: false });
      renderAll();
      showToast(res.result === 'shared' ? 'Saved / shared backup file' : `Downloaded ${res.filename}`);
    }
  }

  async function handleExportCSV(allData) {
    const subset = allData ? state.expenses : getPeriodExpenses(selectedYear, selectedMonth);
    if (!subset.length) {
      showToast('No expenses to export for this range');
      return;
    }
    const scope = allData ? 'All-Years' : `${selectedYear}-${selectedMonth === -1 ? 'All' : MONTHS_SHORT[selectedMonth]}`;
    const res = await window.SpendExport.exportCSV(subset, getCategoryName, scope);
    if (res.result !== 'cancelled') {
      showToast(`Exported ${res.count} rows to CSV`);
    }
  }

  async function handleImportFile(ev) {
    const file = ev.target.files && ev.target.files[0];
    ev.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      pendingRestore = window.SpendExport.parseBackupFile(text);
      const dt = pendingRestore.exportedAt ? new Date(pendingRestore.exportedAt).toLocaleString() : 'Unknown date';
      $('restore-summary').innerHTML =
        `Found <strong>${pendingRestore.count} expense entries</strong> in backup created on <strong>${esc(dt)}</strong>.<br><br>` +
        `Choose <strong>Merge</strong> to keep existing entries and add missing ones, or <strong>Replace All</strong> to restore this backup exactly.`;
      const rs = $('restore-sheet');
      rs.classList.add('is-open');
      rs.setAttribute('aria-hidden', 'false');
    } catch (err) {
      showToast(err.message || 'Could not read backup file');
    }
  }

  function closeRestoreSheet() {
    pendingRestore = null;
    const rs = $('restore-sheet');
    rs.classList.remove('is-open');
    rs.setAttribute('aria-hidden', 'true');
  }

  async function applyRestore(mode) {
    if (!pendingRestore) return;
    const incoming = pendingRestore.state;
    if (mode === 'replace') {
      state = incoming;
    } else {
      const map = new Map();
      for (const e of state.expenses) map.set(e.id, e);
      for (const e of incoming.expenses) map.set(e.id, e);
      state.expenses = Array.from(map.values());
      // Merge custom categories
      const existingCats = new Set(getAllCategories().map(c => c.id));
      for (const cc of (incoming.settings.customCategories || [])) {
        if (!existingCats.has(cc.id)) {
          state.settings.customCategories.push(cc);
        }
      }
    }
    state.settings.changesSinceExport = 0;
    state.settings.lastExportedAt = new Date().toISOString();
    closeRestoreSheet();
    await commitSave(`Restored (${state.expenses.length} total entries)`, { markChange: false });
  }

  async function loadSampleData() {
    const existingIds = new Set(state.expenses.map(e => e.id));
    for (const s of buildSampleData()) {
      if (!existingIds.has(s.id)) state.expenses.push(s);
    }
    selectedYear = 2027;
    selectedMonth = 0;
    activeCategoryFilter = null;
    pieSelectedCat = null;
    await commitSave('Sample 2027 & 2026 data loaded!', { markChange: false });
  }

  async function clearSampleData() {
    const before = state.expenses.length;
    state.expenses = state.expenses.filter(e => !e.isSample);
    const removed = before - state.expenses.length;
    if (removed > 0) {
      await commitSave(`Removed ${removed} sample entries`, { markChange: false });
    }
  }

  async function resetAllData() {
    if (!window.confirm('This will permanently erase ALL saved expenses from this device. Export a backup first if unsure. Continue?')) return;
    state.expenses = [];
    await commitSave('All entries cleared', { markChange: false });
  }

  // Event wiring
  function bindEvents() {
    document.querySelectorAll('[data-tab]').forEach(btn => {
      btn.addEventListener('click', () => switchTab(btn.getAttribute('data-tab')));
    });

    $('btn-prev-year').addEventListener('click', () => {
      selectedYear -= 1;
      pieSelectedCat = null;
      renderAll();
    });
    $('btn-next-year').addEventListener('click', () => {
      selectedYear += 1;
      pieSelectedCat = null;
      renderAll();
    });

    $('btn-theme-toggle').addEventListener('click', () => {
      state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark';
      applyTheme(state.settings.theme);
      commitSave('', { markChange: false });
    });

    // Add buttons
    ['btn-fab-add', 'btn-grid-add', 'btn-desktop-add'].forEach(id => {
      const el = $(id);
      if (el) el.addEventListener('click', () => openExpenseSheet(null));
    });

    $('btn-close-sheet').addEventListener('click', closeExpenseSheet);
    $('expense-sheet').addEventListener('click', (e) => {
      if (e.target.id === 'expense-sheet') closeExpenseSheet();
    });
    $('expense-form').addEventListener('submit', handleSaveExpense);
    $('btn-delete-exp').addEventListener('click', handleDeleteExpense);

    // Search & Sort
    $('search-input').addEventListener('input', (e) => {
      searchQuery = e.target.value;
      renderExpensesView();
    });
    $('sort-select').addEventListener('change', (e) => {
      sortMode = e.target.value;
      renderExpensesView();
    });

    // Pie/Donut toggle sync
    ['mini-pie-mode', 'main-pie-mode'].forEach(groupId => {
      const group = $(groupId);
      group.querySelectorAll('button').forEach(btn => {
        btn.addEventListener('click', () => {
          pieMode = btn.getAttribute('data-mode');
          document.querySelectorAll('#mini-pie-mode button, #main-pie-mode button').forEach(b => {
            b.classList.toggle('is-active', b.getAttribute('data-mode') === pieMode);
          });
          renderAll();
        });
      });
    });

    $('btn-open-all-charts').addEventListener('click', () => switchTab('charts'));

    // Exports & Backup
    $('btn-export-json').addEventListener('click', handleExportJSON);
    $('btn-export-month-csv').addEventListener('click', () => handleExportCSV(false));
    $('btn-export-all-csv').addEventListener('click', () => handleExportCSV(true));
    $('btn-import-json').addEventListener('click', () => $('import-file-input').click());
    $('import-file-input').addEventListener('change', handleImportFile);

    $('btn-close-restore').addEventListener('click', closeRestoreSheet);
    $('restore-sheet').addEventListener('click', (e) => {
      if (e.target.id === 'restore-sheet') closeRestoreSheet();
    });
    $('btn-restore-merge').addEventListener('click', () => applyRestore('merge'));
    $('btn-restore-replace').addEventListener('click', () => applyRestore('replace'));

    $('btn-force-server-backup').addEventListener('click', async () => {
      const res = await storage.forceServerBackup();
      if (res && res.ok) {
        showToast('Mac snapshot created!');
        renderBackupView();
      } else {
        showToast('Add an expense first before snapshotting');
      }
    });

    // Settings
    $('setting-currency').addEventListener('change', (e) => {
      state.settings.currency = e.target.value;
      commitSave(`Currency set to ${e.target.value}`, { markChange: false });
    });
    $('setting-budget').addEventListener('change', (e) => {
      state.settings.monthlyBudget = Math.max(0, Number(e.target.value) || 0);
      commitSave('Monthly budget updated', { markChange: false });
    });
    $('setting-theme').addEventListener('change', (e) => {
      state.settings.theme = e.target.value;
      applyTheme(state.settings.theme);
      commitSave('', { markChange: false });
    });

    // Add Custom Category
    $('add-cat-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = $('new-cat-name').value.trim();
      const color = $('new-cat-color').value || '#0ea5e9';
      if (!name) return;
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || ('cat-' + Date.now());
      if (getAllCategories().some(c => c.id === slug || c.name.toLowerCase() === name.toLowerCase())) {
        showToast('Category already exists');
        return;
      }
      if (!Array.isArray(state.settings.customCategories)) state.settings.customCategories = [];
      state.settings.customCategories.push({ id: slug, name, color, icon: 'tag' });
      $('new-cat-name').value = '';
      commitSave(`Added category "${name}"`);
    });

    $('btn-load-sample').addEventListener('click', loadSampleData);
    $('btn-clear-samples').addEventListener('click', clearSampleData);
    $('btn-reset-all').addEventListener('click', resetAllData);

    // Keyboard shortcut: Escape closes sheets
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeExpenseSheet();
        closeRestoreSheet();
      }
    });

    window.onServerSyncUpdate = () => {
      renderHeader();
      if (activeTab === 'backup') renderBackupView();
    };
  }

  // Register Service Worker for offline Home Screen usage (works on HTTPS & localhost)
  function registerSW() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  async function init() {
    bindEvents();
    state = await storage.load();
    applyTheme(state.settings.theme || 'light');

    // Deep-link shortcuts from PWA manifest
    const params = new URLSearchParams(location.search);
    const reqTab = params.get('tab');
    if (reqTab && ['expenses', 'charts', 'history', 'backup'].includes(reqTab)) {
      activeTab = reqTab;
    }

    // Current date defaults to 2027-01-01 when in 2027
    const now = new Date();
    selectedYear = now.getFullYear() >= 2027 ? now.getFullYear() : 2027;
    selectedMonth = now.getFullYear() === selectedYear ? now.getMonth() : 0;

    switchTab(activeTab);

    if (params.get('action') === 'add') {
      setTimeout(() => openExpenseSheet(null), 150);
    }

    registerSW();
  }

  init();
})();
