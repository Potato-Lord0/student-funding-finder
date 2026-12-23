// Handles issues opened from the website. Uses no AI.
//   confirm: the owner's answers from the review page.   add: a suggestion the owner approved.
// Everything in an issue is treated as text to parse, never as commands.
import { readFile, writeFile } from 'node:fs/promises';
import { confirm } from './confirm.mjs';
import { todayIn } from './lib.mjs';

export function applyAnswers(data, body, today = todayIn()) {
  const done = [], bad = [];
  for (const line of String(body).split(/\r?\n/)) {
    const m = line.match(/^[-*\s`]*([a-z0-9-]{3,80})\s*\|\s*(open|waiting|closed|remove)\s*(?:\|\s*(\d{4}-\d\d-\d\d)?\s*)?`?\s*$/);
    if (!m) continue;
    try { const a = confirm(data, m[1], m[2], m[3] || '', '', today); done.push(`${a.name}: ${m[2]}${m[3] ? ', due ' + m[3] : ''}`); } catch (e) { bad.push(`${m[1]}: ${e.message}`); }
  }
  return { done, bad };
}
const LV = { 'first-year': 'fr', sophomore: 'so', junior: 'jr', senior: 'sr', graduate: ['ma', 'phd1', 'phd2'] };
export function addSuggestion(data, body, today = todayIn()) {
  const get = k => (String(body).match(new RegExp('^\\**' + k + ':?\\**:?[ \\t]*(.*)$', 'im'))?.[1] || '').replace(/[<>]/g, '').trim().slice(0, 400);
  const name = get('Name').slice(0, 140), url = get('Official page'), deadline = get('Deadline'), amount = get('Amount').slice(0, 80);
  if (!name) throw new Error('The suggestion has no name.');
  let host; try { const u = new URL(url); if (u.protocol !== 'https:') throw 0; host = u.hostname; } catch { throw new Error('The official page must be a full https:// link.'); }
  if (/(fastweb|scholarships\.com|bold\.org|niche\.com|unigo|cappex|scholarshipowl|collegeboard|accesslex|careeronestop|goingmerry)/i.test(host)) throw new Error('That link is a scholarship directory. Use the sponsor\'s own page.');
  if (!/^\d{4}-\d\d-\d\d$/.test(deadline) || Number.isNaN(Date.parse(deadline)) || deadline < today) throw new Error('The deadline must be a future date written as YYYY-MM-DD.');
  if (data.awards.some(a => a.active !== false && (a.url === url && a.name.toLowerCase() === name.toLowerCase()))) throw new Error('That award is already on the list.');
  let id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 56) || 'award', n = 2; const base = id; while (data.awards.some(a => a.id === id)) id = base + '-' + n++;
  const levels = get('Class years').toLowerCase().split(/,\s*/).flatMap(x => LV[x] || []), rules = get('Who can apply');
  const a = { name, sponsor: get('Sponsor').slice(0, 120), kind: 'scholarship', amount: amount || 'Not stated', amountMin: parseInt((amount.match(/\d[\d,]*/) || ['0'])[0].replace(/,/g, '')) || 0, school: /^yes/i.test(get('UD students only')) ? 'udel' : '', levels, fields: [], gpa: 0, cit: [], need: false, conds: [], selfCheck: rules ? [rules] : [], prefer: '', deadline, dlKind: 'exact', dlNote: '', materials: [], nominate: false, url, source: url, srcKind: 'program', checked: today, about: rules || 'Suggested by a student.', note: '', active: true, id, state: 'current', proof: 'Suggested by a student and approved by a person who read the page.', niche: false, misses: 0 };
  const e = get('Essay question'); if (e) a.essays = [{ q: e }];
  data.awards.push(a); return a;
}
if (process.argv[1]?.endsWith('inbox.mjs')) {
  const f = new URL('../site/data/awards.json', import.meta.url), data = JSON.parse(await readFile(f, 'utf8')), body = process.env.BODY || '';
  let msg, ok = true;
  try {
    if (process.argv[2] === 'add') { const a = addSuggestion(data, body); msg = `Added **${a.name}** with the deadline ${a.deadline}. It appears on the website in a minute or two.`; }
    else { const r = applyAnswers(data, body); ok = r.done.length > 0; msg = [r.done.length ? 'Saved:\n' + r.done.map(x => '- ' + x).join('\n') : 'Nothing was saved.', r.bad.length ? '\nNot saved:\n' + r.bad.map(x => '- ' + x).join('\n') : ''].join('\n'); }
  } catch (e) { ok = false; msg = 'Nothing was saved. ' + e.message; }
  if (ok) await writeFile(f, JSON.stringify(data, null, 1) + '\n');
  await writeFile(process.env.REPLY || 'reply.md', msg + '\n'); console.log(msg);
  if (process.env.GITHUB_OUTPUT) await writeFile(process.env.GITHUB_OUTPUT, `ok=${ok}\n`, { flag: 'a' });
}
