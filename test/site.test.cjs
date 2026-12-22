const test = require('node:test'), as = require('node:assert/strict'), {readResume, unsupportedNumbers} = require('../site/resume.js'), E = require('../site/engine.js'), {awards: A} = require('../site/data/awards.json');
const CV = `Sam Rivera
sam@udel.edu | (302) 555-0199
EDUCATION
University of Delaware, Newark, DE
Bachelor of Science in Chemical Engineering, Expected May ${new Date().getFullYear() + (new Date().getMonth() >= 7 ? 1 : 0)}
Cumulative GPA: 3.81/4.00
RESEARCH
• Built a kinetic model that cut simulation time by 40% across
12 catalyst systems
• Presented results at the 2026 AIChE Annual Meeting`;
test('reads a resume without AI', () => { const r = readResume(CV); as.equal(r.name, 'Sam Rivera'); as.match(r.school, /^University of Delaware/); as.equal(r.major, 'Chemical Engineering'); as.equal(r.gpa, '3.81'); as.equal(r.level, 'sr'); as.ok(r.facts.some(f => /AIChE/.test(f))); as.ok(!r.facts.some(f => /555|@/.test(f))); });
test('survives odd input', () => { for (const x of ['', null, '•', 'GPA', 'x'.repeat(5000)]) as.ok(Array.isArray(readResume(x).facts)); });
test('finds numbers the facts do not support', () => as.deepEqual(unsupportedNumbers('Cut time by 40% over 15 systems for $1,000', ['by 40% across 12 systems', '$1000']), ['15']));
test('matching and freshness', () => { const p = {school: 'UD', level: 'sr', fields: ['cheme'], gpa: '3.8', cit: 'us', flags: {}}, base = A.map(a => ({...a, state: a.deadline >= '2027-01-01' && a.state === 'current' ? 'current' : a.state, checked: '2026-12-21'})); const n = t => E.rank(base, p, t).filter(j => j.live).length; if (base.some(a => a.state === 'current')) as.ok(n('2026-12-21') > 0); as.equal(n('2027-02-15'), 0); });
test('calendar has four reminders', () => as.equal(E.icsFor([{id: 'a', name: 'A', deadline: '2027-03-01', dlKind: 'exact'}]).match(/BEGIN:VALARM/g).length, 4));
