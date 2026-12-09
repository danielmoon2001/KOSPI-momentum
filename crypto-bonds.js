// Actual government-bond index levels and crypto USD prices have distinct units.
const cryptoSpecs = [
  ['bitcoin','BTC-USD','USD / BTC','$',2], ['ethereum','ETH-USD','USD / ETH','$',2]
];
function validateAssetHistory(data, specs, assetClass, key, priceBasis = assetClass === 'crypto' ? 'unadjusted-close' : 'total-return-index') {
  const items = data[key];
  const utcDay = assetClass === 'crypto' ? new Date(data.snapshotAt).toISOString().slice(0,10) : null;
  if (data.schemaVersion !== 1 || data.assetClass !== assetClass || data.priceBasis !== priceBasis
      || !data.generatedAt || !data.snapshotAt || !Array.isArray(items) || items.length !== specs.length
      || items.some((item,index) => {
        const [code,ticker,unit,prefix,decimals,country,maturity] = specs[index];
        return item.code !== code || item.ticker !== ticker || item.unit !== unit || item.pricePrefix !== prefix
          || item.decimals !== decimals || item.country !== country || item.maturity !== maturity
          || typeof item.name !== 'string' || !Array.isArray(item.history) || item.history.length < 21
          || item.asOf !== item.history.at(-1).date || item.history.some((p,i) => !historyDate(p.date)
            || (assetClass === 'crypto' ? p.date >= utcDay
              : ['KR','JP','HK'].includes(country) && data.snapshotAt.slice(11,13) !== '07' ? p.date > data.snapshotAt.slice(0,10) : p.date >= data.snapshotAt.slice(0,10))
            || !Number.isFinite(p.close) || p.close <= 0 || (i && p.date <= item.history[i-1].date));
      }) || data.asOf !== items.map(p => p.asOf).sort()[0]) throw new Error(`Invalid ${assetClass} data`);
}

const cryptoDashboard = new HistoryDashboard({
  id:'crypto', label:'Crypto', file:'data/crypto.json', loadingText:'Loading Bitcoin and Ethereum…', tableNoun:'prices',
  items: data => data.assets,
  validate: data => validateAssetHistory(data,cryptoSpecs,'crypto','assets'),
  describe: item => ({title:item.name, subtitle:`${item.ticker} · ${item.unit} · UTC daily close`,
    scale:1, prefix:item.pricePrefix, decimals:item.decimals, unitLabel:item.unit})
});

const bondsDashboard = {
  config:{id:'bonds'}, state:{loading:true},
  init() { this.load(); },
  async load() {
    try {
      const response = await fetch(`data/bonds.json?t=${Date.now()}`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (data.schemaVersion !== 2 || data.assetClass !== 'government-rates' || !data.snapshotAt || !data.generatedAt || !data.rates || data.bonds) throw new Error('Invalid government rates');
      validateBondRates(data);
      this.state = {data,loading:false};
    } catch(error) { console.error('Bonds:',error); this.state={error:true,loading:false}; }
    syncView();
  },
  render() {
    renderBondRates();
    const data=this.state.data;
    $('#asof').textContent=data ? `Updated ${formatUpdated(data.generatedAt,true)}` : 'Rates unavailable';
    $('#bonds-updated').textContent=data ? `${formatSnapshot(data.snapshotAt)} · ${data.source}` : '';
  }
};
