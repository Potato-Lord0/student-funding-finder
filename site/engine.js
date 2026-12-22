/* Matching rules. No page code here, so it can be tested on its own. */
const LEVELS = [['hs','High school senior'],['fr','First-year'],['so','Sophomore'],['jr','Junior'],['sr','Senior'],['alum','Graduated, not enrolled'],['ma',"Master's student"],['phd1','PhD, first year'],['phd2','PhD, second year or later']];
const LEVEL_NAME = Object.fromEntries(LEVELS);
const FIELDS = [['cheme','Chemical engineering',/chemical (and biomolecular )?eng|biomolecular eng/i],['meche','Mechanical engineering',/mechanical eng/i],['engineering','Other engineering',/engineer/i],['cs','Computer science',/comput(er|ing)|software|data science|informatics/i],['math','Math and statistics',/math|statist/i],['physical','Physical sciences',/chemistry|physics|geolog|astronom|material/i],['life','Life sciences',/biolog|biochem|neuro|biomed|genetic/i],['nursing','Nursing',/nursing/i],['animal','Animal and food science',/animal|food sci|pre-?vet/i],['plant','Plant and soil science',/plant|soil|horticult/i],['wildlife','Entomology and wildlife',/entomolog|wildlife|insect/i],['agbusiness','Agribusiness and applied economics',/agribusiness|food marketing|applied econ|resource econ/i],['agriculture','Other agriculture and resources',/agricult|natural resource/i],['finance','Finance',/finance/i],['business','Other business',/business|accounting|marketing|management|economics/i],['education','Education',/education|teaching/i],['social','Social sciences',/politic|sociolog|psycholog|anthropolog|public policy|criminal/i],['humanities','Humanities',/history|english|philosoph|language|linguist|literature/i],['arts','Art, music and theater',/\bart\b|music|theat(er|re)|design/i]];
const FIELD_NAME = {...Object.fromEntries(FIELDS.map(f => [f[0], f[1]])), stem:'STEM', engineering:'Engineering', business:'Business', agriculture:'Agriculture and natural resources'};
const PARENT = {cheme:['engineering'], meche:['engineering'], finance:['business'], animal:['agriculture'], plant:['agriculture'], wildlife:['agriculture'], agbusiness:['agriculture']};
const STEM = ['cheme','meche','engineering','cs','math','physical','life','animal','plant','wildlife'];
const CIT = {us:'U.S. citizen', pr:'U.S. permanent resident', other:'Other citizenship'};

function guessFields(major) {
  const hits = FIELDS.filter(f => f[2].test(major || '')).map(f => f[0]);
  return hits.filter(h => !hits.some(o => (PARENT[o] || []).includes(h)));
}
function fieldSet(fields) {
  const s = new Set(fields || []);
  for (const f of fields || []) { (PARENT[f] || []).forEach(p => s.add(p)); if (STEM.includes(f)) s.add('stem'); }
  return s;
}
const isUD = s => /university of delaware|\budel\b|^\s*ud\s*$/i.test(s || '');
const pad = n => String(n).padStart(2, '0');
function todayISO(d = new Date()) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function daysLeft(iso, today = todayISO()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return null;
  const u = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((u(iso) - u(today)) / 864e5);
}

/* Each check is {state: yes | ask | no, text, key?}. "ask" means the profile does not say. */
function judge(a, p, today) {
  const c = [], flags = p.flags || {};
  const put = (state, text, key) => c.push(key ? {state, text, key} : {state, text});
  if (a.school === 'udel') put(!p.school ? 'ask' : isUD(p.school) ? 'yes' : 'no', 'University of Delaware student');
  if ((a.levels || []).length) put(!p.level ? 'ask' : a.levels.includes(p.level) ? 'yes' : 'no', 'Class year: ' + a.levels.map(l => LEVEL_NAME[l] || l).join(', '));
  if ((a.fields || []).length) {
    const mine = fieldSet(p.fields);
    put(!mine.size ? 'ask' : a.fields.some(f => mine.has(f)) ? 'yes' : 'no', 'Field: ' + a.fields.map(f => FIELD_NAME[f] || f).join(', '));
  }
  if (a.gpa) { const g = parseFloat(p.gpa); put(isNaN(g) ? 'ask' : g >= a.gpa ? 'yes' : 'no', 'GPA of at least ' + a.gpa.toFixed(2)); }
  if ((a.cit || []).length) put(!p.cit ? 'ask' : a.cit.includes(p.cit) ? 'yes' : 'no', a.cit.map(x => CIT[x]).join(' or '));
  if (a.need) put(p.need === true ? 'yes' : p.need === false ? 'no' : 'ask', 'Financial need', 'need');
  for (const k of a.conds || []) put(flags[k.k] === true ? 'yes' : flags[k.k] === false ? 'no' : 'ask', k.label, k.k);
  for (const s of a.selfCheck || []) put('self', s);
  const no = c.filter(x => x.state === 'no').length, ask = c.filter(x => x.state === 'ask' || x.state === 'self').length;
  const left = daysLeft(a.deadline, today);
  // Freshness: a passed date closes an award by itself, and a check older than 35 days no longer counts as proof.
  const closed = a.state === 'closed' || (left !== null && left < 0);
  const age = -(daysLeft(a.checked, today) ?? -999), old = a.state === 'current' && age > 35;
  const live = !closed && a.state === 'current' && !old;
  const status = no ? 'no' : ask ? 'check' : 'fit';
  // Rank by how specific the award is to this student, then how soon it is due.
  let s = 0;
  if (a.school === 'udel') s += 3;
  if ((a.fields || []).some(f => (p.fields || []).includes(f))) s += 4;
  else if ((a.fields || []).length) s += 2;
  s += 4 * (a.conds || []).filter(k => flags[k.k] === true).length;
  s -= 2 * ask;
  if (left !== null && left >= 0) s += left <= 45 ? 4 : left <= 120 ? 2 : 1;
  if (a.amountMin >= 5000) s += 2;
  const likes = typeof interestHits === 'function' ? interestHits(a, p) : [];
  s += Math.min(9, 3 * likes.length);
  return {a, checks: c, status, ask, no, left, closed, live, old, likes, score: s};
}
function rank(list, p, today) {
  const o = {fit: 0, check: 1, no: 2};
  return list.map(a => judge(a, p, today)).sort((x, y) => (x.closed - y.closed) || (y.live - x.live) || (o[x.status] - o[y.status]) || (y.score - x.score) || ((x.left ?? 9999) - (y.left ?? 9999)) || x.a.name.localeCompare(y.a.name));
}
/* Remove identifiers before any document text leaves the page. */
function scrub(t) {
  return String(t || '')
    .replace(/\b\d{3}-\d{2}-\d{4}\b/g, '[removed]')
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email removed]')
    .replace(/(?:\+?1[\s.-]?)?\(?\b\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/g, '[phone removed]')
    .replace(/\b\d{8,}\b/g, '[number removed]')
    .replace(/\b(date of birth|dob|birth ?date)\b[^\n]{0,24}/gi, '[birth date removed]');
}
function icsFor(items, now = new Date()) {
  const e = s => String(s).replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n');
  const stamp = now.toISOString().replace(/[-:]|\.\d+/g, '');
  const next = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10).replace(/-/g, ''); };
  const ev = items.map(a => ['BEGIN:VEVENT', 'UID:' + a.id + '@student-funding-finder', 'DTSTAMP:' + stamp, 'DTSTART;VALUE=DATE:' + a.deadline.replace(/-/g, ''), 'DTEND;VALUE=DATE:' + next(a.deadline), 'SUMMARY:' + e((a.dlKind === 'exact' ? 'Due: ' : 'Expected due date, confirm: ') + a.name), 'DESCRIPTION:' + e([a.dlNote, a.url].filter(Boolean).join(' ')), ...[30, 14, 7, 2].flatMap(n => ['BEGIN:VALARM', 'TRIGGER:-P' + n + 'D', 'ACTION:DISPLAY', 'DESCRIPTION:' + e(a.name + ', ' + n + ' days left'), 'END:VALARM']), 'END:VEVENT'].join('\r\n'));
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Student Funding Finder//EN', ...ev, 'END:VCALENDAR', ''].join('\r\n');
}
if (typeof module !== 'undefined') module.exports = {LEVELS, FIELDS, FIELD_NAME, judge, rank, scrub, icsFor, guessFields, daysLeft, isUD, todayISO};
