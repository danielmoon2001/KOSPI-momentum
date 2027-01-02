# Moon Quixote · Asset Dashboard

Current December 9 behavior: [freshness, VIX, rate-only bonds and chart endpoints](docs/FRESHNESS.md).

[Live dashboard](https://danielmoon2001.github.io/KOSPI-momentum/), designed by Moon Quixote.
Static HTML, CSS and JavaScript, with no framework, build step or browser credentials.
This repository contains the public website and generated data. The private Python
backend and Windows task live outside this repository; a clone cannot fetch updates.

## Sections

| Route | Content |
| --- | --- |
| #home (default) | Numerical executive summary and links to market details |
| #overview / #equities | Equity introduction and market links |
| #KOSPImatches / #matches | KOSPI 200 screen; second route is a legacy alias |
| #USmatches | Nasdaq-100 ∪ S&P 500 screen |
| #JapanMatches | Nikkei 225 screen |
| #HKmatches | Hang Seng Index screen |
| #tracking | Discoveries through the first lower close |
| #downside | Equities/D: independent downside overview |
| #downside/kospi, /us, /japan, /hk | Four markets' downside matches |
| #downside/tracking | Downside discoveries through the first higher close |
| #indices | Nine major price indices across the four markets |
| #sectors | 11 US SPDR and 11 Korean TIGER 200 ETF charts with absolute and benchmark-relative performance |
| #fx | Eight major currencies against KRW; JPY per 100 yen |
| #commodities | Nine futures series in their quoted USD/US-cent units |
| #crypto | Bitcoin and Ethereum in USD |
| #metrics | VIX, MOVE, Cboe total put/call, high-yield OAS and CNN Fear & Greed |
| #bonds | BOK/Fed policy rates, major Korean/US Treasury yields, only |

Sector charts start at 6M (180 calendar days) and share one range and vertical scale per market.
Both ETF and benchmark price returns start at 0%. Other charts start at 1M (30 calendar days). Charts support presets, custom day
counts and exact dates. Indicators start off; valid settings apply immediately.
Simple moving averages, prior-close channels and percentage filter rules use the
full available history before chart clipping. Settings are independent by section.
[Technical rules](docs/FX-RULES.md).

## Equity rules and tracking

The base window is five calendar days immediately before the latest three trading
dates (evaluation). A match requires evaluation/base average volume > 1.5, final
close/base average close > 1.1, and three strictly increasing evaluation closes.
The private screeners apply these rules; this website renders their output.
Thresholds/window metadata come from JSON. Historical payloads retain their own labels.

Tracking starts at discovery with zero survived sessions. Flat or higher subsequent
closes continue it. The first lower close ends it and remains visible through that
market session, without counting as survived. Completed records remain in JSON.
Repeat matches do not reset an active episode; later matches may begin new episodes.
Tracking began November 15, 2026; older discoveries are not reconstructed.
Visible records are grouped by market, with each group's count and session date.

## Data and display

[Equities/D](docs/DOWNSIDE.md) uses the same windows, with volume > 1.5×,
price < 0.9× and three falling closes. Its separate tracker survives flat/lower
closes and includes the first rebound day. Existing upward behavior is unchanged.

One local Windows task updates US screening/tracking/indices, all metrics and rates at 07:00 KST;
the full dashboard updates at 21:00. All FX pairs, commodities and crypto refresh
daily history and timestamped latest quotes in **both** cycles. See the
[quote contract](docs/ASSET-QUOTES.md). Successful morning US
results are preserved that evening. [Timing and readiness](docs/TIMING.md).
Provider observation dates and cutoff timestamps are separate. See [data contract](docs/DATA.md).
The laptop must retain a signed-in session and reconnect to the network. Pre-wake
at 06:55/20:55 holds it awake until the cutoff and throughout the update. Windows
can return an unattended wake to sleep afterward. Shutdown/sign-out still prevents
this local job. This is not cloud hosting.

Both unattended wake → update → publish → sleep cycles were verified in real use
on November 26 evening and November 27 morning, 2026. See the
[confirmed timings](docs/TIMING.md#verified-unattended-operation).

Caps use compact units with at most one decimal place; approximate caps are marked
and unavailable values remain missing. Raw History cells omit currency symbols;
section labels and caps retain units. Normalized prices start at 100.

Phones use a numbers-first layout: visible themed tabs, compact match cards, and
tracking histories available on tap. Introductory copy and footer disclaimers are
hidden, while units, observation dates and data availability remain explicit.
The eight mobile tabs omit Dashboard; Moon Quixote returns Home. Home includes
separate upward/downside counts and trackers. Desktop pairs those cards, then
indices/rates, followed by VIX, FX, commodity and crypto summaries. Four cards show the five highest and lowest relative returns in each market over a shared period. See [sector returns](docs/DATA.md#sector-performance).
Metrics includes concise **How to read** explanations, expanded on desktop and
collapsed on phones. See [frontend conventions](docs/DESIGN.md).

Every Home quote links to its exact chart or rate; these destinations can be
bookmarked (for example `#metrics/vix` or `#bonds/rate-us-10y`). History x-axes show
up to four dates on phones and five on desktop, always including the year.

FX rates omit conversion spreads; futures can roll contracts; equity indices are
price indices; Bonds shows policy rates and Treasury yields. These are references, not executable quotes
or a measured trading strategy. Source details: [commodities](docs/COMMODITIES.md),
[crypto/bonds](docs/CRYPTO-BONDS.md), [indices](docs/INDICES.md).

## Files

| Files | Purpose |
| --- | --- |
| index.html, style.css, script.js | Routes, layout and equity/tracking renderer |
| home.js | Selected latest observations and daily changes across all sections |
| history-dashboard.js, fx-analysis.js | Shared charts, controls and calculations |
| fx.js, commodities.js, crypto-bonds.js, bond-rates.js, indices.js, metrics.js, sectors.js | Section adapters and validation |
| hero_image.png, .nojekyll | Static illustration and Pages configuration |
| data/results*.json | Eight equity result files: four markets in each direction |
| data/tracking.json, tracking-down.json | Independent persistent episodes and histories |
| data/fx.json, commodities.json, crypto.json, bonds.json, indices.json | Five history datasets |
| data/sectors.json | Rebased ETF and benchmark closing levels by market |
| data/metrics.json | Five independently dated risk/sentiment series |
| tests/frontend.test.cjs, tools/check.cjs | Self-contained offline verification |
| .github/workflows/checks.yml | Public regression CI |
| docs/ | Contracts, design and methodology |

## Contributing

Node 22 or later; no npm install is needed. From this repository:

```powershell
node tools/check.cjs
python -m http.server 8000 --bind 127.0.0.1
git diff --check
```

The check command verifies JavaScript syntax, local HTML asset references, unique
IDs, JSON parsing/timestamps and frontend regression cases. Tests use a simulated
DOM; inspect affected routes in a real browser for layout changes. Serve this
repository only, never a private parent folder. file:// does not support normal fetches.

Preserve routes, filenames and DOM hooks. Do not hand-edit generated values or
reset tracking state. Follow [design conventions](docs/DESIGN.md); keep the
handcrafted Korean/US views unchanged during unrelated work. Bump asset query
versions in index.html for CSS/JS changes. Never add credentials, logs or private source.

GitHub Pages serves main's root. Website checks runs separately on pushes and pull
requests; it does not gate the existing branch-based Pages deployment. After a
push verify both workflows and the live page. Backend setup/recovery belongs to
the private project's onboarding and operations guides.

Metrics uses absolute changes and displays OAS in basis points. Source failures
are labeled per card and do not block the other updates. See [Metrics methodology](docs/METRICS.md).
Charts fit the full mobile width without sideways scrolling; exact data tables may
still scroll. Phone rotation recalculates chart geometry and preserves range selections.

Home has no charts. It pairs upward/downward equity counts and active tracking,
then KOSPI/S&P 500/Nasdaq-100/Nikkei/Hang Seng with rates
(BOK, KR 10Y, Fed target, US 10Y). First-down-day/first-rebound summary rows are
omitted; completed episodes remain visible on their tracking pages as before.
Four compact cards show VIX, USD/EUR against KRW, gold/WTI, and BTC/ETH.
Timestamped quote headlines show the actual observation without a daily change;
daily-only index summaries compare the final two closes, and rates show bp changes.
These summaries are independent of chart selections. Loading/unavailable data
never becomes zero; source dates and delayed states remain visible. Headers link
to full sections; individual rows link to the corresponding chart/rate/market.

On phones, chart plot margins are 42 coordinate units left and 8 right, and SVG
height is about 62% of its width. This uses the available width and avoids the tall,
narrow plot produced by retaining a fixed desktop height. Desktop geometry is unchanged.
