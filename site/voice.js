/* Learns how someone writes from their own samples by counting, then compares a draft with it. No AI, and nothing leaves the browser. */
const STOCK = ['passionate about', 'ever since i was', 'from a young age', 'in today\'s world', 'in today\'s society', 'make a difference', 'dream come true', 'unique opportunity', 'i am writing to', 'thrilled to', 'honed my', 'delve', 'tapestry', 'testament to', 'leverage', 'cutting-edge', 'furthermore', 'moreover', 'pivotal', 'invaluable', 'fostered', 'underscores', 'multifaceted', 'think outside the box', 'hard work and dedication', 'needless to say', 'at the end of the day'];
const LINKS = ['but', 'so', 'and', 'because', 'however', 'therefore', 'although', 'while', 'instead', 'also', 'then', 'still', 'yet'];
const tokens = t => (String(t).toLowerCase().replace(/[\u2018\u2019]/g, "'").match(/[a-z]+(?:'[a-z]+)?/g) || []);
function sentences(t) {
  return String(t).replace(/\b(Dr|Prof|Mr|Mrs|Ms|St|vs|etc|e\.g|i\.e|U\.S|Ph\.D|B\.S|M\.S)\./g, m => m.replace(/\./g, '\u0001')).split(/(?<=[.!?])["')\u201d]*\s+|\n{2,}/).map(s => s.replace(/\u0001/g, '.').replace(/\s+/g, ' ').trim()).filter(s => s.split(' ').length > 2);
}
function voiceOf(text) {
  const t = String(text || ''), w = tokens(t), s = sentences(t), len = s.map(x => x.split(' ').length); if (w.length < 30 || !s.length) return null;
  const avg = len.reduce((a, b) => a + b, 0) / len.length, sorted = [...len].sort((a, b) => a - b);
  const per = n => n / w.length * 100, count = f => w.filter(f).length;
  return {words: w.length, sentences: s.length, avg, long: sorted[Math.floor((sorted.length - 1) * .9)], short: len.filter(n => n <= 8).length / len.length,
    contractions: per(count(x => /'(m|re|ve|ll|d|t)$/.test(x) || /^(it|that|there|what|here)'s$/.test(x))), first: per(count(x => /^(i|i'm|i've|i'd|i'll|my|me)$/.test(x))),
    links: LINKS.map(k => [k, per(count(x => x === k))]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 4).map(x => x[0])};
}
function describeVoice(v) {
  return [`Sentences average ${Math.round(v.avg)} words, and most stay under ${v.long + 1}.`,
    v.short > .25 ? 'You often use short sentences.' : v.short < .08 ? 'You rarely use very short sentences.' : 'You mix short and long sentences.',
    v.contractions >= .8 ? 'You use contractions such as "I\'m" and "don\'t".' : v.contractions > .15 ? 'You use contractions now and then.' : 'You write words out in full, such as "I am" and "do not".',
    v.links.length ? `You usually link ideas with ${v.links.map(x => '"' + x + '"').join(', ')}.` : ''].filter(Boolean);
}
/** Compare a draft with the student's samples. known: other words of theirs, such as resume facts and the essay question. */
function compareVoice(draft, samples, known = '') {
  const mine = voiceOf(samples), d = voiceOf(draft), out = []; if (!mine) return {error: 'Add a writing sample of at least a few sentences first.'}; if (!d) return {error: 'Write at least 30 words first.'};
  const r = d.avg / mine.avg; if (r > 1.35) out.push(`Your sentences here average ${Math.round(d.avg)} words. In your samples it is ${Math.round(mine.avg)}, so try splitting some.`); if (r < .65) out.push(`Your sentences here average ${Math.round(d.avg)} words. In your samples it is ${Math.round(mine.avg)}, so try joining some.`);
  const long = sentences(draft).filter(s => s.split(' ').length > Math.max(mine.long * 1.3, 28)).slice(0, 3); for (const s of long) out.push(`Longer than you usually write: "${s.split(' ').slice(0, 9).join(' ')}..."`);
  if (mine.contractions >= .8 && d.contractions < .15) out.push('Your samples use contractions and this draft has almost none. That may be right for a formal essay.');
  if (mine.contractions < .15 && d.contractions >= .8) out.push('Your samples avoid contractions, but this draft uses them.');
  const low = s => String(s).toLowerCase().replace(/[\u2018\u2019]/g, "'"), stock = STOCK.filter(p => low(draft).includes(p) && !low(samples).includes(p)); if (stock.length) out.push('Stock phrases you never use in your samples: ' + stock.join(', ') + '.');
  const stem = x => x.replace(/'s$/, '').replace(/(ations?|ingly|edly|ings?|ied|ies|ers?|ed|es|ly|s|e|y)$/, ''), have = new Set(tokens(samples + ' ' + known).map(stem));
  const odd = [...new Set(tokens(draft).filter(x => x.length >= 9 && !have.has(stem(x)) && !stock.some(k => k.includes(x))))].sort((a, b) => b.length - a.length).slice(0, 8); if (odd.length) out.push('Longer words not found in your samples or facts: ' + odd.join(', ') + '. Keep them only if you would say them.');
  const starts = {}; for (const s of sentences(draft)) { const k = tokens(s).slice(0, 2).join(' '); starts[k] = (starts[k] || 0) + 1; } const rep = Object.entries(starts).filter(([, n]) => n >= 3).map(([k, n]) => `"${k}" (${n} times)`); if (rep.length) out.push('Several sentences start the same way: ' + rep.join(', ') + '.');
  return {notes: out, rough: mine.words < 300};
}
/** Order facts by how much they share with the question and the award. */
function rankFacts(facts, about) {
  const skip = new Set('about their there which would could should these those where while other student students university program award scholarship fellowship describe explain please'.split(' ')), cut = x => x.slice(0, 6);
  const want = new Set(tokens(about).filter(x => x.length > 4 && !skip.has(x)).map(cut));
  return facts.map((f, i) => ({f, i, n: new Set(tokens(f).filter(x => x.length > 4).map(cut).filter(x => want.has(x))).size})).sort((a, b) => b.n - a.n || a.i - b.i);
}
/** Turn a resume line into a first-person sentence when it starts with a past-tense verb. */
function asSentence(f) {
  const t = f.trim().replace(/[.;,\s]+$/, ''), v = t.split(' ')[0];
  return /^[A-Z][a-z]+ed$/.test(v) || /^(Built|Led|Wrote|Ran|Won|Taught|Made|Began|Grew|Held|Gave|Took|Found|Kept|Cut|Set|Spoke|Drove|Oversaw)$/.test(v) ? 'I ' + v.toLowerCase() + t.slice(v.length) + '.' : t + '.';
}
/** A starting outline made only of the student's own goal and facts. */
function starter(p, facts, awardName) {
  facts = facts.filter(f => !/^(bachelor|master|doctor|associate|b\.?s|m\.?s|cumulative|gpa|major|minor|expected)\b/i.test(f)).slice(0, 3);
  return [`[Open with one specific moment or problem that led you here.]`, facts.map(asSentence).join(' ') + ` [Say what you learned or why it mattered.]`, `[Connect this to ${awardName}: what it would let you do.]` + (p.goals ? ` My goal: ${p.goals.replace(/[.\s]+$/, '')}.` : ' [State your goal.]')].join('\n\n');
}
/** A request the student can paste into an AI tool themselves, if their program allows it. */
function helpRequest({award, question, limit, unit = 'words', facts, goals, samples, voice, draft}) {
  return `Help me with an application essay. ${draft ? 'Edit my draft' : 'Write a first draft'} so it sounds like me, not like an AI.\n\nAWARD: ${award.name}, ${award.sponsor}. ${award.about}\nQUESTION: ${question || 'a general statement of interest'}${limit ? '\nLIMIT: ' + limit + ' ' + unit : ''}\nGOAL: ${goals || 'not given'}\n\nRULES\n- Use only the facts below. Never invent anything. Where something is missing, write [ADD: what is needed].\n- Match the voice in my samples: ${voice.join(' ')}\n- No stock phrases and no flattery.\n\nMY FACTS\n${facts.map(f => '- ' + f).join('\n')}\n\nMY WRITING SAMPLES (for voice only, not facts)\n${samples.slice(0, 6000)}${draft ? '\n\nMY DRAFT\n' + draft : ''}`;
}
if (typeof module !== 'undefined') module.exports = {voiceOf, describeVoice, compareVoice, rankFacts, asSentence, starter, helpRequest, sentences};
