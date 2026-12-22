// Shows exactly what the checker saw for one award. Usage: node scripts/diagnose.mjs <award code>
import { readFile } from 'node:fs/promises';
import { load, browser } from './check.mjs';
import { decide, findDates, deadlineDates, saysClosed, sectionFor, todayIn } from './lib.mjs';
const { awards } = JSON.parse(await readFile(new URL('../site/data/awards.json', import.meta.url), 'utf8')), a = awards.find(x => x.id === process.argv[2]);
if (!a) { console.error('No award has that code. Codes are the "id" values in site/data/awards.json.'); process.exit(1); }
const pageOf = x => /\.pdf($|\?)/i.test(x.url) ? x.source : x.check?.url || x.url, u = pageOf(a), mates = awards.filter(x => pageOf(x) === u);
let g = await load(u); if (g.ok && g.text.length < 400) { const b = await browser(); if (b) { g = await b.read(u); await b.close(); } }
const section = g.ok && mates.length > 1 && !a.check?.anywhere ? sectionFor(g.text, a, mates) : undefined, text = section ?? g.text ?? '';
console.log(JSON.stringify({ award: a, page: { url: u, ok: g.ok, status: g.status, blocked: g.blocked, error: g.error, characters: g.text?.length }, sharedBy: mates.length, sectionFound: section === undefined ? 'whole page used' : section !== null, allDates: findDates(text).map(d => d.iso), deadlines: deadlineDates(text).map(d => d.iso), saysClosed: saysClosed(text), decision: (({ award, ...r }) => ({ state: award.state, deadline: award.deadline, ...r }))(decide(a, g, todayIn(), { shared: mates.length > 1, section: section === undefined ? undefined : section ?? '' })), text: text.slice(0, 3000) }, null, 1));
