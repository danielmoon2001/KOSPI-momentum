// Compact, read-only summaries of the same payloads used by each subpage.
// Never use a chart's selected range/settings to decide the latest summary value.
function homeRow(label, value, change = '—', detail = '', href = '', id = '') {
  const name = href ? `<a href="${escapeHTML(href)}">${escapeHTML(label)}</a>` : escapeHTML(label);
  return `<li class="home-quote"${id ? ` id="${escapeHTML(id)}" tabindex="-1"` : ''}><span class="home-quote-label">${name}<small>${escapeHTML(detail)}</small></span>
    <strong>${escapeHTML(value)}</strong><span class="home-change">${escapeHTML(change)}</span></li>`;
}

function homeHistoryRows(dashboard, selections) {
  const {data,loading} = dashboard.state;
  if (!data) return `<li class="home-empty">${loading ? 'Loading…' : 'Unavailable'}</li>`;
  const items = dashboard.config.items(data);
  return selections.map(([code,label,unit]) => {
    const item = items.find(p => p.code === code);
    const href = `#${dashboard.config.id}/${code}`;
    if (item?.quote) {
      const view = dashboard.config.describe(item), quote = item.quote;
      return homeRow(label,quote.value == null ? '—' : `${view.prefix}${historyNumber(quote.value * view.scale,view.decimals)}${view.suffix || ''}`,
        '',`${unit} · ${assetQuoteText(quote)}`,href);
    }
    if (dashboard.config.id === 'fx' && code === 'USD' && data.morningQuote) {
      const quote = data.morningQuote;
      return homeRow(label,quote.value == null ? '—' : `₩${historyNumber(quote.value,2)}`,'',morningFXText(quote),href);
    }
    if (!item || item.status === 'unavailable' || !item.history.length) return homeRow(label,'—','', 'Unavailable',href);
    const view = dashboard.config.describe(item), last = item.history.at(-1), previous = item.history.at(-2);
    const value = `${view.prefix}${historyNumber(last.close * view.scale,view.decimals)}${view.suffix || ''}`;
    let change = '—';
    if (previous && dashboard.config.absoluteChanges) {
      const delta = (last.close - previous.close) * view.scale;
      change = `${delta >= 0 ? '+' : ''}${historyNumber(delta,view.decimals)}${view.deltaSuffix || ''}`;
    } else if (previous && previous.close > 0 && last.close > 0) {
      change = historyPercent((last.close / previous.close - 1) * 100);
    }
    const detail = `${unit} · ${last.date}${item.status === 'stale' ? ' · Delayed' : ''}`;
    return homeRow(label,value,change,detail,href);
  }).join('');
}

function renderHomeEquities(entries, tracker, down = false) {
  const section = down ? 'downside' : 'equities';
  const trackingSection = down ? 'downside-tracking' : 'tracking';
  const trackingRoute = down ? '#downside/tracking' : '#tracking';
  const equitySnapshots = Object.values(entries).map(entry => entry.data?.snapshotAt).filter(Boolean);
  $(`#home-${section}-status`).textContent = equitySnapshots.length === 4 && equitySnapshots.every(stamp => stamp === equitySnapshots[0])
    ? `Snapshot ${formatSnapshot(equitySnapshots[0])}`
    : 'US: 7 AM KST · Asia: 9 PM KST · Dates shown per market';
  $(`#home-${section}-summary`).innerHTML = Object.entries(markets).map(([key,market]) => {
    const entry = entries[key];
    return homeRow(market.name,entry.data ? String(entry.data.stocks.length) : '—','',
      entry.data ? `Matches · ${entry.data.asOf}` : entry.loading ? 'Loading…' : 'Unavailable',down ? `#downside/${key}` : market.route);
  }).join('');
  const tracked = tracker.data ? visibleEpisodes(tracker.data) : null;
  $(`#home-${trackingSection}-summary`).innerHTML = tracked
    ? homeRow('Tracking',String(tracked.filter(p => p.status === 'active').length),'Active','All four markets',trackingRoute)
      + homeRow(down ? 'First rebound' : 'First down day',String(tracked.filter(p => p.status === 'ended').length),'Ended','Current market sessions',trackingRoute)
    : homeRow('Tracking','—','',tracker.loading ? 'Loading…' : 'Unavailable',trackingRoute);
}

function renderHomeSummary() {
  renderHomeEquities(state, trackingState);
  renderHomeEquities(downState, downTrackingState, true);
  const sections = [
    [indicesDashboard,[['kospi','KOSPI','Points'],['sp500','S&P 500','Points'],['nikkei','Nikkei 225','Points'],['hangseng','Hang Seng','Points']]],
    [fxDashboard,[['USD','USD / KRW','₩ per USD'],['EUR','EUR / KRW','₩ per EUR']]],
    [commoditiesDashboard,[['gold','Gold','USD / troy oz'],['wti','WTI','USD / barrel']]],
    [cryptoDashboard,[['bitcoin','Bitcoin','USD'],['ethereum','Ethereum','USD']]],
    [metricsDashboard,[['vix','VIX','Points']]]
  ];
  for (const [dashboard,selections] of sections) {
    $(`#home-${dashboard.config.id}-summary`).innerHTML = homeHistoryRows(dashboard,selections);
  }
  $('#home-rates-summary').innerHTML = ['bok','kr-3y','kr-10y','ffr','us-2y','us-10y']
    .map(code => bondRateRow(code,true)).join('');
}
