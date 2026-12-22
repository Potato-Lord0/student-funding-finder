const test = require('node:test'), as = require('node:assert/strict'), T = require('../site/tags.js'), V = require('../site/voice.js'), {readResume} = require('../site/resume.js'), {awards: A} = require('../site/data/awards.json');
const by = n => A.find(a => a.name.includes(n));
test('every award has tags, and every question has a group', () => {
  for (const a of A) as.ok(T.tagsOf(a).length, a.name);
  const known = new Set(T.QGROUPS.flatMap(g => g[1])), used = new Set(A.flatMap(a => (a.conds || []).map(c => c.k))); as.deepEqual([...used].filter(k => !known.has(k)), []);
});
test('tags follow the award wording', () => {
  as.ok(T.tagsOf(by('Boren')).includes('language')); as.ok(T.tagsOf(by('Rhodes')).includes('nomination')); as.ok(T.tagsOf(by('Soros')).includes('heritage')); as.ok(!T.tagsOf(by('Tau Beta Pi')).includes('udonly'));
});
test('an award the student added gets tags without a rule change', () => { const t = T.tagsOf({id: 'x', name: 'Coastal Climate Grant', sponsor: 'Example', about: 'For ocean research', fields: [], levels: [], conds: []}); as.ok(t.includes('environment') && t.includes('research')); });
test('search needs every word and starts at word beginnings', () => { as.ok(T.matchesSearch(by('Boren'), 'boren abroad')); as.ok(!T.matchesSearch(by('Boren'), 'boren poultry')); as.ok(!T.matchesSearch({name: 'Farm fund', about: '', fields: [], levels: []}, 'arm')); });
test('interests and keywords are named', () => { const h = T.interestHits(by('Boren'), {interests: ['language'], keywords: 'boren; zebra'}); as.ok(h.includes('Languages') && h.includes('boren') && !h.includes('zebra')); });
const MINE = `I'm not sure when I got hooked on polymers. It was probably the day the reactor clogged. We spent an hour taking it apart, and I didn't mind at all. I wanted to know why it had failed. So I went back through the logs, and I found the pump had been running slow for a week. That's the part I like. You look at a mess, and it turns out there's a reason for it. I've done that on three projects now, and it's still my favorite part of the week.`;
test('describes a voice', () => { const v = V.voiceOf(MINE); as.ok(v.avg < 15 && v.contractions > .8); as.ok(V.describeVoice(v).some(x => /contractions/.test(x))); as.equal(V.voiceOf('Too short.'), null); });
test('flags a draft that sounds like someone else, and leaves a matching one alone', () => {
  const r = V.compareVoice(`Ever since I was a child, I have been passionate about leveraging multifaceted scientific methodologies in order to make a difference in the lives of underserved communities across the entire world. Furthermore, my invaluable experiences have fostered an unwavering commitment to interdisciplinary collaboration, which I will continue to pursue with hard work and dedication.`, MINE);
  as.ok(r.notes.some(n => /average/.test(n)) && r.notes.some(n => /passionate about/.test(n)) && r.notes.some(n => /interdisciplinary/.test(n)));
  as.deepEqual(V.compareVoice(`I spent the summer on one pump. It kept failing, and I didn't know why. So I read the logs, and I took it apart twice. It turned out the seal was worn. That's a small thing, but it had cost us a week.`, MINE).notes, []);
});
test('abbreviations do not end sentences', () => as.equal(V.sentences('I work with Dr. Lee on the U.S. grid. We meet every week.').length, 2));
test('related facts come first', () => { const r = V.rankFacts(['Coached a swim team', 'Built a kinetic model for catalysis'], 'Describe your work in catalysts and kinetics'); as.match(r[0].f, /kinetic/); as.equal(r[0].i, 1); });
test('a starter uses only given facts', () => { const s = V.starter({goals: 'a PhD in catalysis'}, ['Bachelor of Science in Physics', 'Built a kinetic model'], 'the award'); as.match(s, /I built a kinetic model\./); as.ok(!/Bachelor/.test(s)); as.match(s, /My goal: a PhD in catalysis\./); });
test('reads a LinkedIn PDF', () => {
  const r = readResume(`Contact\nwww.linkedin.com/in/me (LinkedIn)\nTop Skills\nPython\nCatalysis\nSam Rivera\nStudent at University of Delaware\nSummary\nI like finding out why things fail.\nI work on polymers.\nExperience\nUniversity of Delaware\nResearch Assistant\nBuilt a kinetic model that cut simulation time by 40%\nPage 1 of 2\nEducation\nUniversity of Delaware`);
  as.ok(r.linkedin); as.notEqual(r.name, 'Top Skills'); as.notEqual(r.name, 'Contact'); as.match(r.sample, /why things fail/); as.ok(!r.facts.some(f => /Page 1/.test(f)));
});
