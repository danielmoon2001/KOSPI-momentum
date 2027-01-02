// Fixed order on the detail page. Only Home sorts the selected period's results.
const sectorMarkets = {
  US: {name:'United States', benchmark:'S&P 500', family:'SPDR', funds:[
    ['XLC','Communication Services'],['XLY','Consumer Discretionary'],['XLP','Consumer Staples'],
    ['XLE','Energy'],['XLF','Financials'],['XLV','Health Care'],['XLI','Industrials'],
    ['XLB','Materials'],['XLRE','Real Estate'],['XLK','Technology'],['XLU','Utilities']
  ]},
  KR: {name:'Korea', benchmark:'KOSPI 200', family:'TIGER 200', funds:[
    ['315270','커뮤니케이션서비스'],['139290','경기소비재'],['227560','생활소비재'],
    ['139250','에너지화학'],['139270','금융'],['227540','헬스케어'],['227550','산업재'],
    ['139240','철강소재'],['139220','건설'],['139260','IT'],['139230','중공업']
  ]}
};

function prepareSectors(data) {
  if (data.schemaVersion !== 1 || data.priceBasis !== 'rebased-close' || !Number.isFinite(Date.parse(data.generatedAt)))
    throw new Error('Invalid sector snapshot');
  const items = [];
  for (const [country, spec] of Object.entries(sectorMarkets)) {
    const {dates,benchmark,funds,status} = data.markets[country];
    const valid = a => Array.isArray(a) && a.length === dates.length && a.every(x => Number.isFinite(x) && x > 0);
    if (!['current','stale'].includes(status) || !Array.isArray(dates) || dates.length < 2
        || !dates.every((d,i) => historyDate(d) && (!i || d > dates[i-1])) || !valid(benchmark))
      throw new Error('Invalid sector benchmark');
    for (const [code,name] of spec.funds) {
      if (!valid(funds[code])) throw new Error('Invalid sector history');
      const history = dates.map((date,i) => ({date,close:funds[code][i],benchmark:benchmark[i]}));
      items.push({country, code, name, history});
    }
  }
  data.items = items;
}

function sectorReturn(point, base) {
  const close = 100 * (point.close / base.close - 1);
  const benchmark = 100 * (point.benchmark / base.benchmark - 1);
  const relative = close - benchmark;
  return {date:point.date, close, benchmark, relative:Math.abs(relative) < 1e-9 ? 0 : relative};
}

// Include every session and the benchmark, even if it sits outside the ETF range.
function sectorAxis(histories) {
  let min = 0, max = 0;
  const swings = [];
  for (const history of histories) {
    let fundLow = 0, fundHigh = 0;
    for (const {close,benchmark} of history) {
      fundLow = Math.min(fundLow,close);
      fundHigh = Math.max(fundHigh,close);
      min = Math.min(min,benchmark);
      max = Math.max(max,benchmark);
    }
    min = Math.min(min,fundLow);
    max = Math.max(max,fundHigh);
    swings.push(fundHigh - fundLow);
  }
  if (min === max) return {low:-1,high:1,ticks:[-1,-0.5,0,0.5,1],heightScale:1};
  const span = max - min;
  // Match the typical movement in the original Korean 6M plots. Grow the
  // whole market together when an extreme series flattens the other lines.
  swings.sort((a,b) => a-b);
  const median = swings[Math.floor(swings.length / 2)];
  const heightScale = median ? Math.min(1.6, Math.max(1, 0.46 * span / median)) : 1;
  const target = span / (4 * heightScale);
  const magnitude = 10 ** Math.floor(Math.log10(target));
  const step = [1,2,2.5,5,10].map(n => n * magnitude).find(n => n >= target);
  const low = min - span * 0.06, high = max + span * 0.06;
  const ticks = [];
  for (let i = Math.ceil(low/step); i <= Math.floor(high/step); i++) {
    ticks.push(Number((i*step).toPrecision(8)));
  }
  return {low,high,ticks,heightScale};
}

const sectorDelta = n => (n > 0 ? '+' : '') + n.toFixed(2) + ' pp';

const sectorTone = value => value > 0 ? 'sector-up' : value < 0 ? 'sector-down' : '';
const shortSectorNames = {
  XLC:'Comms', XLY:'Discretionary', XLP:'Staples', '315270':'커뮤니케이션'
};

class SectorDashboard extends HistoryDashboard {
  constructor(config) {
    super(config);
    this.range = '6M';
  }

  period(item, selection) {
    const rows = this.window(item.history, selection.range, selection);
    return rows.length < 2 ? [] : rows;
  }

  market(country) {
    const items = this.state.data.items.filter(item => item.country === country);
    // Validation guarantees one calendar across the entire market.
    return {code:country,history:items[0].history,items};
  }

  marketCharts(market) {
    const selection = this.selection(market);
    const histories = market.items.map(item => {
      const rows = this.period(item,selection);
      return rows.map(point => sectorReturn(point,rows[0]));
    });
    if (!histories[0].length) {
      for (const item of market.items) this.rendered.delete(item.code);
      return '<p class="fx-muted">Need two sessions.</p>';
    }
    const view = {benchmark:sectorMarkets[market.code].benchmark, valueLabel:'ETF (%)',
      unitLabel:'Return since '+histories[0][0].date, axis:sectorAxis(histories), prefix:'', scale:1, decimals:2};
    return market.items.map((item,i) => `
      <article class="fx-panel fx-pair" id="sectors-card-${item.code}" tabindex="-1">
        <div class="sector-heading"><h3>${item.name}</h3><span>${item.code}</span></div>
        ${this.cardBody(item,histories[i],view)}
      </article>`).join('');
  }

  bindChartRanges(content) {
    this.bindRanges(content, country => this.market(country), (market,controls) => {
      controls.closest('.sector-group').querySelector('.fx-pairs').innerHTML = this.marketCharts(market);
    });
  }

  cardBody(item, history, view) {
    const {close,relative,date} = history.at(-1);
    this.rendered.set(item.code,{history,view});
    return `<div class="sector-result" aria-live="polite">
        <strong>${historyPercent(close)}</strong>
        <span class="${sectorTone(relative)}">${sectorDelta(relative)}</span>
      </div>
      ${this.chart(history,view)}
      <details class="fx-details" data-history="${item.code}">
        <summary class="sector-table-toggle">${history[0].date} – ${date}</summary>
        <div class="history-table"></div>
      </details>`;
  }

  render() {
    const {data,loading} = this.state;
    const content = this.node('content');
    if (!data) {
      $('#asof').textContent = loading ? 'Loading…' : 'Sectors unavailable';
      content.innerHTML = `<p class="empty-state">${loading ? 'Loading sectors…' : 'Sector data unavailable.'}</p>`;
      return;
    }
    $('#asof').textContent = `Updated ${formatUpdated(data.generatedAt,true)}`;
    content.innerHTML = Object.entries(sectorMarkets).map(([country,spec]) => {
      const market = this.market(country);
      return `<section class="sector-group" tabindex="-1" id="sectors-card-${country}">
        <div class="sector-toolbar">
          <h2 class="history-group-title">${spec.name}</h2>
          ${this.rangeControls(market)}
        </div>
        <p class="fx-muted">${spec.family} · ${market.history.at(-1).date}${data.markets[country].status === 'stale' ? ' · Delayed' : ''}</p>
        <div class="fx-pairs">${this.marketCharts(market)}</div>
        </section>`;
    }).join('');
  }

  summaryCards(country) {
    const data = this.state.data, spec = sectorMarkets[country];
    const selection = this.selection(this.summary);
    const scores = [];
    let asOf;
    for (const item of data.items.filter(p => p.country === country)) {
      const rows = this.period(item,selection);
      if (!rows.length) continue;
      asOf = rows.at(-1).date;
      scores.push({...sectorReturn(rows.at(-1),rows[0]), item});
    }
    const delayed = data.markets[country].status === 'stale';
    // Both ends of one stable ordering keep the groups disjoint even with ties.
    scores.sort((a,b) => b.relative - a.relative);
    const groups = [['Top',scores.slice(0,5)], ['Bottom',scores.slice(-5).reverse()]];
    const cards = groups.map(([label,entries]) => `<article class="dashboard-card sector-card">
      <a class="home-section-link" data-market="${country}" href="#sectors/${country}" title="vs ${spec.benchmark}${asOf ? ' · '+asOf : ''}">
        <h2>${country} ${label} 5</h2><span aria-hidden="true">↗</span>
      </a>
      <ul class="home-quotes">${entries.map(({item,relative,close}) => `<li>
        <a data-market="${country}" data-sector="${item.code}" href="#sectors/${item.code}" title="${item.name} · vs ${spec.benchmark}">
          <span>${shortSectorNames[item.code] || item.name}<small>${item.code}</small></span>
          <span><strong class="${sectorTone(close)}">${historyPercent(close)}</strong>
          <small>${sectorDelta(relative)}</small></span>
        </a></li>`).join('') || '<li class="home-empty">Need two sessions.</li>'}</ul>
    </article>`).join('');
    return `<section class="sector-summary" aria-label="${spec.name}">
      <p class="sector-benchmark">${spec.benchmark} <strong>${historyPercent(scores[0]?.benchmark)}</strong>${delayed ? ' · Delayed · '+data.markets[country].dates.at(-1) : ''}</p>
      ${cards}
    </section>`;
  }

  renderSummary() {
    const {data,loading} = this.state;
    const cards = $('#sector-leaders');
    if (!data) {
      cards.textContent = loading ? 'Loading sectors…' : 'Sector data unavailable.';
      return;
    }
    if (!this.summary) {
      const dates = Object.values(data.markets).flatMap(m => [m.dates[0],m.dates.at(-1)]).sort();
      this.summary = {code:'summary',history:[{date:dates[0]},{date:dates.at(-1)}]};
      $('#sector-period').innerHTML = this.rangeControls(this.summary);
    }
    cards.innerHTML = this.summaryCards('US') + this.summaryCards('KR');
  }

  init() {
    this.bindRanges($('#sector-period'),() => this.summary, () => this.renderSummary());
    $('#sector-leaders').addEventListener('click', event => {
      const link = event.target.closest('[data-market]');
      if (!link) return;
      const market = this.market(link.dataset.market);
      const selection = this.selection(this.summary);
      const rows = this.period(market,selection);
      if (rows.length) this.selections.set(market.code,{...selection,start:rows[0].date,end:rows.at(-1).date});
    });
    super.init();
  }
}

const sectorDashboard = new SectorDashboard({
  id:'sectors', label:'Sectors', file:'data/sectors.json', technical:false, absoluteChanges:true,
  tableNoun:'returns', validate:prepareSectors, items:data => data.items
});
