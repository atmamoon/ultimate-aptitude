# 🧠 Ultimate Aptitude

**Free, open-source, browser-based aptitude trainer** — timed GMAT/CAT-level practice tests for quant, verbal, data insights, logic and DILR, with per-question pacing analysis.

**▶️ Use it now (no login, no ads): [moonbatant.com/ultimate-aptitude](https://moonbatant.com/ultimate-aptitude/)**

Everything runs in your browser: no accounts, no signup, no interruptions. Your practice history lives in your browser's localStorage and can be exported as Markdown anytime.

## ✨ What's inside

- **13 session types**, from an 8-minute quant blitz to a complete 3-section, 64-question, 2h15m GMAT Focus Edition mock in real section order — all defined as config in [`js/testTypes.js`](js/testTypes.js):

  | Session | Spec | What it is |
  |---|---|---|
  | Full mock | 40 Q · 20:00 | All-category cognitive aptitude test (numerical, logic, spatial, attention) |
  | Quant only / Quant blitz / Quant (core) | 10–20 Q | Hard multi-step quant from elite procedural generators + bank items |
  | GMAT style | 20 Q · 25:00 | Hard multi-step quant + logic, ~75s/question |
  | Advanced PS | 20 Q · 40:00 | Hard/very-hard Problem Solving: algebra, geometry, number theory, P&C, probability, statistics |
  | Data Sufficiency | 15 Q · 25:00 | The trap-heavy GMAT 5-verdict type |
  | DI & LR sets | 12 Q · 30:00 | CAT DILR: arrangements, grouping, scheduling, caselets, tournaments |
  | Statistics drill | 15 Q · 30:00 | SD/variance rules, mean–median–mode construction, weighted averages, frequency tables |
  | CAT QA mock | 22 Q · 40:00 | Weighted to the real CAT Quantitative Ability blueprint |
  | GMAT Focus (Quant + DI) | 20 Q · 45:00 | Problem Solving (no geometry, per the current exam) + Data Insights |
  | Verbal Reasoning | 23 Q · 45:00 | Critical Reasoning + Reading Comprehension (no sentence correction, matching the current exam) |
  | Data Insights | 20 Q · 45:00 | DS, Multi-Source Reasoning, Table Analysis, Graphics Interpretation, Two-Part Analysis |
  | Full GMAT mock | 64 Q · 2:15:00 | Quant → Verbal → Data Insights, in real section order |

- **1,098 hand-checked bank questions** across 7 JSON banks (`banks/`): 250 numerical, 100 logic, 366 advanced Problem Solving, 103 Data Sufficiency, 91 DILR sets, 93 Verbal (grouped RC passages), 95 Data Insights (with inline-SVG charts). Every bank question is tagged with `topic` and `difficulty`, and the answer keys were independently re-solved before inclusion. A no-repeat sampler tracks what you've seen, so nothing repeats until a bank is exhausted.
- **Infinite procedural questions** — the generator tier ([`js/generators.js`](js/generators.js)) builds fresh numerical, logic, spatial (colored SVG matrices, rotations, analogies) and attention-to-detail items from randomized templates, constructed *from* the answer so the key is correct by construction.
- **Built to the official blueprints** — GMAT Focus Edition's three current sections (Quant = Problem Solving only, Verbal = CR + RC only, Data Insights with all five item types) and CAT's QA weighting (~60% arithmetic + algebra) and set-based DILR.
- **Per-question timing & pacing analysis** — every question's time is recorded; results include a *Pacing by topic* table with verdicts (⛔ time sink, 🐢 accurate but slow, ⚠️ fast but wrong), so you know what to skip on test day and what to drill between sessions.
- **Real exam mechanics** — countdown timer with auto-submit, forward-only navigation (answers lock when you advance), 5-option single-answer format, no-blank coaching before submit.
- **Persistent practice log** — every finished session is saved locally with score, pace and slowest topics; export as Markdown anytime.
- **Progress dashboard**: a Dashboard tab charts your history per test type (accuracy, time per question, total time and abandoned sessions, each with a fitted trendline), plus accuracy, pace and blank rate per question type. Every metric is defined in [`DASHBOARD-METRICS.md`](DASHBOARD-METRICS.md) and computed from the same local log, so nothing leaves your browser.
- **Zero dependencies** — pure HTML/CSS/JS. No build step, no framework, no npm install.

## 🔒 Privacy & analytics

There are **no accounts and no PII, ever**. To understand usage (daily actives, which questions are hardest, average scores), the hosted version sends three anonymous events to PostHog — `test_started`, `question_answered` (question id, topic, correct/not, seconds spent), `test_completed` (score, duration). The only identifier is a random anonymous id in your browser's localStorage. Autocapture and session recording are off, Do-Not-Track is respected, and nothing is sent when you run it locally. The full implementation is ~90 lines in [`js/analytics.js`](js/analytics.js) — read it. Self-hosting? Delete the key at the top of that file and telemetry is fully off.

## ▶️ Run it locally

It uses ES modules, so it needs to be served over `http://` (not opened as a `file://`).

```bash
./serve.sh            # serves on :8137 and auto-writes practice-log.md on every finished test
```

Any plain static server also works (logging then stays in localStorage + the Export button):

```bash
python3 -m http.server 8000   # or: npx serve .
```

## ⌨️ Keyboard shortcuts

- `1`–`5` — select an option
- `→` or `Enter` — lock in the answer and advance (forward-only — there is no "back")

## 🗂️ Project structure

```
ultimate-aptitude/
├── index.html        # screens: start, test, results
├── styles.css        # all styling
├── serve.sh          # one-command local server
├── server.py         # static server + /api/log endpoint (writes practice-log.md)
├── banks/            # static question banks (JSON arrays, schema below) — CC BY 4.0
│   ├── LICENSE.md
│   ├── questions-numerical.json        # 250 GMAT/CAT-level quant (incl. statistics)
│   ├── questions-logic.json            # 100 hard logic
│   ├── questions-quant-advanced.json   # 366 hard/very-hard Problem Solving
│   ├── questions-data-sufficiency.json # 103 GMAT Data Sufficiency (5-verdict)
│   ├── questions-dilr.json             # 91 CAT DILR sets
│   ├── questions-verbal.json           # 93 GMAT Verbal: CR + RC (grouped passages)
│   └── questions-data-insights.json    # 95 GMAT Data Insights: DS, MSR, tables, graphics, two-part
└── js/
    ├── svg.js         # procedural SVG shapes/tiles (colored spatial items)
    ├── generators.js  # procedural question generators
    ├── banks.js       # bank loader + no-repeat sampler (localStorage-tracked)
    ├── testTypes.js   # test definitions: timing + composition of gen/bank blocks
    ├── analytics.js   # anonymous usage analytics (see Privacy above)
    ├── metrics.js     # every dashboard number, as pure functions (tests: tools/test-dashboard.mjs)
    ├── dashboard.js   # progress dashboard: stat tiles, SVG trend charts, tables
    └── app.js         # state, timer, navigation, results, practice log
```

## 🛠️ Extending it

**Add a test type** — add an entry to `TEST_TYPES` in `js/testTypes.js`. A test is timing plus blocks; each block pulls `n` questions from a procedural generator category or a bank:

```js
myTest: {
  label: 'My test', spec: '15 Q · 12:00', desc: 'What it is',
  seconds: 12 * 60,
  blocks: [
    { source: 'gen',  category: 'Numerical', n: 5 },
    { source: 'bank', bank: 'numerical', n: 10, filter: q => q.difficulty === 'very-hard' },
  ],
},
```

**Add a question bank** — drop a JSON file in `banks/` and register it in `BANKS` in `js/banks.js`. A bank is a JSON array of:

```js
{
  "category": "Numerical",          // shown as the question's category chip
  "topic": "algebra-equations",     // optional: used by pacing analysis & filters
  "difficulty": "hard",             // optional: "hard" | "very-hard"
  "promptHTML": "string (may contain SVG / HTML)",
  "options": ["html", "…"],         // exactly 5
  "correct": 0,                      // index of the right option
  "optionsHTML": false,              // true if options contain SVG/HTML
  "explanation": "worked solution shown in the review"
}
```

**Add a procedural generator** — add a function in `js/generators.js` returning the same shape, then register it in the `GENS` map.

## 🤝 Contributing

PRs welcome — especially new hard questions (with a worked explanation and an independently verified answer key), new banks, and new test-type configs. Please verify every answer key by solving the question independently before submitting; wrong keys are worse than no questions.

## 📄 License & disclaimers

- **Code:** [MIT](LICENSE) — free to use, share, modify.
- **Question banks:** [CC BY 4.0](banks/LICENSE.md) — reuse freely with attribution.
- All questions are original items written in the *style* of the target exams. GMAT is a registered trademark of the Graduate Management Admission Council; CAT is conducted by the IIMs. This project is not affiliated with, endorsed by, or connected to either — it's just practice material.
