# Policy rates and government yields

Current December 9 behavior: [freshness, VIX, rate-only bonds and chart endpoints](FRESHNESS.md).

The Bonds page contains policy rates and benchmark yields only. Rates are annual
percentages; changes are basis points versus the previous available observation
(1 bp = 0.01 percentage point). A yield increase is not a bond investment return.

## Sources and coverage

| Country | Series | Official series identifier |
| --- | --- | --- |
| Korea | BOK base rate | BOK ECOS 722Y001 / 0101000 |
| Korea | Treasury 2Y / 3Y / 5Y | ECOS 817Y002 / 010195000 / 010200000 / 010200001 |
| Korea | Treasury 10Y / 20Y / 30Y | ECOS 817Y002 / 010210000 / 010220000 / 010230000 |
| US | Fed target lower / upper | FRED DFEDTARL / DFEDTARU |
| US | Effective federal funds | FRED DFF |
| US | Treasury 3M / 1Y / 2Y / 5Y | FRED DGS3MO / DGS1 / DGS2 / DGS5 |
| US | Treasury 10Y / 20Y / 30Y | FRED DGS10 / DGS20 / DGS30 |

[BOK ECOS](https://ecos.bok.or.kr/) supplies Korean daily rates, including
market yields compiled from Korean bond-market statistics. US Treasury yields
are [constant-maturity market yields](https://fred.stlouisfed.org/series/DGS10),
not coupons or investment returns. The
[Fed target range](https://fred.stlouisfed.org/series/DFEDTARU) is a policy setting;
the [effective rate](https://fred.stlouisfed.org/series/DFF) is a separate observed
overnight rate. Target bounds are displayed together only when their dates match.

## Snapshot and availability

Rates refresh at 07:00 and 21:00 KST. BOK and Korean Treasury yields permit the
cutoff date at 21:00, and exclude the unfinished Korean session at 07:00. US target/Treasury
series also use dates before the cutoff. Effective fed funds uses two calendar
days before the cutoff to allow its next-US-morning publication. These eligibility
limits are not promises of source availability: every displayed rate shows its
actual observation date, including weekends and holidays.

ECOS requests the latest ten calendar days using its public ten-row endpoint;
no API key is required. FRED requests each series separately for a recent month.
The latest 40 observations are retained per rate; they support change calculations,
not a new long-history chart. Recent provider revisions replace prior observations.
Current provider data are not an immutable historical publication-time archive.

A failed source retains its previously validated observations with **Delayed**
and the original fetch time. Without prior observations it shows **Unavailable**,
never zero. An observation over seven calendar days old is also labeled delayed.
Valid zero/negative rates remain valid values. These supplementary source outages
do not block other daily datasets; invalid schemas
still fail validation. Provider availability is not guaranteed by the regression tests.

Home shows BOK, Korea 3Y/10Y, the Fed target range and US 2Y/10Y. Full rates
remain in Bonds; all rate changes use basis points.

## Payload

`data/bonds.json` schema 2 has `assetClass: government-rates`, snapshotAt,
generatedAt, source, asOf (minimum available rate date) and 17 ordered `rates`.
Each rate has code, name, country, series, table, source, sourceUrl, unit Percent,
lagDays, history [{date, close}], asOf, fetchedAt and status. No index histories
remain. Unavailable entries have empty history and null observation/fetch dates.
