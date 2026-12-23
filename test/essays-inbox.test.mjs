import test from 'node:test'; import as from 'node:assert/strict'; import { createRequire } from 'node:module'; import { readFile } from 'node:fs/promises';
import { applyAnswers, addSuggestion } from '../scripts/inbox.mjs'; import { decide } from '../scripts/lib.mjs';
const need = createRequire(import.meta.url), E = need('../site/essays.js'), data = JSON.parse(await readFile(new URL('../site/data/awards.json', import.meta.url), 'utf8')), T = '2026-12-22', copy = () => structuredClone(data);
test('sponsor questions fill in by themselves and own answers survive a change', () => {
  const a = { essays: [{ q: 'Describe your leadership.', limit: 500 }] }, l = E.essayList(a, { prompt: 'Old one', draft: 'hello', e: { 'q-gone': { q: 'A question that was removed', draft: 'kept' } } });
  as.equal(l[0].q, 'Describe your leadership.'); as.equal(l[0].limit, 500); as.ok(l.some(x => x.old && x.draft === 'kept')); as.equal(l.at(-1).draft, 'hello'); as.equal(E.essayList({}, null).length, 1);
});
test('question keys are unique within an award', () => { for (const a of data.awards.filter(a => a.essays)) as.equal(new Set(a.essays.map(e => E.qKey(e.q))).size, a.essays.length, a.name); });
test('the closest past essay comes first, and unrelated ones are not called similar', () => {
  const r = E.rankPast('Provide an example of when you showed leadership.', [{ q: 'Explain your interest in polymer chemistry', draft: '' }, { q: 'Describe one specific example of your leadership.', draft: '' }]);
  as.match(r[0].q, /leadership/); as.ok(r[0].similar); as.ok(!r[1].similar);
});
test('finds the old award name in reused text', () => { const A = { name: 'Truman Scholarship', sponsor: 'Harry S. Truman Foundation' }, B = { name: 'Boren Scholarship', sponsor: 'NSEP' }; as.deepEqual(E.leftovers('The Truman Scholarship would help me.', A, B), ['Truman Scholarship']); as.deepEqual(E.leftovers('I want to serve.', A, B), []); });
test('counts characters or words', () => { as.equal(E.sizeOf('ab cd', 'characters'), 5); as.equal(E.sizeOf('ab cd', 'words'), 2); });
test('reads owner answers and ignores everything else', () => {
  const d = copy(), r = applyAnswers(d, 'Hello\npat-tillman-scholarship | open\ndar-scholarships | closed\nboren-scholarship | open | 2027-01-28\nno-such-award | open\n$(rm -rf /) | open\namgen-scholars | open | 2020-01-01', T);
  as.equal(r.done.length, 3); as.equal(r.bad.length, 2); as.equal(d.awards.find(a => a.id === 'boren-scholarship').deadline, '2027-01-28'); as.equal(d.awards.find(a => a.id === 'dar-scholarships').state, 'closed');
});
const good = 'Name: Test Grant\nSponsor: A Club\nOfficial page: https://club.example.org/grant\nDeadline: 2027-03-01\nAmount: $1,000\nUD students only: yes\nClass years: Junior, Graduate\nWho can apply: Chess players\nEssay question: Why chess?';
test('an approved suggestion becomes an award', () => { const d = copy(), a = addSuggestion(d, good, T); as.equal(a.school, 'udel'); as.deepEqual(a.levels, ['jr', 'ma', 'phd1', 'phd2']); as.equal(a.amountMin, 1000); as.equal(a.essays[0].q, 'Why chess?'); as.equal(a.state, 'current'); as.throws(() => addSuggestion(d, good, T), /already/); });
test('bad suggestions are refused', () => { for (const [x, y] of [['https://club.example.org/grant', 'http://x.org'], ['2027-03-01', 'soon'], ['2027-03-01', '2025-03-01'], ['https://club.example.org/grant', 'https://www.fastweb.com/x'], ['Test Grant', '']]) as.throws(() => addSuggestion(copy(), good.replace(x, y), T)); });
test('empty fields do not swallow the next line', () => { const a = addSuggestion(copy(), good.replace('A Club', ''), T); as.equal(a.sponsor, ''); });
test('every new listing says when it is due and how that was proved', () => { for (const a of data.awards.filter(a => a.active !== false && a.state === 'current')) { as.ok(a.deadline || ['rolling', 'varies'].includes(a.dlKind), a.name); as.ok(a.proof, a.name); as.match(a.url, /^https:\/\//); } });
test('a yearly booklet page confirms its awards only while that year is shown', () => {
  const a = data.awards.find(x => x.id === 'philip-l-bartlett-scholarship'), pg = y => ({ ok: true, status: 200, text: `Scholarship Compendium Flipbook ${y}\n` + 'Find and apply for scholarships here. '.repeat(20) });
  as.equal(decide(a, pg('2027-2028'), '2027-01-02', { shared: true }).award.checked, '2027-01-02');
  as.equal(decide(a, pg('2028-2029'), '2027-01-02', { shared: true }).review.length, 1);
  as.match(decide({ ...a, state: 'closed' }, pg('2028-2029'), '2027-12-02', { shared: true }).review[0], /booklet/);
});
