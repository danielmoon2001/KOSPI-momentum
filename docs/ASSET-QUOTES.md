# FX, commodity and crypto quotes

Current December 9 behavior: [freshness, VIX, rate-only bonds and chart endpoints](FRESHNESS.md).

Both 07:00 and 21:00 KST cycles refresh all eight KRW currency pairs, nine
commodity futures and Bitcoin/Ethereum. Each cycle refreshes completed daily
history and a separate intraday quote for every instrument. Home and the normal
chart-card headline use that quote; the chart, returns, indicators
and exact-date historical views include a quote only when its date is selected.

FX and crypto daily history conservatively exclude the cutoff's UTC date.
At 07:00 KST, that UTC day is still open. Their quote headlines can therefore
be newer than the last completed daily bar. The chart includes that newer quote
as a labeled snapshot point, without adding it to stored official daily history.

## Snapshot semantics

Quotes are the latest available **completed one-minute Yahoo bar** ending at or
before the scheduled cutoff. They are provider references, not guaranteed live
ticks or executable prices. A late laptop start still reconstructs 07:00/21:00;
it does not substitute a later price. The fetch requests seven days of intraday
coverage. `observedAt` is the bar END in KST, not its provider start label.

CNY/KRW divides USD/KRW by USD/CNY at exactly matching minute timestamps. No
forward filling or mismatched-leg timestamps are used. Stored FX values remain
KRW per one currency unit; JPY is multiplied by 100 only for display. Futures
retain their original USD/US-cent units and can have nonpositive values.

## Additive JSON fields

The existing files and history schemas remain. A top-level `quotesVersion: 1`
requires `quote` on every `pairs`, `commodities`, or `assets` record:

- `ticker`, `source: "Yahoo Finance"`, `interval: "1m"`.
- `snapshotAt`: the enclosing payload's fixed cutoff.
- `attemptedAt`: time this quote fetch was attempted.
- `value`, `observedAt`, `fetchedAt`: value, observation end, original retrieval.
- `date`: chart bucket date (UTC for FX/crypto, New York session for futures).
- `status`: `current` (within one hour of cutoff), `stale` (older), or
  `unavailable` (no eligible value; all three value/time fields are null).
- Optional `error`: a fetch/matching failure; a previously valid quote is retained
  with its real observation/retrieval timestamps and marked stale.

An older quote successfully returned by the provider can simply reflect a closed
market. It is displayed as **Older quote**, not assumed to be an outage. A failed
fetch displays **Retained**, or **Unavailable** if there is no prior quote.
These statuses never fabricate zero values or relabel daily closes as live quotes.

Quotes have no daily percentage-change label on Home. Charts include the latest
quote in a labeled daily bucket; chart changes and indicators use that display series.
Legacy files without quotesVersion remain readable; the old USD-only morningQuote
is replaced on the next refreshed FX payload.

## Publication and retries

Required daily-history failures retain the previous publication group. Individual
quote failures are published explicitly without withholding otherwise valid data.
Morning retries reuse successful histories and quotes for the same cutoff and
retry failed quotes/VIX; a fresh new cycle fetches every instrument again.
Old, successfully fetched closed-market quotes alone do not trigger retries.
The existing task, cutoffs, staging, GitHub Pages pipeline and equity tracking
rules are unchanged. The browser makes no provider requests.
