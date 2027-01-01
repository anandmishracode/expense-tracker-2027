/* Zero-dependency Retina SVG charts: Pie/Donut, 12-Month Bar, Category Comparison Bar */
(function (global) {
  'use strict';

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function compactNum(val, symbol, locale) {
    const abs = Math.abs(val);
    if (locale === 'en-IN') {
      if (abs >= 1e7) return `${symbol}${(val / 1e7).toFixed(abs >= 1e8 ? 0 : 1)}Cr`;
      if (abs >= 1e5) return `${symbol}${(val / 1e5).toFixed(abs >= 1e6 ? 0 : 1)}L`;
      if (abs >= 1e3) return `${symbol}${(val / 1e3).toFixed(abs >= 1e4 ? 0 : 1)}k`;
      return `${symbol}${Math.round(val)}`;
    }
    if (abs >= 1e6) return `${symbol}${(val / 1e6).toFixed(1)}M`;
    if (abs >= 1e3) return `${symbol}${(val / 1e3).toFixed(abs >= 1e4 ? 0 : 1)}k`;
    return `${symbol}${Math.round(val)}`;
  }

  function polarToCartesian(cx, cy, r, angleDeg) {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  }

  function arcPath(cx, cy, rOuter, rInner, startAngle, endAngle) {
    // Handle full 360 circle safely by splitting into two arcs
    const sweep = Math.min(359.99, Math.max(0.1, endAngle - startAngle));
    const end = startAngle + sweep;
    const large = sweep > 180 ? 1 : 0;

    const p1 = polarToCartesian(cx, cy, rOuter, startAngle);
    const p2 = polarToCartesian(cx, cy, rOuter, end);
    const p3 = polarToCartesian(cx, cy, rInner, end);
    const p4 = polarToCartesian(cx, cy, rInner, startAngle);

    if (rInner <= 0.1) {
      return `M ${cx} ${cy} L ${p1.x} ${p1.y} A ${rOuter} ${rOuter} 0 ${large} 1 ${p2.x} ${p2.y} Z`;
    }
    return [
      `M ${p1.x} ${p1.y}`,
      `A ${rOuter} ${rOuter} 0 ${large} 1 ${p2.x} ${p2.y}`,
      `L ${p3.x} ${p3.y}`,
      `A ${rInner} ${rInner} 0 ${large} 0 ${p4.x} ${p4.y}`,
      'Z'
    ].join(' ');
  }

  /* Interactive Pie / Donut Chart */
  function renderDonutChart(container, items, options) {
    const opts = options || {};
    const fmt = opts.formatMoney || (v => String(v));
    const isPie = Boolean(opts.pieMode); // true = solid pie, false = donut
    const selectedId = opts.selectedId || null;
    const onSelect = opts.onSelect || null;
    const total = items.reduce((s, d) => s + d.amount, 0);

    if (!items.length || total <= 0) {
      container.innerHTML = `
        <div class="chart-empty">
          <svg viewBox="0 0 180 180" width="150" height="150" aria-hidden="true">
            <circle cx="90" cy="90" r="64" fill="none" stroke="var(--border-strong)" stroke-width="24" stroke-dasharray="6 6"/>
            <text x="90" y="94" text-anchor="middle" fill="var(--text-muted)" font-size="13" font-weight="600">No data</text>
          </svg>
          <p class="chart-empty-text">Add expenses to see your category breakdown.</p>
        </div>`;
      return;
    }

    const size = 240;
    const cx = size / 2;
    const cy = size / 2;
    const rOuter = 98;
    const rInner = isPie ? 0 : 60;

    let angle = 0;
    const slices = items.map(item => {
      const pct = (item.amount / total) * 100;
      const deg = (item.amount / total) * 360;
      const start = angle;
      const end = angle + deg;
      angle = end;
      const active = selectedId === item.id;
      const dimmed = selectedId && !active;
      const rO = active ? rOuter + 7 : rOuter;
      const mid = start + deg / 2;
      const labelPos = polarToCartesian(cx, cy, isPie ? rOuter * 0.62 : (rOuter + rInner) / 2, mid);
      return { item, pct, deg, start, end, active, dimmed, rO, labelPos };
    });

    const activeSlice = slices.find(s => s.active) || null;
    const centerTitle = activeSlice ? activeSlice.item.name : (opts.centerLabel || 'Total Spent');
    const centerVal = activeSlice ? fmt(activeSlice.item.amount) : fmt(total);
    const centerSub = activeSlice ? `${activeSlice.pct.toFixed(1)}% share` : `${items.length} categories`;

    const pathsHtml = slices.map(s => {
      const d = arcPath(cx, cy, s.rO, rInner, s.start, s.end);
      const showPct = isPie && s.pct >= 7;
      return `
        <path class="pie-slice ${s.active ? 'is-active' : ''} ${s.dimmed ? 'is-dimmed' : ''}"
          d="${d}" fill="${esc(s.item.color)}" stroke="var(--surface)" stroke-width="${items.length > 1 ? 2 : 0}"
          data-cat="${esc(s.item.id)}" role="button" tabindex="0"
          aria-label="${esc(s.item.name)}: ${esc(fmt(s.item.amount))} (${s.pct.toFixed(1)}%)">
          <title>${esc(s.item.name)}: ${esc(fmt(s.item.amount))} (${s.pct.toFixed(1)}%)</title>
        </path>
        ${showPct ? `<text class="pie-pct-label" x="${s.labelPos.x.toFixed(1)}" y="${s.labelPos.y.toFixed(1)}" text-anchor="middle" dominant-baseline="middle">${Math.round(s.pct)}%</text>` : ''}
      `;
    }).join('');

    const legendHtml = slices.map(s => `
      <button type="button" class="donut-legend-item ${s.active ? 'is-active' : ''} ${s.dimmed ? 'is-dimmed' : ''}"
        data-cat="${esc(s.item.id)}">
        <span class="legend-dot" style="background:${esc(s.item.color)}"></span>
        <span class="legend-name">${esc(s.item.name)}</span>
        <span class="legend-pct">${s.pct.toFixed(1)}%</span>
        <span class="legend-val">${esc(fmt(s.item.amount))}</span>
      </button>
    `).join('');

    container.innerHTML = `
      <div class="donut-layout">
        <div class="donut-visual-col">
          <div class="donut-stage">
            <svg viewBox="0 0 ${size} ${size}" class="donut-svg" role="img" aria-label="Category expense chart">
              ${pathsHtml}
            </svg>
            ${isPie ? '' : `
              <div class="donut-center">
                <div class="donut-center-label">${esc(centerTitle)}</div>
                <div class="donut-center-value">${esc(centerVal)}</div>
                <div class="donut-center-sub">${esc(centerSub)}</div>
              </div>
            `}
          </div>
          ${isPie ? `
            <div class="pie-summary-strip">
              <span class="pie-summary-name">${esc(centerTitle)}</span>
              <strong class="pie-summary-val">${esc(centerVal)}</strong>
              <span class="pie-summary-sub">${esc(centerSub)}</span>
            </div>
          ` : ''}
        </div>
        <div class="donut-legend">${legendHtml}</div>
      </div>
    `;

    if (onSelect) {
      container.querySelectorAll('[data-cat]').forEach(el => {
        el.addEventListener('click', () => {
          const id = el.getAttribute('data-cat');
          onSelect(selectedId === id ? null : id);
        });
        el.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter' || ev.key === ' ') {
            ev.preventDefault();
            const id = el.getAttribute('data-cat');
            onSelect(selectedId === id ? null : id);
          }
        });
      });
    }
  }

  /* Interactive 12-Month Bar Chart */
  function renderMonthlyBarChart(container, monthlyTotals, options) {
    const opts = options || {};
    const fmt = opts.formatMoney || (v => String(v));
    const symbol = opts.symbol || '₹';
    const locale = opts.locale || 'en-IN';
    const activeMonth = opts.activeMonth; // 0..11 or -1 for all
    const budget = Number(opts.budget || 0);
    const monthsShort = global.SPEND_CONFIG.MONTHS_SHORT;
    const onSelectMonth = opts.onSelectMonth || null;

    const maxData = Math.max(...monthlyTotals, 0);
    const maxVal = Math.max(maxData, budget > 0 ? budget * 1.05 : 0, 100);
    // Round up Y ceiling nicely
    const stepBase = Math.pow(10, Math.floor(Math.log10(maxVal)));
    const niceMax = Math.ceil(maxVal / (stepBase / 2)) * (stepBase / 2);

    const W = 540;
    const H = 250;
    const padL = 54;
    const padR = 14;
    const padT = 22;
    const padB = 34;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const ticks = [0, 0.25, 0.5, 0.75, 1];
    const gridHtml = ticks.map(t => {
      const y = padT + plotH * (1 - t);
      const val = niceMax * t;
      return `
        <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-width="1" ${t > 0 ? 'stroke-dasharray="3 3"' : ''}/>
        <text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="var(--text-muted)" font-size="11">${esc(compactNum(val, symbol, locale))}</text>
      `;
    }).join('');

    let budgetLineHtml = '';
    if (budget > 0 && budget <= niceMax) {
      const by = padT + plotH * (1 - budget / niceMax);
      budgetLineHtml = `
        <line x1="${padL}" y1="${by.toFixed(1)}" x2="${W - padR}" y2="${by.toFixed(1)}" stroke="#e11d48" stroke-width="1.5" stroke-dasharray="5 4"/>
        <rect x="${W - padR - 58}" y="${(by - 15).toFixed(1)}" width="58" height="14" rx="4" fill="#e11d48" fill-opacity="0.14"/>
        <text x="${W - padR - 29}" y="${(by - 5).toFixed(1)}" text-anchor="middle" fill="#e11d48" font-size="9.5" font-weight="700">Budget</text>
      `;
    }

    const slotW = plotW / 12;
    const barW = Math.min(28, slotW * 0.62);

    const barsHtml = monthlyTotals.map((val, idx) => {
      const h = val > 0 ? Math.max(4, (val / niceMax) * plotH) : 0;
      const x = padL + idx * slotW + (slotW - barW) / 2;
      const y = padT + plotH - h;
      const isSelected = activeMonth === idx;
      const overBudget = budget > 0 && val > budget;
      const fill = isSelected
        ? 'var(--accent)'
        : overBudget
          ? '#e11d48'
          : val > 0
            ? 'var(--bar-muted)'
            : 'var(--border)';
      return `
        <g class="bar-group ${isSelected ? 'is-active' : ''}" data-month="${idx}" role="button" tabindex="0"
          aria-label="${monthsShort[idx]}: ${esc(fmt(val))}">
          <rect x="${(padL + idx * slotW).toFixed(1)}" y="${padT}" width="${slotW.toFixed(1)}" height="${plotH + padB}" fill="transparent"/>
          ${val > 0
            ? `<rect class="bar-rect" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="6" fill="${fill}">
                 <title>${monthsShort[idx]}: ${esc(fmt(val))}</title>
               </rect>`
            : `<rect x="${x.toFixed(1)}" y="${(padT + plotH - 3).toFixed(1)}" width="${barW.toFixed(1)}" height="3" rx="1.5" fill="var(--border)"/>`
          }
          ${isSelected && val > 0 ? `<text x="${(x + barW / 2).toFixed(1)}" y="${Math.max(12, y - 6).toFixed(1)}" text-anchor="middle" fill="var(--text)" font-size="10.5" font-weight="700">${esc(compactNum(val, symbol, locale))}</text>` : ''}
          <text x="${(x + barW / 2).toFixed(1)}" y="${H - 12}" text-anchor="middle"
            fill="${isSelected ? 'var(--accent)' : 'var(--text-secondary)'}"
            font-size="11.5" font-weight="${isSelected ? '700' : '500'}">${monthsShort[idx]}</text>
        </g>
      `;
    }).join('');

    container.innerHTML = `
      <div class="bar-chart-wrap">
        <svg viewBox="0 0 ${W} ${H}" class="bar-svg" role="img" aria-label="Monthly expense bar chart">
          ${gridHtml}
          ${barsHtml}
          ${budgetLineHtml}
        </svg>
      </div>
      <div class="bar-hint">Tap any month bar to open that month${budget > 0 ? ' · Dashed red line = monthly budget' : ''}</div>
    `;

    if (onSelectMonth) {
      container.querySelectorAll('[data-month]').forEach(el => {
        const select = () => onSelectMonth(Number(el.getAttribute('data-month')));
        el.addEventListener('click', select);
        el.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter' || ev.key === ' ') {
            ev.preventDefault();
            select();
          }
        });
      });
    }
  }

  /* Category Horizontal Comparison Bar Chart */
  function renderCategoryBarChart(container, items, options) {
    const opts = options || {};
    const fmt = opts.formatMoney || (v => String(v));
    const onSelect = opts.onSelect || null;
    const total = items.reduce((s, d) => s + d.amount, 0);
    const maxVal = items.length ? items[0].amount : 0;

    if (!items.length || total <= 0) {
      container.innerHTML = '<div class="chart-empty-text" style="padding:20px 0;text-align:center;">No category spending recorded for this period.</div>';
      return;
    }

    container.innerHTML = `<div class="hbar-list">${items.map(item => {
      const widthPct = maxVal > 0 ? Math.max(2.5, (item.amount / maxVal) * 100) : 0;
      const sharePct = total > 0 ? (item.amount / total) * 100 : 0;
      return `
        <button type="button" class="hbar-row" data-cat="${esc(item.id)}">
          <div class="hbar-top">
            <span class="hbar-name">
              <span class="legend-dot" style="background:${esc(item.color)}"></span>
              ${esc(item.name)}
              <span class="hbar-count">${item.count} ${item.count === 1 ? 'entry' : 'entries'}</span>
            </span>
            <span class="hbar-val">${esc(fmt(item.amount))} <small>${sharePct.toFixed(1)}%</small></span>
          </div>
          <div class="hbar-track">
            <div class="hbar-fill" style="width:${widthPct.toFixed(1)}%;background:${esc(item.color)}"></div>
          </div>
        </button>
      `;
    }).join('')}</div>`;

    if (onSelect) {
      container.querySelectorAll('[data-cat]').forEach(el => {
        el.addEventListener('click', () => onSelect(el.getAttribute('data-cat')));
      });
    }
  }

  global.SpendCharts = {
    compactNum,
    renderDonutChart,
    renderMonthlyBarChart,
    renderCategoryBarChart
  };
})(window);
