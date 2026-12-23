// Weekly check. Reads every official page, applies the rules in lib.mjs and saves the result. Uses no AI.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { decide, htmlToText, sectionFor, eligibilityLines, deadlineDates, findDates, hash, todayIn } from './lib.mjs';

const P = f => new URL('../' + f, import.meta.url), json = async (f, d) => { try { return JSON.parse(await readFile(P(f), 'utf8')); } catch (e) { if (e.code === 'ENOENT') return d; throw e; } };
const save = async (f, v) => { await mkdir(new URL('.', P(f)), { recursive: true }); return writeFile(P(f), JSON.stringify(v, null, 1) + '\n'); };
const UA = 'Mozilla/5.0 (compatible; StudentFundingFinder/1.0; weekly deadline check)';

export async function load(url, tries = 2) {
  for (let n = 1; ; n++) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'text/html,application/pdf;q=0.9,*/*;q=0.5' }, redirect: 'follow', signal: AbortSignal.timeout(30000) });
      const login = /\/(cas|login|signin|sso|idp)\b/i.test(new URL(r.url).pathname) && !/\/(cas|login|signin|sso|idp)\b/i.test(new URL(url).pathname);
      if (r.status >= 500 && n < tries) throw new Error('server ' + r.status);
      if (!r.ok || login) return { ok: false, status: r.status, blocked: login || [401, 403, 429].includes(r.status) };
      if (/pdf/i.test(r.headers.get('content-type') || '')) { await r.body?.cancel(); return { ok: true, pdf: true, status: r.status, text: '' }; }
      return { ok: true, status: r.status, text: htmlToText((await r.text()).slice(0, 4e6)) };
    } catch (e) { if (n >= tries) return { ok: false, error: e.name === 'TimeoutError' ? 'timed out' : e.message.slice(0, 80) }; await new Promise(f => setTimeout(f, 3000)); }
  }
}

// Some pages build their text with scripts. Open those in a real browser, which is still free and uses no AI.
export async function browser() {
  let b; try { const { chromium } = await import('playwright'); b = await chromium.launch(); } catch { return null; }
  return { close: () => b.close(), read: async url => { const p = await b.newPage({ userAgent: UA }); try { const r = await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 }); await p.waitForTimeout(3500); return { ok: r.ok(), status: r.status(), text: htmlToText(await p.content()) }; } catch (e) { return { ok: false, error: e.message.slice(0, 80) }; } finally { await p.close(); } } };
}

export async function run({ awards, pages, today, fetchPage = load, renderPage = null, log = console.log }) {
  // A PDF form is only tested for being there. Its dates are read from the page that links to it.
  const pageOf = a => /\.pdf($|\?)/i.test(a.url) ? a.source : a.check?.url || a.url;
  const urls = [...new Set(awards.flatMap(a => [a.url, pageOf(a)]))], got = {}, queue = [...urls];
  await Promise.all(Array.from({ length: 4 }, async () => { for (let u; (u = queue.shift());) got[u] = await fetchPage(u); }));

  if (renderPage) for (const u of urls) {
    const g = got[u]; if (!g.ok || g.pdf) continue; // a site that refuses or is gone is left alone
    const unproven = awards.some(a => a.active !== false && a.state === 'current' && pageOf(a) === u && a.deadline >= today && !(a.check?.keep && new RegExp(a.check.keep, 'i').test(g.text)) && !findDates(g.text).some(d => d.iso === a.deadline));
    if (g.text.length < 400 || unproven) { const full = await renderPage(u); if (full.ok && full.text.length > g.text.length / 2) got[u] = full; }
  }

  const review = [], changes = [], next = {}, out = [];
  for (const u of urls) { // what changed on each page
    const g = got[u], old = pages[u] || {}; if (!g.ok || g.pdf) { next[u] = { ...old, ok: !!g.ok, status: g.status || g.error }; continue; }
    const el = eligibilityLines(g.text), dates = [...new Set(deadlineDates(g.text).map(d => d.iso))].filter(d => d >= today).sort();
    next[u] = { ok: true, status: g.status, text: hash(g.text), eligibility: hash(el.join('\n')), dates };
    const names = awards.filter(a => pageOf(a) === u).map(a => a.name);
    if (old.eligibility && old.eligibility !== next[u].eligibility) review.push({ id: '', name: names.length > 3 ? names.length + ' awards on this page' : names.join(', '), url: u, reason: 'The eligibility wording changed. Compare it with the rules saved here.' });
    const fresh = dates.filter(d => !(old.dates || []).includes(d));
    if (old.dates && fresh.length && names.length > 1) review.push({ id: '', name: names.length > 3 ? names.length + ' awards on this page' : names.join(', '), url: u, reason: 'New deadlines appeared on this shared page: ' + fresh.join(', ') + '.' });
  }
  for (const a of awards) {
    if (a.active === false) { out.push(a); continue; }
    const u = pageOf(a), mates = awards.filter(b => pageOf(b) === u), shared = mates.length > 1, g = got[u];
    const link = got[a.url], opts = { shared, taken: mates.filter(b => b.id !== a.id && b.active !== false && b.state === 'current').map(b => b.deadline) };
    if (shared && g.ok && !a.check?.anywhere) { opts.section = sectionFor(g.text, a, mates) ?? ''; }
    const r = decide(a, g, today, opts);
    if (link !== g && !link.ok && [404, 410].includes(link.status)) r.review.push('The form link is broken (' + link.status + ').');
    if (r.change) changes.push({ id: a.id, name: a.name, change: r.change });
    for (const reason of r.review) review.push({ id: a.id, name: a.name, url: a.url, reason });
    out.push(r.award);
  }
  const read = urls.filter(u => got[u].ok).length;
  log(`${read} of ${urls.length} pages read, ${changes.length} changes, ${review.length} to review`);
  return { awards: out, pages: next, review, changes, read, total: urls.length };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split(/[\\/]/).pop())) {
  const today = todayIn(), data = await json('site/data/awards.json'), pages = await json('data/pages.json', {});
  const b = await browser(); if (!b) console.log('No browser is installed, so script-built pages may need a look by hand.');
  const r = await run({ awards: data.awards, pages, today, renderPage: b?.read }); await b?.close();
  if (r.read < r.total / 2) { console.error('Fewer than half the pages loaded, so nothing was saved. This is probably a network problem.'); process.exit(1); }
  await save('site/data/awards.json', { lastCheck: today, pagesRead: r.read, pagesTotal: r.total, awards: r.awards });
  await save('data/pages.json', r.pages);
  await save('data/review.json', { date: today, changes: r.changes, review: r.review });
  await save('site/data/review.json', { date: today, review: r.review.filter(x => x.id).map(({ id, reason }) => ({ id, reason })) });
  const [owner, repo] = (process.env.GITHUB_REPOSITORY || '').split('/'), site = repo ? `https://${owner.toLowerCase()}.github.io/${repo}/` : '';
  const open = r.awards.filter(a => a.state === 'current').length;
  const md = [`Checked ${today}. ${r.read} of ${r.total} pages read. ${open} awards are open.`, '', '## Changed automatically', ...(r.changes.length ? r.changes.map(c => `- **${c.name}**: ${c.change}`) : ['Nothing.']), '', '## Needs you', ...(r.review.length ? r.review.map(x => `- [ ] **${x.name}**${x.id ? ` (\`${x.id}\`)` : ''}: ${x.reason} [Open page](${x.url})`) : ['Nothing.']), '', site ? `**[Settle these on the review page](${site}#review)**. Open each page, choose what you see, and send the answers in one go.` : 'To settle one, open the **Actions** tab and run **Confirm an award** with the code shown in brackets.'].join('\n');
  await writeFile(P('data/review.md'), md + '\n');
  if (process.env.GITHUB_STEP_SUMMARY) await writeFile(process.env.GITHUB_STEP_SUMMARY, md);
}
