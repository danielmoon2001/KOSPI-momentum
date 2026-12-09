# Equities/D

Separate downside screens and tracking for KOSPI 200, Nasdaq-100 / S&P 500,
Nikkei 225 and Hang Seng. Existing upward screens and tracking are unchanged.

## Discovery

The evaluation window is the latest three completed trading sessions. The base
is the five calendar days immediately before the first evaluation session,
using available trading observations. All three conditions are strict:

- Evaluation average volume / base average volume > 1.5.
- Final evaluation close / base average close < 0.90 (more than 10% below base).
- Evaluation closes decrease consecutively: first > second > final.

Volume still rises: the screen identifies sharp declines on elevated activity.
Comparisons use unrounded ratios; displayed values are rounded afterward.
Raw provider closes retain the existing equity treatment; dividends, splits and
provider revisions can influence signals. These are observations, not short-sale
orders or a prediction of further declines.

## Tracking and timing

Discovery starts at zero survived sessions. Each later flat or lower close counts
as survived, independently of screening ratios. The first higher close ends the
episode and is included in its price history, without counting as survived. It
remains visible through that processed market session, then leaves the view at
the next session. Completed histories remain archived. Missed sessions are checked
in order; repeat matches and duplicate runs never reset an active episode.

Asia refreshes at 21:00 KST; US at 07:00. A successful morning US session is reused
that evening. Both directions share fetched screening prices during normal runs,
but have separate outputs and persistent state. A failure retains prior published
outputs; a new direction never seeds from the other direction's discoveries.
Tracking begins with the first successful downside snapshot, without retroactive
discoveries before installation.

## Routes and files

`#downside` is the overview. `#downside/kospi`, `/us`, `/japan`, `/hk` show matches;
`#downside/tracking` shows the independently tracked episodes grouped by market.

`results-down.json`, `results-us-down.json`, `results-japan-down.json` and
`results-hk-down.json` use the existing [equity contract](DATA.md), with
`direction: down`, `priceMultiplier: 0.9`, and matches sorted by increasing price
ratio. `tracking-down.json` uses the existing tracking schema plus `direction: down`.
It is persistent state, never a disposable cache. Existing filenames and routes
remain valid. The publication manifest now contains sixteen files.
