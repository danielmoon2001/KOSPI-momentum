# FX, commodity and crypto quotes

Both 07:00 and 21:00 KST cycles refresh all eight KRW currency pairs, nine
commodity futures and Bitcoin/Ethereum. Each cycle refreshes completed daily
history and a separate intraday quote for every instrument. Home and the normal
chart-card headline use that quote; the daily chart, daily returns, indicators
and exact-date historical views continue to use completed daily bars.

FX and crypto daily history conservatively exclude the cutoff's UTC date.
At 07:00 KST, that UTC day is still open. Their quote headlines can therefore
be newer than the last daily chart point without adding an unfinished daily bar.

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
- `status`: `current` (within one hour of cutoff), `stale` (older), or
  `unavailable` (no eligible value; all three value/time fields are null).
- Optional `error`: a fetch/matching failure; a previously valid quote is retained
  with its real observation/retrieval timestamps and marked stale.

An older quote successfully returned by the provider can simply reflect a closed
market. It is displayed as **Older quote**, not assumed to be an outage. A failed
fetch displays **Retained**, or **Unavailable** if there is no prior quote.
These statuses never fabricate zero values or relabel daily closes as live quotes.

Quotes have no daily percentage-change label on Home. Each chart shows the daily
close date/value underneath its quote headline; 1D/range changes refer to that
daily chart. Exact-date views show their selected historical close instead.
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
