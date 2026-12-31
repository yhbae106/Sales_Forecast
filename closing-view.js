(() => {
  'use strict';
  const money = (won, digits = 1) => window.SFSalesPace.decimal(won / 1e8, digits) + '억';
  const pct = value => window.SFSalesPace.formatRate(value);
  const dateText = date => date ? Number(date.slice(5, 7)) + '/' + Number(date.slice(8)) : '—';
  const daysIn = month => {
    const [y, m] = month.split('-').map(Number);
    return new Date(Date.UTC(y, m, 0)).getUTCDate();
  };
  const iso = (month, day) => month + '-' + String(day).padStart(2, '0');
  let mode = 'daily', resize;
  function series(month, through, amounts) {
    const n = Math.min(daysIn(month), Number(through.slice(8)));
    let total = 0;
    return Array.from({length:n}, (_, i) => {
      const date = iso(month, i + 1), amount = amounts[date] || 0;
      total += amount;
      return {date, amount, total};
    });
  }

  // Every point of the solid line is a booked cumulative amount, including
  // weekends and negative adjustments. Only the endpoint of the dash is a forecast.
  function drawDaily(host, a, index) {
    const actual = series(a.month, a.last, index.byMonth.get(a.month).daily);
    const previous = a.hist.at(-1), prev = series(previous, previous + '-31', index.byMonth.get(previous).daily);
    const n = daysIn(a.month), m = actual.length - 1, last = n - 1;
    const amount = v => window.SFSalesPace.decimal(v / 1e8, 1);
    const forecast = !a.finalized && Number.isFinite(a.forecast) && m < last;
    const dates = actual.map(p => p.total).concat(prev.map(p => p.total), a.mbo, a.forecast, 0);
    const peak = Math.max(...dates, 1e7);
    const unit = 10 ** Math.floor(Math.log10(peak / 4));
    const tick = [1, 2, 2.5, 5, 10].map(v => v * unit).find(v => v >= peak / 4) || unit * 10;
    const ceiling = Math.ceil(peak / tick) * tick;
    const floor = Math.floor(Math.min(...dates) / tick) * tick;
    const chart = host.querySelector('.sf-plot');
    const readout = host.querySelector('.sf-readout');
    let selected = m, width = 0, left, right;
    function select(i) {
      selected = Math.max(0, Math.min(m, i));
      const point = actual[selected], previousPoint = prev[selected];
      const cursor = chart.querySelector('.sf-cursor');
      if (!cursor) return;
      const px = +cursor.dataset.left + +cursor.dataset.step * selected;
      cursor.setAttribute('transform', 'translate(' + px + ' 0)');
      cursor.querySelector('circle').setAttribute('cy', +cursor.dataset.zero - point.total * +cursor.dataset.scale);
      const label = dateText(point.date) + ' 누계 ' + money(point.total, 2) + ' · 당일 ' + money(point.amount, 2);
      chart.setAttribute('aria-valuenow', selected + 1);
      chart.setAttribute('aria-valuetext', label);
      readout.innerHTML = '<strong>' + dateText(point.date) + '</strong><span>누계 <b>' + money(point.total, 2) +
        '</b></span><span>당일 <b>' + money(point.amount, 2) + '</b></span>' +
        (previousPoint ? '<span>' + dateText(previousPoint.date) + ' 누계 <b>' + money(previousPoint.total, 2) + '</b></span>' : '');
    }
    function paint(w) {
      if (!w || w === width) return;
      width = w;
      const small = w < 500, h = small ? 205 : 222, top = 24, bottom = h - 28;
      left = small ? 30 : 42;
      right = w - (small ? 28 : 40);
      const x = i => left + (right - left) * i / last;
      const scale = (bottom - top) / (ceiling - floor), y = v => top + (ceiling - v) * scale;
      const xy = (i, v) => x(i).toFixed(2) + ',' + y(v).toFixed(2);
      const poly = arr => arr.slice(0, n).map((p, i) => xy(i, p.total)).join(' ');
      let svg = '<defs><linearGradient id="bookedFill" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#49d7b4" stop-opacity=".27"/><stop offset="1" stop-color="#49d7b4" stop-opacity=".015"/></linearGradient></defs>';
      for (let value = floor; value <= ceiling + .001; value += tick) {
        svg += '<line x1="'+left+'" y1="'+y(value)+'" x2="'+right+'" y2="'+y(value)+'" stroke="#343541"/>' +
          '<text x="'+(left-7)+'" y="'+(y(value)+4)+'" text-anchor="end">'+Number((value/1e8).toFixed(2))+'</text>';
      }
      const ticks = small ? [1, 8, 15, 22, n] : [1, 5, 10, 15, 20, 25, n];
      for (const day of ticks) svg += '<text x="'+x(day-1)+'" y="'+(h-6)+'" text-anchor="middle">'+day+'일</text>';
      if (a.mbo > 0) {
        svg += '<path d="M'+xy(0,a.mbo)+' H'+right+'" stroke="#e8bb73" stroke-dasharray="6 5" fill="none"/>' +
          '<text x="'+left+'" y="'+(y(a.mbo)-7)+'" class="sf-target-label">MBO '+amount(a.mbo)+'</text>';
      }
      svg += '<polyline points="'+poly(prev)+'" fill="none" stroke="#9296ab" stroke-width="1.8" stroke-linejoin="round"/>' +
        '<polygon points="'+xy(0,0)+' '+poly(actual)+' '+xy(m,0)+'" fill="url(#bookedFill)"/>' +
        '<polyline points="'+poly(actual)+'" fill="none" stroke="#58dfbe" stroke-width="3" stroke-linejoin="round"/>';
      if (forecast) {
        const labelY = y(a.forecast) + (y(a.forecast) < top + 5 || (a.mbo > a.forecast && y(a.forecast)-y(a.mbo)<24) ? 18 : -10);
        svg += '<path d="M'+xy(m,a.current)+' L'+xy(last,a.forecast)+'" fill="none" stroke="#a4a6ff" stroke-dasharray="6 5" stroke-width="2.5"/>' +
          '<circle cx="'+right+'" cy="'+y(a.forecast)+'" r="5" fill="#24253d" stroke="#b8baff" stroke-width="2.5"/>' +
          '<text text-anchor="end" x="'+(right+9)+'" y="'+labelY+'" class="sf-end-label">예상 '+amount(a.forecast)+'</text>';
      }
      const tight = forecast && last-m < (small ? 9 : 4);
      const below = y(a.current)<top+6 || (a.mbo > 0 && Math.abs(y(a.current)-y(a.mbo))<24);
      const dy = below && y(a.current)+22 < bottom ? 21 : -14;
      svg += '<circle cx="'+x(m)+'" cy="'+y(a.current)+'" r="4" fill="#48e3be"/>' +
        (tight ? '' : '<text x="'+Math.max(left+16,Math.min(right-16,x(m)))+'" y="'+(y(a.current)+dy)+'" text-anchor="middle" class="sf-now-label">'+amount(a.current)+'</text>') +
        '<g class="sf-cursor" data-left="'+left+'" data-step="'+((right-left)/last)+'" data-zero="'+y(0)+'" data-scale="'+scale+'">' +
        '<path d="M0 '+(top-3)+' V'+bottom+'" stroke="#79e8d3" stroke-dasharray="3 4" opacity=".65"/><circle r="5" fill="#181a24" stroke="#53e7c8" stroke-width="3"/></g>';
      chart.innerHTML = '<svg width="100%" height="'+h+'" viewBox="0 0 '+w+' '+h+'" aria-hidden="true">'+svg+'</svg>';
      select(selected);
    }
    function pointAt(e) {
      if (!width) return;
      const pos = (e.clientX - chart.getBoundingClientRect().left - left) / (right-left);
      const day = Math.max(0, Math.min(m, Math.round(pos * last)));
      if (day !== selected) select(day);
    }
    chart.setAttribute('aria-valuemax', actual.length);
    chart.onpointermove = chart.onpointerdown = pointAt;
    chart.onpointerleave = event => { if (event.pointerType === 'mouse') select(m); };
    chart.onkeydown = e => {
      const day = {ArrowLeft:selected-1,ArrowRight:selected+1,ArrowDown:selected-1,ArrowUp:selected+1,Home:0,End:m}[e.key];
      if (day != null) { e.preventDefault(); select(day); }
    };
    if (typeof ResizeObserver === 'function') {
      resize = new ResizeObserver(entries => paint(Math.floor(entries[0].contentRect.width)));
      resize.observe(chart);
    } else paint(chart.clientWidth);
  }

  function method(a, model) {
    if (a.finalized) return '<p>마감이 확정되어 실제 누계를 표시합니다. 잔여 매출은 더하지 않습니다.</p>';
    const b = a.boundary;
    const base = b.adjustmentMethod === 'business-days' ? '비교할 실적이 부족해 전체 영업일 중 경과한 비율을 사용했습니다.'
      : b.adjustmentMethod === 'opening' ? '첫 영업일은 과거 첫날 매출 비중이 높은 월에 더 큰 가중치를 줍니다.'
      : b.adjustmentDate ? '같은 수금 단계의 평균 진행률 '+pct(b.baseProgress)+'에 '+dateText(b.adjustmentDate)+'까지의 매출 속도를 반영했습니다. 전 영업일까지의 관측치와 과거 진행률 간 차이를 절반만 적용하며 보정 폭을 제한합니다.'
      : '과거 확정월에서 수금 단계와 영업일 위치가 같은 시점의 누계 비중을 사용합니다.';
    const explanation = a.mbo > 0
      ? '<p>'+base+'</p><p>월 MBO '+money(a.mbo,2)+' × 기대 진행률 '+pct(b.progressForGoal)+' = 기준일 목표 '+money(b.goal,2)+'</p>'+
        '<p>실제 누계 '+money(a.current,2)+' ÷ 기준일 목표 = 기준일 달성률 '+pct(b.paceRate)+'<br>예상 마감은 월 MBO에 반올림 전 달성률을 곱한 '+money(a.forecast,2)+'입니다. 목표를 초과할 수 있습니다.</p>'
      : '<p>유효한 월 목표가 없어 과거 마감액과 잔여 매출 패턴으로 추정합니다.</p>';
    const samples = model?.historySamples || [];
    return explanation + (samples.length ? '<div class="sf-samples">'+samples.map(s =>
      '<span>'+dateText(s.cut)+' <b>'+pct(s.progress)+'</b></span>').join('')+'</div><p>각 비교일의 실적을 해당 월 최종 매출로 나눈 값입니다. 주문 시점이나 반품에 따라 실제 마감과 차이가 날 수 있습니다.</p>' : '');
  }

  // A shared scale keeps both marks visible even when the forecast exceeds MBO.
  function goalScale(a) {
    if (!(a.mbo > 0) || ![a.current, a.forecast, a.mbo].every(Number.isFinite) ||
        a.current < 0 || a.forecast < 0 || a.finalized) return '';
    const max = Math.max(a.current, a.forecast, a.mbo);
    const mark = (label, key, value) => '<span class="sf-mark-'+key+'">'+label+' <b>'+pct(value/a.mbo)+'</b></span>';
    return '<div class="sf-goal-scale" role="group" aria-label="월 MBO 대비 달성률">'+
      '<div class="sf-scale-track" aria-hidden="true">'+
      '<i class="sf-booked" style="width:'+100*a.current/max+'%"></i>'+
      '<i class="sf-target" style="left:'+100*a.mbo/max+'%"></i>'+
      '<i class="sf-projected" style="left:'+100*a.forecast/max+'%"></i></div>'+
      '<div class="sf-scale-labels">'+mark('현재','booked',a.current)+mark('예상','projected',a.forecast)+
      '<span class="sf-mark-target">목표 <b>100%</b></span></div></div>';
  }

  function summary(a, index, schedule, monthly, kpis) {
    const next = (schedule || []).map((date,i) => [date,i+1]).find(([date]) => date && date >= a.last);
    const final = a.finalized, remaining = a.remainingBiz;
    const daily = remaining ? (a.forecast-a.current)/remaining : 0;
    const gap = a.forecast-a.mbo;
    const tone = a.mbo > 0 ? (gap >= 0 ? 'positive' : 'negative') : 'neutral';
    const model = window.__SF_FORECAST_V81;
    const status = final ? '마감 확정' : '잔여 '+remaining+'영업일';
    const difference = Math.abs(gap) < .005e8
      ? window.SFSalesPace.decimal(Math.abs(gap),0)+'원' : money(Math.abs(gap),2);
    const comparison = a.mbo>0 ? (gap===0?'목표 일치':difference+(gap>=0?' 초과':' 부족')) : '월 목표 미입력';
    const detail = !final && a.mbo > 0 && remaining && gap < 0
      ? '예상 일평균보다 <strong>'+money(-gap/remaining,2)+'</strong> 더 필요합니다.'
      : final ? '마감 실적 '+money(a.current) : a.mbo > 0 ? '현재 추세로는 목표를 달성할 전망입니다.' : '월 MBO 입력 후 필요한 매출을 계산합니다.';
    const row = (label,value) => '<div><dt>'+label+'</dt><dd>'+value+'</dd></div>';
    const controls = '<div class="sf-plot-switch" role="group" aria-label="추세 그래프">' +
      '<button type="button" data-plot="daily" aria-controls="sfDaily">일별 누계</button>'+
      '<button type="button" data-plot="monthly" aria-controls="sfMonthly">월별 마감</button></div>';
    const previous = a.hist.at(-1);
    return '<div class="sf-decision"><div class="sf-chart-pane">' +
      '<div class="sf-chart-header"><h4>매출 추이 <small>억 원</small></h4>'+controls+'</div>'+
      '<div id="sfDaily"><div class="sf-keys"><span>실제 누계</span><span>'+Number(previous.slice(5))+'월 누계</span>'+(final?'':'<span>예상 마감</span>')+'</div>'+
      '<div class="sf-plot" role="slider" tabindex="0" aria-label="일자별 실적 조회" aria-valuemin="1"></div><div class="sf-readout"></div></div>'+
      '<div id="sfMonthly" hidden>'+monthly+'</div></div>' +
      '<aside class="sf-action"><header><h4>'+(final?'마감 결과':'목표 달성까지')+'</h4><span>'+status+'</span></header>'+
      '<div class="sf-callout '+tone+'"><span>'+(final?'월 목표 대비':'예상 마감 기준')+'</span><strong>'+comparison+'</strong></div>'+
      goalScale(a)+'<dl>'+(!final && remaining ? row('목표 달성에 필요한 일평균',a.mbo ? money(a.needDaily,2) : '—')+row('예상 잔여 매출 일평균',money(daily,2)) : row('월 MBO',a.mbo ? money(a.mbo,2) : '—')+row('목표 달성률',pct(a.forecastRate)))+
      row('최근 '+a.recent3Months.length+'개월 마감 평균',money(a.recent3CloseAvg,2))+
      (!final&&next?row(next[1]+'차 수금내역서 발행',dateText(next[0])+(next[0]===a.last?' · 기준일':'')):'')+
      '</dl><p>'+detail+(!final && a.boundary.early ? ' 월초 3영업일은 주문 시점에 따라 예측 변동이 큽니다.' : '')+'</p></aside></div>'+
      '<details class="sf-explanation"><summary>'+(final?'마감 결과 상세':'예측 근거와 비교 실적')+'</summary>'+
      '<div class="sf-method">'+method(a,model?.month===a.month?model:null)+'</div>'+kpis+'</details>';
  }

  function mount(sec, a, index) {
    resize?.disconnect();
    if (!a) return;
    const host = sec.querySelector('#sfDaily');
    if (!host) return;
    const monthly = sec.querySelector('#sfMonthly');
    function show(key) {
      mode = key;
      host.hidden = key !== 'daily';
      monthly.hidden = key !== 'monthly';
      for (const b of sec.querySelectorAll('[data-plot]')) b.setAttribute('aria-pressed', String(b.dataset.plot === key));
      if (!monthly.hidden) {
        const scroll = monthly.querySelector('.sf-radar-trend-scroll');
        if (scroll) window.SFSalesPace.showRecent(scroll);
      }
    }
    for (const b of sec.querySelectorAll('[data-plot]')) b.onclick = () => show(b.dataset.plot);
    show(mode);
    drawDaily(host, a, index);
  }
  window.SFClosing = {summary, mount, series};
})();
