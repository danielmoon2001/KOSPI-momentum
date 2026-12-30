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
  const relative = close - 100 * (point.benchmark / base.benchmark - 1);
  return {date:point.date, close, relative:Math.abs(relative) < 1e-9 ? 0 : relative};
}

const sectorDelta = n => (n > 0 ? '+' : '') + n.toFixed(2) + ' pp';

class SectorDashboard extends HistoryDashboard {
  period(item, selection) {
    const rows = this.window(item.history, selection.range, selection);
    return rows.length < 2 ? [] : rows;
  }

  cardBody(item) {
    const rows = this.period(item, this.selection(item));
    if (!rows.length) return '<p class="fx-muted">Select at least two trading sessions.</p>';
    const history = rows.map(p => sectorReturn(p,rows[0]));
    const {close,relative,date} = history.at(-1);
    const view = {relative:sectorMarkets[item.country].benchmark, valueLabel:'ETF (%)', unitLabel:'Return since '+history[0].date,
      prefix:'', scale:1, decimals:2};
    this.rendered.set(item.code,{history,view});
    const badge = relative === 0 ? '' : relative > 0
      ? '<span class="sector-up">Outperforming</span>' : '<span class="sector-down">Underperforming</span>';
    return `<div class="sector-result" aria-live="polite">
        <strong>${historyPercent(close)}</strong>
        <span>${sectorDelta(relative)}</span>${badge}
      </div>
      ${this.chart(history,view)}
      <details class="fx-details" data-history="${item.code}">
        <summary class="sector-table-toggle">${history[0].date} – ${date} · Details</summary>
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
      const market = data.markets[country];
      return `<section class="sector-group" tabindex="-1" id="sectors-card-${country}">
        <h2 class="history-group-title">${spec.name}</h2>
        <p class="fx-muted">${spec.family} · vs ${spec.benchmark} · ${market.dates.at(-1)}${market.status === 'stale' ? ' · Delayed' : ''}</p>
        <div class="fx-pairs">${data.items.filter(p => p.country === country).map(item => `
          <article class="fx-panel fx-pair" id="sectors-card-${item.code}" tabindex="-1">
            <div class="sector-heading"><h3>${item.name}</h3><span>${item.code}</span></div>
            ${this.rangeControls(item)}
            <div class="history-body">${this.cardBody(item)}</div>
          </article>`).join('')}</div>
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
    return [1,-1].map(sign => {
      const winners = sign === 1;
      const top = scores.filter(p => sign*p.relative > 0)
        .sort((a,b) => sign*(b.relative-a.relative)).slice(0,3);
      return `<article class="dashboard-card sector-card">
        <a class="home-section-link" href="#sectors/${country}"><h2>${country} ${winners ? 'winners' : 'losers'}</h2><span aria-hidden="true">↗</span></a>
        <p class="sector-asof">vs ${spec.benchmark}${asOf ? ' · '+asOf : ''}${delayed ? ' · Delayed' : ''}</p>
        <ul class="home-quotes">${top.map(({item,relative,close}) => `<li>
          <a data-sector="${item.code}" href="#sectors/${item.code}">
            <span>${item.name} <small>${item.code}</small></span>
            <span><strong class="${winners ? 'sector-up' : 'sector-down'}">${sectorDelta(relative)}</strong>
            <small>ETF ${historyPercent(close)}</small></span>
          </a></li>`).join('') || `<li class="home-empty">${scores.length ? 'None this period' : 'Select at least two sessions.'}</li>`}</ul>
      </article>`;
    }).join('');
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
      const link = event.target.closest('[data-sector]');
      if (!link) return;
      const item = this.state.data.items.find(p => p.code === link.dataset.sector);
      const selection = this.selection(this.summary);
      const rows = this.period(item,selection);
      this.selections.set(item.code,{...selection,start:rows[0].date,end:rows.at(-1).date});
    });
    super.init();
  }
}

const sectorDashboard = new SectorDashboard({
  id:'sectors', label:'Sectors', file:'data/sectors.json', technical:false, absoluteChanges:true,
  tableNoun:'returns', validate:prepareSectors, items:data => data.items
});
