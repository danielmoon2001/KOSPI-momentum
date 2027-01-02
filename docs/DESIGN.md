# Current frontend conventions

The source of truth is `index.html`, `style.css`, `script.js`, `home.js`, `history-dashboard.js`, `fx.js`, `commodities.js`, `crypto-bonds.js`, `bond-rates.js`, `indices.js`, and `metrics.js`. The
dashboard has top-level Home, Equities, Equities/D, Indices, Sectors, FX, Commodities, Crypto, Bonds and Metrics sections; equity subroutes retain
their desktop tables and thresholds. Tracking records are grouped by market.

- Monochrome palette: white, parchment `#f5f5f7`, dark surface `#272729`, and ink
  `#1d1d1f`.
- Content is bounded to 1068 px, with a 52 px sticky grey navigation bar.
  Top-level links sit beside Moon Quixote, with an underline and `aria-current`
  on the active route. Equity sublinks occupy a second row only in that section.
  Phones use visible, themed link grids: four columns for sections and three for
  equity pages, with a filled active tab. Navigation never opens an OS popup.
  The Dashboard tab is desktop-only; phones have eight spaces in two rows, with separate Eq and Eq/D links sharing the first space,
  and return Home using the Moon Quixote brand link.
- The overview uses a two-column hero above 860 px and one column below it.
  Five lightweight links show the market/tracking label, arrow, and count.
  Equities/D reuses the same compact link components and 520px content width,
  including the two-column phone layout. Its right-hand hero reuses the Equities
  Don Quixote image rotated 180 degrees in CSS; both illustrations remain hidden
  on phones. Source/methodology links inherit their
  surrounding theme color, retaining underlines and visible keyboard focus;
  visited links do not switch to browser-default blue/purple.
- The shared market view contains a dark summary, light raw history, parchment
  normalized history, and a compact source/date footer.
- Four criteria use content-width columns with equal intervening gaps. The final
  item aligns to the right edge. At 768 px and below, they become a two-column grid.
- Criteria show volume, price, evaluation length/unit, and base length/unit.
  Current results use three evaluation trading days and five base calendar
  days. Older result files retain their original calendar-day labels.
- History tables have 32 px separation from their descriptions and scroll
  horizontally when necessary.
- Caps appear below stock names as compact values, with an accessible label and
  hover title rather than repeating a visible label in every column. Values
  use at most one decimal place and KRW 억/조 or USD bn/tn units.
- Raw price cells omit currency symbols; descriptions and caps retain units.
- Footers use 12 px text and 20 px vertical padding. Note groups spread across
  the content width with space between them and wrap with 8 px row gaps on
  smaller screens. Empty notes are hidden.
- The overview introduces equity breakout screeners across four markets. The Korean
  universe remains explicitly identified as KOSPI 200 in its subtitle/footer.
- The overview explains screening and subsequent tracking in two short paragraphs.
- Tracking groups visible records in KOSPI, US, Japan, Hong Kong order, omitting
  empty groups. Each group shows its count and market observation date. Subtly
  shaded panels and muted market-specific accents distinguish the groups. Each
  stock also carries a small market tag so its market stays identifiable mid-list.
  Compact headers show the found date, status/session count, and change since discovery.
  The history table contains every close and marks the first drop; the drop date
  and latest price are not repeated in the header. A chart appears after two closes.

## Phone interface (760 px and below)

Phones prioritize levels, changes, dates and controls. Introductory paragraphs,
hero artwork, criteria strip and footer disclaimers are hidden; the desktop copy
remains unchanged. Units, observation dates, errors and delayed/unavailable labels
remain visible. Home retains its numerical summaries with tighter spacing.
Tabs have 44 px touch targets; equity labels shorten on phones without changing
their routes or desktop names. The arrow opens the native chart range selector.

Equity matches use compact stock cards with latest close, cap and both screening
ratios instead of the desktop summary table. Raw and normalized history remain
available below, with currency and normalization labels. Tracking shows the latest
close beside its date; full price history is a collapsed native disclosure. Desktop
tracking history stays expanded. Grouping does not alter episode visibility or counts.

Metric explanations are collapsed under **How to read** on phones and expanded by
default on desktop. Range controls and technical settings remain functional and
retain their existing defaults. Resizing rerenders chart/tracking disclosures for
the new breakpoint; chart selections and indicator settings are preserved.

Preserve these conventions during maintenance unless a design change is
requested. DOM IDs are shared hooks for the renderer and frontend checks.
Use explicit CSS/JS asset query versions for changes that affect appearance or
behavior. Keep provider data escaped before inserting names or symbols into HTML.

## Dashboard, FX and commodities

Home pairs upward equity signals/tracking with Equities/D in its first desktop row,
then equity indices with government rates. Four compact cards follow: market pulse
(VIX only), FX (USD/EUR), commodities (gold/WTI), and crypto (BTC/ETH). Home shows observation dates and warnings on the rows and omits per-card footers.
Four additional cards cover US Top 5, US Bottom 5, KR Top 5 and KR Bottom 5.
A single period selector sets their comparison window. Each ETF row opens its
own chart and applies the selection to its whole market. Each pair of cards
shares one benchmark return. The colored ETF return sits above the gray
percentage-point difference. Sectors keeps a fixed order within each country
and shares one range control and one vertical scale across that country's charts.
The four-column grid has the first four cards
spanning two columns. Tablet widths use two columns, and phones stack the same DOM
order. Downside market counts and active tracking counts use their independent
payloads and link directly to downside markets/tracking; unavailable data is not zero.
Each panel header links to its full section. Each quote's entire row/tile links to
its specific chart or rate, including the number and change, not just the label.
Selected latest levels, daily changes,
units and observation dates provide the overview; there are no homepage charts.
The index summary includes KOSPI, S&P 500, Nasdaq-100, Nikkei 225 and Hang Seng.
The Bonds summary includes BOK, Korea 10Y, the Fed target range and US 10Y.
Each equity card has one active Tracking row; first-down-day/first-rebound counts
are omitted from Home. The tracking pages retain their existing lifecycle/display.
Rates show percent levels and bp changes. The Bonds page uses two responsive country panels;
the target range and effective fed funds rate are explicitly distinct. Source
dates and delayed/unavailable states stay visible. No rate charts are added.
Match and tracking counts remain distinct. Metric deltas use absolute units, and
delayed/unavailable labels remain visible. Market pulse uses the same compact
card treatment as the other small summaries, without a full-width strip.
The five history dashboards retain the same content
width, white surfaces, restrained typography, and compact footer. Accent colors distinguish the closing rate, two moving averages and channel
boundaries; filter entries/exits also use different marker shapes.

Sector charts start at 6M. Other charts start at 1M. All have direct 1M, 6M and 1Y buttons. The arrow opens
the full list through 20Y/MAX, custom days and exact dates. On pages with
technical controls, the disclosure follows all charts. Indicators start off
and valid changes apply immediately.
Settings apply independently within Indices, FX, Commodities, Crypto and Metrics. Bond rate cards are grouped into Korea and United States, with maturity labels and percent yields. Date controls use each chart instrument’s
available coverage. No earlier observations are synthesized.
The renderer and technical calculations are shared. Chart cards use two columns on desktop and
one on mobile. Charts scale to each panel with no fixed minimum width or horizontal chart scrolling.
Phone layouts use a landscape SVG (height about 62% of width), a 42-unit left axis
margin and 8-unit right margin, and compact axis values. History x-axes show up to
four calendar-spaced labels on phones and five on desktop, including endpoints.
Each label has month/day above the four-digit year; one/two-observation ranges
use fewer labels. Axis dates can fall between trading observations. Panel
horizontal padding is 12 px. Default desktop chart geometry is 480 × 255.
Sector plots grow by up to 60% in height when the median ETF's high-to-low
move covers less than 46% of the market range including the benchmark.
Each market uses one height for all 11 plots, retaining the full vertical range
and the usual label sizes on desktop and mobile.
Full dates and exact values remain in daily tables. Tables retain horizontal scrolling. Native details expose exact daily rates, indicator values and signals;
keyboard and touch access do not depend on hovering. Chart paths retain every
observation; only invisible hover targets are sampled for longer ranges.
There is no external chart library, browser API key or automatic order execution.

Equity indices use the shared history cards, grouped by country. Each index
chart starts at 1M (30 calendar days), independently adjustable.

Metrics shares the chart cards and range controls, with no trading-indicator form.
It shows absolute changes, per-source observation dates and explicit delayed/unavailable states.
Each metric includes a short definition and interpretation, documented in [Metrics](METRICS.md).

## Direct destinations

`#<section>/<code>` opens and focuses a chart (for example `#metrics/vix`,
`#fx/JPY` or `#crypto/bitcoin`). Bond rate rows use `#bonds/rate-<code>`;
`#bonds/rate-kr-3y` targets the Korean 3Y yield. Retired bond-index destinations
no longer have charts. USD links to its FX card, whose chart includes a labeled
cutoff quote endpoint. Counts still open their equity/tracking pages.

Direct links work on a fresh load and with Back/Forward. The renderer waits for
the destination dataset, then scrolls below the sticky header and focuses it once.
Unrelated late responses do not reposition the page. Invalid/missing item codes
leave the parent section usable. Existing section-only URLs and equity aliases
are preserved. These routes neither fetch extra observations nor alter chart settings.
