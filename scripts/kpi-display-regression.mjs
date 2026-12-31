import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source=fs.readFileSync(new URL('../kpi-layout-v37.js',import.meta.url),'utf8');
const keys=['current','forecast','paceRate','mboGap','mbo','mboRate','forecastDelta','paceTarget'];
const labels=['MBO 목표','현재 누계','현재 MBO 달성률','예상 마감','예상 마감 증감','기준일 목표 누계','기준일 달성률','기준일 부족액'];
function fixture(initial={}){
  const elements=new Map(),timers=[],events=[],observers=[];
  let notifications=0,replacements=0;
  const changed=()=>observers.forEach(fn=>fn());
  class Node{
    constructor(tag='div'){this.tagName=tag;this.dataset={};this.style={};this.children=[];this.fields={};this._text='';this._html='';const classes=new Set();this.classList={add:(...v)=>v.forEach(x=>classes.add(x)),remove:(...v)=>v.forEach(x=>classes.delete(x)),contains:v=>classes.has(v)};}
    set textContent(v){this._text=String(v);changed();}get textContent(){return this._text;}
    set innerHTML(v){this._html=String(v);if(this.className==='card')for(const [selector,className]of [['.label','label'],['.value','value'],['.sub','sub']]){const match=this._html.match(new RegExp('<div class="'+className+'[^\"]*">(.*?)</div>'));const node=new Node();node._text=match?.[1]||'';this.fields[selector]=node;}changed();}get innerHTML(){return this._html;}
    querySelector(selector){
      if(this.fields[selector])return this.fields[selector];
      for(const child of this.children){
        if((child.className && selector==='.'+child.className) ||
           (child.dataset.kpiKey && selector==='[data-kpi-key="'+child.dataset.kpiKey+'"]'))return child;
        const nested=child.querySelector(selector);
        if(nested)return nested;
      }
      return null;
    }
    appendChild(node){this.children.push(node);if(node.id)elements.set('#'+node.id,node);return node;}
    cloneNode(){const node=new Node(this.tagName);node.dataset={...this.dataset};node.className=this.className;for(const[selector,value]of Object.entries(this.fields)){const copy=new Node();copy._text=value.textContent;node.fields[selector]=copy;}return node;}
    replaceChildren(...nodes){this.children=nodes;replacements++;changed();}
    insertAdjacentElement(position,node){elements.set('#'+node.id,node);node.nextElementSibling=null;return node;}
  }
  const cards=new Node('section');elements.set('#cards',cards);
  const month={value:initial.month||'2026-10'};elements.set('#month',month);
  const fresh=(values=['260.0억','187.7억','72.2%','270.0억','—','115.3억','162.8%','0.0억'])=>{
    cards.children=labels.map((label,i)=>{const card=new Node();card.className='card';for(const [selector,text]of [['.label',label],['.value',values[i]],['.sub','engine explanation']]){card.fields[selector]=new Node();card.fields[selector]._text=text;}return card;});changed();
  };
  fresh(initial.values);
  const document={querySelector:s=>elements.get(s)||null,querySelectorAll:s=>s==='#cards .card'?cards.children:[],createElement:tag=>new Node(tag),head:new Node('head'),addEventListener:()=>{}};
  const window={addEventListener:()=>{},dispatchEvent:e=>{events.push(e.type);notifications++;}};
  const flush=()=>{let guard=500;while(timers.length&&guard--){timers.shift()();}assert.ok(guard>0,'KPI updates must settle without a MutationObserver loop');};
  const context=vm.createContext({window,document,MutationObserver:class{constructor(fn){this.fn=fn;}observe(){observers.push(this.fn);}},setTimeout:fn=>{timers.push(fn);return timers.length;},Event:class{constructor(type){this.type=type;}}});
  vm.runInContext(fs.readFileSync(new URL('../sales-pace.js',import.meta.url),'utf8'),context);
  vm.runInContext(source,context,{filename:'kpi-layout-v37.js'});flush();
  const card=key=>cards.querySelector('[data-kpi-key="'+key+'"]');
  return{cards,month,window,flush,fresh,card,value:key=>card(key)?.querySelector('.value')?.textContent,summary:()=>elements.get('#kpiFlowSummary'),notifications:()=>notifications,replacements:()=>replacements,mutate:changed};
}
let passed=0;
function test(name,fn){fn();passed++;console.log('KPI DISPLAY OK:',name);}

test('restored layout keeps engine actual and forecast values with the four overview measures first',()=>{
  const f=fixture();assert.deepEqual(f.cards.children.map(c=>c.dataset.kpiKey),keys);
  assert.equal(f.value('current'),'187.7억');assert.equal(f.value('forecast'),'270.0억');assert.equal(f.value('forecastDelta'),'—');
  assert.equal(f.value('mboGap'),'72.3억');assert.equal(f.value('paceGap'),'0.0억');assert.equal(f.card('paceTarget').querySelector('.sub').textContent,'engine explanation');
  assert.equal(f.replacements(),1);assert.equal(f.notifications(),1);
});

test('the forecast change shows the recomputed date, sign and comparison without repeating the attainment rate',()=>{
  const f=fixture();
  const update=(change,finalized=false)=>{
    f.window.__SF_FORECAST_V81={month:'2026-10',boundary:{finalized},forecastDelta:{date:'2026-10-02',previous:281.8603e8,change}};
    f.mutate();f.flush();
  };
  update(-15.6331e8);
  const card=f.card('forecastDelta'),value=card.querySelector('.value');
  assert.equal(f.value('forecastDelta'),'−15.63억');
  assert.equal(card.querySelector('.sub').textContent,'10/2 재계산 281.86억 대비');
  assert.ok(value.classList.contains('bad'));
  assert.equal(f.value('paceRate'),'162.8%');
  update(2.01e8);
  assert.equal(f.value('forecastDelta'),'+2.01억');
  assert.ok(value.classList.contains('good'));
  update(0);
  assert.equal(f.value('forecastDelta'),'0.00억');
  assert.ok(value.classList.contains('info'));
  update(-500,true);
  assert.equal(f.value('forecastDelta'),'0.01억 미만 감소');
  assert.equal(card.querySelector('.label').textContent,'마감 실적 차이');
  f.month.value='2026-11';f.mutate();f.flush();
  assert.equal(f.value('forecastDelta'),'—');
  assert.doesNotMatch(card.querySelector('.sub').textContent,/10\/2/);
  assert.equal(f.replacements(),1);
});

test('one detail cell beside forecast change keeps both values and refreshes its mobile status',()=>{
  const f=fixture({values:['300.0억','129.3억','43.1%','266.2억','—','145.6억','88.7%','16.4억']});
  const target=f.card('paceTarget'),gap=f.card('paceGap');
  assert.equal(f.cards.children.length,8);
  assert.equal(f.cards.children[6],f.card('forecastDelta'));
  assert.equal(f.cards.children[7],target);
  assert.equal(target.querySelector('.sf-pace-gap'),gap);
  assert.equal(f.value('paceTarget'),'145.6억');
  assert.equal(f.value('paceGap'),'16.4억');
  assert.equal(gap.dataset.state,'short');
  gap.querySelector('.label').textContent='기준 부족';
  f.card('current').querySelector('.value').textContent='150.0억';f.flush();
  assert.equal(f.card('paceGap'),gap);
  assert.equal(gap.querySelector('.label').textContent,'기준 부족');
  assert.equal(gap.dataset.state,'met');
  assert.equal(f.value('paceGap'),'0.0억');
  assert.equal(gap.querySelector('.sf-pace-short').textContent,'부족 없음');
  assert.equal(f.replacements(),1);
});

test('the original engine Gap survives display rounding and repeated layout updates',()=>{
  const f=fixture({values:['20.0억','10.0억','50.0%','20.0억','100.0%','10.1억','99.9%','0.0억']});
  assert.equal(f.value('paceGap'),'0.0억');f.mutate();f.flush();assert.equal(f.value('paceGap'),'0.0억');
});

test('a late forecast result refreshes pace Gap from the engine boundary-adjusted current',()=>{
  const f=fixture();const original=f.card('current');
  f.window.__SF_FORECAST_V81={month:'2026-10',goal:205e8,effectiveCurrent:190e8,forecast:270e8};
  f.card('paceTarget').querySelector('.value').textContent='205.0억';f.flush();
  assert.equal(f.value('paceGap'),'15.0억');assert.equal(f.value('current'),'187.7억');assert.equal(f.card('current'),original);
  assert.match(f.summary().innerHTML,/보정 누계 190\.0억/);assert.match(f.summary().innerHTML,/92\.7%/);assert.equal(f.replacements(),1);
});

test('later current/forecast refresh updates both Gaps without changing booked actuals',()=>{
  const f=fixture();f.window.__SF_FORECAST_V81={month:'2026-10',goal:260e8,effectiveCurrent:250e8,forecast:270e8};
  f.card('current').querySelector('.value').textContent='250.0억';f.card('paceTarget').querySelector('.value').textContent='260.0억';f.flush();
  assert.equal(f.value('mboGap'),'10.0억');assert.equal(f.value('paceGap'),'10.0억');assert.equal(f.value('current'),'250.0억');assert.match(f.summary().innerHTML,/현재 250\.0억/);
});

test('a new month ignores the previous forecast result and preserves the fresh engine Gap',()=>{
  const f=fixture();f.window.__SF_FORECAST_V81={month:'2026-10',goal:260e8,effectiveCurrent:250e8,forecast:270e8};f.month.value='2026-11';
  f.fresh(['200.0억','50.0억','25.0%','240.0억','120.0%','75.0억','66.7%','25.0억']);f.flush();
  assert.equal(f.value('current'),'50.0억');assert.equal(f.value('forecast'),'240.0억');assert.equal(f.value('paceGap'),'25.0억');assert.equal(f.value('mboGap'),'150.0억');
  assert.match(f.summary().innerHTML,/75\.0억/);assert.doesNotMatch(f.summary().innerHTML,/250\.0억/);
});

test('text overrides and unchanged observer notifications preserve card identity and settle',()=>{
  const f=fixture();const card=f.card('forecast');f.card('forecast').querySelector('.label').textContent='사용자 지정 예상';f.flush();const before=f.notifications();
  for(let i=0;i<10;i++)f.mutate();f.flush();
  assert.equal(f.card('forecast'),card);assert.equal(card.querySelector('.label').textContent,'사용자 지정 예상');assert.equal(f.notifications(),before);assert.equal(f.replacements(),1);
});

test('Gap explanations continue updating after the visual layer restyles the subtext node',()=>{
  const f=fixture();const card=f.card('mboGap');card.fields['.sf-state-meta']=card.fields['.sub'];delete card.fields['.sub'];
  f.card('current').querySelector('.value').textContent='270.0억';f.flush();
  assert.equal(f.value('mboGap'),'0.0억');assert.equal(card.querySelector('.sf-state-meta').textContent,'MBO 이상 달성');
});

test('unknown targets remain pending instead of claiming that the goal is met',()=>{
  const f=fixture({values:['입력 필요','31.0억','계산 대기','계산 대기','계산 대기','계산 대기','계산 대기','계산 대기']});
  assert.equal(f.value('mboGap'),'계산 대기');assert.equal(f.value('paceGap'),'—');
  assert.equal(f.value('paceTarget'),'—');assert.equal(f.card('paceGap').dataset.state,'pending');
  assert.doesNotMatch(f.card('mboGap').querySelector('.sub').textContent,/이상 달성/);assert.doesNotMatch(f.card('paceGap').querySelector('.sub').textContent,/이상 확보/);
});
test('closing amounts use exactly one decimal without rounding the underlying MBO comparison',()=>{
  const f=fixture(),pace=f.window.SFSalesPace;
  const mbo=329e8;
  for(const [won,expected] of [[mbo-1,'329.0'],[mbo,'329.0'],[mbo+8626,'329.0'],[329.05e8,'329.1'],[329.96e8,'330.0'],[0,'0.0'],[1234e8,'1,234.0']]){
    assert.equal(pace.formatAmount(won,mbo),expected);
  }
  const amount=mbo+8626;
  f.fresh(['329.0억',pace.formatAmount(amount)+'억','100.0%',pace.formatAmount(amount)+'억','—','329.0억','100.0%','0.0억']);
  f.window.__SF_FORECAST_V81={month:'2026-10',boundary:{finalized:true},mbo,goal:mbo,effectiveCurrent:amount,forecast:amount};
  f.mutate();f.flush();
  for(const key of ['current','forecast']){
    assert.equal(f.value(key),'329.0억');
    assert.equal(f.card(key).querySelector('.value').title,'32,900,008,626원');
  }
  assert.equal(f.card('forecast').querySelector('.label').textContent,'마감 실적');
  assert.equal(f.card('forecast').querySelector('.sub').textContent,'목표 대비 8,626원 초과');
  assert.equal(pace.formatRate(amount/mbo),'100.0%');
  assert.equal(f.card('current').querySelector('.sub').textContent,'월 목표의 100.0%');
  assert.equal(f.summary().innerHTML.match(/<strong>100\.0%<\/strong>/g)?.length,2);
});
test('closed card shows small actual differences in won without giving open projections false precision',()=>{
  const f=fixture(),mbo=300e8;
  const compare=(delta,finalized=true)=>{
    f.window.__SF_FORECAST_V81={month:'2026-10',boundary:{finalized},mbo,goal:mbo,effectiveCurrent:mbo+delta,forecast:mbo+delta};
    f.mutate();f.flush();
    return f.card('forecast').querySelector('.sub').textContent;
  };
  assert.equal(compare(8626,false),'목표 대비 0.05억 미만 초과');
  assert.equal(compare(1),'목표 대비 1원 초과');
  assert.equal(compare(-8626),'목표 대비 8,626원 부족');
  assert.equal(compare(0),'월 목표 일치');
  assert.equal(compare(4999999),'목표 대비 4,999,999원 초과');
  assert.equal(compare(5000000),'목표 대비 0.1억 초과');
  assert.equal(compare(-2e8),'목표 대비 2.0억 부족');
});
test('attainment labels always show one decimal, including near and above target',()=>{
  const {formatRate}=fixture().window.SFSalesPace;
  for(const [rate,label] of [[null,'-'],[NaN,'-'],[Infinity,'-'],[0,'0.0%'],[-.0001,'0.0%'],
    [.9994,'99.9%'],[.99999,'100.0%'],[1,'100.0%'],[1.0000003,'100.0%'],[1.0005,'100.1%'],[1.052,'105.2%']]){
    assert.equal(formatRate(rate),label);
  }
});
test('unrounded values retain a positive gap even if displayed amounts coincide',()=>{
  const f=fixture({values:['300.0억','300.0억','100.0%','300.0억','—','300.0억','100.0%','0.0억']});
  f.window.__SF_FORECAST_V81={month:'2026-10',mbo:300e8,goal:300e8,effectiveCurrent:299.98e8,forecast:299.98e8};
  f.mutate();f.flush();
  assert.equal(f.value('mboGap'),'<0.05억');
  assert.equal(f.value('paceGap'),'<0.05억');
  assert.equal(f.card('current').querySelector('.value').title,'29,998,000,000원');
  assert.equal(f.card('paceGap').dataset.state,'short');
  assert.equal(f.card('paceRate').dataset.pace,'below');
  assert.equal(f.summary().innerHTML.match(/<strong>100\.0%<\/strong>/g)?.length,2);
});
console.log(`KPI display regressions passed (${passed} scenarios).`);
