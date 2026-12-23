/* Tags and question groups. Tags come from fixed rules over each award's own wording, so new awards are tagged by themselves. */
if (typeof require !== 'undefined' && typeof FIELD_NAME === 'undefined') globalThis.FIELD_NAME = require('./engine.js').FIELD_NAME;
const TAGS = [
  // [code, label, group, words in the award that earn it, extra test]
  ['research', 'Research', 'Topic', /research|laborator|dissertation|thesis|scientific/i, a => a.kind === 'research'],
  ['energy', 'Energy and materials', 'Topic', /energy|plastic|polymer|catalys|composite|materials science|soft and hard materials/i],
  ['computing', 'Computing and data', 'Topic', /comput|data science|cyber|software/i, a => a.fields.includes('cs')],
  ['environment', 'Environment and ocean', 'Topic', /environment|climate|ocean|marine|conservation|natural resource/i],
  ['health', 'Health and medicine', 'Topic', /health|medical|biomedical|nursing|biotech/i, a => a.fields.includes('nursing')],
  ['engineering', 'Engineering', 'Topic', /engineer/i, a => a.fields.some(f => ['engineering', 'cheme', 'meche'].includes(f))],
  ['business', 'Business and finance', 'Topic', /business|financ|economics/i, a => a.fields.some(f => ['business', 'finance', 'agbusiness'].includes(f))],
  ['agriculture', 'Agriculture and animals', 'Topic', /agricult|poultry|dairy|crop|soil|entomolog/i, a => a.fields.some(f => ['agriculture', 'animal', 'plant', 'wildlife', 'agbusiness'].includes(f))],
  ['teaching', 'Teaching', 'Topic', /teach|educator|school specialist/i, a => a.fields.includes('education')],
  ['law', 'Law', 'Topic', /law degree|law school/i],
  ['arts', 'Arts and humanities', 'Topic', /\bmusic|theater/i, a => a.fields.some(f => ['arts', 'humanities'].includes(f))],
  ['language', 'Languages', 'Topic', /language/i],
  ['service', 'Leadership and service', 'Topic', /leader|public service|volunteer|service, veteran|served the community|teaching or service/i],
  ['gradschool', 'Graduate study', 'Purpose', /graduate study|graduate degree|master's|doctoral|graduate funding|graduate program|graduate school|\bPhD\b/i, a => a.levels.some(l => /^(ma|phd)/.test(l)) && a.kind === 'fellowship'],
  ['summer', 'Summer program', 'Purpose', /summer/i],
  ['abroad', 'Study abroad', 'Purpose', /abroad|\bUK\b|Cambridge|Oxford|European countries/i],
  ['travel', 'Conference travel', 'Purpose', /conference/i],
  ['needbased', 'Need-based', 'Who it is for', /need-based|financial need/i, a => a.need],
  ['firstgen', 'First-generation', 'Who it is for', /first-generation/i],
  ['women', 'Women in STEM', 'Who it is for', /\bwom[ae]n\b/i],
  ['delaware', 'Delaware residents', 'Who it is for', /Delaware (resident|student|college|graduate)|Kent County|Sussex County|Milford|New Castle County|Wilmington/i],
  ['heritage', 'Heritage and background', 'Who it is for', /descent|immigrant|diverse background|minority/i],
  ['military', 'Military families', 'Who it is for', /military|veteran|ROTC/i],
  ['membership', 'Club or society members', 'Who it is for', /\bmember\b|club sport|rugby/i],
  ['udonly', 'UD students only', 'How to apply', null, a => a.school === 'udel'],
  ['direct', 'Apply directly', 'How to apply', null, a => !a.nominate],
  ['nomination', 'Nomination needed', 'How to apply', null, a => a.nominate],
];
const TAG_NAME = Object.fromEntries(TAGS.map(t => [t[0], t[1]]));
const awardText = a => [a.name, a.sponsor, a.about, a.note, a.prefer, ...(a.conds || []).map(c => c.label), ...(a.selfCheck || [])].join(' \n ');
const tagCache = new WeakMap();
function tagsOf(a) {
  if (tagCache.has(a)) return tagCache.get(a);
  const safe = {...a, fields: a.fields || [], levels: a.levels || []}, text = awardText(safe).replace(/University of Delaware/g, '');
  const out = TAGS.filter(t => (t[3] && t[3].test(text)) || (t[4] && t[4](safe))).map(t => t[0]);
  tagCache.set(a, out); return out;
}
/* Everyday words that should also find these awards. */
const ALSO = {phd: 'doctoral', doctorate: 'doctoral', masters: "master's", ai: 'computing', ml: 'computing', chemistry: 'physical sciences', green: 'environment', sustainability: 'environment', medicine: 'health', premed: 'medical', prelaw: 'law degree', internship: 'research', cash: 'grant', veteran: 'military', hispanic: 'heritage', fafsa: 'need-based', poor: 'need-based', overseas: 'abroad', europe: 'abroad', cs: 'computer science'};
function searchText(a) { return (awardText(a) + ' ' + tagsOf(a).map(t => TAG_NAME[t]).join(' ') + ' ' + (a.fields || []).map(f => FIELD_NAME[f] || f).join(' ') + ' ' + a.kind).toLowerCase(); }
const hasWord = (text, w) => { const f = x => new RegExp('(^|[^a-z0-9])' + x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(text); return f(w) || (ALSO[w] ? f(ALSO[w]) : false); };
/** Every word must appear somewhere in the award or its tags. */
function matchesSearch(a, q) { const t = searchText(a); return q.toLowerCase().split(/[\s,]+/).filter(Boolean).every(w => hasWord(t, w)); }
const keywordList = s => [...new Set(String(s || '').toLowerCase().split(/[,;\n]+/).map(x => x.trim()).filter(x => x.length > 1))].slice(0, 30);
/** What in this award matches the student's chosen tags and keywords. */
function interestHits(a, p) {
  const tags = tagsOf(a).filter(t => (p.interests || []).includes(t)).map(t => TAG_NAME[t]), text = searchText(a);
  return [...new Set(tags.concat(keywordList(p.keywords).filter(k => k.split(/\s+/).every(w => hasWord(text, w)))))];
}
const QGROUPS = [
  ['Plans', ['phdPlan', 'researchPlan', 'lawPlan', 'medPlan', 'publicService', 'envCareer', 'langStudy', 'abroad', 'internAbroad', 'stanford', 'udPhd', 'studyAbroad', 'medAdmit', 'profAdmit', 'chemCareer', 'finCareer', 'agEnergy', 'mfg', 'oncology', 'community']],
  ['Research and work', ['hpc', 'presenting', 'employed', 'childVol', 'defended', 'building', 'hvac', 'welding', 'weather', 'returning']],
  ['Clubs and societies', ['tbp', 'aiche', 'aicheMac', 'clubSports', 'rugby', 'fourH', 'agr', 'dst', 'kap', 'kdr', 'wbc', 'alumniRel', 'tot', 'asme', 'asce', 'pkp', 'udecu', 'matra']],
  ['Background and family', ['deResident', 'newCastle', 'wilmington', 'kentCounty', 'sussexRes', 'milford', 'sussexHS', 'sussexGrad', 'kentSussex', 'militaryDep', 'firstGen', 'women', 'newAmerican', 'polish', 'military', 'militaryFamily', 'udLegacy', 'deLaw', 'quakerLife', 'wtc']],
  ['At UD', ['resHall', 'aap', 'aaGrad']],
];
if (typeof module !== 'undefined') module.exports = {TAGS, TAG_NAME, tagsOf, matchesSearch, interestHits, keywordList, QGROUPS};
