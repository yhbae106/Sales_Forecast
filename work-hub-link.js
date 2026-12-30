/* MY HUB navigation. No access to business data or storage. */
(() => {
  'use strict';
  if (window.self !== window.top || document.getElementById('my-work-hub-navigation')) return;
  const host = document.createElement('div');
  host.id = 'my-work-hub-navigation';
  const root = host.attachShadow({mode:'open'});
  root.innerHTML = `
    <style>
      :host{display:block;min-width:0}
      nav,a{display:flex;align-items:center}
      nav{box-sizing:border-box;gap:12px;white-space:nowrap;
          font:550 13px/1.4 var(--sf-font,system-ui),sans-serif;color:var(--sf-label);height:46px}
      a{gap:9px;min-height:40px;color:var(--sf-ink);font:700 13px var(--sf-font,system-ui),sans-serif;text-decoration:none;letter-spacing:.03em}
      a:hover{color:var(--sf-indigo)}a:focus-visible{outline:2px solid #acb5ff}
      span{font-size:12px;font-weight:500;color:var(--sf-muted);letter-spacing:0}
      @media(max-width:650px){nav{gap:6px;font-size:12px;height:42px}a{gap:6px;font-size:12px}span{display:none}}
      @media print{:host{display:none}}
    </style>
    <nav aria-label="통합 업무 허브">
      <a href="https://yhbae106.github.io/Sales_Forecast/my-hub/" aria-label="MY HUB · 나의 업무 관리">
        <svg width="23" height="23" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect width="24" height="24" rx="7" fill="#727ff4"/>
          <path d="M6.5 16v-5M12 16V6M17.5 16V9" stroke="white" stroke-width="2.5" stroke-linecap="round"/>
        </svg>MY HUB<span>나의 업무 관리</span>
      </a>
      <svg width="7" height="14" viewBox="0 0 7 14" aria-hidden="true"><path d="m1 2 5 5-5 5" fill="none" stroke="#818198" stroke-width="1.5"/></svg>
      매출 마감
    </nav>`;
  (document.querySelector('#sfMast .sf-bar')||document.body).prepend(host);
})();
