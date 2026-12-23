/* Essay questions and reuse. Counts shared words only, no AI. */
const COMMON = ['Tell us about yourself and your goals.', 'Why do you deserve this scholarship?', 'Describe a challenge you faced and what you learned from it.', 'Describe a time you showed leadership.', 'How have you served your community?', 'How will this award help you reach your academic and career goals?'];
const THEMES = [['leadership', /leader/i], ['goals and career', /\bgoals?\b|career|aspiration|position do you hope|five to seven years/i], ['a challenge', /challenge|obstacle|overc[ao]me|persist|struggle|hardship/i], ['service', /public service|community service|volunteer|served your community/i], ['research', /research/i], ['study abroad', /abroad|host (country|community)|overseas/i], ['why this award', /motivation|why (do you deserve|you are a good candidate)|good candidate/i], ['about you', /about yourself|describe yourself|background|personal (information|experience)/i]];
const themesOf = q => THEMES.filter(t => t[1].test(q)).map(t => t[0]);
const qKey = q => 'q-' + String(q).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) + '-' + String(q).length;
/** Every essay for one award: the sponsor's questions, saved answers to questions that have since changed, then the student's own. */
function essayList(a, t = {}) {
  const saved = t?.e || {}, list = (a.essays || []).map(e => ({key: qKey(e.q), q: e.q, limit: e.limit || '', unit: e.unit || 'words', topic: !!e.short, given: true, draft: saved[qKey(e.q)]?.draft || ''}));
  for (const [k, v] of Object.entries(saved)) if (!list.some(x => x.key === k) && v?.draft) list.push({key: k, q: v.q || 'Earlier question', limit: v.limit || '', unit: v.unit || 'words', given: true, old: true, draft: v.draft});
  list.push({key: 'own', q: t?.prompt || '', limit: t?.limit || '', unit: 'words', given: false, draft: t?.draft || ''});
  return list;
}
const sizeOf = (text, unit) => unit === 'characters' ? String(text || '').length : (String(text || '').trim().match(/\S+/g) || []).length;
const small = new Set('about their there which would could should these those where while other describe explain please your have what that this with from into will does how why and the for are you'.split(' '));
const keyWords = q => new Set((String(q).toLowerCase().match(/[a-z]{4,}/g) || []).filter(w => !small.has(w)).map(w => w.slice(0, 6)));
/** Past essays, closest question first. past: [{q, draft, ...}] */
function rankPast(q, past) {
  const want = keyWords(q), th = themesOf(q);
  return past.map((p, i) => { const have = keyWords(p.q), both = [...want].filter(w => have.has(w)).length, shared = themesOf(p.q).filter(t => th.includes(t)); return {...p, i, shared, score: shared.length * .35 + (want.size && have.size ? both / Math.min(want.size, have.size) : 0)}; }).sort((a, b) => b.score - a.score || a.i - b.i).map(p => ({...p, similar: p.score >= .35}));
}
/** Names from the old award that are still in reused text. */
function leftovers(text, from, to) {
  const names = [from.name, from.sponsor, ...(from.name || '').split(/\s+/).filter(w => /^[A-Z][A-Za-z.-]{3,}$/.test(w) && !/^(Scholar|Scholars|Scholarships?|Fellowships?|Program|Award|Awards|Grants?|Summer|National|Undergraduate|Graduate|Memorial|Student|Students|Research|Foundation|Study|Abroad|Delaware|American|Senior|Named|Family|College|Engineering|Community|University|Science|Office)$/.test(w))];
  return [...new Set(names)].filter(n => n && text.includes(n) && !(to.name + ' ' + to.sponsor).includes(n)).filter((n, i, l) => !l.some(o => o !== n && o.includes(n)));
}
if (typeof module !== 'undefined') module.exports = {COMMON, essayList, qKey, rankPast, leftovers, themesOf, sizeOf};
