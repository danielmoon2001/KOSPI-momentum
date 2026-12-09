# Freshness and chart endpoints

Effective December 9, 2026. Both 07:00 and 21:00 KST cycles refresh all five
metrics and all 17 policy-rate/yield series, alongside FX, commodities and crypto.
The existing equity/price-index cadence, screening rules, tracking lifecycle,
wake timers and publication pipeline are unchanged.

## VIX

The headline uses the spot VIX index (`^VIX`), not futures, VXX or another ETF.
Yahoo one-minute history includes available extended-hours observations and is
clipped to completed bars ending at or before the fixed cutoff. A missing or
older one-minute feed also tries five-minute bars. If intraday retrieval fails,
a validated daily spot close is labeled **Daily close**; failing that, the prior
quote keeps its original timestamp or becomes unavailable. Daily-close timestamps
use 16:15 America/New_York with daylight-saving conversion, never fetch time.
Cboe daily history is supplemented with missing dates from Yahoo daily closes.
Two daily-source failures retain prior history/fetch time rather than pretending
that it refreshed. Errors are recorded in the private updater log.

An older valid quote may mean the index is not being calculated at the cutoff.
It does not itself fail the scheduled task. An actual quote retrieval failure
with only retained/no data remains retryable. No provider can guarantee zero
latency or availability. Closed markets and official release schedules remain real.

## Other observations

MOVE, total put/call and CNN refresh in both cycles, using dates before the
Korean cutoff date; CNN additionally filters source timestamps. OAS and effective
fed funds retain the conservative two-calendar-day publication bound. US Treasury
yields and Fed target bounds retain the prior-date bound. These date limits are
eligibility limits, not invented observation dates or guarantees of publication.
Korean yields now admit the current date at 21:00; at 07:00 they exclude that
unfinished Korean session. BOK's actual source observation date remains visible.
Source histories are reconstructed from currently available provider records;
late catch-up does not establish an immutable archive of past release vintages.

## Chart endpoint

Every history chart includes its most recent available value. Where a newer
intraday quote exists (FX, commodities, crypto and VIX), the browser overlays one
**Snapshot** point without changing stored official daily history. The point
replaces a same-date bucket or appends a newer date; an older quote cannot replace
a newer daily observation. No gap days are forward-filled. FX/crypto use UTC
calendar dates; VIX uses New York dates; futures use the New York session date
(18:00 onward belongs to the following session). Actual quote time remains KST.

Charts, tables, ranges and enabled indicators use this combined display series.
A provisional endpoint can change at the next snapshot and must not be read as
a finalized daily close. Exact-date views include it only if its date is selected.
Completed provider history remains immutable in the browser; no snapshot quote
enters equity screening or the stock tracking lifecycle.

## Coverage and presentation

Bonds now contains policy rates and government yields only. KAP/Solactive
return-index fetches, histories and charts are removed; bonds.json schema 2 has
`assetClass: government-rates`, `rates`, timestamps and minimum available `asOf`.
The same filename and publication manifest are retained.
Home's Metrics highlight is VIX only; FX highlights USD/EUR; commodities highlight
gold/WTI. Full subpages retain all their other instruments. Decorative section
labels/intro filler are removed and desktop footer padding is reduced. Dates,
units, delayed-data labels and useful metric definitions remain.
