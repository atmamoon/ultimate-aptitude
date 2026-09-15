# Progress dashboard: metric catalogue

This list was fixed **before** the dashboard was built. The dashboard's sections
mirror it one to one (A, B, C), and every number in it comes from a pure
function in `js/metrics.js`, unit-tested in `tools/test-dashboard.mjs`.

Open it from the **📈 Dashboard** tab on the start screen (or `index.html#dashboard`).

---

## 0. Data captured

### Existing session log (unchanged, nothing removed)

Every finished test still appends the same record to `localStorage.ua_history`
and still rewrites `practice-log.md` with the same table when served by `server.py`.

| Field | Meaning |
|---|---|
| `ts` | finish time (ms) |
| `mode` / `modeLabel` | test type key / its label at the time |
| `correct`, `total`, `pct`, `answered` | score, questions served, attempted |
| `usedSec`, `avgSec` | clock used, clock ÷ questions |
| `cats` | `{category: [correct, total]}` |
| `topics` | `{questionType: [correct, total, seconds]}` |

### Added fields (appended to the same record)

| Field | Meaning | Unlocks |
|---|---|---|
| `schema: 2` | marks records that carry the fields below | |
| `reason` | `complete` (answered through the last question), `manual` (Submit pressed early), `time` (clock ran out) | B1.8 exact time-outs |
| `limitSec` | the clock the session ran on | budgets that stay correct after a test is re-specced |
| `reached` | questions actually opened before the end | not-reached count in B4 |
| `topics[type][3]` | questions of that type left blank | B3.5 blank rate per question type |
| `split` | `{ok: [n, sec], bad: [n, sec], blank: [n, sec]}` | time on right vs wrong answers in B4 |

### New capture: abandoned sessions

A test that is **started but never finished** (tab reloaded or closed mid-test)
was previously invisible. Now:

- `ua_inflight` holds every running test (start time, mode, questions reached
  and answered, seconds elapsed, a heartbeat, and the browser tab that owns it).
- On page load, a running test becomes **abandoned** if it belongs to this tab
  (the tab was reloaded) or its heartbeat is older than 90 s (its tab was
  closed). Tests running in another live tab are left alone.
- Abandoned sessions go to `ua_abandoned` and to a separate
  "Abandoned sessions" table at the end of the exported / synced practice log.
- If a test that was swept as abandoned does finish after all (for example a
  throttled background tab), its abandoned record is removed, so it is never
  counted twice.

**Legacy rows** (before this release) have no `reason`, `limitSec`, `reached`,
per-type blanks or abandoned sessions. For them, a time-out is **inferred** when
the clock used equals the test type's limit, and blank rate per question type
shows "—".

---

## Scope filter (applies to every section below)

| Control | Options |
|---|---|
| Date range | All time · Last 7 days · Last 30 days · Last 90 days (calendar days, including today) |

---

## A. Overall progress (all test types together)

| ID | Metric | Definition |
|---|---|---|
| A1 | Sessions completed | finished tests in range |
| A2 | Questions served / attempted | Σ questions served · Σ answered |
| A3 | Practice time | Σ clock used |
| A4 | Overall accuracy | Σ correct ÷ Σ served (a blank counts as wrong, as in the score) |
| A5 | Accuracy on attempted | Σ correct ÷ Σ answered |
| A6 | Average time per question | Σ clock used ÷ Σ served |
| A7 | Active days · current streak · longest streak | days with at least one finished test; a streak is still alive if the last practice day was yesterday |
| A8 | Abandoned | sessions quit mid-test (count, and % of sessions started) · questions left blank in finished sessions (count, and % of served) |
| A9 | Test types improving | how many test types have a rising accuracy trendline, out of those with at least 3 sessions |
| A10 | Practice volume chart | minutes practised per day (per week if the range spans more than 120 days), sessions and questions in the tooltip |
| A11 | Test-type overview table | per test type: sessions, abandoned, last played, accuracy (pooled), latest accuracy, time per question, accuracy sparkline + trend. Clicking a row opens its report in B |

## B. Test-type report (one test type at a time)

### B1. Headline figures

| ID | Metric | Definition |
|---|---|---|
| B1.1 | Sessions | finished sessions of this type |
| B1.2 | Accuracy | pooled Σ correct ÷ Σ served, with **recent vs earlier** change |
| B1.3 | Best / latest accuracy | highest single-session accuracy · last session's |
| B1.4 | Time per question | Σ clock used ÷ Σ served, with recent vs earlier change, against the budget (limit ÷ questions) |
| B1.5 | Total time per session | mean clock used, with recent vs earlier change, against the limit |
| B1.6 | Time-outs | % of sessions where the clock ran out |
| B1.7 | Blanks per session | mean questions left blank, with recent vs earlier change |
| B1.8 | Abandoned sessions | count, and % of sessions started |

### B2. Trendlines (one chart per measure, x = session in order, dashed line = least-squares fit)

| ID | Chart | y value per session | Better direction | Flat if the fit moves less than |
|---|---|---|---|---|
| B2.1 | Accuracy | correct ÷ served, % | up | 1 point per 10 sessions |
| B2.2 | Time per question | clock used ÷ served, seconds (budget line drawn) | down | 0.5 s per 10 sessions |
| B2.3 | Total time | clock used, seconds (limit line drawn) | down | 15 s per 10 sessions |
| B2.4 | Abandoned | questions not answered: blanks in a finished session, or everything unanswered in an abandoned one (drawn in red) | down | 0.25 questions per 10 sessions |

Each chart states its fitted change per session and a verdict: Improving, Slipping,
Holding steady, or Not enough sessions yet (fewer than 3). A marker shows where
the test type's label changed (for example "v2").

### B3. By question type

| ID | Column | Definition |
|---|---|---|
| B3.1 | Question type | the question's topic (bank and generated items that carry one), else its category |
| B3.2 | Questions | questions of this type served, and how many sessions they came from |
| B3.3 | Accuracy | Σ correct ÷ Σ served for this type |
| B3.4 | Time per question | Σ seconds ÷ Σ served for this type, coloured against the budget (on budget, up to 1.5×, over 1.5×) |
| B3.5 | Blank rate | blanks ÷ served for this type (new sessions only) |
| B3.6 | Accuracy trend | earlier half of this type's questions → recent half, split at a session boundary (needs at least 4 questions over 2 sessions; moves under 5 points are flat) |
| B3.7 | Time trend | same halves, time per question (moves under 2 s are flat) |
| B3.8 | Verdict | the results screen's pacing verdict: Time sink (over 1.4× budget and under 50%), Accurate but slow (over 1.4× budget), Fast but wrong (within budget and under 50%), On pace; or Never answered when every question of the type was left blank (new sessions only) |

Sortable on every column; weakest accuracy first by default.

### B4. Session history

Every finished and abandoned session of this type, newest first: date, label,
score, accuracy, attempted, blanks (and not reached), clock used, time per
question, time on right vs wrong answers, and how it ended (finished, submitted
early, timed out, abandoned at question N). This table is also the accessible
table view of the B2 charts.

## C. Shared definitions

| Term | Meaning |
|---|---|
| Pooled | a ratio of sums across sessions (question-weighted), not an average of per-session percentages |
| Recent vs earlier | with 10 or more sessions, the last 5 against the 5 before them; with fewer, the newer half against the older half |
| Trendline | ordinary least squares over session order; its slope is the change per session, and the flat band above is judged on 10 sessions of that slope |
| Budget | the session's time limit ÷ its questions |
