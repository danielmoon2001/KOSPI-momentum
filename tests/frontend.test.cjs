const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = ['fx-analysis.js', 'history-dashboard.js', 'fx.js', 'commodities.js', 'bond-rates.js', 'crypto-bonds.js', 'indices.js', 'metrics.js', 'sectors.js', 'home.js', 'script.js'].map(file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8')).join('\n');
const settle = () => new Promise(resolve => setImmediate(resolve));
const sessionDate = new Intl.DateTimeFormat(undefined, {
  year: 'numeric', month: 'short', day: 'numeric'
});

function metricsPayload() {
  const specs=[['vix','VIX','Index points',1],['move','MOVE','Index points',1],
    ['putcall','Cboe put/call ratio','Put/call ratio',1],['hy_oas','ICE BofA US High Yield OAS','Percent',2],
    ['feargreed','CNN Fear & Greed','Score (0–100)',1]];
  const metrics=specs.map(([code,name,unit,lagDays])=>{
    const end=Date.parse('2026-11-21')-lagDays*86400000;
    const history=Array.from({length:41},(_,i)=>({date:new Date(end-(40-i)*86400000).toISOString().slice(0,10),close:code==='hy_oas' ? 3.12+i/100 : 20+i/10}));
    return {code,name,unit,lagDays,source:'Provider',status:'current',fetchedAt:'2026-11-21T21:05:00+09:00',asOf:history.at(-1).date,history};
  });
  return {schemaVersion:1,assetClass:'metrics',snapshotAt:'2026-11-21T21:00:00+09:00',generatedAt:'2026-11-21T21:05:00+09:00',asOf:'2026-11-19',metrics};
}

function morningQuote(status='current') {
  return {ticker:'KRW=X',baseCurrency:'USD',quoteCurrency:'KRW',interval:'5m',source:'Yahoo Finance',
    snapshotAt:'2026-11-26T07:00:00+09:00',observedAt:'2026-11-26T07:00:00+09:00',
    fetchedAt:'2026-11-26T10:00:00+09:00',value:1343.98,status};
}

function withQuotes(data,key) {
  data.quotesVersion=1;
  for (const item of data[key]) item.quote={ticker:item.ticker,interval:'1m',source:'Yahoo Finance',
    snapshotAt:data.snapshotAt,attemptedAt:data.generatedAt,fetchedAt:data.generatedAt,
    observedAt:data.snapshotAt,status:'current',value:123.45};
  return data;
}

test('both-cycle quotes drive asset cards and Home while daily histories and exact-date views stay separate',async()=>{
  const p=page('#home'),fx=withQuotes(fxPayload(),'pairs'),commodity=withQuotes(commoditiesPayload(),'commodities'),crypto=withQuotes(assetPayload('crypto'),'assets');
  const history=JSON.stringify(fx.pairs[2].history);
  fx.pairs[2].quote.value=8.5;
  for(const [name,data] of [['fx',fx],['commodities',commodity],['crypto',crypto]]) respond(p,`data/${name}.json`,data);
  await settle();
  assert.doesNotMatch(p.node('#home-fx-summary').innerHTML,/JPY/);
  for(const name of ['commodities','crypto']) assert.match(p.node(`#home-${name}-summary`).innerHTML,/123\.45/);
  assert.doesNotMatch(p.node('#home-commodities-summary').innerHTML,/troy|barrel/);
  assert.match(p.node('#home-fx-summary').innerHTML,/Nov 18, 21:00 KST/);
  assert.doesNotMatch(p.node('#home-fx-summary').innerHTML,/Quote/);
  p.go('#fx');assert.match(p.node('#fx-content').innerHTML,/Latest point: snapshot/);
  assert.equal(p.evaluate('JSON.stringify(fxDashboard.state.data.pairs[2].history)'),history);
  p.evaluate('fxDashboard.selections.set("JPY",{range:"dates",start:fxDashboard.state.data.pairs[2].history[0].date,end:fxDashboard.state.data.pairs[2].asOf});fxDashboard.render()');
  assert.match(p.node('#fx-content').innerHTML,/selected end/);
  assert.equal(p.evaluate('fxDashboard.cardBody(fxDashboard.state.data.pairs[2]).includes("Quote ·")'),false);
});

test('new quotes label retained/unavailable values and reject future timestamps',async()=>{
  const p=page('#home'),fx=withQuotes(fxPayload(),'pairs');
  Object.assign(fx.pairs[0].quote,{status:'stale',error:'fetch failed'});
  Object.assign(fx.pairs[1].quote,{status:'unavailable',value:null,observedAt:null,fetchedAt:null});
  respond(p,'data/fx.json',fx);await settle();
  assert.match(p.node('#home-fx-summary').innerHTML,/Retained/);
  assert.match(p.node('#home-fx-summary').innerHTML,/Unavailable/);
  fx.pairs[0].quote.observedAt='2099-01-01T00:00:00+09:00';
  assert.throws(()=>p.evaluate(`validateAssetQuotes(${JSON.stringify(fx)},${JSON.stringify(fx.pairs)})`),/Invalid asset quote/);
});

test('morning Home uses a timestamped USD reference without changing daily FX history',async()=>{
  const p=page('#home'),fx=fxPayload();fx.morningQuote=morningQuote();
  const daily=JSON.stringify(fx.pairs[0].history);
  respond(p,'data/fx.json',fx);
  const us=payload('USA');us.snapshotAt='2026-11-26T07:00:00+09:00';
  respond(p,'data/results-us.json',us);respond(p,'data/results.json',payload('KR','KRW'));
  await settle();
  assert.match(p.node('#home-fx-summary').innerHTML,/₩1,343\.98/);
  assert.match(p.node('#home-fx-summary').innerHTML,/Nov 26, 07:00 KST/);
  assert.doesNotMatch(p.node('#home-fx-summary').innerHTML,/7 AM reference/);
  p.go('#fx');assert.match(p.node('#fx-content').innerHTML,/Daily chart below/);
  assert.equal(p.evaluate('JSON.stringify(fxDashboard.state.data.pairs[0].history)'),daily);
  p.go('#USmatches');assert.match(p.node('#matches-updated').textContent,/7 AM KST/);
});

test('morning reference rejects future prices and labels retained quotes',async()=>{
  const p=page('#home'),fx=fxPayload();fx.morningQuote=morningQuote('stale');
  fx.morningQuote.observedAt='2026-11-25T06:00:00+09:00';
  respond(p,'data/fx.json',fx);await settle();
  assert.match(p.node('#home-fx-summary').innerHTML,/Delayed/);
  const bad=morningQuote();bad.observedAt='2026-11-26T07:05:00+09:00';
  assert.throws(()=>p.evaluate(`validateMorningFX(${JSON.stringify(bad)})`),/Invalid morning FX quote/);
});

test('home summarizes every section with latest numbers, correct units and visible tracking counts',async()=>{
  const p=page('#home'), indices=indicesPayload(), crypto=assetPayload('crypto');
  indices.indices[0].history.at(-2).close=100;
  indices.indices[0].history.at(-1).close=125;
  crypto.assets[0].history.at(-2).close=100;
  crypto.assets[0].history.at(-1).close=110;
  for(const [file,data] of [
    ['results.json',payload('KR','KRW')],['results-us.json',{...payload('US'),stocks:[]}],
    ['results-japan.json',payload('JP','JPY')],['results-hk.json',payload('HK','HKD')],
    ['tracking.json',trackingPayload()],['indices.json',indices],['fx.json',fxPayload()],
    ['commodities.json',commoditiesPayload()],['crypto.json',crypto],
    ['bonds.json',assetPayload('bonds')],['metrics.json',metricsPayload()]]) respond(p,`data/${file}`,data);
  await settle();
  assert.match(p.node('#home-equities-summary').innerHTML,/href="#KOSPImatches"/);
  assert.match(p.node('#home-equities-summary').innerHTML,/<strong>0<\/strong>/);
  assert.equal((p.node('#home-tracking-summary').innerHTML.match(/<strong>1<\/strong>/g)||[]).length,1);
  assert.doesNotMatch(p.node('#home-tracking-summary').innerHTML,/First down day|First rebound/);
  assert.match(p.node('#home-indices-summary').innerHTML,/125\.00/);
  assert.match(p.node('#home-indices-summary').innerHTML,/\+25\.00%/);
  assert.match(p.node('#home-indices-summary').innerHTML,/href="#indices\/nasdaq100">Nasdaq-100/);
  assert.equal((p.node('#home-indices-summary').innerHTML.match(/class="home-quote"/g)||[]).length,5);
  assert.match(p.node('#home-fx-summary').innerHTML,/₩1,029\.00/);
  assert.doesNotMatch(p.node('#home-fx-summary').innerHTML,/JPY/);
  assert.match(p.node('#home-crypto-summary').innerHTML,/\$110\.00/);
  assert.match(p.node('#home-crypto-summary').innerHTML,/\+10\.00%/);

  assert.doesNotMatch(p.node('#home-metrics-summary').innerHTML,/MOVE|OAS|Fear|Put/);

  for(const section of ['equities','indices','fx','commodities','crypto','metrics']) {
    assert.match(p.node(`#home-${section}-summary`).innerHTML,/<strong>/);
    assert.doesNotMatch(p.node(`#home-${section}-summary`).innerHTML,/<svg|NaN|undefined/);
  }
  const original=p.node('#home-fx-summary').innerHTML;
  p.evaluate('fxDashboard.selections.set("USD",{range:"dates",start:"2026-10-20",end:"2026-10-21"});renderHomeSummary()');
  assert.equal(p.node('#home-fx-summary').innerHTML,original);
});

test('Home keeps downside counts and active tracking independent of upward data',async()=>{
  const p=page('#home');
  respond(p,'data/results.json',payload('UP'));
  const down={...payload('DOWN'),direction:'down',priceMultiplier:.9,stocks:[]};
  respond(p,'data/results-down.json',down);
  p.pending['data/results-us-down.json'].reject(new Error('offline'));
  const tracker={...trackingPayload(),direction:'down'};
  respond(p,'data/tracking-down.json',tracker);
  await settle();
  const summary=p.node('#home-downside-summary').innerHTML;
  assert.match(summary,/href="#downside\/kospi"/);
  assert.match(summary,/<strong>0<\/strong>/);
  assert.match(summary,/Unavailable/);
  assert.match(summary,/Loading…/);
  assert.match(p.node('#home-equities-summary').innerHTML,/<strong>1<\/strong>/);
  const tracking=p.node('#home-downside-tracking-summary').innerHTML;
  assert.match(tracking,/Active/);
  assert.equal((tracking.match(/<strong>1<\/strong>/g)||[]).length,1);
  assert.match(tracking,/href="#downside\/tracking"/);
  assert.doesNotMatch(tracking,/First rebound|First down day|OLD/);
  assert.match(p.node('#home-tracking-summary').innerHTML,/Loading…/);
  p.go('#downside/us');
  respond(p,'data/results-japan-down.json',down);await settle();
  assert.equal(p.node('#view-home').style.display,'none');
  p.go('#home');assert.doesNotMatch(p.node('#home-downside-summary').innerHTML,/NaN|undefined/);
});

test('home retains source dates and delayed labels while unavailable sources never become zero',async()=>{
  const p=page('#home'),data=metricsPayload();
  data.metrics[0].status='stale';
  data.metrics[1]={...data.metrics[1],status:'unavailable',asOf:null,fetchedAt:null,history:[]};
  data.metrics[4].history.at(-1).close=0;
  respond(p,'data/metrics.json',data);
  p.pending['data/fx.json'].reject(new Error('offline'));
  await settle();
  assert.match(p.node('#home-metrics-summary').innerHTML,/2026-11-20 · Delayed/);


  assert.match(p.node('#home-fx-summary').innerHTML,/Unavailable/);
  p.go('#USmatches');respond(p,'data/results-us.json',payload('USA'));await settle();
  assert.equal(p.node('#view-home').style.display,'none');
  assert.match(p.node('#rows').innerHTML,/USA/);
});

test('phone charts use a landscape aspect and reclaim plot width; desktop geometry is preserved',async()=>{
  const p=page('#metrics');respond(p,'data/metrics.json',metricsPayload());await settle();
  for(const viewport of [320,360,390,600,760]) {
    p.evaluate(`window.innerWidth=${viewport};metricsDashboard.render()`);
    const html=p.node('#metrics-content').innerHTML;
    const [,w,h]=html.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/).map(Number);
    assert.ok(h/w<=0.63);
    const [,left,right]=html.match(/<line x1="([\d.]+)" y1="[\d.]+" x2="([\d.]+)"/).map(Number);
    assert.ok((right-left)/w>0.75);
    assert.ok(right<w);
  }
  p.evaluate('window.innerWidth=1200;metricsDashboard.render()');
  assert.match(p.node('#metrics-content').innerHTML,/viewBox="0 0 480 255"/);
});

test('metrics renders five independent reference series, basis points and explicit degraded states', async()=>{
  const p=page('#metrics'),data=metricsPayload();
  data.metrics[0].status='stale';
  data.metrics[4]={...data.metrics[4],status:'unavailable',history:[],asOf:null,fetchedAt:null};
  respond(p,'data/metrics.json',data);await settle();
  const html=p.node('#metrics-content').innerHTML;
  assert.equal(p.node('#view-metrics').style.display,'block');
  assert.equal(p.node('#view-matches').style.display,'none');
  assert.equal(p.node('#nav-metrics')['aria-current'],'page');
  assert.equal((html.match(/<article /g)||[]).length,5);
  assert.match(html,/352 bps/);assert.match(html,/Retained \/ delayed data/);
  assert.match(html,/Source unavailable/);assert.match(html,/Total daily options volume/);
  assert.match(html,/<option value="1M" selected>/);
  assert.doesNotMatch(html,/SMA 20|Filter rule|&amp; signals/);
  p.go('#home');assert.match(p.node('#home-metrics-summary').innerHTML,/VIX/);
});

test('invalid metrics and late responses cannot disable or replace an equity route', async()=>{
  for(const kind of ['future','oas-lag','score','units','missing','status']) {
    const p=page('#metrics'),data=metricsPayload();
    if(kind==='future')data.metrics[0].history.at(-1).date='2026-11-21';
    if(kind==='oas-lag')data.metrics[3].history.at(-1).date='2026-11-20';
    if(kind==='score')data.metrics[4].history.at(-1).close=101;
    if(kind==='units')data.metrics[3].unit='Basis points';
    if(kind==='missing')data.metrics.pop();
    if(kind==='status')data.metrics[0].status='fresh';
    respond(p,'data/metrics.json',data);await settle();
    assert.match(p.node('#metrics-content').innerHTML,/data is unavailable/);
    p.go('#USmatches');respond(p,'data/results-us.json',payload('USA'));await settle();
    assert.match(p.node('#rows').innerHTML,/USA/);
  }
});

test('metric guides explain all five levels and remain optional on phones', async()=>{
  const p=page('#metrics'),data=metricsPayload();
  data.metrics[0].status='stale';
  respond(p,'data/metrics.json',data);await settle();
  const desktop=p.node('#metrics-content').innerHTML;
  assert.equal((desktop.match(/class="metric-guide" open/g)||[]).length,5);
  for(const explanation of ['30 days','interest-rate uncertainty','put volume divided by call volume',
    '400 bps means 4 percentage points','Seven US market indicators']) assert.ok(desktop.includes(explanation));
  p.evaluate('window.innerWidth=390;metricsDashboard.render()');
  const mobile=p.node('#metrics-content').innerHTML;
  assert.equal((mobile.match(/class="metric-guide"/g)||[]).length,5);
  assert.doesNotMatch(mobile,/class="metric-guide" open/);
  assert.match(mobile,/class="fx-muted metric-note data-warning"/);
  assert.match(mobile,/Retained \/ delayed data/);
  assert.match(mobile,/2026-11-20/);
});

test('mobile chart coordinates narrow with the viewport and retain both endpoints',async()=>{
  const p=page('#metrics');p.evaluate('window.innerWidth=320');
  respond(p,'data/metrics.json',metricsPayload());await settle();
  const html=p.node('#metrics-content').innerHTML;
  assert.match(html,/viewBox="0 0 248 154"/);
  assert.match(html,/<text class="chart-date-tick" x="240" y="134" text-anchor="end"><tspan x="240">11-20<\/tspan><tspan x="240" dy="14">2026<\/tspan>/);
  assert.match(html,/<circle cx="240"/);
  assert.equal(p.evaluate('metricsDashboard.range'),'1M');
});

function indicesPayload() {
  const data=JSON.parse(fs.readFileSync(path.join(__dirname,'../data/indices.json'),'utf8'));
  for (const item of data.indices) item.history=item.history.slice(-60);
  return data;
}

test('index page groups nine actual indices, starts at 1M, and stays separate from screening', async () => {
  const p=page('#indices');respond(p,'data/indices.json',indicesPayload());await settle();
  assert.equal(p.node('#view-indices').style.display,'block');
  assert.equal(p.node('#view-matches').style.display,'none');
  assert.equal(p.node('#equity-navigation').style.display,'none');
  const html=p.node('#indices-content').innerHTML;
  assert.equal((html.match(/<article /g)||[]).length,9);
  for (const name of ['Korea','United States','Japan','Hong Kong','KOSPI','Nasdaq-100','Nikkei 225','Hang Seng']) assert.ok(html.includes(name));
  assert.match(html,/<option value="1M" selected>/);
  assert.doesNotMatch(html,/SMA 20|<span>Filter rule<\/span>|ETF|Volume Ratio/);
  for (const name of ['fx','commodities','crypto','indices']) assert.equal(p.evaluate(`${name}Dashboard.range`),'1M');
  p.evaluate('indicesDashboard.selections.set("kospi",{range:"MAX",days:30});indicesDashboard.render()');
  assert.equal(p.evaluate('indicesDashboard.rendered.get("kospi").history.length'),60);
  assert.ok(p.evaluate('indicesDashboard.rendered.get("kosdaq").history.length')<32);
  p.go('#home');assert.match(p.node('#home-indices-summary').innerHTML,/KOSPI/);
  assert.doesNotMatch(p.node('#home-indices-summary').innerHTML,/Points|undefined/);
});

test('index validation rejects mismatched series, unfinished sessions and missing indices', async () => {
  for (const kind of ['series','us-date','asia-date','missing','basis']) {
    const p=page('#indices'),data=indicesPayload();
    if(kind==='series') data.indices[0].ticker='SPY';
    if(kind==='us-date') data.indices[2].history.at(-1).date=data.snapshotAt.slice(0,10);
    if(kind==='asia-date') data.indices[6].history.at(-1).date='2099-01-01';
    if(kind==='missing') data.indices.pop();
    if(kind==='basis') data.priceBasis='total-return-index';
    respond(p,'data/indices.json',data);respond(p,'data/results.json',payload('KOREA','KRW'));await settle();
    assert.match(p.node('#indices-content').innerHTML,/data is unavailable/);
    p.go('#KOSPImatches');assert.match(p.node('#rows').innerHTML,/KOREA/);
  }
});

function page(hash = '#overview') {
  const nodes = new Map();
  const node = key => {
    if (!nodes.has(key)) nodes.set(key, {style: {}, textContent: '', innerHTML: '', handlers: {}, scrolls:0, focuses:0,
      scrollIntoView() {this.scrolls++;}, focus() {this.focuses++;},
      addEventListener(name,callback) {this.handlers[name]=callback;}, setAttribute(name, value) { this[name] = value; }, replaceChildren() { this.innerHTML = ''; }});
    return nodes.get(key);
  };
  const pending = {};
  const events = {};
  const window = { location: {hash}, scrollTo() {}, addEventListener(name, callback) { events[name] = callback; } };
  const context = vm.createContext({window, document: {querySelector: node, querySelectorAll: () => [node('window-days')],
    getElementById: id => [...nodes.values()].some(n=>n.innerHTML.includes(`id="${id}"`)) ? node(`#${id}`) : null},
    console: {error() {}}, Date, Intl, Promise,
    fetch: url => new Promise((resolve, reject) => { pending[url.split('?')[0]] = {resolve, reject}; })});
  vm.runInContext(source, context);
  return {node, pending, evaluate(code) {return vm.runInContext(code, context);}, go(hash) {window.location.hash = hash; events.hashchange();}};
}

function payload(ticker, currency = 'USD') {
  return {asOf: '2026-10-30', snapshotAt: '2026-11-01T21:00:00+09:00', generatedAt: '2026-11-02T07:10:00+09:00', currency,
    volumeMultiplier: 1.5, priceMultiplier: 1.1, windowDays: 5, baseCalendarDays: 5, evalTradingDays: 3,
    dates: ['2026-10-28', '2026-10-29', '2026-10-30'],
    stocks: [{ticker, name: 'Example & Co', marketCap: 123456789,
      volumeRatio: 2, priceRatio: 1.2, closes: [100.25, 110.5, 120.75]}]};
}
function respond(page, file, data) {page.pending[file].resolve({ok: true, json: async () => data});}

test('downside routes isolate all four markets and preserve upward views on late loads',async()=>{
  const p=page('#downside/us');
  respond(p,'data/results-us.json',payload('UP'));await settle();
  assert.match(p.node('#rows').innerHTML,/Loading US/);
  const files={kospi:'results-down',us:'results-us-down',japan:'results-japan-down',hk:'results-hk-down'};
  for(const [key,file] of Object.entries(files)) {
    const data=payload(`DOWN-${key}`);data.direction='down';data.priceMultiplier=.9;
    data.stocks[0].closes=[100,90,80];data.stocks[0].priceRatio=.8;
    respond(p,`data/${file}.json`,data);
  }
  await settle();
  for(const key of Object.keys(files)) {
    p.go(`#downside/${key}`);
    assert.match(p.node('#rows').innerHTML,new RegExp(`DOWN-${key}`));
    assert.equal(p.node('#match-price-metric').textContent,'< 0.9×');
    assert.equal(p.node('#nav-downside')['aria-current'],'page');
    assert.equal(p.node('#nav-equities')['aria-current'],'false');
    assert.equal(p.node('#equity-navigation').style.display,'none');
  }
  p.go('#USmatches');assert.match(p.node('#rows').innerHTML,/>UP</);
  assert.equal(p.node('#match-price-metric').textContent,'1.1×');
  assert.equal(p.node('#match-price-label').textContent,'Price surge');
  p.go('#downside');assert.equal(p.node('#view-downside').style.display,'block');
  assert.equal(p.node('#view-home').style.display,'none');
});

test('downside tracker labels the first rebound and keeps upward state separate',async()=>{
  const p=page('#downside/tracking'), data=trackingPayload();data.direction='down';
  data.episodes[0].history=[{date:'2026-11-09',close:100},{date:'2026-11-10',close:100},{date:'2026-11-11',close:90}];
  data.episodes[1].history=[{date:'2026-11-09',close:100},{date:'2026-11-10',close:90},{date:'2026-11-11',close:95}];
  respond(p,'data/tracking-down.json',data);respond(p,'data/tracking.json',trackingPayload());await settle();
  assert.match(p.node('#tracking-cards').innerHTML,/Rebounded after 1 session/);
  assert.match(p.node('#tracking-cards').innerHTML,/First rise/);
  assert.doesNotMatch(p.node('#tracking-cards').innerHTML,/OLD|First drop/);
  p.go('#tracking');assert.match(p.node('#tracking-cards').innerHTML,/Fell after 1 session/);
  assert.match(p.node('#tracking-cards').innerHTML,/First drop/);
  assert.equal(p.node('#tracking-title').textContent,'Tracking.');
});

test('bad downside payload does not leak upward data into its route',async()=>{
  const p=page('#downside/us');respond(p,'data/results-us-down.json',payload('WRONG'));
  respond(p,'data/results-us.json',payload('UP'));await settle();
  assert.match(p.node('#rows').innerHTML,/Couldn&#39;t load/);
  p.go('#USmatches');assert.match(p.node('#rows').innerHTML,/>UP</);
});

test('direct US route stays US when KOSPI finishes first; currencies switch independently', async () => {
  const p = page('#USmatches');
  assert.match(p.node('#rows').innerHTML, /Loading US/);
  respond(p, 'data/results.json', payload('KOREA', 'KRW'));
  await settle();
  assert.match(p.node('#rows').innerHTML, /Loading US/);
  respond(p, 'data/results-us.json', payload('USA'));
  await settle();
  assert.equal(p.node('#matches-title').textContent, 'US Matches.');
  assert.equal(p.node('#match-eval-metric').textContent, '3 Days');
  assert.equal(p.node('#match-eval-label').textContent, 'Evaluation · trading days');
  assert.equal(p.node('#match-base-metric').textContent, '5 Days');
  assert.match(p.node('#asof').textContent, /^Updated /);
  assert.match(p.node('#matches-updated').textContent, /Prices & caps:/);
  assert.match(p.node('#matches-updated').textContent, /9 PM KST/);
  assert.match(p.node('#prices-body').innerHTML, />100\.25</);
  assert.doesNotMatch(p.node('#prices-body').innerHTML, /[$₩]/);
  assert.match(p.node('#prices-head').innerHTML, /\$/);
  assert.match(p.node('#rows').innerHTML, /\$/);
  assert.match(p.node('#rows').innerHTML, /\$0\.1bn/);
  assert.doesNotMatch(p.node('#normalized-body').innerHTML, /\$/);
  assert.match(p.node('#rows').innerHTML, /Example &amp; Co/);
  p.go('#KOSPImatches');
  assert.match(p.node('#rows').innerHTML, /KOREA/);
  assert.doesNotMatch(p.node('#prices-body').innerHTML, /[$₩]/);
  assert.match(p.node('#prices-head').innerHTML, /₩/);
  assert.match(p.node('#rows').innerHTML, /₩/);
  assert.match(p.node('#rows').innerHTML, /₩1\.2억/);
  assert.equal(p.node('#nav-kospi')['aria-current'], 'page');
  assert.doesNotMatch(p.node('#rows').innerHTML, /USA/);
  p.go('#overview');
  assert.equal(p.node('#view-matches').style.display, 'none');
  assert.equal(p.node('#count-us').textContent, '1 match');
});

test('one failed market never disables the other market', async () => {
  const p = page('#USmatches');
  p.pending['data/results-us.json'].reject(new Error('offline'));
  respond(p, 'data/results.json', payload('KOREA', 'KRW'));
  await settle();
  assert.match(p.node('#rows').innerHTML, /Couldn&#39;t load US/);
  p.go('#matches'); // Backward-compatible old KOSPI link.
  assert.match(p.node('#rows').innerHTML, /KOREA/);
  assert.equal(p.node('#prices-section').style.display, 'flex');
});

test('empty market clears history instead of leaving the other market visible', async () => {
  const p = page('#KOSPImatches');
  respond(p, 'data/results.json', payload('KOREA', 'KRW'));
  respond(p, 'data/results-us.json', {...payload('USA'), stocks: []});
  await settle();
  p.go('#USmatches');
  assert.match(p.node('#rows').innerHTML, /No US stocks matched/);
  assert.equal(p.node('#prices-section').style.display, 'none');
  assert.equal(p.node('#prices-body').innerHTML, '');
  assert.equal(p.node('#normalized-body').innerHTML, '');
});

test('phone stock summaries keep currencies, dates and ratios and clear on empty or failed markets', async()=>{
  const p=page('#USmatches');
  respond(p,'data/results-us.json',payload('USA'));await settle();
  const html=p.node('#mobile-match-cards').innerHTML;
  assert.match(html,/Example &amp; Co/);
  assert.match(html,/\$120\.75/);
  assert.match(html,/\$0\.1bn/);
  assert.match(html,/2\.00×/);assert.match(html,/1\.20×/);
  const closeDate = sessionDate.format(new Date('2026-10-30T00:00:00'));
  assert.equal(p.node('#matches-session').textContent, `Close ${closeDate} · USD`);
  respond(p,'data/results.json',{...payload('KR','KRW'),stocks:[]});await settle();
  p.go('#KOSPImatches');
  assert.match(p.node('#mobile-match-cards').innerHTML,/No KOSPI stocks matched/);
  assert.doesNotMatch(p.node('#mobile-match-cards').innerHTML,/USA|120\.75/);
  p.pending['data/results-japan.json'].reject(new Error('offline'));await settle();
  p.go('#JapanMatches');
  assert.match(p.node('#mobile-match-cards').innerHTML,/Couldn&#39;t load Japan/);
  assert.equal(p.node('#matches-session').textContent,'');
});

test('navigation keeps active sections and equity aliases without phone dropdowns',()=>{
  const p=page('#USmatches');
  assert.equal(p.node('#nav-equities')['aria-current'],'page');
  assert.equal(p.node('#nav-us')['aria-current'],'page');
  p.go('#metrics/vix');assert.equal(p.node('#nav-metrics')['aria-current'],'page');
  p.go('#matches');assert.equal(p.node('#nav-kospi')['aria-current'],'page');
  p.go('#tracking');assert.equal(p.node('#nav-tracking')['aria-current'],'page');
  p.go('#home');assert.equal(p.node('#nav-home')['aria-current'],'page');
  const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
  assert.doesNotMatch(html,/id="mobile-section"|id="mobile-equity"/);
});

test('bookmarked charts wait for their data and late responses do not steal focus',async()=>{
  const p=page('#metrics/hy_oas');
  assert.equal(p.node('#view-metrics').style.display,'block');
  assert.equal(p.node('#metrics-card-hy_oas').scrolls,0);
  respond(p,'data/results.json',payload('KR','KRW'));await settle();
  assert.equal(p.node('#metrics-card-hy_oas').scrolls,0);
  respond(p,'data/metrics.json',metricsPayload());await settle();
  assert.equal(p.node('#metrics-card-hy_oas').scrolls,1);
  assert.equal(p.node('#metrics-card-hy_oas').focuses,1);
  respond(p,'data/fx.json',fxPayload());await settle();
  assert.equal(p.node('#metrics-card-hy_oas').scrolls,1);
  p.go('#fx/JPY');assert.equal(p.node('#fx-card-JPY').scrolls,1);
  p.go('#metrics/hy_oas');assert.equal(p.node('#metrics-card-hy_oas').scrolls,2);
  p.go('#metrics/no-such-metric');assert.equal(p.node('#view-metrics').style.display,'block');
  p.go('#metrics/%22bad');assert.equal(p.evaluate('pendingDestination'),null);
});

test('Home links quotes and rate levels to distinct destinations, including unavailable sources',async()=>{
  const p=page('#home'),metrics=metricsPayload(),bonds=assetPayload('bonds');bonds.rates=ratePayload(p);metrics.metrics[1]={...metrics.metrics[1],status:'unavailable',asOf:null,fetchedAt:null,history:[]};
  for(const [file,data] of [['metrics',metrics],['fx',fxPayload()],['indices',indicesPayload()],
    ['commodities',commoditiesPayload()],['crypto',assetPayload('crypto')],['bonds',bonds]]) respond(p,`data/${file}.json`,data);
  await settle();
  for(const [section,target] of [['metrics','vix'],['fx','USD'],['indices','sp500'],['commodities','gold'],['crypto','bitcoin']]) {
    assert.ok(p.node(`#home-${section}-summary`).innerHTML.includes(`href="#${section}/${target}"`));
    p.go(`#${section}/${target}`);assert.equal(p.node(`#${section}-card-${target}`).scrolls,1);
  }
  assert.match(p.node('#home-rates-summary').innerHTML,/href="#bonds\/rate-us-10y"/);
  p.go('#bonds/rate-us-10y');assert.equal(p.node('#bonds-rate-us-10y').scrolls,1);
  assert.doesNotMatch(p.node('#bonds-rates').innerHTML,/href="#bonds\/rate-/);
});

test('date axes add interior labels with years and avoid duplicate ticks on short histories',()=>{
  const p=page('#metrics');
  for(const width of [320,390,1200]) {
    p.evaluate(`window.innerWidth=${width}`);
    for(const dates of [['2025-12-29','2025-12-30','2025-12-31','2026-01-01','2026-01-02'],['2026-01-01','2026-01-02'],['2026-01-02']]) {
      const history=dates.map((date,i)=>({date,close:100+i}));
      const chart=p.evaluate(`metricsDashboard.chart(${JSON.stringify(history)},metricsDashboard.config.describe({code:'vix',name:'VIX'}))`);
      const ticks=[...chart.matchAll(/<text class="chart-date-tick"[^>]*>(.*?)<\/text>/g)].map(m=>m[1]);
      assert.equal(ticks.length,Math.min(width<=760?4:5,dates.length));
      assert.ok(ticks.every(t=>/dy="14">202[56]<\/tspan>/.test(t)));
      assert.equal(new Set(ticks).size,ticks.length);
      assert.doesNotMatch(chart,/NaN|Infinity/);
    }
  }
});

test('historical snapshots keep their original calendar-window labels', async () => {
  const p = page('#USmatches');
  const old = payload('USA');
  delete old.baseCalendarDays;
  delete old.evalTradingDays;
  respond(p, 'data/results-us.json', old);
  await settle();
  assert.equal(p.node('#match-eval-metric').textContent, '5 Days');
  assert.equal(p.node('#match-eval-label').textContent, 'Evaluation · calendar days');
  assert.match(p.node('#matches-updated').textContent, /Earlier snapshot/);
});

function trackingPayload() {
  const episode = {id: 'kospi:ABC:2026-11-09', market: 'kospi', ticker: 'ABC', name: 'Example & Co',
    foundDate: '2026-11-09', status: 'active', survivedSessions: 2,
    history: [{date: '2026-11-09', close: 100}, {date: '2026-11-10', close: 100}, {date: '2026-11-11', close: 110}]};
  return {schemaVersion: 1, startedAt: '2026-11-09T21:00:00+09:00',
    snapshotAt: '2026-11-12T21:00:00+09:00', generatedAt: '2026-11-12T21:01:00+09:00',
    markets: {kospi: {asOf: '2026-11-12'}, us: {asOf: '2026-11-11'}},
    episodes: [episode,
      {...episode, id: 'us:DROP:2026-11-09', ticker: 'DROP', market: 'us', status: 'ended',
        survivedSessions: 1, endedDate: '2026-11-11', completedAsOf: '2026-11-11',
        history: [{date: '2026-11-09', close: 100}, {date: '2026-11-10', close: 110}, {date: '2026-11-11', close: 105}]},
      {...episode, id: 'kospi:OLD:2026-11-09', ticker: 'OLD', status: 'ended',
        endedDate: '2026-11-10', completedAsOf: '2026-11-10'}]};
}

test('tracking route shows active and final-day episodes with complete history and independent market dates', async () => {
  const p = page('#tracking');
  assert.equal(p.node('#view-tracking').style.display, 'block');
  assert.equal(p.node('#view-overview').style.display, 'none');
  assert.equal(p.node('#nav-tracking')['aria-current'], 'page');
  respond(p, 'data/tracking.json', trackingPayload());
  await settle();
  const html = p.node('#tracking-cards').innerHTML;
  assert.match(html, /Tracking · 2 sessions/);
  assert.match(html, /Fell after 1 session/);
  assert.match(html, /Example &amp; Co/);
  assert.match(html, /First drop/);
  assert.match(html, />105\.00</);
  assert.match(html, /Close \(₩\)/);
  assert.match(html, /Close \(\$\)/);
  assert.doesNotMatch(html, /OLD/);
  assert.equal(p.node('#count-tracking').textContent, '2 stocks followed');
  respond(p, 'data/results.json', payload('KOREA', 'KRW'));
  await settle();
  assert.equal(p.node('#view-tracking').style.display, 'block');
  assert.equal(p.node('#tracking-cards').innerHTML, html);
  p.go('#KOSPImatches');
  assert.equal(p.node('#view-tracking').style.display, 'none');
  assert.match(p.node('#rows').innerHTML, /KOREA/);
});

test('tracking groups visible episodes by market without changing final-day visibility', async()=>{
  const p=page('#tracking'),data=trackingPayload();
  // Input ordering must not split a market or expose a completed prior session.
  data.episodes.reverse();
  respond(p,'data/tracking.json',data);await settle();
  const desktop=p.node('#tracking-cards').innerHTML;
  assert.equal((desktop.match(/class="tracking-market"/g)||[]).length,2);
  assert.ok(desktop.indexOf('tracking-market-kospi')<desktop.indexOf('tracking-market-us'));
  assert.match(desktop,/KOSPI <span>1<\/span>/);assert.match(desktop,/US <span>1<\/span>/);
  assert.doesNotMatch(desktop,/tracking-market-japan|tracking-market-hk|OLD/);
  const usStart = desktop.indexOf('tracking-market-us');
  assert.ok(desktop.slice(0, usStart).includes(sessionDate.format(new Date('2026-11-12T00:00:00'))));
  assert.ok(desktop.slice(usStart).includes(sessionDate.format(new Date('2026-11-11T00:00:00'))));
  assert.equal((desktop.match(/class="tracking-prices" open/g)||[]).length,2);
  p.evaluate('window.innerWidth=390;renderTracking()');
  const mobile=p.node('#tracking-cards').innerHTML;
  assert.doesNotMatch(mobile,/class="tracking-prices" open/);
  assert.match(mobile,/\$105\.00/);assert.match(mobile,/₩110/);
  assert.match(mobile,/First drop/);assert.match(mobile,/Fell after 1 session/);
  assert.equal(p.evaluate('trackingState.data.episodes.length'),3);
});

test('tracking failure leaves screener routes available and empty tracking is explicit', async () => {
  const p = page('#tracking');
  p.pending['data/tracking.json'].reject(new Error('offline'));
  respond(p, 'data/results.json', payload('KOREA', 'KRW'));
  await settle();
  assert.match(p.node('#tracking-cards').innerHTML, /Couldn't load tracking/);
  p.go('#KOSPImatches');
  assert.match(p.node('#rows').innerHTML, /KOREA/);
  const empty = page('#tracking');
  respond(empty, 'data/tracking.json', {...trackingPayload(), episodes: []});
  await settle();
  assert.match(empty.node('#tracking-cards').innerHTML, /No stocks are being tracked/);
});

function fxPayload() {
  return {schemaVersion: 1, quoteCurrency: 'KRW', asOf: '2026-11-17',
    generatedAt: '2026-11-18T21:01:00+09:00', snapshotAt: '2026-11-18T21:00:00+09:00',
    pairs: ['USD','EUR','JPY','GBP','CNY','CHF','AUD','CAD'].map((code, i) => ({
      code, name: code, displayUnits: code === 'JPY' ? 100 : 1, asOf: '2026-11-17',
      history: Array.from({length: 30}, (_, j) => ({
        date: new Date(Date.UTC(2026, 9, 19 + j)).toISOString().slice(0,10), close: (code === 'JPY' ? 9 : 1000) + j + i
      }))
    }))};
}

test('dashboard is the default, legacy equity links work, FX responses do not switch the route', async () => {
  const p = page('');
  assert.equal(p.node('#view-home').style.display, 'block');
  assert.equal(p.node('#equity-navigation').style.display, 'none');
  p.go('#fx');
  assert.match(p.node('#fx-content').innerHTML, /Loading daily FX/);
  respond(p, 'data/results.json', payload('KOREA', 'KRW'));
  await settle();
  assert.equal(p.node('#view-fx').style.display, 'block');
  respond(p, 'data/fx.json', fxPayload());
  await settle();
  assert.doesNotMatch(p.node('#fx-content').innerHTML, /Relative movement/);
  assert.match(p.node('#fx-content').innerHTML, /JPY \/ KRW/);
  assert.match(p.node('#fx-content').innerHTML, /₩4,000.00/);
  assert.doesNotMatch(p.node('#fx-content').innerHTML, /<span>Filter rule<\/span>/);
  p.go('#matches');
  assert.match(p.node('#rows').innerHTML, /KOREA/);
  assert.equal(p.node('#equity-navigation').style.display, 'flex');
  p.go('#equities');
  assert.equal(p.node('#view-overview').style.display, 'block');
});

test('FX windows support exact dates and custom days without restarting indicators', async () => {
  const p = page('#fx');
  respond(p, 'data/fx.json', fxPayload());
  await settle();
  assert.equal(p.evaluate('fxDashboard.window(fxDashboard.state.data.pairs[0].history, "1D").length'), 2);
  assert.equal(p.evaluate('fxDashboard.window(fxDashboard.state.data.pairs[0].history, "1W").length'), 8);
  p.evaluate('fxDashboard.range="1D"; fxDashboard.render()');
  assert.match(p.node('#fx-content').innerHTML, /Daily rates &amp; signals · 2 observations/);
  p.evaluate('fxDashboard.range="custom"; fxDashboard.days=12; fxDashboard.render()');
  assert.match(p.node('#fx-content').innerHTML, /13 observations/);
  p.evaluate('fxDashboard.range="dates"; fxDashboard.start="2026-11-09"; fxDashboard.end="2026-11-10"; fxDashboard.render()');
  assert.match(p.node('#fx-content').innerHTML, /2026-11-10 · selected end/);
  assert.doesNotMatch(p.evaluate('fxDashboard.cardBody(fxDashboard.state.data.pairs[0])'), /2026-11-17/);
  assert.equal(p.evaluate('fxDashboard.window(fxAnalyze(fxDashboard.state.data.pairs[0].history))[0].fast'), 1011.5);
  p.evaluate('fxDashboard.start="2020-01-01"; fxDashboard.end="2020-01-02"; fxDashboard.render()');
  assert.match(p.node('#fx-content').innerHTML, /No observations/);
  assert.doesNotMatch(p.node('#fx-content').innerHTML, /NaN|Infinity/);
});

test('invalid FX data fails independently of equities', async () => {
  for (const invalid of ['future', 'negative', 'missing', 'units']) {
    const p = page('#fx');
    const data = fxPayload();
    if (invalid === 'future') data.pairs[0].history.at(-1).date = '2026-11-18';
    if (invalid === 'negative') data.pairs[0].history[0].close = -1;
    if (invalid === 'missing') data.pairs.pop();
    if (invalid === 'units') data.pairs[2].displayUnits = 1;
    respond(p, 'data/fx.json', data);
    respond(p, 'data/results.json', payload('KOREA', 'KRW'));
    await settle();
    assert.match(p.node('#fx-content').innerHTML, /FX data is unavailable/);
    p.go('#KOSPImatches');
    assert.match(p.node('#rows').innerHTML, /KOREA/);
  }
});

function analyze(prices, settings = {}) {
  const context = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../fx-analysis.js'), 'utf8'), context);
  return JSON.parse(vm.runInContext(`JSON.stringify(fxAnalyze(${JSON.stringify(prices.map((close,i) => ({date: String(i),close})))}, {...fxDefaults,...${JSON.stringify(settings)}}))`, context));
}

test('SMA includes current close; channels exclude it and equality is not a breakout', () => {
  const rows = analyze([10,12,13,13,9], {fast:2,slow:3,channel:2});
  assert.equal(rows[0].fast, null);
  assert.equal(rows[1].fast, 11);
  assert.equal(rows[2].slow, 35/3);
  assert.equal(rows[2].support, 10);
  assert.equal(rows[2].resistance, 12);
  assert.equal(rows[2].breakout, 'Up');
  assert.equal(rows[3].breakout, 'Inside');
  assert.equal(rows[4].breakout, 'Down');
});

test('percentage filter ignores noise and reverses at running extrema thresholds', () => {
  const rows = analyze([100,105,110,120,119,109,108,118.8], {x:10});
  assert.deepEqual(rows.map(r => r.signal), ['', '', 'Long', '', '', '', 'Short', 'Long']);
  assert.equal(rows[5].state, 'Long');
  assert.equal(rows[6].lower, 108);
  assert.equal(rows[7].since, '7');
});

test('neutral y exit closes without a same-observation reversal', () => {
  const rows = analyze([100,110,120,114,100,110], {x:10,y:5,neutral:true});
  assert.deepEqual(rows.map(r => r.signal), ['', 'Long', '', 'Exit long', 'Short', 'Exit short']);
  assert.equal(rows[3].state, 'Neutral');
});

test('minimum holding period suppresses intervening signals but tracks extrema', () => {
  const rows = analyze([100,110,80,70,60], {x:10,hold:3});
  assert.deepEqual(rows.map(r => r.signal), ['', 'Long', '', '', 'Short']);
});

test('rolling references use exactly d prior observations and wait on ambiguous entries', () => {
  const rows = analyze([100,120,110], {x:10,mode:'rolling',lookback:2});
  assert.equal(rows[1].state, 'Warming up');
  assert.equal(rows[2].signal, 'Long');
  assert.equal(analyze([100,200,150], {x:10,mode:'rolling',lookback:2})[2].state, 'Neutral');
});

test('future observations cannot change any past indicator or filter signal', () => {
  for (const settings of [{}, {mode:'rolling',lookback:2}, {neutral:true}, {hold:3}, {hold:3,holdMode:'fixed'}]) {
    const prefix = [100,102,99,105,104,106,110,107];
    assert.deepEqual(analyze([...prefix,20,999],settings).slice(0,prefix.length), analyze(prefix,settings));
  }
});

test('invalid technical parameters fail and flat rates produce no filter entries', () => {
  for (const settings of [{x:0},{x:Infinity},{neutral:true,y:1},{hold:-1},{fast:1},{slow:2.5},{mode:'bad'}]) {
    assert.throws(() => analyze([100,100], settings));
  }
  assert.ok(analyze(Array(60).fill(100)).every(r => !r.signal));
});

test('fixed holding period exits at h regardless of subsequent price direction', () => {
  const rows = analyze([100,110,120,130,140,155], {x:10,hold:3,holdMode:'fixed'});
  assert.deepEqual(rows.map(r => r.signal), ['', 'Long', '', '', 'Exit long', 'Long']);
  assert.throws(() => analyze([100,110], {holdMode:'fixed',hold:0}));
});

function commoditiesPayload() {
  const specs = [
    ['gold','Gold','GC=F','USD / troy oz','$',2], ['silver','Silver','SI=F','USD / troy oz','$',3],
    ['copper','Copper','HG=F','USD / lb','$',4], ['wti','WTI crude oil','CL=F','USD / barrel','$',2],
    ['brent','Brent crude oil','BZ=F','USD / barrel','$',2], ['gas','Natural gas','NG=F','USD / MMBtu','$',3],
    ['wheat','Wheat','ZW=F','US cents / bushel','US¢',2], ['corn','Corn','ZC=F','US cents / bushel','US¢',2],
    ['soybeans','Soybeans','ZS=F','US cents / bushel','US¢',2]
  ];
  const data = fxPayload();
  return {schemaVersion:1,assetClass:'commodity-futures',quoteCurrency:'USD',generatedAt:data.generatedAt,
    snapshotAt:data.snapshotAt,asOf:data.asOf,commodities:specs.map(([code,name,ticker,unit,pricePrefix,decimals]) => ({
      code,name,ticker,unit,pricePrefix,decimals,category:'Test',asOf:data.asOf,
      history:data.pairs[0].history.map((p,i) => ({date:p.date,close:100+i+0.1234}))
    }))};
}

test('commodities route has nine charts with explicit units and independent late responses', async () => {
  const p = page('#commodities');
  assert.equal(p.node('#view-commodities').style.display,'block');
  assert.match(p.node('#commodities-content').innerHTML,/Loading daily commodity/);
  respond(p,'data/fx.json',fxPayload());
  respond(p,'data/results.json',payload('KOREA','KRW'));
  await settle();
  assert.equal(p.node('#view-commodities').style.display,'block');
  respond(p,'data/commodities.json',commoditiesPayload());
  await settle();
  const html = p.node('#commodities-content').innerHTML;
  assert.equal((html.match(/<article /g)||[]).length,9);
  assert.match(html,/Gold/); assert.match(html,/Natural gas/); assert.match(html,/Soybeans/);
  assert.match(html,/USD \/ MMBtu/); assert.match(html,/US cents \/ bushel/);
  assert.match(html,/US¢129\.12/); assert.match(html,/\$129\.1234/);
  assert.doesNotMatch(html,/₩|JPY|NaN|Infinity/);
  assert.equal(p.node('#nav-commodities')['aria-current'],'page');
  p.go('#home');
  assert.match(p.node('#home-commodities-summary').innerHTML,/Gold.*WTI/s);
  assert.doesNotMatch(p.node('#home-commodities-summary').innerHTML,/troy|barrel/);
  p.go('#fx');
  assert.match(p.node('#fx-content').innerHTML,/JPY \/ KRW/);
  assert.equal(p.node('#view-commodities').style.display,'none');
});

test('commodities settings and custom ranges never alter FX settings or prices', async () => {
  const p = page('#commodities');
  respond(p,'data/commodities.json',commoditiesPayload());
  respond(p,'data/fx.json',fxPayload());
  await settle();
  p.evaluate('commoditiesDashboard.range="dates"; commoditiesDashboard.start="2026-11-10"; commoditiesDashboard.end="2026-11-10"; commoditiesDashboard.settings.fast=5; commoditiesDashboard.settings.averages=true; commoditiesDashboard.render()');
  const html = p.node('#commodities-content').innerHTML;
  assert.match(html,/2026-11-10 · selected end/);
  assert.match(html,/1 observations/);
  assert.match(html,/SMA 5/);
  assert.doesNotMatch(p.evaluate('commoditiesDashboard.cardBody(commoditiesDashboard.state.data.commodities[0])'),/2026-11-17|NaN|Infinity/);
  assert.equal(p.evaluate('fxDashboard.settings.fast'),20);
  assert.equal(p.evaluate('fxDashboard.range'),'1M');
  p.go('#fx');
  assert.doesNotMatch(p.node('#fx-content').innerHTML,/SMA 20/);
});

test('malformed or unavailable commodities do not disable existing pages', async () => {
  for (const kind of ['offline','future','unit','prefix','missing','nan']) {
    const p=page('#commodities'), data=commoditiesPayload();
    if (kind==='future') data.commodities[0].history.at(-1).date='2026-11-18';
    if (kind==='unit') data.commodities[7].unit='USD / bushel';
    if (kind==='prefix') data.commodities[7].pricePrefix='$';
    if (kind==='missing') data.commodities.pop();
    if (kind==='nan') data.commodities[0].history[0].close=NaN;
    if (kind==='offline') p.pending['data/commodities.json'].reject(new Error('offline'));
    else respond(p,'data/commodities.json',data);
    respond(p,'data/fx.json',fxPayload());
    await settle();
    assert.match(p.node('#commodities-content').innerHTML,/Commodities data is unavailable/);
    p.go('#fx');
    assert.match(p.node('#fx-content').innerHTML,/JPY \/ KRW/);
  }
});

test('zero and negative futures preserve linear indicators and restart percentage rules safely', async () => {
  const rows=analyze([100,110,-37.63,0,10,11],{fast:2,channel:2,x:10});
  assert.equal(rows[2].close,-37.63);
  assert.equal(rows[2].fast,(110-37.63)/2);
  assert.equal(rows[2].breakout,'Down');
  assert.equal(rows[2].state,'Unavailable');
  assert.equal(rows[3].change,null);
  assert.equal(rows[4].change,null);
  assert.equal(rows[4].state,'Warming up');
  assert.equal(rows[5].signal,'Long');
  const p=page('#commodities'), data=commoditiesPayload();
  data.commodities[3].history.at(-2).close=0;
  data.commodities[3].history.at(-1).close=-37.63;
  respond(p,'data/commodities.json',data);
  await settle();
  assert.match(p.node('#commodities-content').innerHTML,/\$-37.63/);
  assert.doesNotMatch(p.node('#commodities-content').innerHTML,/NaN|Infinity/);
});

function assetPayload(kind) {
  // Use the published schema/metadata; keep fixture dates small and deterministic.
  const data = JSON.parse(fs.readFileSync(path.join(__dirname, '../data', `${kind}.json`), 'utf8'));
  // These are legacy index fixtures. Rate tests attach dated synthetic rates.
  delete data.rates;
  delete data.quotesVersion;
  if (kind === 'bonds') return {schemaVersion:2,assetClass:'government-rates',snapshotAt:'2026-11-18T21:00:00+09:00',generatedAt:'2026-11-18T21:01:00+09:00',source:'Test',asOf:null,rates:[]};
  const key = 'assets';
  data.snapshotAt = '2026-11-18T21:00:00+09:00';
  data.asOf = '2026-11-17';
  data[key].forEach(item => {
    delete item.quote;
    item.history = fxPayload().pairs[0].history.map(p => ({...p}));
    if (item.country === 'KR') item.history.push({date:'2026-11-18', close:1030});
    item.asOf = item.history.at(-1).date;
  });
  return data;
}

test('morning FX rejects the still-open UTC daily bar', () => {
  const p = page('#fx'), data = fxPayload();
  data.snapshotAt = '2026-11-18T07:00:00+09:00';
  assert.throws(() => p.evaluate(`validateFX(${JSON.stringify(data)})`), /Invalid FX/);
  for (const pair of data.pairs) { pair.history.pop(); pair.asOf = pair.history.at(-1).date; }
  data.asOf = data.pairs[0].asOf;
  assert.doesNotThrow(() => p.evaluate(`validateFX(${JSON.stringify(data)})`));
});

test('morning crypto rejects the still-open UTC daily bar', async () => {
  const p = page('#crypto'), data = assetPayload('crypto');
  data.snapshotAt = '2026-11-18T07:00:00+09:00';
  assert.throws(() => p.evaluate(`validateAssetHistory(${JSON.stringify(data)},cryptoSpecs,'crypto','assets')`), /Invalid crypto/);
  for (const item of data.assets) { item.history.pop(); item.asOf = item.history.at(-1).date; }
  data.asOf = data.assets[0].asOf;
  assert.doesNotThrow(() => p.evaluate(`validateAssetHistory(${JSON.stringify(data)},cryptoSpecs,'crypto','assets')`));
});

test('crypto and bond routes show only their instruments, correct units and country groups', async () => {
  const p = page('#crypto');
  respond(p,'data/bonds.json',assetPayload('bonds'));
  respond(p,'data/crypto.json',assetPayload('crypto'));
  await settle();
  assert.equal(p.node('#view-crypto').style.display,'block');
  assert.equal((p.node('#crypto-content').innerHTML.match(/<article /g)||[]).length,2);
  assert.match(p.node('#crypto-content').innerHTML,/Bitcoin/);
  assert.match(p.node('#crypto-content').innerHTML,/Ethereum/);
  assert.match(p.node('#crypto-content').innerHTML,/USD \/ BTC/);
  p.go('#bonds');
  assert.match(p.node('#bonds-rates').innerHTML,/Rates unavailable/);
  assert.equal(p.node('#view-crypto').style.display,'none');
  p.go('#home');
  assert.match(p.node('#home-crypto-summary').innerHTML,/Bitcoin.*Ethereum/s);
  assert.match(p.node('#home-rates-summary').innerHTML,/Unavailable/);
});


test('bad crypto or bond batches fail independently; current UTC and US bars are rejected', async () => {
  for (const kind of ['crypto']) for (const error of ['future','missing','unit','negative']) {
    const p=page(`#${kind}`), data=assetPayload(kind), items=data[kind==='crypto'?'assets':'bonds'];
    if (error==='future') items.at(-1).history.at(-1).date='2026-11-18';
    if (error==='missing') items.pop();
    if (error==='unit') items[0].unit='wrong';
    if (error==='negative') items[0].history[0].close=-1;
    respond(p,`data/${kind}.json`,data);
    respond(p,'data/results.json',payload('KOREA','KRW'));
    await settle();
    assert.match(p.node(`#${kind}-content`).innerHTML,/data is unavailable/);
    p.go('#KOSPImatches'); assert.match(p.node('#rows').innerHTML,/KOREA/);
  }
});

test('Japan and Hong Kong match routes retain local currencies and independent loading', async () => {
  const p=page('#JapanMatches');
  respond(p,'data/results-hk.json',payload('0005.HK','HKD'));
  respond(p,'data/results-japan.json',payload('285A.T','JPY'));
  await settle();
  assert.equal(p.node('#matches-title').textContent,'Japan Matches.');
  assert.match(p.node('#matches-subtitle').textContent,/Nikkei 225/);
  assert.match(p.node('#rows').innerHTML,/¥/);
  assert.match(p.node('#prices-body').innerHTML,/>100.25</);
  assert.doesNotMatch(p.node('#rows').innerHTML,/0005.HK/);
  p.go('#HKmatches');
  assert.equal(p.node('#matches-title').textContent,'Hong Kong Matches.');
  assert.match(p.node('#rows').innerHTML,/HK\$/);
  assert.match(p.node('#prices-body').innerHTML,/>100.25</);
  assert.doesNotMatch(p.node('#prices-body').innerHTML,/HK\$/);
});

test('chart indicators start off; input applies SMA immediately without a submit', async () => {
  const p=page('#fx'); respond(p,'data/fx.json',fxPayload()); await settle();
  assert.doesNotMatch(p.node('#fx-content').innerHTML,/SMA 20|Filter rule|Support<\/span>/);
  assert.equal(p.evaluate('fxDashboard.settings.averages'),false);
  assert.equal(p.evaluate('fxDashboard.settings.bands'),false);
  assert.equal(p.evaluate('fxDashboard.settings.filter'),false);
  for (const [key,value] of Object.entries({fast:10,slow:50,channel:20,x:1,y:0.5,lookback:20,hold:0,mode:'running','hold-mode':'minimum'})) p.node(`#fx-${key}`).value=String(value);
  for (const key of ['neutral','averages','bands','filter']) p.node(`#fx-${key}`).checked=key==='averages';
  p.node('#fx-controls').handlers.input();
  assert.match(p.node('#fx-content').innerHTML,/SMA 10/);
  assert.doesNotMatch(p.node('#fx-content').innerHTML,/<span>Filter rule<\/span>/);
  assert.equal(p.evaluate('commoditiesDashboard.settings.averages'),false);
  p.node('#fx-fast').value='';p.node('#fx-controls').handlers.input();
  assert.equal(p.evaluate('fxDashboard.settings.fast'),10);
  assert.ok(p.node('#fx-error').textContent);
});

test('chart ranges are independent, support MAX and keep daily indicator prehistory', async () => {
  const p=page('#fx');respond(p,'data/fx.json',fxPayload());await settle();
  p.evaluate('fxDashboard.selections.set("USD",{range:"dates",start:"2026-11-09",end:"2026-11-10",days:90}); fxDashboard.settings.averages=true; fxDashboard.render()');
  assert.equal(p.evaluate('fxDashboard.rendered.get("USD").history.length'),2);
  assert.equal(p.evaluate('fxDashboard.rendered.get("EUR").history.length'),30);
  assert.equal(p.evaluate('fxDashboard.rendered.get("USD").history[0].fast'),1011.5);
  assert.equal(p.evaluate('fxDashboard.window(fxDashboard.state.data.pairs[0].history,"MAX").length'),30);
  assert.match(p.node('#fx-content').innerHTML,/id="fx-USD-range"/);
  assert.match(p.node('#fx-content').innerHTML,/id="fx-EUR-range"/);
  assert.equal(p.evaluate('fxDashboard.rendered.get("USD").history.at(-1).date'),'2026-11-10');
});


function ratePayload(p) {
  return p.evaluate(`bondRateSpecs.map(([code,name,country,lagDays])=>({code,name,country,lagDays,unit:'Percent',
    status:'current',fetchedAt:'2026-11-18T21:02:00+09:00',asOf:new Date(Date.parse('2026-11-18')-lagDays*86400000).toISOString().slice(0,10),
    history:[{date:new Date(Date.parse('2026-11-17')-lagDays*86400000).toISOString().slice(0,10),close:3},
             {date:new Date(Date.parse('2026-11-18')-lagDays*86400000).toISOString().slice(0,10),close:code==='ffr-upper'?3.25:3.025}]}))`);
}

test('bond rates and Home show percent levels, bp changes and a correctly paired Fed target range',async()=>{
  const p=page('#bonds'),data=assetPayload('bonds');data.rates=ratePayload(p);
  respond(p,'data/bonds.json',data);await settle();
  const html=p.node('#bonds-rates').innerHTML;
  assert.match(html,/BOK base rate/);assert.match(html,/US 30Y/);assert.match(html,/Korea 20Y/);
  assert.match(html,/3\.025%/);assert.match(html,/\+2\.5 bp/);
  assert.match(html,/3\.03–3\.25%/);assert.match(html,/2026-11-16/);
  assert.doesNotMatch(p.node('#bonds-rates').innerHTML,/Total return/);
  p.go('#home');
  assert.match(p.node('#home-rates-summary').innerHTML,/Fed target range/);
  assert.match(p.node('#home-rates-summary').innerHTML,/Korea 10Y/);
  assert.match(p.node('#home-rates-summary').innerHTML,/US 10Y/);
  assert.doesNotMatch(p.node('#home-rates-summary').innerHTML,/Korea 3Y|US 2Y|US 30Y|<svg/);
  p.evaluate('renderHomeSummary()');
  assert.match(p.node('#home-rates-summary').innerHTML,/3\.025%/);
});

test('rate source outages and unpaired target dates remain explicit',async()=>{
  const p=page('#bonds'),data=assetPayload('bonds');data.rates=ratePayload(p);
  data.rates[0].status='stale';data.rates[1]={...data.rates[1],history:[],asOf:null,fetchedAt:null,status:'unavailable'};
  const upper=data.rates[8];upper.history.pop();upper.asOf=upper.history.at(-1).date;
  respond(p,'data/bonds.json',data);await settle();
  assert.match(p.node('#bonds-rates').innerHTML,/Delayed/);
  assert.match(p.node('#bonds-rates').innerHTML,/Unavailable \/ dates differ/);
  assert.doesNotMatch(p.node('#bonds-rates').innerHTML,/Total return/);
  p.go('#home');assert.match(p.node('#home-rates-summary').innerHTML,/Delayed/);
});

test('rate validation rejects invalid observations and retired index-only payloads',async()=>{
  for(const kind of ['future','unit','inverted','missing','nan']) {
    const p=page('#bonds'),data=assetPayload('bonds');data.rates=ratePayload(p);
    if(kind==='future') data.rates[10].history.at(-1).date='2026-11-18';
    if(kind==='unit') data.rates[0].unit='Basis points';
    if(kind==='inverted') data.rates[7].history.at(-1).close=9;
    if(kind==='missing') data.rates.pop();
    if(kind==='nan') data.rates[0].history.at(-1).close=NaN;
    respond(p,'data/bonds.json',data);await settle();
    assert.match(p.node('#bonds-rates').innerHTML,/Rates unavailable/);
  }
  const p=page('#bonds');respond(p,'data/bonds.json',assetPayload('bonds'));await settle();
  assert.doesNotMatch(p.node('#bonds-rates').innerHTML,/Total return/);
  assert.match(p.node('#bonds-rates').innerHTML,/unavailable/i);
});

test('the real published bond payload passes browser validation and renders its rate dates',async()=>{
  const p=page('#bonds'),data=JSON.parse(fs.readFileSync(path.join(__dirname,'../data/bonds.json'),'utf8'));
  respond(p,'data/bonds.json',data);await settle();
  if (data.schemaVersion!==2) { assert.equal(p.evaluate('bondsDashboard.state.error'),true); return; }
  assert.equal(p.evaluate('bondsDashboard.state.error'),undefined);
  for (const item of data.rates || []) if(item.asOf) assert.ok(p.node('#bonds-rates').innerHTML.includes(item.asOf));
});


test('chart endpoints include newer quotes, replace same-day buckets and leave historical data intact',()=>{
  const p=page('#fx');
  const base={history:[{date:'2026-12-07',close:100},{date:'2026-12-08',close:110}],quote:{value:115,date:'2026-12-08',observedAt:'2026-12-09T07:00:00+09:00'}};
  const rows=p.evaluate(`chartHistory(${JSON.stringify(base)})`);
  assert.equal(rows.length,2);assert.equal(rows.at(-1).close,115);assert.equal(rows.at(-1).snapshot,true);
  assert.equal(base.history.at(-1).close,110);
  base.quote.date='2026-12-09';
  assert.equal(p.evaluate(`chartHistory(${JSON.stringify(base)}).length`),3);
  base.quote.date='2026-12-06';
  assert.equal(p.evaluate(`chartHistory(${JSON.stringify(base)}).at(-1).close`),110);
});

test('Home keeps only requested highlights while full subpages retain coverage',async()=>{
  const p=page('#home');
  for(const [name,data] of [['fx',fxPayload()],['commodities',commoditiesPayload()],['metrics',metricsPayload()]]) respond(p,`data/${name}.json`,data);
  await settle();
  assert.equal((p.node('#home-fx-summary').innerHTML.match(/class="home-quote"/g)||[]).length,2);
  assert.equal((p.node('#home-commodities-summary').innerHTML.match(/class="home-quote"/g)||[]).length,2);
  assert.equal((p.node('#home-metrics-summary').innerHTML.match(/class="home-quote"/g)||[]).length,1);
  p.go('#fx');assert.equal((p.node('#fx-content').innerHTML.match(/<article /g)||[]).length,8);
  p.go('#metrics');assert.equal((p.node('#metrics-content').innerHTML.match(/<article /g)||[]).length,5);
});

test('Home omits redundant footers and chart settings follow the charts', () => {
  const html = fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
  assert.doesNotMatch(html,/dashboard-status|home-[a-z]+-status/);
  assert.match(html,/07:00 US .*21:00 All markets/);
  for (const name of ['indices','fx','commodities','crypto']) {
    const chart = html.indexOf('id="' + name + '-content"');
    assert.ok(chart > 0 && chart < html.indexOf('id="' + name + '-controls"'));
  }
});

test('quick ranges and the full menu share one selection per chart', async () => {
  const p = page('#fx');
  respond(p,'data/fx.json',fxPayload());
  await settle();
  const {innerHTML,handlers} = p.node('#fx-content');
  assert.match(innerHTML,/data-preset="1M" aria-pressed="true".*data-preset="6M".*data-preset="1Y"/);
  const controls = {
    dataset:{code:'USD'}, querySelector:p.node, querySelectorAll:() => buttons,
    closest:() => ({querySelector:p.node})
  };
  const buttons = ['1M','6M','1Y'].map(preset => ({
    dataset:{preset}, closest:() => controls, setAttribute(name,value) {this[name]=value;}
  }));
  const select = p.node('[data-field="range"]');
  select.closest = () => controls;
  select.dataset = {field:'range'};
  for (const button of buttons) {
    handlers.click({target:button});
    assert.equal(select.value,button.dataset.preset);
    assert.equal(p.evaluate('fxDashboard.selections.get("USD").range'),select.value);
    assert.equal(button['aria-pressed'],'true');
    assert.equal(p.evaluate('fxDashboard.selection(fxDashboard.state.data.pairs[1]).range'),'1M');
  }
  select.value = 'MAX';
  handlers.change({target:select});
  assert.equal(p.node('.range-more span').textContent,'MAX');
  assert.ok(buttons.every(b => b['aria-pressed'] === 'false'));
  handlers.click({target:buttons[0]});
  assert.equal(p.node('.range-more span').textContent,'');
});

function sectorFixture(p) {
  const data = {schemaVersion:1, priceBasis:'rebased-close',generatedAt:'2026-12-29T21:01:00+09:00',markets:{}};
  for (const [country,spec] of Object.entries(p.evaluate('sectorMarkets'))) {
    const funds = {};
    spec.funds.forEach(([code],i) => {
      funds[code] = [100, i===0 ? 80 : 100, [88,94,98,92,90,87,82,81,85,90,90][i]];
    });
    data.markets[country] = {status:'current',dates:['2026-04-02','2026-12-01','2026-12-29'],
      benchmark:[100,100,90], funds};
  }
  return data;
}

test('Sector charts share the calendar, benchmark path and full vertical scale within each market',async()=>{
  const p=page('#sectors/XLC'), data=sectorFixture(p);
  data.markets.KR.benchmark=[100,100,135];
  respond(p,'data/sectors.json',data);await settle();
  const html=p.node('#sectors-content').innerHTML;
  assert.equal((html.match(/<article /g)||[]).length,22);
  assert.equal((html.match(/<polyline /g)||[]).length,44);
  assert.equal((html.match(/stroke-dasharray/g)||[]).length,22);
  assert.equal(p.node('#nav-sectors')['aria-current'],'page');
  assert.equal(p.node('#sectors-card-XLC').scrolls,1);
  assert.equal((html.match(/data-preset="6M" aria-pressed="true"/g)||[]).length,2);
  assert.equal(p.evaluate('[indicesDashboard,fxDashboard,commoditiesDashboard,cryptoDashboard,metricsDashboard].every(d=>d.range==="1M")'),true);
  assert.match(html,/\+10.00%.*sector-up">\+20.00 pp/s);
  const paths = [...html.matchAll(/<polyline [^>]*stroke-dasharray[^>]*points="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(paths.slice(0,11)).size,1);
  assert.equal(new Set(paths.slice(11)).size,1);
  assert.notEqual(paths[0],paths[11]);
  assert.match(html,/0%<\/text>/);
  const chart = code => p.evaluate(`sectorDashboard.rendered.get("${code}")`);
  const {history,view} = chart('XLC');
  assert.equal(history[0].close,0);
  assert.equal(history[0].benchmark,0);
  assert.equal(history.at(-1).benchmark.toFixed(2),'-10.00');
  assert.equal(history.at(-1).relative.toFixed(2),'20.00');
  assert.ok(view.axis.low < -19 && view.axis.high > 10);
  assert.ok(chart('315270').view.axis.high > 35);
  assert.match(p.evaluate('sectorDashboard.table(...Object.values(sectorDashboard.rendered.get("XLC")))'),/S&amp;P 500 \(%\).*Difference \(pp\).*10.00.*-10.00.*20.00/s);
  p.evaluate('sectorDashboard.selections.set("US",{range:"MAX",days:30,start:"2026-04-02",end:"2026-12-29"}); sectorDashboard.render()');
  assert.match(p.node('#sectors-content').innerHTML,/-12.00%.*sector-down">-2.00 pp/s);
  assert.equal(chart('XLY').history.length,3);
  assert.equal(chart('XLC').history.length,3);
  assert.ok(chart('XLY').view.axis.low < -20);
  assert.equal(chart('315270').history.length,2);
  assert.doesNotMatch(html,/NaN|undefined|Infinity/);
});

test('Sector plots grow together only when the market range compresses typical moves',async()=>{
  const p=page('#sectors'),data=sectorFixture(p);
  for (const market of Object.values(data.markets)) {
    for (const series of Object.values(market.funds)) series.splice(0,3,100,100,110);
  }
  // The same ETF moves span half the Korean range but only a third of the US range.
  data.markets.US.funds.XLE[2]=120;
  respond(p,'data/sectors.json',data);await settle();
  for (const [width,base] of [[1200,255],[390,197]]) {
    p.evaluate(`window.innerWidth=${width};sectorDashboard.render()`);
    const heights=[...p.node('#sectors-content').innerHTML.matchAll(/viewBox="0 0 \d+ (\d+)"/g)].map(m=>Number(m[1]));
    assert.equal(heights.length,22);
    assert.equal(new Set(heights.slice(0,11)).size,1);
    assert.ok(heights[0]>base && heights[0]<base*1.6);
    assert.ok(heights.slice(11).every(h=>h===base));
  }
  assert.equal(p.evaluate('sectorAxis([[{close:0,benchmark:0}]]).heightScale'),1);
  assert.equal(p.evaluate('sectorAxis([[{close:1,benchmark:100}]]).heightScale'),1.6);
  assert.equal(p.evaluate('sectorAxis([[{close:10,benchmark:-10}]]).heightScale'),1);
});

test('Home ranks the full market, keeps ties and transfers the shared range',async()=>{
  const p=page('#home'),data=sectorFixture(p);
  data.markets.KR.status='stale';
  respond(p,'data/sectors.json',data);await settle();
  const cards=()=>p.node('#sector-leaders').innerHTML;
  const codes=()=>[...cards().matchAll(/data-sector="([^"]+)"/g)].map(x=>x[1]);
  assert.equal((cards().match(/<article /g)||[]).length,4);
  assert.match(p.node('#sector-period').innerHTML,/data-preset="6M" aria-pressed="true"/);
  assert.equal(codes().length,20);
  assert.deepEqual(codes().slice(0,10),['XLC','XLP','XLY','XLE','XLF','XLB','XLI','XLRE','XLV','XLU']);
  assert.match(cards(),/Delayed.*KR Top 5/s);
  assert.equal((cards().match(/class="sector-benchmark"/g)||[]).length,2);
  assert.match(cards(),/S&P 500 <strong>-10.00%<\/strong>/);
  assert.match(cards(),/XLP<\/small>.*sector-down">-2.00%<\/strong>\s*<small>\+8.00 pp/s);
  assert.match(cards(),/sector-up">\+10.00%<\/strong>\s*<small>\+20.00 pp/);
  p.evaluate('sectorDashboard.selections.set("summary",{range:"MAX",days:30});sectorDashboard.renderSummary()');
  assert.deepEqual(codes().slice(0,3),['XLP','XLY','XLE']);
  p.node('#sector-leaders').handlers.click({target:{closest:()=>({dataset:{sector:'XLY',market:'US'}})}});
  p.go('#sectors/XLY');
  assert.equal(p.evaluate('sectorDashboard.rendered.get("XLY").history.length'),3);
  p.evaluate('sectorDashboard.selections.set("summary",{range:"dates",start:"2026-12-25",end:"2026-12-29"})');
  p.go('#home');
  assert.match(cards(),/Need two sessions/);
  assert.equal(codes().length,0);
});

test('Top and bottom five remain full and disjoint even with one laggard or all ties',async()=>{
  const p=page('#home'),data=sectorFixture(p);
  for (const [i,series] of Object.values(data.markets.US.funds).entries()) {
    series[1]=100;
    series[2]=i===0 ? 89 : 90+i;
  }
  for (const series of Object.values(data.markets.KR.funds)) {
    series[1]=100;
    series[2]=90;
  }
  respond(p,'data/sectors.json',data);await settle();
  const cards=p.node('#sector-leaders').innerHTML.split('<article').slice(1);
  assert.deepEqual(cards.map(c=>(c.match(/data-sector=/g)||[]).length),[5,5,5,5]);
  assert.match(cards[1],/US Bottom 5.*sector-down">-11.00%.*-1.00 pp.*sector-down">-9.00%.*\+1.00 pp/s);
  assert.equal((cards[1].match(/class="sector-down"/g)||[]).length,5);
  assert.equal(new Set([...cards.join('').matchAll(/data-sector="([^"]+)"/g)].map(m=>m[1])).size,20);
  assert.equal(((cards[2]+cards[3]).match(/sector-down">-10.00%<\/strong>\s*<small>0.00 pp/g)||[]).length,10);
});

test('Invalid sector data is unavailable',async()=>{
  const q=page('#home'),bad=sectorFixture(q);
  bad.markets.KR.funds['139260'].pop();
  respond(q,'data/sectors.json',bad);await settle();
  assert.match(q.node('#sector-leaders').textContent,/unavailable/);
  const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
  assert.match(source,/class="equity-tabs".*id="nav-equities".*id="nav-downside".*id="nav-indices".*id="nav-sectors".*id="nav-fx"/s);
});
