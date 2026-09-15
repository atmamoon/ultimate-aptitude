// Unit tests for js/metrics.js, the numbers behind the progress dashboard
// (catalogue: DASHBOARD-METRICS.md).
//   node tools/test-dashboard.mjs
//   TZ=America/New_York node tools/test-dashboard.mjs   # same suite across a DST change
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const M = await import(pathToFileURL(path.join(ROOT, 'js/metrics.js')).href);

const results = [];
function test(name, fn) {
  try { fn(); results.push([true, name]); } catch (e) { results.push([false, name, e.message.split('\n').slice(0, 6).join('\n')]); }
}
const near = (a, b, eps = 1e-6, msg = '') => assert.ok(Math.abs(a - b) <= eps, `${msg} expected ${b}, got ${a}`);
const at = (y, mo, d, h = 12, mi = 0) => new Date(y, mo - 1, d, h, mi).getTime();

const TT = { blitz: { label: 'Blitz', seconds: 480 }, daily: { label: 'Daily', seconds: 720 } };
const legacy = (o = {}) => ({
  ts: at(2026, 8, 20), mode: 'blitz', modeLabel: 'Blitz', correct: 12, total: 24, pct: 50, answered: 18,
  usedSec: 480, avgSec: 20, cats: { Numerical: [12, 24] }, topics: { 'mm-roots': [2, 4, 90], 'mm-cubes': [1, 2, 50] }, ...o,
});
const v2 = (o = {}) => ({
  ...legacy(), schema: 2, reason: 'manual', limitSec: 480, reached: 20, usedSec: 400,
  topics: { 'mm-roots': [2, 4, 90, 1] }, split: { ok: [12, 200], bad: [6, 120], blank: [6, 80] }, ...o,
});

// every number reachable from the model must be finite (null is fine, NaN/Infinity is a bug)
function assertFinite(v, where = 'model', seen = new Set()) {
  if (typeof v === 'number') { assert.ok(Number.isFinite(v), `non-finite number at ${where}: ${v}`); return; }
  if (!v || typeof v !== 'object' || seen.has(v)) return;
  seen.add(v);
  for (const [k, x] of Object.entries(v)) assertFinite(x, `${where}.${k}`, seen);
}

/* ---------------- normalisation ---------------- */
test('legacy row: time-out inferred when the clock used equals the limit', () => {
  const s = M.normalizeSession(legacy(), TT);
  assert.equal(s.reason, 'time');
  assert.equal(s.reasonInferred, true);
  assert.equal(s.limitSec, 480);
  assert.equal(s.blank, 6);
  near(s.accuracy, 50);
  near(s.hitRate, (12 / 18) * 100);
  near(s.timePerQ, 20);
  assert.equal(s.reached, null);
  assert.deepEqual(s.topics.map((t) => [t.key, t.blank]), [['mm-roots', null], ['mm-cubes', null]]);
});

test('legacy row under the limit reads as finished', () => {
  assert.equal(M.normalizeSession(legacy({ usedSec: 431 }), TT).reason, 'complete');
});

test('schema-2 row keeps its recorded reason, reached and per-type blanks', () => {
  const s = M.normalizeSession(v2(), TT);
  assert.equal(s.reason, 'manual');
  assert.equal(s.reasonInferred, false);
  assert.equal(s.reached, 20);
  assert.equal(s.topics[0].blank, 1);
  assert.deepEqual(s.split.ok, [12, 200]);
});

test('unscoreable rows are dropped', () => {
  for (const bad of [null, undefined, 'x', 42, [], {}, { ts: 'soon', total: 5 }, { ts: 1, total: 0 }, { ts: 1, total: -3 }, { ts: true, total: 5 }]) {
    assert.equal(M.normalizeSession(bad, TT), null, JSON.stringify(bad));
  }
});

test('out-of-range numbers are clamped and numeric strings parsed', () => {
  const s = M.normalizeSession({ ts: '1757000000000', mode: 'blitz', correct: 30, total: '24', answered: 5, usedSec: -9 }, TT);
  assert.equal(s.correct, 24);
  assert.equal(s.answered, 24); // answered can never be below correct
  assert.equal(s.usedSec, 0);
  assert.equal(s.blank, 0);
});

test('a test type that no longer exists keeps its recorded label', () => {
  const s = M.normalizeSession({ ts: 1, mode: 'gone', modeLabel: 'Old mode', correct: 1, total: 2, answered: 2, usedSec: 100 }, TT);
  assert.equal(s.label, 'Old mode');
  assert.equal(s.limitSec, null);
  assert.equal(s.reason, 'complete');
  assert.equal(M.normalizeSession({ ts: 1, correct: 1, total: 2 }, TT).label, 'unknown');
});

test('malformed topic entries are skipped', () => {
  const s = M.normalizeSession(legacy({ topics: { a: 'x', b: [1, 0, 5], c: [5, 3, 10] } }), TT);
  assert.deepEqual(s.topics.map((t) => [t.key, t.correct, t.total]), [['c', 3, 3]]);
});

test('abandoned records normalise and clamp', () => {
  const a = M.normalizeAbandoned({ ts: 5, mode: 'daily', total: 20, answered: 25, reached: 30, elapsedSec: 99 }, TT);
  assert.equal(a.label, 'Daily');
  assert.equal(a.answered, 20);
  assert.equal(a.reached, 20);
  assert.equal(a.unanswered, 0);
  assert.equal(a.limitSec, 720);
  assert.equal(M.normalizeAbandoned({ total: 4 }, TT), null);
});

/* ---------------- statistics ---------------- */
test('linear trend fits an exact line and handles gaps and tiny inputs', () => {
  const f = M.linearTrend([1, 3, 5, 7]);
  near(f.slope, 2); near(f.intercept, 1); assert.equal(f.n, 4);
  near(M.linearTrend([4, 4, 4]).slope, 0);
  assert.equal(M.linearTrend([5]), null);
  assert.equal(M.linearTrend([]), null);
  assert.equal(M.linearTrend(null), null);
  const g = M.linearTrend([1, NaN, 5]); // x positions 0 and 2
  near(g.slope, 2); assert.equal(g.n, 2);
});

test('trend verdicts respect the better direction and the flat band', () => {
  assert.equal(M.trendVerdict('accuracy', { slope: 0.5, n: 5 }).dir, 'better');
  assert.equal(M.trendVerdict('accuracy', { slope: -0.5, n: 5 }).dir, 'worse');
  assert.equal(M.trendVerdict('timePerQ', { slope: -0.1, n: 5 }).dir, 'better');
  assert.equal(M.trendVerdict('timePerQ', { slope: 0.04, n: 5 }).dir, 'flat');
  assert.equal(M.trendVerdict('abandoned', { slope: 0.1, n: 5 }).dir, 'worse');
  assert.equal(M.trendVerdict('accuracy', { slope: 3, n: 2 }).dir, 'none');
  assert.equal(M.trendVerdict('nope', { slope: 3, n: 9 }).dir, 'none');
  near(M.trendVerdict('accuracy', { slope: 0.5, n: 5 }).per10, 5);
});

test('recent vs earlier: halves when short, last 5 vs previous 5 when long', () => {
  assert.equal(M.recentVsEarlier([70]), null);
  assert.deepEqual(M.recentVsEarlier([60, 80]), { recent: 80, earlier: 60, delta: 20, nRecent: 1, nEarlier: 1 });
  const three = M.recentVsEarlier([1, 2, 3]);
  near(three.recent, 2.5); near(three.earlier, 1);
  const long = M.recentVsEarlier(Array.from({ length: 12 }, (_, i) => i + 1));
  near(long.recent, 10); near(long.earlier, 5); assert.equal(long.nRecent, 5); assert.equal(long.nEarlier, 5);
  near(M.recentVsEarlier([10, NaN, 20]).delta, 10);
});

test('pacing verdicts match the results screen thresholds', () => {
  assert.equal(M.pacingVerdict(30, 0.4, 20), 'sink');
  assert.equal(M.pacingVerdict(30, 0.8, 20), 'slow');
  assert.equal(M.pacingVerdict(15, 0.3, 20), 'rushed');
  assert.equal(M.pacingVerdict(25, 0.3, 20), 'good');
  assert.equal(M.pacingVerdict(10, 0.3, null), null);
});

/* ---------------- A. overall ---------------- */
test('streaks: consecutive calendar days, alive through yesterday', () => {
  const ss = [at(2026, 9, 10), at(2026, 9, 11), at(2026, 9, 12, 9), at(2026, 9, 12, 22), at(2026, 9, 14), at(2026, 9, 15, 8)].map((ts) => ({ ts }));
  assert.deepEqual(M.streaks(ss, at(2026, 9, 15, 18)), { activeDays: 5, currentStreak: 2, longestStreak: 3 });
  assert.equal(M.streaks(ss, at(2026, 9, 16, 9)).currentStreak, 2);
  assert.equal(M.streaks(ss, at(2026, 9, 17, 9)).currentStreak, 0);
  assert.equal(M.streaks([{ ts: at(2026, 8, 31) }, { ts: at(2026, 9, 1) }], at(2026, 9, 1)).longestStreak, 2);
  assert.deepEqual(M.streaks([], at(2026, 9, 1)), { activeDays: 0, currentStreak: 0, longestStreak: 0 });
});

test('streak across a DST change (Nov 1 2026 in US time zones)', () => {
  const ss = [at(2026, 10, 31, 23), at(2026, 11, 1, 1), at(2026, 11, 2, 0, 30), at(2026, 11, 3, 23, 59)].map((ts) => ({ ts }));
  assert.deepEqual(M.streaks(ss, at(2026, 11, 3, 23, 59)), { activeDays: 4, currentStreak: 4, longestStreak: 4 });
});

test('date ranges start at midnight N-1 days ago', () => {
  const now = at(2026, 9, 15, 18);
  assert.equal(M.rangeStart('7', now), at(2026, 9, 9, 0));
  assert.ok(at(2026, 9, 8, 23, 59) < M.rangeStart('7', now));
  assert.equal(M.rangeStart('all', now), -Infinity);
  assert.equal(M.rangeStart('bogus', now), -Infinity);
});

test('daily volume bins every day in range and conserves totals', () => {
  const now = at(2026, 9, 15, 18);
  const ss = [{ ts: at(2026, 9, 10), total: 20, usedSec: 600 }, { ts: at(2026, 9, 15, 8), total: 24, usedSec: 300 }, { ts: at(2026, 9, 15, 9), total: 20, usedSec: 120 }];
  const v = M.dailyVolume(ss, '7', now);
  assert.equal(v.unit, 'day');
  assert.equal(v.bins.length, 7);
  assert.equal(v.bins[1].usedSec, 600);
  assert.equal(v.bins[6].sessions, 2);
  assert.equal(v.bins.reduce((a, b) => a + b.usedSec, 0), 1020);
  assert.equal(M.dailyVolume([], 'all', now).bins.length, 0);
  assert.equal(M.dailyVolume([], '30', now).bins.length, 30);
});

test('daily volume switches to weekly bins past 120 days', () => {
  const now = at(2026, 9, 15, 18);
  const ss = [{ ts: at(2026, 2, 1), total: 10, usedSec: 100 }, { ts: at(2026, 6, 1), total: 10, usedSec: 50 }, { ts: now, total: 10, usedSec: 25 }];
  const v = M.dailyVolume(ss, 'all', now);
  assert.equal(v.unit, 'week');
  assert.equal(v.bins.length, Math.ceil((M.daysBetween(at(2026, 2, 1), now) + 1) / 7));
  assert.equal(v.bins.reduce((a, b) => a + b.usedSec, 0), 175);
  assert.equal(v.bins.at(-1).usedSec, 25);
});

test('overall summary pools across sessions and counts abandonment', () => {
  const ss = [M.normalizeSession(legacy(), TT), M.normalizeSession(legacy({ mode: 'daily', correct: 18, total: 20, answered: 20, usedSec: 600 }), TT)];
  const ab = [M.normalizeAbandoned({ ts: 9, mode: 'daily', total: 20, answered: 3 }, TT)];
  const o = M.overallSummary(ss, ab, at(2026, 8, 20, 20));
  assert.equal(o.questions, 44);
  assert.equal(o.correct, 30);
  near(o.accuracy, (30 / 44) * 100);
  near(o.hitRate, (30 / 38) * 100);
  near(o.timePerQ, 1080 / 44);
  assert.equal(o.blanks, 6);
  near(o.abandonRate, 100 / 3);
  const empty = M.overallSummary([], [], 0);
  assert.equal(empty.accuracy, null);
  assert.equal(empty.abandonRate, null);
  assertFinite(empty);
});

test('per-type summaries: grouped, newest activity first, current label wins', () => {
  const ss = [
    M.normalizeSession(legacy({ ts: at(2026, 9, 1), modeLabel: 'Blitz old' }), TT),
    M.normalizeSession(legacy({ ts: at(2026, 9, 3), mode: 'gone', modeLabel: 'Retired' }), TT),
  ];
  const ab = [M.normalizeAbandoned({ ts: at(2026, 9, 5), mode: 'blitz', total: 24, answered: 1 }, TT)];
  const rows = M.modeSummaries(ss, ab, TT);
  assert.deepEqual(rows.map((r) => [r.mode, r.label, r.sessions, r.abandoned]), [['blitz', 'Blitz', 1, 1], ['gone', 'Retired', 1, 0]]);
  assert.equal(rows[0].accuracyVerdict.dir, 'none');
});

/* ---------------- B. per test type ---------------- */
function blitzHistory() {
  const log = [];
  [8, 10, 12, 14, 16, 18].forEach((correct, k) => log.push(v2({
    ts: at(2026, 9, 1 + k), correct, answered: 22, usedSec: k === 5 ? 480 : 420 - k * 10,
    reason: k === 5 ? 'time' : 'complete', modeLabel: k < 3 ? 'Blitz' : 'Blitz v2',
    topics: { roots: [Math.min(4, correct >> 2), 4, 120 - k * 10, 0], cubes: [1, 2, 60, 1] },
  })));
  return log;
}

test('mode report: series, trendlines, label changes and headline figures', () => {
  const model = M.buildDashboardModel({
    log: [...blitzHistory(), legacy({ ts: at(2026, 9, 2), mode: 'daily', total: 20, correct: 10, answered: 20, usedSec: 700 })],
    abandoned: [{ ts: at(2026, 9, 3, 20), mode: 'blitz', modeLabel: 'Blitz', total: 24, answered: 5, reached: 6, elapsedSec: 130 }],
    testTypes: TT, mode: 'blitz', now: at(2026, 9, 10),
  });
  const r = model.report;
  assert.equal(r.mode, 'blitz');
  assert.equal(r.series.accuracy.length, 6);
  assert.equal(r.series.abandoned.length, 7);
  assert.equal(r.series.abandoned[3].kind, 'abandoned');
  assert.equal(r.series.abandoned[3].y, 19);
  assert.deepEqual(r.series.abandoned.map((p) => p.i), [0, 1, 2, 3, 4, 5, 6]);
  assert.equal(r.trends.accuracy.verdict.dir, 'better');
  near(r.trends.accuracy.fit.slope, (2 / 24) * 100);
  assert.equal(r.trends.timePerQ.fit.n, 6);
  assert.deepEqual(r.labelChanges.map((c) => [c.i, c.label]), [[3, 'Blitz v2']]);
  near(r.kpis.timedOutPct, 100 / 6);
  near(r.kpis.bestAccuracy, 75);
  near(r.kpis.latestAccuracy, 75);
  assert.equal(r.kpis.budgetPerQ, 20);
  assert.equal(r.kpis.abandonedSessions, 1);
  near(r.kpis.abandonRate, 100 / 7);
  near(r.kpis.blanksPerSession, 2);
  assert.equal(r.kpis.blanksChange.delta, 0);
  assert.equal(r.history[0].ts, at(2026, 9, 6));
  assert.equal(r.history.filter((h) => h.kind === 'abandoned').length, 1);
  assert.equal(M.modeReport('nope', [], [], TT), null);
});

test('a test type with only abandoned sessions still reports', () => {
  const model = M.buildDashboardModel({ log: [], abandoned: [{ ts: 5, mode: 'daily', total: 20, answered: 2, reached: 3 }], testTypes: TT, now: 10 });
  assert.equal(model.selectedMode, 'daily');
  const k = model.report.kpis;
  assert.equal(k.sessions, 0);
  assert.equal(k.accuracy, null);
  assert.equal(k.abandonRate, 100);
  assert.equal(k.limitSec, 720);
  assert.deepEqual(model.report.topics, []);
  assertFinite(model);
});

test('question-type table: pooled figures, halves cut at session boundaries, blank rate from new rows only', () => {
  const S = (ts, topics) => ({ ts, topics: Object.entries(topics).map(([key, t]) => ({ key, correct: t[0], total: t[1], secs: t[2], blank: t[3] ?? null })) });
  const rows = M.topicTable([
    S(1, { x: [1, 2, 40], solo: [1, 4, 100], pair: [1, 1, 5] }),
    S(2, { x: [2, 2, 30, 0], pair: [0, 1, 5], b: [1, 4, 60, 2] }),
    S(3, { x: [2, 2, 20, 0], b: [2, 4, 40] }),
  ], 20);
  const by = Object.fromEntries(rows.map((r) => [r.key, r]));
  near(by.x.accuracy, (5 / 6) * 100);
  near(by.x.timePerQ, 15);
  assert.equal(by.x.sessions, 3);
  near(by.x.early.accuracy, 75); near(by.x.early.timePerQ, 17.5); assert.equal(by.x.early.questions, 4);
  near(by.x.late.accuracy, 100); near(by.x.late.timePerQ, 10);
  assert.equal(by.solo.early, null); // one session only
  assert.equal(by.pair.early, null); // under 4 questions
  near(by.x.blankRate, 0);
  near(by.b.blankRate, 50); // the legacy row (no blank count) is left out
  assert.equal(by.solo.blankRate, null);
  assert.equal(by.solo.verdict, 'good'); // 25s/Q: over budget (not "fast") but under 1.4× (not "slow")
  assert.equal(by.pair.verdict, 'good'); // 5s/Q is fast, but exactly 50% is not "under 50%"
  assert.equal(M.topicTable([S(1, { r: [0, 2, 10] })], 20)[0].verdict, 'rushed');
  assert.equal(M.topicTable([S(1, { z: [0, 2, 0, 2] }), S(2, { z: [0, 1, 0, 1] })], 20)[0].verdict, 'unanswered');
  assert.equal(M.topicTable([S(1, { z: [0, 2, 0, 2] }), S(2, { z: [0, 1, 0] })], 20)[0].verdict, 'rushed'); // a legacy row: blanks unknown
  assert.deepEqual(rows.map((r) => r.key), ['solo', 'b', 'pair', 'x']);
});

/* ---------------- whole model ---------------- */
test('empty and out-of-range models', () => {
  const none = M.buildDashboardModel({ log: [], abandoned: [], testTypes: TT, now: at(2026, 9, 15) });
  assert.equal(none.empty, true);
  assert.equal(none.hasAnyData, false);
  assert.equal(none.report, null);
  assertFinite(none);
  const old = M.buildDashboardModel({ log: [legacy({ ts: at(2026, 8, 1) })], abandoned: [], testTypes: TT, range: '7', now: at(2026, 9, 15) });
  assert.equal(old.empty, true);
  assert.equal(old.hasAnyData, true);
  assert.equal(old.volume.bins.length, 7);
});

test('mode selection falls back to the most recently active type', () => {
  const log = [legacy({ ts: at(2026, 9, 1) }), legacy({ ts: at(2026, 9, 2), mode: 'daily' })];
  assert.equal(M.buildDashboardModel({ log, testTypes: TT, mode: 'blitz', now: at(2026, 9, 3) }).selectedMode, 'blitz');
  assert.equal(M.buildDashboardModel({ log, testTypes: TT, mode: 'missing', now: at(2026, 9, 3) }).selectedMode, 'daily');
  const m = M.buildDashboardModel({ log: blitzHistory(), testTypes: TT, now: at(2026, 9, 10) });
  assert.equal(m.overall.typesImproving, 1);
  assert.equal(m.overall.typesWithTrend, 1);
});

/* ---------------- abandoned-session capture ---------------- */
test('in-flight sweep: this tab or a stale heartbeat is abandoned, a live tab is kept', () => {
  const now = 1_000_000;
  const { keep, abandoned } = M.sweepInflight({
    1: { ts: 1, tabId: 'me', lastSeen: now - 1000, mode: 'blitz' },
    2: { ts: 2, tabId: 'other', lastSeen: now - 5000, mode: 'blitz' },
    3: { ts: 3, tabId: 'other', lastSeen: now - M.STALE_MS - 1, mode: 'daily' },
    4: { ts: 4, tabId: 'other', mode: 'daily' },
    5: 'garbage', 6: null,
  }, { tabId: 'me', now });
  assert.deepEqual(Object.keys(keep), ['2']);
  assert.deepEqual(abandoned.map((a) => a.ts), [1, 3, 4]);
  assert.ok(abandoned.every((a) => !('tabId' in a)));
  assert.deepEqual(M.sweepInflight(null, { tabId: 'me', now }), { keep: {}, abandoned: [] });
  assert.deepEqual(M.sweepInflight([1, 2], { tabId: 'me', now }).abandoned, []);
});

/* ---------------- robustness ---------------- */
test('fuzz: 600 random and malformed rows never produce NaN or Infinity', () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const junk = [null, undefined, '', 'abc', -5, 0, NaN, Infinity, true, [], {}];
  const base = at(2026, 6, 1);
  const log = Array.from({ length: 600 }, () => {
    if (rnd() < 0.1) return pick(junk);
    const total = rnd() < 0.05 ? pick(junk) : 1 + Math.floor(rnd() * 30);
    const n = Number(total) || 0;
    return {
      ts: rnd() < 0.03 ? pick(junk) : base + Math.floor(rnd() * 110) * 86400000 + Math.floor(rnd() * 86400000),
      mode: pick(['blitz', 'daily', 'gone', undefined]),
      correct: rnd() < 0.05 ? pick(junk) : Math.floor(rnd() * (n + 3)),
      total,
      answered: rnd() < 0.05 ? pick(junk) : Math.floor(rnd() * (n + 3)),
      usedSec: rnd() < 0.05 ? pick(junk) : Math.floor(rnd() * 900),
      reason: pick(['complete', 'time', 'manual', 'weird', undefined]),
      limitSec: pick([480, 720, 0, undefined, 'x']),
      reached: pick([undefined, 0, 3, 99, 'x']),
      topics: rnd() < 0.1 ? pick(junk) : { t1: [Math.floor(rnd() * 3), Math.floor(rnd() * 3), rnd() * 99, pick([undefined, 0, 1, 'x'])], t2: pick(junk) },
      split: pick([undefined, null, { ok: [1, 2] }]),
    };
  });
  const abandoned = Array.from({ length: 60 }, () => (rnd() < 0.2 ? pick(junk) : {
    ts: base + Math.floor(rnd() * 110) * 86400000, mode: pick(['blitz', 'daily', 'gone']), total: Math.floor(rnd() * 25), answered: Math.floor(rnd() * 30), reached: pick([undefined, 2, 50]), elapsedSec: pick([undefined, 30, 'x']),
  }));
  for (const range of M.RANGES.map((r) => r.key)) {
    for (const mode of ['blitz', 'daily', 'gone', null]) {
      assertFinite(M.buildDashboardModel({ log, abandoned, testTypes: TT, range, mode, now: base + 115 * 86400000 }), `model[${range},${mode}]`);
    }
  }
});

test('regression: the real ucat-practice-log.md rebuilds with matching totals', () => {
  const file = path.join(path.dirname(ROOT), 'ucat-practice-log.md');
  if (!existsSync(file)) return;
  const mmss = (t) => { const [m, s] = t.split(':').map(Number); return m * 60 + s; };
  const rows = readFileSync(file, 'utf8').split('\n').filter((l) => /^\| \d{4}-\d{2}-\d{2} /.test(l));
  const log = rows.map((l) => {
    const c = l.split('|').slice(1, -1).map((x) => x.trim());
    const [date, time] = c[0].split(' ');
    const [y, mo, d] = date.split('-').map(Number);
    const [h, mi] = time.split(':').map(Number);
    const [correct, total] = c[2].split('/').map(Number);
    const topics = Object.fromEntries((c[7] || '').split(', ').filter(Boolean).map((t) => {
      const m = t.match(/^(\S+) (\d+)s \((\d+)\/(\d+)\)$/);
      return m ? [m[1], [+m[3], +m[4], +m[2] * +m[4]]] : null;
    }).filter(Boolean));
    return { ts: at(y, mo, d, h, mi), mode: c[1].replace(/ v2$/, ''), modeLabel: c[1], correct, total, answered: +c[4].split('/')[0], usedSec: mmss(c[5]), topics };
  });
  assert.ok(log.length > 0);
  const model = M.buildDashboardModel({ log, abandoned: [], testTypes: {}, now: Math.max(...log.map((e) => e.ts)) });
  assert.equal(model.overall.sessions, log.length);
  assert.equal(model.overall.correct, log.reduce((a, e) => a + e.correct, 0));
  near(model.overall.usedSec, log.reduce((a, e) => a + e.usedSec, 0));
  assertFinite(model);
  for (const m of model.modes) {
    const report = M.buildDashboardModel({ log, testTypes: {}, mode: m.mode, now: model.now }).report;
    assert.equal(report.mode, m.mode);
    assert.equal(report.kpis.sessions, log.filter((e) => e.mode === m.mode).length);
    assertFinite(report, `report[${m.mode}]`);
  }
  const blitz = M.buildDashboardModel({ log, testTypes: {}, mode: 'Mental math blitz', now: model.now }).report;
  if (blitz && log.some((e) => e.modeLabel === 'Mental math blitz v2')) assert.equal(blitz.labelChanges.at(-1)?.label, 'Mental math blitz v2');
});

/* ---------------- report ---------------- */
const failed = results.filter((r) => !r[0]);
for (const [ok, name, msg] of results) console.log(`${ok ? '✓' : '✗'} ${name}${ok ? '' : `\n    ${msg}`}`);
console.log(`\n${results.length - failed.length}/${results.length} passed (TZ=${Intl.DateTimeFormat().resolvedOptions().timeZone})`);
process.exit(failed.length ? 1 : 0);
