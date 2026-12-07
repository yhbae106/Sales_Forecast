(() => {
  'use strict';

  // Use more precision only when rounding would hide which side of the target a value is on.
  function displayDigits(value, target = 100, limit = 10) {
    let digits = 1;
    while (digits < limit && value !== target && value.toFixed(digits) === target.toFixed(digits)) digits++;
    return digits;
  }

  function formatRate(rate) {
    if (!Number.isFinite(rate)) return '-';
    const points = rate * 100, label = points.toFixed(displayDigits(points));
    if (rate !== 1 && Number(label) === 100) return rate < 1 ? '100% 미만' : '100% 초과';
    return label + '%';
  }

  function formatAmount(amount, mbo) {
    const value = amount / 1e8, target = mbo / 1e8;
    const digits = mbo > 0 ? displayDigits(value, target, 8) : 1;
    const format = (n, d) => n.toLocaleString('ko-KR', {minimumFractionDigits:d, maximumFractionDigits:d});
    if (mbo > 0 && amount !== mbo && value.toFixed(digits) === target.toFixed(digits)) {
      return (amount < mbo ? '< ' : '> ') + format(target, 1);
    }
    return format(value, digits);
  }

  function cell(rate, view, title = '') {
    const available = Number.isFinite(rate);
    const vendor = view === 'vendor';
    let tone = vendor ? 'v39-rate-neutral' : 'v61-neutral';
    let label = '—';
    if (available) {
      tone = vendor ? (rate >= 1 ? 'v39-rate-good' : 'v39-rate-bad') : (rate >= 1 ? 'v61-pos' : 'v61-neg');
      label = formatRate(rate);
      if (view !== 'sku') label = '(' + label + ')';
    }
    if (vendor || view === 'group') {
      const width = available ? Math.max(0, Math.min(1, rate / 1.4)) * 100 : 0;
      label = '<span class="sf-ratebar" style="--rate:' + width.toFixed(1) + '%"><i></i><b>' + label + '</b></span>';
    }
    const tooltip = title ? ' title="' + title + '"' : '';
    return '<td class="' + tone + '" data-sf-rate="' + (available ? rate : '') + '"' + tooltip + '>' + label + '</td>';
  }

  function readCell(element) {
    const raw = element.dataset?.sfRate;
    if (raw === undefined) return undefined;
    return raw === '' ? null : Number(raw) * 100;
  }

  function formatWorksheet(sheet, headers, xlsx) {
    const col = headers.findIndex(header => String(header).includes('기준일 대비 매출률'));
    if (col < 0 || !sheet['!ref']) return;
    const last = xlsx.utils.decode_range(sheet['!ref']).e.r;
    for (let row = 1; row <= last; row++) {
      const entry = sheet[xlsx.utils.encode_cell({r: row, c: col})];
      if (entry?.t !== 'n') continue;
      const digits = displayDigits(entry.v);
      if (entry.v < 100 && Number(entry.v.toFixed(digits)) === 100) {
        entry.z = '[Red]"100% 미만"';
      } else {
        const pattern = '0.' + '0'.repeat(digits) + '"%"';
        entry.z = '[Green][>=100]' + pattern + ';[Red]' + pattern;
      }
    }
  }

  window.SFSalesPace = {cell, readCell, formatWorksheet, formatRate, formatAmount};
})();
