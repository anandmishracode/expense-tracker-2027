/* Export (JSON to iCloud Files / CSV for Excel & Numbers) and Restore utilities */
(function (global) {
  'use strict';

  function stamp() {
    const d = new Date();
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`;
  }

  function csvEscape(val) {
    const str = String(val == null ? '' : val);
    if (/[",\n\r]/.test(str)) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  async function saveOrShareFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    // On iPhone Safari, Web Share with file lets users save straight to iCloud Drive / Files
    const isTouchIOS = /iP(hone|ad|od)/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (isTouchIOS && navigator.canShare && typeof File !== 'undefined') {
      try {
        const file = new File([blob], filename, { type: mimeType });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: filename
          });
          return 'shared';
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return 'cancelled';
        // fall through to standard download
      }
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 800);
    return 'downloaded';
  }

  async function exportJSON(state) {
    const payload = {
      app: 'spendlens-2027',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      totalEntries: state.expenses.length,
      data: state
    };
    const filename = `SpendLens-2027-Backup-${stamp()}.json`;
    const result = await saveOrShareFile(filename, JSON.stringify(payload, null, 2), 'application/json');
    return { filename, result };
  }

  async function exportCSV(expenses, getCategoryName, scopeLabel) {
    // Include UTF-8 BOM so Microsoft Excel & Apple Numbers read symbols cleanly
    const header = ['Date', 'Year', 'Month', 'Category', 'Description', 'Amount'];
    const sorted = expenses.slice().sort((a, b) => a.date.localeCompare(b.date));
    const rows = [header.join(',')];
    for (const e of sorted) {
      const [y, m] = e.date.split('-');
      const monthName = global.SPEND_CONFIG.MONTHS_FULL[Math.max(0, (parseInt(m, 10) || 1) - 1)] || m;
      rows.push([
        csvEscape(e.date),
        csvEscape(y),
        csvEscape(monthName),
        csvEscape(getCategoryName(e.category)),
        csvEscape(e.description),
        csvEscape(e.amount.toFixed(2))
      ].join(','));
    }
    const total = sorted.reduce((s, e) => s + e.amount, 0);
    rows.push(['', '', '', 'TOTAL', `${sorted.length} entries`, total.toFixed(2)].map(csvEscape).join(','));
    const safeScope = String(scopeLabel || 'all').replace(/[^a-zA-Z0-9_-]+/g, '-');
    const filename = `Expenses-${safeScope}-${stamp()}.csv`;
    const result = await saveOrShareFile(filename, '\uFEFF' + rows.join('\r\n'), 'text/csv;charset=utf-8');
    return { filename, result, count: sorted.length };
  }

  function parseBackupFile(text) {
    const parsed = JSON.parse(text);
    const root = (parsed && parsed.data && Array.isArray(parsed.data.expenses))
      ? parsed.data
      : parsed;
    if (!root || !Array.isArray(root.expenses)) {
      throw new Error('Invalid backup file: missing expenses list.');
    }
    const normalized = global.SPEND_DEFAULTS.normalizeState(root);
    return {
      state: normalized,
      exportedAt: parsed.exportedAt || normalized.updatedAt || null,
      count: normalized.expenses.length
    };
  }

  global.SpendExport = {
    exportJSON,
    exportCSV,
    parseBackupFile
  };
})(window);
