// Record what you saw on an official page. Usage: node scripts/confirm.mjs <id> <open|waiting|closed|remove> [YYYY-MM-DD] [new url]
import { readFile, writeFile } from 'node:fs/promises';
import { todayIn } from './lib.mjs';
export function confirm(data, id, state, deadline = '', url = '', today = todayIn()) {
  const a = data.awards.find(x => x.id === id);
  if (!a) throw new Error(`No award has the code "${id}".`);
  if (!['open', 'waiting', 'closed', 'remove'].includes(state)) throw new Error('State must be open, waiting, closed or remove.');
  if (deadline && (!/^\d{4}-\d\d-\d\d$/.test(deadline) || Number.isNaN(Date.parse(deadline)) || new Date(deadline).toISOString().slice(0, 10) !== deadline)) throw new Error('Write the deadline as YYYY-MM-DD.');
  if (url && !/^https:\/\//.test(url)) throw new Error('The link must start with https://');
  if (state === 'open' && deadline && deadline < today) throw new Error('That deadline has already passed.');
  if (state === 'open' && !deadline && !['rolling', 'varies'].includes(a.dlKind) && !(a.deadline >= today)) throw new Error('An open award needs a future deadline.');
  if (state === 'remove') a.active = false; else a.state = state === 'open' ? 'current' : state;
  if (deadline) { a.deadline = deadline; a.dlKind = 'exact'; a.dlNote = ''; }
  if (url) { a.url = url; a.source = url; if (a.check) delete a.check.url; }
  Object.assign(a, { checked: today, misses: 0, proof: 'Confirmed by a person on the official page.' });
  return a;
}
if (process.argv[1]?.endsWith('confirm.mjs')) {
  const f = new URL('../site/data/awards.json', import.meta.url), data = JSON.parse(await readFile(f, 'utf8'));
  try { const a = confirm(data, ...process.argv.slice(2).map(s => s.trim())); await writeFile(f, JSON.stringify(data, null, 1) + '\n'); console.log('Saved:', a.name, a.active === false ? 'removed' : a.state, a.deadline); } catch (e) { console.error(e.message); process.exit(1); }
}
