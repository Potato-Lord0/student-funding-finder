import test from 'node:test'; import assert from 'node:assert/strict'; import { readFile } from 'node:fs/promises';
import { htmlToText, findDates, deadlineDates, saysClosed, decide, sectionFor, todayIn } from '../scripts/lib.mjs';
import { run } from '../scripts/check.mjs'; import { confirm } from '../scripts/confirm.mjs';
const T = '2026-12-21', pad = 'Lorem ipsum filler text about the program and its history. '.repeat(12);
const pg = t => ({ ok: true, status: 200, text: htmlToText(`<div>${pad}</div>` + t) }), A = o => ({ id: 'x', name: 'X Award', url: 'https://x.org/', source: 'https://x.org/', state: 'waiting', deadline: '', dlKind: 'unknown', dlNote: '', checked: '2026-11-01', ...o });
const due = t => deadlineDates(htmlToText(t)).map(d => d.iso);

// Wording taken from real sponsor pages, December 2026.
test('reads real deadline wording', () => {
  assert.deepEqual(due("<p>Applications for the 2027-2028 incoming class are due Thursday, January 7, 2027.</p>"), ['2027-01-07']);
  assert.deepEqual(due('<p>APPLICATION DEADLINE: The 2027 cycle deadline is January 31, 2027.</p>'), ['2027-01-31']);
  assert.deepEqual(due('<p>The application will close on Tuesday, January 26, 2027 at 12 pm.</p><p>Reference Letters are due Tuesday, February 2, 2027.</p>'), ['2027-01-26', '2027-02-02']);
  assert.deepEqual(due('<p>The scholarship application is open through January 31, 2027, 11:59 p.m.</p>'), ['2027-01-31']);
  assert.deepEqual(due('<div>Application deadline:</div><div>February 1, 2027 (11:59 PM EST)</div>'), ['2027-02-01']);
  assert.deepEqual(due('<p>Application Priority Date: February 15, 2027</p><p>Applications open: November 2, 2026</p>'), ['2027-02-15']);
  assert.deepEqual(due('<p>Application deadline Wednesday 14th October 2026</p>'), ['2026-10-14']);
  assert.deepEqual(due('<p>Truman Application Deadline: February 2, 2027</p><p>Finalists Notified: February 15, 2027</p>'), ['2027-02-02']);
});
test('ignores dates that are not deadlines or have no year', () => {
  assert.deepEqual(due('<p>Deadline May 15</p><p>Last updated December 3, 2026</p><p>Open date: February 8, 2027</p>'), []);
  assert.equal(findDates('February 30, 2027').length, 0);
});
test('catches a weekday that contradicts its date', () => assert.equal(findDates('Thursday, February 4, 2026')[0].weekdayWrong, true));
test('spots closed wording', () => { for (const s of ['The KHS application to join the 2027 cohort is now closed.', 'Registration is no longer available', 'The application for the 2027 fellowship has closed.']) assert.ok(saysClosed(s), s); assert.ok(!saysClosed('Our office is closed on all U.S. federal holidays.')); });

test('confirms, opens, closes and hides', () => {
  let r = decide(A({ state: 'current', deadline: '2027-01-31' }), pg('<p>Deadline: January 31, 2027</p>'), T); assert.equal(r.award.checked, T); assert.equal(r.review.length, 0);
  r = decide(A(), pg('<p>Deadline: March 1, 2027</p>'), T); assert.equal(r.award.state, 'current'); assert.equal(r.award.deadline, '2027-03-01');
  r = decide(A(), pg('<p>Deadline: March 1</p>'), T); assert.equal(r.award.state, 'waiting');
  r = decide(A(), pg('<p>Deadline: March 1, 2027</p><p>Deadline: April 1, 2027</p>'), T); assert.equal(r.award.state, 'waiting'); assert.equal(r.review.length, 1);
  r = decide(A({ state: 'current', deadline: '2026-12-20' }), { ok: false, error: 'timed out' }, T); assert.equal(r.award.state, 'closed');
  const gone = pg('<p>See you next year</p>'); r = decide(A({ state: 'current', deadline: '2027-01-31' }), gone, T); assert.equal(r.award.state, 'current'); assert.equal(r.review.length, 1); assert.notEqual(r.award.checked, T);
  r = decide(r.award, gone, T); assert.equal(r.award.state, 'waiting');
  r = decide(A({ state: 'current', deadline: '2027-01-31' }), { ok: false, status: 404 }, T); assert.equal(r.award.state, 'waiting');
  r = decide(A({ state: 'current', deadline: '2027-01-31' }), { ok: false, status: 403, blocked: true }, T); assert.equal(r.award.state, 'current'); assert.notEqual(r.award.checked, T);
  r = decide(A({ state: 'closed', deadline: '2026-10-30' }), pg('<p>Application deadline: October 29, 2027</p>'), '2027-08-05'); assert.equal(r.award.state, 'current');
  r = decide(A({ state: 'current', deadline: '2027-01-29', check: { rule: 'last-friday-january', keep: 'last friday in january' } }), pg('<p>The deadline is the last Friday in January</p>'), T); assert.equal(r.award.deadline, '2027-01-29'); assert.equal(r.award.checked, T);
});
test('keeps shared pages apart', async () => {
  const text = htmlToText('<table><tr><td>Boren & Smith Award</td><td>Deadline 2/26/2027</td></tr><tr><td>Career-Based Scholarship</td><td>Deadline 5/17/2027</td></tr></table>');
  const a = A({ id: 'a', name: 'Boren and Smith Award' }), b = A({ id: 'b', name: 'Career', check: { anchor: 'Career-Based Scholarship' } });
  assert.ok(sectionFor(text, a, [a, b]).includes('2/26')); assert.ok(!sectionFor(text, a, [a, b]).includes('5/17'));
  const r = await run({ awards: [a, b], pages: {}, today: T, fetchPage: async () => ({ ok: true, status: 200, text }), log() {} });
  assert.deepEqual(r.awards.map(x => x.deadline), ['2027-02-26', '2027-05-17']);
});
test('flags changed eligibility wording', async () => {
  const go = (t, pages) => run({ awards: [A()], pages, today: T, fetchPage: async () => pg(t), log() {} });
  const one = await go('<p>Minimum GPA 3.0</p>', {}), two = await go('<p>Minimum GPA 3.5</p>', one.pages); assert.equal(one.review.length, 0); assert.match(two.review[0].reason, /eligibility/);
});
test('a total outage changes nothing except passed deadlines', async () => {
  const { awards } = JSON.parse(await readFile(new URL('../site/data/awards.json', import.meta.url))), day = '2020-01-01';
  const r = await run({ awards, pages: {}, today: day, fetchPage: async () => ({ ok: false, error: 'offline' }), log() {} });
  assert.deepEqual(r.awards.map(a => a.state), awards.map(a => a.state)); assert.ok(r.read === 0);
});
test('confirming by hand is validated', () => {
  const d = () => ({ awards: [A()] }); assert.equal(confirm(d(), 'x', 'open', '2027-03-01', '', T).state, 'current');
  for (const bad of [['nope', 'open'], ['x', 'open'], ['x', 'open', '2027-02-30'], ['x', 'open', '2025-01-01'], ['x', 'waiting', '', 'http://a']]) assert.throws(() => confirm(d(), ...bad.concat(['', '', '', '']).slice(0, 4), T));
});
test('uses a real browser only when plain reading is not enough', async () => {
  let n = 0; const a = A({ state: 'current', deadline: '2027-01-31' }), base = { awards: [a], pages: {}, today: T, log() {} };
  const renderPage = async () => { n++; return pg('<p>Deadline: January 31, 2027</p>'); };
  let r = await run({ ...base, fetchPage: async () => ({ ok: true, status: 200, text: 'Loading' }), renderPage }); assert.equal(r.awards[0].checked, T); assert.equal(n, 1);
  await run({ ...base, fetchPage: async () => pg('<p>Deadline: January 31, 2027</p>'), renderPage }); assert.equal(n, 1);
  await run({ ...base, fetchPage: async () => ({ ok: false, status: 403, blocked: true }), renderPage }); assert.equal(n, 1); // a refusal is respected
});
test('the award list is well formed', async () => {
  const { awards } = JSON.parse(await readFile(new URL('../site/data/awards.json', import.meta.url))), ids = new Set();
  for (const a of awards) { assert.ok(!ids.has(a.id), a.id); ids.add(a.id); assert.match(a.url, /^https:\/\//); assert.ok(['current', 'waiting', 'closed'].includes(a.state), a.id); assert.match(a.checked, /^\d{4}-\d\d-\d\d$/); if (a.check?.keep) new RegExp(a.check.keep); assert.ok(!/accesslex|fastweb|scholarships\.com|bold\.org/.test(a.url)); }
});

test('a date that belongs to another award on the page does not open this one', () => {
  const g = pg('<p>Applications are open. Deadline: January 5, 2027</p>');
  assert.equal(decide(A(), g, T, { shared: true, taken: ['2027-01-05'] }).award.state, 'waiting'); assert.equal(decide(A(), g, T, { shared: true, taken: [] }).award.state, 'current');
});
test('a blocked site asks for a person only after 18 days', () => {
  const b = { ok: false, status: 403, blocked: true }, a = { ...A(), state: 'current', deadline: '2027-06-01', checked: T };
  assert.equal(decide(a, b, T).review.length, 0); assert.equal(decide({ ...a, checked: '2026-11-30' }, b, T).review.length, 1);
});
test('does not open an award when the deadline depends on who applies', () => {
  const g = pg('<h2>US citizens resident in the USA</h2><p>Application deadline: 14 October 2026</p><h2>All other eligible applicants</h2><p>Application deadline: depends on the course, usually either 8 December 2026 or 6 January 2027</p>');
  let r = decide(A(), g, T); assert.equal(r.award.state, 'waiting'); assert.equal(r.review.length, 1);
  r = decide(r.award, g, T); assert.equal(r.review.length, 0);
});
