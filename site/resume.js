/* Reads a resume or transcript with plain rules. Nothing leaves the browser and no AI is used. */
function readResume(raw) {
  const lines = String(raw || '').split(/\n+/).map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean), t = lines.join('\n');
  const out = {name: '', school: '', major: '', gpa: '', level: '', facts: []};
  // LinkedIn's own PDF puts a sidebar first, so its opening lines are not a name.
  const li = /linkedin\.com\/in\//i.test(t) && /^(contact|top skills)$/im.test(t); out.linkedin = li;
  const about = li && t.match(/^(?:summary|about)\n([\s\S]+?)\n(?:experience|education)$/im); if (about) out.sample = about[1].replace(/\n/g, ' ');
  const first = !li && lines.slice(0, 4).find(l => /^[A-Z][\p{L}'.-]+(?: [A-Z][\p{L}'.-]*){1,3}$/u.test(l) && !/resume|curriculum|university|college|education/i.test(l)); if (first) out.name = first;
  const school = t.match(/\b(University of [A-Z][\w.]+(?:[ ,-]+(?!GPA|Major|Bachelor|B\.?S|Newark)[A-Z][\w.]+){0,3}|(?:[A-Z][\w.&'-]+ ){1,4}(?:University|College|Institute of Technology))\b/); if (school) out.school = school[1].replace(/[, ]+$/, '');
  const gpa = [...t.matchAll(/(?:cumulative |overall |cum\.? )?GPA\b[^\d\n]{0,14}([0-4]\.\d{1,3})|\b([0-4]\.\d{1,3})\s*\/\s*4(?:\.0+)?\b/gi)], cum = gpa.find(m => /cum|overall/i.test(m[0])) || gpa[0]; if (cum) out.gpa = cum[1] || cum[2];
  const major = t.match(/\bMajors?:?\s+([A-Z][A-Za-z&, ]{3,50}?)(?=\s*(?:\n|;|\||\(|,? (?:minor|GPA|with|expected)|$))/i) || t.match(/\b(?:Bachelor|Master|Doctor)(?:'s)?(?: Degree)?(?: of (?:Science|Arts|Engineering|Philosophy|Chemical Engineering))?,? (?:in|of) ([A-Z][A-Za-z& ]{3,50}?)(?=\s*(?:\n|;|,|\||\(| (?:minor|GPA|with|expected)|$))/i) || t.match(/\b(?:B\.?S\.?E?|B\.?A\.?|M\.?S\.?|Ph\.?D\.?),? (?:in )?([A-Z][A-Za-z&]+(?: [A-Z&][A-Za-z&]*){0,4})/); if (major) out.major = major[1].trim();
  const grad = t.match(/(?:expected|anticipated|graduat\w*|class of)[^\n]{0,40}?\b(20\d\d)\b/i);
  if (grad) { const now = new Date(), end = +grad[1] - (now.getFullYear() + (now.getMonth() >= 7 ? 1 : 0)); if (/ph\.?d|doctor/i.test(t.split(/experience|research/i)[0]) === false) out.level = ['sr', 'jr', 'so', 'fr'][end] || (end < 0 ? 'alum' : ''); }
  // Join wrapped bullet lines, then keep statements that say something.
  const items = []; for (const l of lines) { if (/^[•●▪◦‣*–-]\s*/.test(l)) items.push(l.replace(/^[•●▪◦‣*–-]\s*/, '')); else if (items.length && /^[a-z(]/.test(l)) items[items.length - 1] += ' ' + l; else items.push(l); }
  out.facts = [...new Set(items.filter(l => l.length >= 28 && l.length <= 420 && l.split(' ').length >= 5 && !/@|removed\]|linkedin|^page \d+ of|https?:|\(?\d{3}\)?[ .-]\d{3}[ .-]\d{4}/i.test(l)))].slice(0, 60);
  return out;
}
/** Numbers in a draft that appear nowhere in the student's facts. */
function unsupportedNumbers(draft, facts) {
  const nums = s => (String(s).match(/\$?\d[\d,]*(?:\.\d+)?%?/g) || []).map(x => x.replace(/[$,%]/g, '').replace(/\.0+$/, ''));
  const have = new Set(nums(facts.join(' '))); return [...new Set(nums(draft))].filter(n => !have.has(n));
}
if (typeof module !== 'undefined') module.exports = {readResume, unsupportedNumbers};
