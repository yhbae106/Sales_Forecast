(() => {
  'use strict';

  // Round only the label. The forecast and target status use the raw ratio.
  const percent = new Intl.NumberFormat('ko-KR', {
    style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: false
  });
  function formatRate(rate) {
    if (!Number.isFinite(rate)) return '-';
    return percent.format(rate <= 0 && rate > -.0005 ? 0 : rate);
  }

  // Historical comparison columns and their Excel exports distinguish each side of 100%.
  function displayDigits(value, target = 100, limit = 10) {
    let digits = 1;
    while (digits < limit && value !== target && value.toFixed(digits) === target.toFixed(digits)) digits++;
    return digits;
  }

  function formatComparisonRate(rate) {
    const points = rate * 100, label = points.toFixed(displayDigits(points));
    if (rate !== 1 && Number(label) === 100) return rate < 1 ? '100% 미만' : '100% 초과';
    return label + '%';
  }

  // Thousands of cells share just two common formats per render.
  const amountFormats = new Map();
  function decimal(value, digits = 1) {
    if (!amountFormats.has(digits)) amountFormats.set(digits, new Intl.NumberFormat('ko-KR',
      {minimumFractionDigits: digits, maximumFractionDigits: digits}));
    return amountFormats.get(digits).format(value <= 0 && value > -.5 * 10 ** -digits ? 0 : value);
  }

  // Summary amounts always use tenths of 억. Compare raw won in the KPI
  // model so a small surplus or shortfall still has the correct direction.
  function formatAmount(amount) {
    return decimal(amount / 1e8, 1);
  }

  function cell(rate, view, title = '') {
    const available = Number.isFinite(rate);
    const vendor = view === 'vendor';
    let tone = vendor ? 'v39-rate-neutral' : 'v61-neutral';
    let label = '—';
    if (available) {
      tone = vendor ? (rate >= 1 ? 'v39-rate-good' : 'v39-rate-bad') : (rate >= 1 ? 'v61-pos' : 'v61-neg');
      label = formatComparisonRate(rate);
      if (view !== 'sku') label = '(' + label + ')';
    }
    if (vendor || view === 'group') {
      const width = available ? Math.max(0, Math.min(1, rate / 1.4)) * 100 : 0;
      label = '<span class="sf-ratebar" style="--rate:' + width.toFixed(1) + '%"><i></i><b>' + label + '</b></span>';
    }
    const tooltip = title ? ' title="' + title + '"' : '';
    return '<td class="' + tone + '" data-sf-rate="' + (available ? rate : '') + '"' + tooltip + '>' + label + '</td>';
  }

  // Largest remainders conserve the won total and keep returns from assigning
  // a negative sales requirement. Only eligible (open) vendors are passed in.
  function allocateWon(amount, keys, weights) {
    if (!keys.length) return {};
    const total = Math.max(0, Math.round(amount));
    const positive = keys.map(k => Math.max(0, Number(weights[k]) || 0));
    const sum = positive.reduce((a, b) => a + b, 0);
    const allocations = {}, fractions = [];
    let left = total;
    keys.forEach((key, i) => {
      const share = total * (sum ? positive[i] / sum : 1 / keys.length);
      const whole = Math.floor(share);
      allocations[key] = whole;
      left -= whole;
      fractions.push({key, fraction:share - whole});
    });
    fractions.sort((a, b) => b.fraction - a.fraction);
    for (let i = 0; i < left; i++) allocations[fractions[i].key]++;
    return allocations;
  }

  function readCell(element) {
    const won = element.dataset?.sfAmountWon;
    if (won !== undefined) return won === '' ? null : Number(won) / 1e8;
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

  const recent = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) if (isIntersecting) {
      recent.unobserve(target);
      // On phones, the rightmost comparison columns can push the entire
      // current month behind a pinned name. Start with name and amount.
      const current=target.querySelector('th.v39-current-head, th.v61-current-head');
      if (current && target.clientWidth < 800) {
        let pinned=0;
        for(const cell of current.parentElement.cells) {
          if(cell===current)break;
          const style=getComputedStyle(cell);
          if(style.position==='sticky' && style.left!=='auto')
            pinned=Math.max(pinned,parseFloat(style.left)+cell.offsetWidth);
        }
        const offset=current.getBoundingClientRect().left-target.getBoundingClientRect().left;
        target.scrollLeft += offset-target.clientLeft-pinned;
      } else target.scrollLeft = target.scrollWidth;
    }
  }, {rootMargin: '320px 0px'});
  function showRecent(box) {
    if (recent) recent.observe(box);
    else box.scrollLeft = box.scrollWidth;
  }

  window.SFSalesPace = {allocateWon, showRecent, decimal, cell, readCell, formatWorksheet, formatRate, formatAmount};
})();
