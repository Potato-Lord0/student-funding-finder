{
const $ = s => document.querySelector(s), main = $('#main');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl = u => /^https:\/\//.test(u || '') ? u : '';
const words = t => (String(t || '').trim().match(/\S+/g) || []).length;
const S = {awards: [], mine: {}, loaded: false, err: '', db: null, uid: null, sample: null, dl: null, web: false, local: false, form: null, filt: {q: '', kind: '', tab: 'fit', sort: 'best', due: '', min: '', direct: false, cal: false, tags: []}, meta: null, found: [], busy: '', out: {}, drafts: {}, eq: {}, ans: {}, review: null};
const LS = 'student-funding-finder';
const issue = (title, body) => REPO ? `https://github.com/${REPO}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}` : '';
/* On a phone, hand files to the share sheet, where they can go to Files, Mail or a calendar. */
const phone = () => matchMedia('(hover: none) and (pointer: coarse)').matches;
async function handOver(name, text, type) {
  if (phone() && navigator.canShare) { const f = new File([text], name, {type}); if (navigator.canShare({files: [f]})) { try { await navigator.share({files: [f]}); return true; } catch (e) { if (e.name === 'AbortError') return false; } } }
  saveFile(name, text, type); return true;
}
function saveFile(name, text, type) { const u = URL.createObjectURL(new Blob([text], {type})), a = document.createElement('a'); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); }
const profile = () => S.mine.profile || {};
const all = () => S.awards.concat(Object.entries(S.mine).filter(([k]) => k.startsWith('x-')).map(([, v]) => v));
const find = id => all().find(a => a.id === id);
const track = id => S.mine['t-' + id];
const voice = () => S.mine.voice || {samples: [], linkedin: '', site: ''};
const sampleText = () => voice().samples.map(s => s.text).join('\n\n');
const STAGES = [['saved', 'Saved'], ['drafting', 'Drafting'], ['submitted', 'Submitted'], ['won', 'Won'], ['declined', 'Not selected']];
const OLD = ['Confirm the deadline and rules on the official page', 'Check the program\'s policy on AI help', 'Ask recommenders', 'Request transcript', 'Finish the essay', 'Submit'];
const steps = a => ['Confirm the deadline and rules on the official page', ...(a.nominate ? ['Contact your campus office about a nomination'] : []), 'Check the program\'s policy on AI help', ...(a.materials?.length ? a.materials.map(m => 'Prepare: ' + m) : ['List what the application asks for', 'Prepare those materials']), 'Submit'];
const doneOf = t => t.doneT || (t.done || []).map(i => OLD[i]);
const nextStep = (a, t) => steps(a).find(x => !doneOf(t).includes(x));

let noteT;
function say(t, keep) { const n = $('#note'); n.firstElementChild.textContent = t; n.hidden = !t; clearTimeout(noteT); if (t && !keep) noteT = setTimeout(() => n.hidden = true, 6000); }

/* Storage: this browser only. */
function put(key, val) {
  if (val === null) delete S.mine[key]; else S.mine[key] = JSON.parse(JSON.stringify(val));
  return Promise.resolve(saveLocal());
}
function saveLocal() { try { localStorage.setItem(LS, JSON.stringify(S.mine)); return true; } catch { say('This browser is blocking storage, so your work will be lost when you close the page.', true); return false; } }
function readLocal() { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch { return {}; } }

const dateText = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric'}); };
function due(a, left) {
  if (a.dlKind === 'varies') return ['Dates vary', ''];
  if (a.state === 'closed') return ['Closed', a.dlNote && /reopen|open|launch/i.test(a.dlNote) ? a.dlNote.replace(/\.$/, '') : ''];
  if (a.dlKind === 'rolling') return ['Rolling', ''];
  if (left === null) return ['No date yet', ''];
  if (left < 0) return ['Closed', dateText(a.deadline)];
  return [(a.dlKind === 'exact' ? '' : 'About ') + dateText(a.deadline), left === 0 ? 'Today' : left === 1 ? '1 day left' : left + ' days left'];
}
const thin = a => a.srcKind !== 'program' || /^Confirm|page read covers/.test(a.note || '');
function statusText(j) {
  if (j.status === 'no') return ['no', 'Not eligible: ' + j.checks.filter(c => c.state === 'no').map(c => c.text.replace(/^(Class year|Field): .*/, '$1')).join(', ').toLowerCase()];
  if (j.status === 'check') return ['check', j.ask + (j.ask === 1 ? ' thing' : ' things') + ' to confirm'];
  return ['fit', thin(j.a) ? 'Looks like a fit, but read the full rules' : 'You meet every listed rule'];
}

/* ---------- Views ---------- */
function route() {
  const h = location.hash.slice(1) || 'matches';
  document.querySelectorAll('nav a').forEach(a => a.hash === '#' + (h.startsWith('award-') ? 'matches' : h === 'questions' ? 'profile' : h) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  $('#hero').hidden = !(h === 'matches');
  document.body.classList.toggle('home', h === 'matches');
  if (!S.loaded) { main.innerHTML = S.err ? '<div class="grid"><h2>The award list didn\'t load</h2><p>' + esc(S.err) + '</p></div>' : '<p>Loading the award list.</p>'; return; }
  if (h.startsWith('award-')) return vAward(h.slice(6));
  ({profile: vProfile, tracker: vTracker, discover: vDiscover, questions: vQuestions, review: vReview}[h] || vMatches)();
}
function ranked() { return rank(all(), profile()); }

const TABS = [['fit', 'Strong matches'], ['check', 'To confirm'], ['wait', 'Dates not posted'], ['saved', 'Saved'], ['all', 'All']];
const inTab = (j, t) => t === 'all' ? true : t === 'saved' ? !!track(j.a.id) : t === 'wait' ? !j.closed && !j.live && j.status !== 'no' : j.live && j.status === t;
function questions(list) {
  const n = {}, fl = profile().flags || {};
  for (const j of list) if (j.status === 'check' && !j.closed) for (const c of j.checks) if (c.state === 'ask' && c.key && fl[c.key] !== 'unsure') { n[c.key] = n[c.key] || {key: c.key, text: c.text, n: 0, live: 0}; n[c.key].n++; if (j.live && !j.a.niche) n[c.key].live++; }
  return Object.values(n).sort((a, b) => b.live - a.live || b.n - a.n).slice(0, 5);
}
function strip(list) {
  const up = list.filter(j => j.status !== 'no' && j.live && j.left !== null && j.left >= 0 && j.left <= 270);
  const now = new Date(), start = new Date(now.getFullYear(), now.getMonth(), 1), span = 9 * 30.5;
  const off = (now - start) / 864e5, pos = d => Math.min(98, Math.max(1, (d + off) / span * 97 + 1));
  let h = ''; for (let i = 0; i < 9; i++) { const m = new Date(now.getFullYear(), now.getMonth() + i, 1), x = i / 9 * 97 + 1; h += `<i style="left:${x}%"></i><span style="left:${x}%">${m.toLocaleDateString('en-US', {month: 'short'})}</span>`; }
  const placed = [];
  for (const j of up) { const x = pos(j.left), gap = innerWidth < 600 ? 5 : 2; let k = 1; while (placed.some(o => o.k === k && Math.abs(o.x - x) < gap)) k++; if (k > 8) continue; placed.push({x, k}); h += `<a class="${j.status}" href="#award-${esc(j.a.id)}" style="left:${pos(j.left)}%;bottom:${(k - 1) * 17 + 4}px" title="${esc(j.a.name)}, ${esc(dateText(j.a.deadline))}" aria-label="${esc(j.a.name)}, due ${esc(dateText(j.a.deadline))}"></a>`; }
  return `<div class="panel"><div class="strip">${h}</div><div class="key"><span><b></b>Looks like a fit</span><span><b class="c"></b>Something to confirm</span></div></div>`;
}
function vMatches() {
  const list = ranked(), has = !!S.mine.profile, hero = $('#hero'), F = S.filt, cnt = t => list.filter(j => inTab(j, t)).length;
  const fits = list.filter(j => inTab(j, 'fit')), soon = list.filter(j => j.live && j.status !== 'no' && j.left !== null && j.left <= 30).length;
  const lv = LEVELS.map(x => `<option value="${x[0]}">${esc(x[1])}</option>`).join('');
  hero.innerHTML = has ? `<h1>${fits.length} strong ${fits.length === 1 ? 'match' : 'matches'}</h1><p>${soon} ${soon === 1 ? 'deadline' : 'deadlines'} in the next 30 days. ${cnt('check')} more to confirm. <a href="#questions">Sharpen your matches</a></p>`
    : `<h1>Find funding you can actually get</h1><p>Answer five quick questions. You can add a resume later.</p><form id="qs" class="ask" style="margin:24px 0 0"><div class="g2"><label>School<input id="qs-school" placeholder="University of Delaware" required></label><label>Class year now<select id="qs-level" required><option value="">Choose one</option>${lv}</select></label><label>Major<input id="qs-major" placeholder="Chemical engineering" required></label><label>GPA, optional<input id="qs-gpa" inputmode="decimal"></label><label>Citizenship<select id="qs-cit"><option value="">Prefer not to say</option><option value="us">U.S. citizen</option><option value="pr">U.S. permanent resident</option><option value="other">Other</option></select></label></div><div class="row"><button class="go" type="submit">Show my matches</button><a class="btn" href="#profile">Use my resume instead</a></div></form>`;
  if (!has) F.tab = 'all'; else if (F.tab === 'all' && !F.seen) { F.tab = fits.length ? 'fit' : 'check'; } if (has) F.seen = true;
  const qs = has ? questions(list) : [];
  main.innerHTML = `${has ? `<div class="tabs" role="group" aria-label="Which awards to show">${TABS.map(([k, n]) => `<button data-tab="${k}" aria-pressed="${F.tab === k}">${n} <span>${cnt(k)}</span></button>`).join('')}</div>` : '<h2 style="margin-bottom:16px">Everything on the list</h2>'}
    <div class="filters"><label>Search<input id="q" type="search" placeholder="Name, topic or keyword" value="${esc(F.q)}"></label><label>Sort by<select id="sort">${[['best', 'Best match'], ['soon', 'Due soonest'], ['money', 'Largest amount']].map(o => `<option value="${o[0]}"${o[0] === F.sort ? ' selected' : ''}>${o[1]}</option>`).join('')}</select></label></div>
    <div class="row" style="margin-bottom:14px"><details id="more"${F.kind || F.due || F.min || F.direct || F.tags.length ? ' open' : ''}><summary>Filters</summary><div class="g2" style="padding:12px 0"><label>Type<select id="kind">${[['', 'All types'], ['scholarship', 'Scholarships'], ['fellowship', 'Fellowships'], ['research', 'Paid research'], ['grant', 'Grants'], ['prize', 'Prizes']].map(o => `<option value="${o[0]}"${o[0] === F.kind ? ' selected' : ''}>${o[1]}</option>`).join('')}</select></label><label>Due within<select id="due">${[['', 'Any time'], ['30', '30 days'], ['60', '60 days'], ['120', '120 days']].map(o => `<option value="${o[0]}"${o[0] === F.due ? ' selected' : ''}>${o[1]}</option>`).join('')}</select></label><label>At least<select id="min">${[['', 'Any amount'], ['1000', '$1,000'], ['5000', '$5,000'], ['10000', '$10,000']].map(o => `<option value="${o[0]}"${o[0] === F.min ? ' selected' : ''}>${o[1]}</option>`).join('')}</select></label><label class="ck" style="align-self:end"><input type="checkbox" id="direct"${F.direct ? ' checked' : ''}>No nomination needed</label></div><h3 style="margin:8px 0">Tags</h3><div class="chips" id="tagf">${tagChips(list)}</div></details>${has ? `<button id="cal" aria-pressed="${F.cal}">${F.cal ? 'Hide calendar' : 'Calendar view'}</button>` : ''}</div>
    ${has && F.cal ? strip(list) : ''}<p class="s" id="count" style="margin-top:14px"></p>
    ${has && F.tab === 'check' && qs.length ? `<section class="ask qs"><h2>Quick checks</h2><p>Each answer moves awards into or out of your matches.</p><ul class="c">${qs.map(q => `<li><span>${esc(q.text)}<br><small>Affects ${q.n} ${q.n === 1 ? 'award' : 'awards'}</small></span><span class="row"><button data-flag="${esc(q.key)}" data-v="1" aria-label="Yes: ${esc(q.text)}">Yes</button><button data-flag="${esc(q.key)}" data-v="0" aria-label="No: ${esc(q.text)}">No</button><button data-flag="${esc(q.key)}" data-v="u" aria-label="Not sure: ${esc(q.text)}">Not sure</button></span></li>`).join('')}</ul><p><a href="#questions">Answer all the questions</a></p></section>` : ''}
    <div id="list"></div><p class="s" style="margin-top:28px">${S.meta?.lastCheck ? 'Pages last checked ' + esc(dateText(S.meta.lastCheck)) + '. ' : ''}An award counts as open only when its official page confirms this cycle.</p>`;
  drawList(list);
}
const row = j => { const [c, t] = statusText(j), d = due(j.a, j.left), m = j.a.deadline && !j.closed ? dateText(j.a.deadline).split(/[ ,]+/) : null, amt = j.a.amount !== 'Not stated' ? j.a.amount : j.a.kind === 'research' ? 'Paid, amount not listed' : 'Amount not posted', wait = !j.live && !j.closed;
  return `<a class="aw" href="#award-${esc(j.a.id)}"><div class="day" aria-hidden="true">${m ? `${esc(m[0])}<b>${esc(m[1])}</b>` : j.closed ? 'Closed' : j.a.dlKind === 'rolling' ? 'Any<br>time' : j.a.dlKind === 'varies' ? 'Dates<br>vary' : 'No<br>date'}</div><div><div class="amt${/not (posted|listed)/.test(amt) ? ' none' : ''}">${esc(amt)}</div><h3>${esc(j.a.name)}</h3><p>${esc(j.a.about)}</p><div class="meta">${j.closed ? '' : `<span class="${c}">${esc(t)}</span>`}<small>${esc([j.a.sponsor, j.a.nominate ? 'Nomination needed' : '', track(j.a.id) ? 'Saved' : ''].filter(Boolean).join(', '))}</small></div>${j.likes.length ? `<p class="like">Matches your interests: ${esc(j.likes.slice(0, 4).join(', '))}</p>` : `<p class="tl">${esc(tagsOf(j.a).filter(t => !['direct', 'nomination'].includes(t)).slice(0, 4).map(t => TAG_NAME[t]).join(' · '))}</p>`}</div><div class="due"><b>${esc(wait && m ? 'Expected' : d[1] || d[0])}</b> ${esc(wait && m ? 'Not confirmed' : d[1] ? d[0] : '')}</div></a>`; };
/* Tag buttons, with how many awards each would leave. */
function tagChips(list) {
  const F = S.filt, base = list.filter(j => inTab(j, F.tab) && F.tags.every(t => tagsOf(j.a).includes(t)));
  return TAGS.map(t => [t[0], t[1], base.filter(j => tagsOf(j.a).includes(t[0])).length]).filter(([k, , n]) => n || F.tags.includes(k)).map(([k, l, n]) => `<button class="chip" data-tag="${k}" aria-pressed="${F.tags.includes(k)}">${esc(l)} <span>${n}</span></button>`).join('') + (F.tags.length ? '<button class="chip" id="tagclear">Clear tags</button>' : '');
}
function drawList(list = ranked()) {
  const F = S.filt, q = F.q.trim().toLowerCase();
  let rows = list.filter(j => inTab(j, F.tab) && (!F.kind || j.a.kind === F.kind) && (!F.due || (j.left !== null && j.left >= 0 && j.left <= +F.due)) && (!F.min || j.a.amountMin >= +F.min) && (!F.direct || !j.a.nominate) && F.tags.every(t => tagsOf(j.a).includes(t)) && (!q || matchesSearch(j.a, q)));
  if (F.sort === 'soon') rows.sort((x, y) => (x.closed - y.closed) || (x.left ?? 9999) - (y.left ?? 9999)); if (F.sort === 'money') rows.sort((x, y) => (x.closed - y.closed) || y.a.amountMin - x.a.amountMin);
  $('#count').textContent = rows.length + (rows.length === 1 ? ' award' : ' awards');
  const known = j => j.checks.some(c => c.key && c.state === 'yes'), split = ['check', 'wait'].includes(F.tab), odd = split ? rows.filter(j => j.a.niche && !known(j)) : []; if (split) rows = rows.filter(j => !odd.includes(j));
  const urgent = F.sort === 'best' && ['fit', 'check'].includes(F.tab) ? rows.filter(j => j.left !== null && j.left <= 30) : []; const rest = rows.filter(j => !urgent.includes(j));
  $('#list').innerHTML = (urgent.length ? `<h2 class="gh">Due in 30 days</h2>${urgent.map(row).join('')}${rest.length ? '<h2 class="gh">Later</h2>' : ''}` : '') + rest.map(row).join('') + (odd.length ? `<details class="odd"><summary>Only if this applies to you (${odd.length})</summary><p class="s">These need a specific membership, background or family tie.</p>${odd.map(row).join('')}</details>` : '') || `<p>${F.tab === 'saved' ? 'Nothing saved yet. Open an award and choose Start application.' : 'No awards here. Clear the search and filters, or try another tab.'}</p>`;
}

function vAward(id) {
  const a = find(id); if (!a) { main.innerHTML = '<div class="grid"><h2>That award isn\'t on the list</h2><p><a href="#matches">Back to matches</a></p></div>'; return; }
  const j = judge(a, profile()), t = track(id), fresh = j.live ? '' : j.closed ? 'This round is closed.' : j.old ? 'This was confirmed more than a month ago, so check it again before relying on it.' : 'This year\'s dates are not confirmed yet.', d = due(a, j.left), url = safeUrl(a.url), src = safeUrl(a.source);
  const mark = {yes: '<span class="fit">Yes</span>', no: '<span class="no">No</span>', self: '<span class="check">Check yourself</span>'};
  const trust = a.srcKind === 'program' ? 'Read on the program\'s own page' : a.srcKind === 'mine' ? 'Added by you' : 'From a university or directory list, so confirm the date with the program';
  main.innerHTML = `<p><a href="#matches">Back to matches</a></p><h1 style="margin:12px 0 8px">${esc(a.name)}</h1><p class="big">${esc(a.amount !== 'Not stated' ? a.amount : 'Amount not posted')}<span>${esc([d[0], d[1]].filter(Boolean).join(', '))}</span></p><p>${esc(a.about)}</p><div class="chips line" style="margin-top:12px" aria-label="Tags">${tagsOf(a).map(t => `<button class="chip" data-goto="${t}">${esc(TAG_NAME[t])}</button>`).join('')}</div>${fresh ? `<p class="warn">${esc(fresh)} ${esc(a.proof || '')}</p>` : ''}
  <div class="row main-act" style="margin:18px 0 26px">${t ? `<label style="display:flex;align-items:center;gap:10px">Stage<select id="stage" style="width:auto">${STAGES.map(s => `<option value="${s[0]}"${s[0] === t.stage ? ' selected' : ''}>${s[1]}</option>`).join('')}</select></label>` : `<button class="go" id="save">Start application</button>`}${url ? `<a class="btn" href="${esc(url)}" target="_blank" rel="noopener">Open the official page</a>` : ''}${t ? '<button class="go tophone" id="toessay">Write the essay</button>' : ''}</div>
  <div class="two"><div class="grid"><section><h2 style="margin-bottom:10px">Do you qualify?</h2><ul class="c">${j.checks.map(c => `<li><span>${esc(c.text)}</span>${c.state === 'ask' ? c.key ? `<span class="row"><button data-flag="${esc(c.key)}" data-v="1" aria-label="Yes: ${esc(c.text)}">Yes</button><button data-flag="${esc(c.key)}" data-v="0" aria-label="No: ${esc(c.text)}">No</button></span>` : '<a href="#profile">Add to profile</a>' : c.key ? `<span class="row">${mark[c.state]}<button data-flag="${esc(c.key)}" data-v="" aria-label="Change: ${esc(c.text)}">Change</button></span>` : mark[c.state]}</li>`).join('') || '<li>No rules were listed on the page read.</li>'}</ul>
  ${a.selfCheck?.length ? '<p class="s">"Check yourself" items are personal, so this app never stores them.</p>' : ''}</section>
  <section><h2 style="margin-bottom:10px">Details</h2><dl><dt>Due</dt><dd>${esc([d[0], d[1]].filter(Boolean).join(', '))}${a.dlNote ? '<br><small>' + esc(a.dlNote) + '</small>' : ''}</dd><dt>Amount</dt><dd>${esc(a.amount)}</dd><dt>How</dt><dd>${a.nominate ? 'You need a nomination first' : 'Apply directly'}</dd>${a.prefer ? `<dt>Preference</dt><dd>${esc(a.prefer)}</dd>` : ''}${a.materials?.length ? `<dt>Materials</dt><dd>${a.materials.map(esc).join('<br>')}</dd>` : ''}${a.note ? `<dt>Note</dt><dd>${esc(a.note)}</dd>` : ''}<dt>Checked</dt><dd>${esc(dateText(a.checked))}. ${esc(a.proof || trust)}${src ? ` <a href="${esc(src)}" target="_blank" rel="noopener">See source</a>` : ''}</dd></dl>
  ${REPO && a.srcKind !== 'mine' ? `<p style="margin-top:14px"><a class="btn" target="_blank" rel="noopener" href="${esc(issue('Problem: ' + a.name, 'Award code: ' + a.id + '\nPage: ' + a.url + '\n\nWhat is wrong (expired, wrong amount, wrong rules, broken link)?\n'))}">Report a problem</a></p>` : ''}</section></div>
  ${t ? `<section class="grid" id="essay"><h2>Application essay</h2>${essay(a, t)}</section>` : '<section class="box"><h2>Ready to apply?</h2><p>Choose Start application to get a checklist for this award and a place to write your essay.</p></section>'}</div>`;
}
function curEssay(a, t) { const list = essayList(a, t), k = S.eq[a.id]; return list.find(e => e.key === k) || list.find(e => e.draft) || list[0]; }
const draftOf = (a, e) => S.drafts[a.id + '|' + e.key] ?? e.draft;
const pastEssays = (id, key) => Object.entries(S.mine).filter(([k]) => k.startsWith('t-')).flatMap(([k, t]) => { const a = find(k.slice(2)); return a ? essayList(a, t).map(e => ({id: a.id, key: e.key, award: a.name, q: e.q, draft: draftOf(a, e), a})) : []; }).filter(p => words(p.draft) >= 20 && !(p.id === id && p.key === key));
const sizeText = (text, e) => { const n = sizeOf(text, e.unit), over = e.limit && n > +e.limit; return `<span class="${over ? 'no' : ''}">${n} ${e.unit}${e.limit ? ' of ' + esc(e.limit) + (over ? ', over the limit' : '') : ''}</span>`; };
function essay(a, t) {
  const list = essayList(a, t), e = curEssay(a, t), d = draftOf(a, e), n = (profile().facts || []).length, given = list.filter(x => x.given && !x.old).length, past = pastEssays(a.id, e.key), near = !words(d) && past.length ? rankPast(e.q, past)[0] : null;
  return `${given ? `<p class="s">${given === 1 ? 'This question comes' : 'These questions come'} from the sponsor${a.essaySource && safeUrl(a.essaySource) ? ` (<a href="${esc(a.essaySource)}" target="_blank" rel="noopener">see the original</a>)` : ''}. Check that the live application still matches.</p>` : ''}
  ${a.aiNote ? `<p class="warn">${esc(a.aiNote)}</p>` : ''}
  ${list.length > 1 ? `<label>Question<select id="eq">${list.map((x, i) => `<option value="${esc(x.key)}"${x.key === e.key ? ' selected' : ''}>${esc(x.key === 'own' ? 'Another question' : (i + 1) + '. ' + (x.q.length > 70 ? x.q.slice(0, 67) + '...' : x.q))}${words(draftOf(a, x)) ? ' (started)' : ''}</option>`).join('')}</select></label>` : ''}
  ${e.given ? `<div class="box"><p><b>${esc(e.q)}</b></p>${e.topic ? '<p class="s">This is a summary of the topic. The full question is in the application.</p>' : ''}${e.old ? '<p class="s">The sponsor no longer lists this question. Your answer is kept.</p>' : ''}</div><input type="hidden" id="prompt" value="${esc(e.q)}"><input type="hidden" id="limit" value="${esc(e.limit)}">`
    : `${given ? '' : '<p class="s">The sponsor doesn\'t post its questions publicly. Start with a common one, or paste the real one when you see it.</p>'}<label>Common questions<select id="common"><option value="">Choose one</option>${COMMON.map(x => `<option>${esc(x)}</option>`).join('')}</select></label><label>Essay question<textarea id="prompt" rows="3" placeholder="Paste the exact question from the application">${esc(e.q)}</textarea></label>
  <label style="max-width:180px">Word limit<input id="limit" type="number" min="0" inputmode="numeric" value="${esc(e.limit)}"></label>`}
  ${near?.similar ? `<div class="box"><p>You answered a similar question for <b>${esc(near.award)}</b>. Both ask about ${esc(near.shared.join(' and ') || 'the same thing')}.</p><div class="row"><button class="go" data-reuse="0">Reuse that answer</button></div></div>` : ''}
  <label>Your draft<textarea id="draft">${esc(d)}</textarea></label><div class="row"><small id="wc">${sizeText(d, e)}</small><button id="reuse" aria-expanded="false">Reuse an essay</button><button id="copy">Copy</button><button id="dlt">Download</button></div><div id="past" role="status"></div>
  <div class="box"><h3>Your facts</h3>${n ? `<p class="s">The closest facts to this award and question come first. Choose one to add it to your draft.</p><div class="row">${words(d) ? '' : '<button id="starter">Start from my facts</button>'}<button id="nums">Check numbers</button><span id="numout" role="status"></span></div><details${d ? '' : ' open'}><summary>Show ${n} ${n === 1 ? 'fact' : 'facts'}</summary><ul class="c">${bestFacts(a, e.q).map(({f, i, n}) => `<li><span>${esc(f)}${n ? '<br><small>Related</small>' : ''}</span><button data-fact="${i}" aria-label="Add: ${esc(f.slice(0, 80))}">Add</button></li>`).join('')}</ul></details>` : '<p>Add your resume to see your facts here while you write.</p><p><a class="btn go" href="#profile">Add my resume</a></p>'}</div>
  <div class="box"><h3>Your voice</h3>${voice().samples.length ? `<p class="s">Compares this draft with your writing samples. It counts patterns, so use your own judgment.</p><div class="row"><button id="vcheck">Does this sound like me?</button>${a.ai === 'no' ? '' : '<button id="vcopy">Copy a request for an AI tool</button>'}</div><div id="vout" role="status"></div>${a.ai === 'no' ? '' : '<p class="s">This site has no AI. The copied request holds your facts and samples, and goes nowhere unless you paste it. Check that your program allows AI help first.</p>'}` : '<p>Add something you wrote, and this can tell you where a draft stops sounding like you.</p><p><a class="btn" href="#profile">Add writing samples</a></p>'}</div>`;
}
function showPast(a) {
  const e = curEssay(a, track(a.id)), xs = rankPast($('#prompt').value || e.q, pastEssays(a.id, e.key)).slice(0, 12);
  $('#past').innerHTML = xs.length ? `<div class="box"><h3>Your past answers</h3><p class="s">The closest questions come first.</p><ul class="c">${xs.map((p, i) => `<li><span><b>${esc(p.award)}</b>${p.similar ? ' <span class="fit">Similar</span>' : ''}<br><small>${esc(p.q || 'No question saved')}</small><details><summary>${words(p.draft)} words</summary><p style="white-space:pre-wrap">${esc(p.draft)}</p></details></span><button data-reuse="${i}" aria-label="Use the answer for ${esc(p.award)}">Use this</button></li>`).join('')}</ul></div>` : '<p class="box">Nothing to reuse yet. Answers of 20 words or more from your other applications will appear here.</p>';
}
function bestFacts(a, q) { return rankFacts(profile().facts || [], [a.name, a.about, ...tagsOf(a).map(x => TAG_NAME[x]), q || ''].join(' ')); }

function blankForm() { const p = profile(); return {name: p.name || '', school: p.school || '', level: p.level || '', major: p.major || '', fields: [...(p.fields || [])], gpa: p.gpa || '', cit: p.cit || '', need: p.need ?? null, goals: p.goals || '', facts: (p.facts || []).join('\n'), flags: {...(p.flags || {})}}; }
function vProfile() {
  const f = S.form = S.form || blankForm();
  const opt = (o, v) => o.map(x => `<option value="${x[0]}"${x[0] === v ? ' selected' : ''}>${esc(x[1])}</option>`).join('');
  main.innerHTML = `<div class="grid" style="gap:28px"><div><h1>Your profile</h1><p style="margin-top:8px">Kept in this browser only. Nothing you enter is sent anywhere.</p></div>
  <section class="ask"><h2>Fill it in from your files</h2><p>Choose your resume and transcript together, as PDF, Word or text. A PDF of your LinkedIn profile works too. They are read on your device with simple rules, so check the result before you save.</p>
  <label>Resume, transcript or LinkedIn PDF<input id="files" type="file" multiple accept=".pdf,.docx,.txt,.md"></label><details><summary style="min-height:44px;padding-top:10px;cursor:pointer">Or paste the text</summary><textarea id="paste" rows="6" aria-label="Resume text"></textarea></details><div class="row"><button class="go" id="import">Read my files</button><span id="impmsg" role="status"></span></div></section>
  <form id="pf" class="grid"><h2>Eligibility</h2><div class="g2"><label>Name<input id="p-name" value="${esc(f.name)}" autocomplete="name"></label><label>School<input id="p-school" value="${esc(f.school)}" placeholder="University of Delaware"></label><label>Class year now<select id="p-level">${opt([['', 'Choose one'], ...LEVELS], f.level)}</select></label><label>Major or program<input id="p-major" value="${esc(f.major)}"></label><label>GPA, out of 4.0<input id="p-gpa" inputmode="decimal" value="${esc(f.gpa)}"></label><label>Citizenship<select id="p-cit">${opt([['', 'Prefer not to say'], ['us', 'U.S. citizen'], ['pr', 'U.S. permanent resident'], ['other', 'Other']], f.cit)}</select></label><label>Financial need<select id="p-need">${opt([['', 'Not sure'], ['1', 'Yes'], ['0', 'No']], f.need === true ? '1' : f.need === false ? '0' : '')}</select></label></div>
  <fieldset style="border:0;padding:0;margin:0"><legend style="font-weight:600;padding:0">Fields of study</legend><div class="g2" style="gap:0 16px">${FIELDS.map(x => `<label class="ck"><input type="checkbox" id="f-${x[0]}" data-field="${x[0]}"${f.fields.includes(x[0]) ? ' checked' : ''}>${esc(x[1])}</label>`).join('')}</div></fieldset>
  <h2>For your essays</h2><label>What you want to do next<textarea id="p-goals" rows="3" placeholder="For example, a PhD in chemical engineering, then research at a national lab">${esc(f.goals)}</textarea></label>
  <label>Facts for your essays, one per line<textarea id="p-facts" rows="12">${esc(f.facts)}</textarea><small>Remove section titles and anything you would not put in an application.</small></label>
  <div class="row"><button class="go" type="submit">Save profile</button>${S.mine.profile ? '<button type="button" id="wipe">Delete my profile</button>' : ''}</div></form>
  <section class="box"><h2>More about you</h2><p>Plans, memberships, background and interests can open awards that a resume won't show.</p><div><a class="btn" href="#questions">Answer specific questions</a></div></section>
  <section class="grid" id="voice"><h2>Your writing voice</h2><p>Add essays, statements or emails that you wrote yourself. The app counts things like sentence length and word choice, then checks your drafts against them. A few hundred words is enough to start.</p>
  <label>Writing samples<input id="vfiles" type="file" multiple accept=".pdf,.docx,.txt,.md"></label><label>Or paste one<textarea id="vpaste" rows="5"></textarea></label><div class="row"><button id="vadd">Add samples</button><span id="vmsg" role="status"></span></div>
  ${voiceBox()}
  <h3 style="margin-top:8px">Links</h3><div class="g2"><label>LinkedIn<input id="v-linkedin" type="url" placeholder="https://www.linkedin.com/in/you" value="${esc(voice().linkedin)}"></label><label>Website or portfolio<input id="v-site" type="url" placeholder="https://" value="${esc(voice().site)}"></label></div><p class="s">Links are kept here for your applications. LinkedIn doesn't let other sites read a profile from its link, so to use what is on it, open your profile, choose Save to PDF, and add that file above. Its About section also counts as a writing sample.</p><div class="row"><button id="vlinks">Save links</button></div></section>
  <section class="box" id="phone"><h2>Phone, computer and backup</h2><p>Your profile, tracker and drafts live only in this browser. To use them on another device, save a copy here, send it to yourself, then open this site there and choose Restore. Changes don't sync, so work mainly on one device.</p><div class="row"><button id="bk">Save a copy</button><label class="btn" for="bkin">Restore a copy</label><input id="bkin" type="file" accept=".json,.txt,application/json,text/plain" class="vh"></div>${installHelp()}</section></div>`;
}

/* Put the site on the home screen. */
let installEvent = null; addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; if (location.hash === '#profile' && !S.form) vProfile(); });
function installHelp() {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return `<div class="install" style="border-top:1px solid var(--line);padding-top:14px"><h3>Add it to your home screen</h3>${installEvent ? '<p style="margin:6px 0 12px">It opens like an app and works without a connection.</p><button id="install">Add to home screen</button>' : ios ? '<p style="margin-top:6px">In Safari, choose Share, then Add to Home Screen. Do this before you fill in your profile, because the home screen version keeps its own copy. Safari can also erase a site\'s data after a week without a visit, and the home screen version avoids that.</p>' : '<p style="margin-top:6px">On a phone, open your browser\'s menu and choose Add to Home screen. It then opens like an app and works without a connection.</p>'}</div>`;
}
function voiceBox() {
  const v = voice(), o = voiceOf(sampleText());
  return v.samples.length ? `<div class="box"><h3>What your samples show</h3>${o ? `<ul class="plain">${describeVoice(o).map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p>Not enough text yet.</p>'}<ul class="c">${v.samples.map((s, i) => `<li><span>${esc(s.name)}<br><small>${words(s.text)} words</small></span><button data-vdel="${i}" aria-label="Remove ${esc(s.name)}">Remove</button></li>`).join('')}</ul></div>` : '';
}
/* Every question on the list, grouped, with the ones that matter now first. */
function vQuestions() {
  const p = profile(), fl = p.flags || {}, list = ranked(), q = {};
  for (const j of list) for (const c of j.a.conds || []) { const x = q[c.k] = q[c.k] || {k: c.k, text: c.label, n: 0}; if (!j.closed && !j.checks.some(y => y.state === 'no' && y.key !== c.k)) x.n++; }
  const groups = QGROUPS.map(([n, ks]) => [n, ks.filter(k => q[k]).map(k => q[k])]), known = new Set(QGROUPS.flatMap(g => g[1])), other = Object.values(q).filter(x => !known.has(x.k)); if (other.length) groups.push(['Other', other]);
  const item = x => { const v = fl[x.k], b = (val, l, on) => `<button data-flag="${esc(x.k)}" data-v="${val}" aria-pressed="${on}" aria-label="${l}: ${esc(x.text)}">${l}</button>`; return `<li><span>${esc(x.text)}<br><small>${x.n ? 'Affects ' + x.n + (x.n === 1 ? ' award' : ' awards') : 'For later rounds'}</small></span><span class="row">${b('1', 'Yes', v === true)}${b('0', 'No', v === false)}${b('u', 'Not sure', v === 'unsure')}</span></li>`; };
  const done = Object.keys(q).filter(k => fl[k] !== undefined).length;
  main.innerHTML = `<div class="grid" style="gap:32px"><div><p><a href="#matches">Back to matches</a></p><h1 style="margin-top:12px">Sharpen your matches</h1><p style="margin-top:8px">Answer what you like and skip the rest. Answers save as you go and stay in this browser.</p></div>
  <section><h2>What are you interested in?</h2><p style="margin:6px 0 14px">Awards with these tags move up your list.</p><div class="chips">${TAGS.filter(t => ['Topic', 'Purpose'].includes(t[2])).map(t => `<button class="chip" data-like="${t[0]}" aria-pressed="${(p.interests || []).includes(t[0])}">${esc(t[1])}</button>`).join('')}</div>
  <label style="margin-top:18px">Your own keywords, separated by commas<input id="kw" value="${esc(p.keywords || '')}" placeholder="catalysis, water polo, Georgia"></label><p class="s" id="kwout" role="status" style="margin-top:6px">${kwNote()}</p></section>
  <section><h2>Specific questions</h2><p style="margin:6px 0 4px" id="qdone">${done} of ${Object.keys(q).length} answered</p>${groups.filter(g => g[1].length).map(([n, xs], gi) => { xs.sort((a, b) => b.n - a.n); const left = xs.filter(x => x.n && fl[x.k] === undefined).length; return `<details class="qg" data-g="${esc(n)}"${S.openQ?.has(n) || (!S.openQ && left && (!gi || !phone())) ? ' open' : ''}><summary>${esc(n)}</summary>${xs.some(x => x.n) ? `<ul class="c">${xs.filter(x => x.n).map(item).join('')}</ul>` : ''}${xs.some(x => !x.n) ? `<details class="more"><summary>${xs.filter(x => !x.n).length} more that affect nothing open to you now</summary><ul class="c">${xs.filter(x => !x.n).map(item).join('')}</ul></details>` : ''}</details>`; }).join('')}</section>
  <div><a class="btn go" href="#matches">See my matches</a></div></div>`;
}
function kwNote() { const ks = keywordList(profile().keywords); return ks.map(k => { const n = all().filter(a => interestHits(a, {keywords: k}).length).length; return `${esc(k)}: ${n} ${n === 1 ? 'award' : 'awards'}`; }).join(', '); }

function vTracker() {
  const items = Object.entries(S.mine).filter(([k]) => k.startsWith('t-')).map(([k, t]) => ({t, a: find(k.slice(2))})).filter(x => x.a);
  const future = items.filter(x => (daysLeft(x.a.deadline) ?? -1) >= 0 && ['saved', 'drafting'].includes(x.t.stage));
  main.innerHTML = `<div class="row" style="justify-content:space-between;margin-bottom:24px"><h1>Tracker</h1>${future.length ? '<button id="ics">Download calendar file</button>' : ''}</div>` + (items.length ? STAGES.map(([k, n]) => {
    const xs = items.filter(x => x.t.stage === k).sort((x, y) => (x.a.deadline || '9') < (y.a.deadline || '9') ? -1 : 1); if (!xs.length) return '';
    return `<section class="stage"><h2>${n}</h2>${xs.map(({a, t}) => { const d = due(a, daysLeft(a.deadline)); return `<div style="padding:14px 0;border-bottom:1px solid var(--line)"><div class="row" style="justify-content:space-between"><h3><a href="#award-${esc(a.id)}">${esc(a.name)}</a></h3><span>${esc([d[0], d[1]].filter(Boolean).join(', '))}</span></div>${['saved', 'drafting'].includes(k) && nextStep(a, t) ? `<p style="margin-top:4px"><b>Next:</b> ${esc(nextStep(a, t))}</p>` : ''}<details${k === 'drafting' ? ' open' : ''}><summary style="min-height:44px;padding-top:10px;cursor:pointer">${steps(a).filter(x => doneOf(t).includes(x)).length} of ${steps(a).length} steps done</summary><div class="g2" style="gap:0 16px">${steps(a).map((s, i) => `<label class="ck"><input type="checkbox" id="st-${esc(a.id)}-${i}" data-step="${i}" data-id="${esc(a.id)}"${doneOf(t).includes(s) ? ' checked' : ''}>${esc(s)}</label>`).join('')}</div><button data-drop="${esc(a.id)}">Remove</button></details></div>`; }).join('')}</section>`;
  }).join('') : '<p>Nothing saved yet. Open an award and choose Start application.</p><p style="margin-top:16px"><a class="btn go" href="#matches">See matches</a></p>');
}

function vDiscover() {
  const own = Object.entries(S.mine).filter(([k]) => k.startsWith('x-')).map(([, v]) => v);
  main.innerHTML = `<div class="grid" style="gap:28px"><div><h1>Add an award</h1><p style="margin-top:8px">Found one that isn't on the list? Add it here to track it with the rest. Use the sponsor's own page, because scholarship databases are often out of date.</p></div>
  <form id="own" class="grid" style="gap:18px"><div class="g2"><label>Name<input id="o-name" required maxlength="140"></label><label>Sponsor<input id="o-sponsor" maxlength="120"></label><label>Deadline<input id="o-deadline" type="date" required></label><label>Amount<input id="o-amount" maxlength="80" placeholder="$1,000"></label></div><label>Official page<input id="o-url" type="url" required placeholder="https://"></label><label>Who can apply<textarea id="o-rules" rows="2" maxlength="400"></textarea></label><label>Essay question, if you know it<textarea id="o-essay" rows="2" maxlength="400"></textarea></label>
  <fieldset style="border:0;padding:0;margin:0"><legend style="font-weight:600;padding:0">Who it's for</legend><div class="row"><label class="ck"><input type="checkbox" id="o-ud">UD students only</label>${[['fr', 'First-year'], ['so', 'Sophomore'], ['jr', 'Junior'], ['sr', 'Senior'], ['gr', 'Graduate']].map(x => `<label class="ck"><input type="checkbox" data-olv="${x[0]}" value="${x[1]}">${x[1]}</label>`).join('')}</div></fieldset>
  <div class="row"><button class="go" type="submit">Add to my list</button>${REPO ? '<button type="submit" value="all" id="o-all">Suggest for everyone</button>' : ''}</div>${REPO ? '<p class="s">Suggest for everyone also adds it to your own list. It opens GitHub with the details filled in, and the site\'s owner reviews it before anyone else sees it. GitHub needs a free account. Without one, copy the details and send them to the owner.</p><div id="sugg" role="status"></div>' : ''}</form>
  ${own.length ? `<section><h2>Added by you</h2><ul class="c" style="margin-top:12px">${own.map(a => `<li><span><a href="#award-${esc(a.id)}">${esc(a.name)}</a><br><small>${esc(due(a, daysLeft(a.deadline)).filter(Boolean).join(', '))}${a.shared ? '. Suggested ' + esc(dateText(a.shared)) : ''}</small></span><span class="row">${REPO && daysLeft(a.deadline) >= 0 ? `<button data-share="${esc(a.id)}">${a.shared ? 'Suggest again' : 'Suggest for everyone'}</button>` : ''}<button data-own="${esc(a.id)}">Remove</button></span></li>`).join('')}</ul></section>` : ''}
  ${REPO ? '<p class="s"><a href="#review">Review page for the site\'s owner</a></p>' : ''}</div>`;
}
const suggestion = a => ['Name: ' + a.name, 'Sponsor: ' + (a.sponsor || ''), 'Official page: ' + a.url, 'Deadline: ' + a.deadline, 'Amount: ' + (a.amount === 'Not stated' ? '' : a.amount), 'UD students only: ' + (a.school === 'udel' ? 'yes' : 'no'), 'Class years: ' + (a.who || []).join(', '), 'Who can apply: ' + (a.selfCheck?.[0] || '').replace(/\s+/g, ' '), 'Essay question: ' + (a.essays?.[0]?.q || '').replace(/\s+/g, ' ')].join('\n');
function share(a) {
  put('x-' + a.id, {...a, shared: todayISO()}); const url = issue('New award: ' + a.name, suggestion(a) + '\n\nOwner: check the official page, then comment "approve" to publish this. Close it to turn it down.\n');
  const w = window.open(url, '_blank', 'noopener'); vDiscover();
  $('#sugg').innerHTML = `<div class="box"><p><b>One more step:</b> choose Create on the GitHub page to send it.</p><div class="row"><a class="btn" href="${esc(url)}" target="_blank" rel="noopener">Open GitHub</a><button data-copysug="${esc(a.id)}">Copy the details instead</button></div></div>`; $('#sugg').scrollIntoView({block: 'center'});
}

/* ---------- Review: for the owner. The answers only count when the owner's GitHub account sends them. ---------- */
async function vReview() {
  main.innerHTML = '<p>Loading the review list.</p>';
  if (!S.review) { try { const r = await fetch('data/review.json', {cache: 'no-cache'}); S.review = r.ok ? (await r.json()).review : []; } catch { S.review = []; } }
  if (location.hash !== '#review') return;
  const why = {}; for (const x of S.review) if (find(x.id)) (why[x.id] = why[x.id] || []).push(x.reason);
  for (const a of S.awards) if (a.state === 'current' && !why[a.id]) { const age = -(daysLeft(a.checked) ?? 0), dl = daysLeft(a.deadline); if (age >= 21 && !(dl !== null && dl < 0)) why[a.id] = [`Last confirmed ${age} days ago. It stops showing as open after 35.`]; }
  const ids = Object.keys(why).filter(id => -(daysLeft(find(id).checked) ?? -99) > 17 || !/blocks automatic/.test(why[id].join())), later = Object.keys(why).length - ids.length, by = {};
  for (const id of ids) (by[find(id).url] = by[find(id).url] || []).push(find(id));
  const n = Object.keys(S.ans).length, btn = (a, v, l) => `<button data-ans="${esc(a.id)}" data-v="${v}" aria-pressed="${S.ans[a.id]?.s === v}" aria-label="${l}: ${esc(a.name)}">${l}</button>`;
  main.innerHTML = `<div class="grid" style="gap:28px"><div><h1>Review awards</h1><p style="margin-top:8px">For the site's owner. Open each page, choose what you see, then send everything at once. GitHub updates the website by itself.</p></div>
  ${ids.length ? Object.entries(by).map(([u, xs]) => `<section class="box"><p><a class="btn" href="${esc(safeUrl(u))}" target="_blank" rel="noopener">Open the official page</a>${xs.length > 1 && xs.every(a => a.deadline && daysLeft(a.deadline) >= 0) ? ` <button data-allsame="${esc(xs.map(a => a.id).join(' '))}">All ${xs.length} are still right</button>` : ''}</p>${xs.map(a => `<div style="border-top:1px solid var(--line);padding-top:14px"><h3>${esc(a.name)}</h3><p class="s">${esc(why[a.id].join(' '))}</p><p>Saved deadline: <b>${esc(a.deadline ? dateText(a.deadline) : 'none')}</b></p><div class="row">${a.deadline && daysLeft(a.deadline) >= 0 || ['rolling', 'varies'].includes(a.dlKind) ? btn(a, 'same', 'Still right') : ''}${btn(a, 'waiting', 'No date posted')}${btn(a, 'closed', 'Closed')}<label style="display:flex;align-items:center;gap:8px">New date<input type="date" data-newdate="${esc(a.id)}" style="width:auto" value="${esc(S.ans[a.id]?.s === 'new' ? S.ans[a.id].d : '')}"></label></div></div>`).join('')}</section>`).join('') : `<p>Nothing needs you today.</p>`}
  ${later ? `<p class="s">${later} more on blocked sites were confirmed in the last few weeks, so they can wait.</p>` : ''}
  ${ids.length ? `<div class="row"><a class="btn go" id="sendans" target="_blank" rel="noopener" href="${esc(ansUrl())}"${n ? '' : ' aria-disabled="true"'}>Send my answers</a><span id="ansn">${n} of ${ids.length} answered</span></div><p class="s">This opens GitHub with your answers filled in. Choose Create there. It only works from the account that owns the site.</p>` : ''}
  ${REPO ? `<section class="box"><h2>Suggestions from students</h2><p>Open one, check the sponsor's page, then comment <b>approve</b> to publish it. Close it to turn it down.</p><p><a class="btn" target="_blank" rel="noopener" href="https://github.com/${REPO}/issues?q=${encodeURIComponent('is:issue is:open in:title "New award"')}">See suggestions</a></p></section>` : ''}</div>`;
}
function ansUrl() { return issue('Confirm awards ' + todayISO(), 'Answers from the review page. Choose Create to save them.\n\n' + Object.entries(S.ans).map(([id, x]) => `${id} | ${x.s === 'same' || x.s === 'new' ? 'open' : x.s}${x.s === 'new' ? ' | ' + x.d : ''}`).join('\n') + '\n'); }
function ansDone() { const n = Object.keys(S.ans).length, l = $('#sendans'); if (!l) return; l.href = ansUrl() || '#review'; n ? l.removeAttribute('aria-disabled') : l.setAttribute('aria-disabled', 'true'); $('#ansn').textContent = $('#ansn').textContent.replace(/^\d+/, n); }

/* ---------- Files ---------- */
const loadScript = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('load')); document.head.append(s); });
async function fileText(f) {
  if (/\.pdf$/i.test(f.name)) {
    const base = 'vendor/';
    if (!window.pdfjsLib) await loadScript(base + 'pdf.min.js');
    pdfjsLib.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.js';
    const pdf = await pdfjsLib.getDocument({data: await f.arrayBuffer(), isEvalSupported: false}).promise; let t = '';
    for (let i = 1; i <= Math.min(pdf.numPages, 15); i++) { const c = await (await pdf.getPage(i)).getTextContent(); t += c.items.map(x => x.str + (x.hasEOL ? '\n' : ' ')).join('') + '\n'; }
    return t;
  }
  if (/\.docx$/i.test(f.name)) { if (!window.mammoth) await loadScript('vendor/mammoth.browser.min.js'); return (await mammoth.extractRawText({arrayBuffer: await f.arrayBuffer()})).value; }
  return f.text();
}
async function importFiles() {
  const btn = $('#import'), msg = t => { const m = $('#impmsg'); if (m) m.textContent = t; };
  const files = [...$('#files').files], parts = [], reads = []; const pasted = $('#paste').value.trim();
  if (!files.length && !pasted) return msg('Choose a file or paste some text first.');
  btn.disabled = true;
  try {
    for (const f of files) {
      msg('Reading ' + f.name);
      let t = ''; try { t = await fileText(f); } catch { msg('Couldn\'t open ' + f.name + '. Paste its text instead.'); return; }
      if (t.trim().length < 40) { msg(f.name + ' has no readable text, so it may be a scan. Paste its text instead.'); return; }
      parts.push(t);
    }
    if (pasted) parts.push(pasted);
    // Read each file by itself, so a LinkedIn sidebar can't be mistaken for a resume header.
    for (const p of parts) reads.push(readResume(scrub(p.replace(/linkedin\.com\/in\/\S+/gi, 'linkedin.com/in/me')).slice(0, 60000)));
    const pick = k => (reads.find(x => !x.linkedin && x[k]) || reads.find(x => x[k]))?.[k] || '', r = {facts: [...new Set(reads.flatMap(x => x.facts))]};
    for (const k of ['name', 'school', 'major', 'gpa', 'level']) r[k] = pick(k);
    const about = reads.filter(x => x.sample && words(x.sample) >= 30).map(x => ({name: 'LinkedIn About section', text: x.sample})); if (about.length) addSamples(about);
    const f = S.form = S.form || blankForm();
    for (const k of ['name', 'school', 'major', 'gpa', 'level']) if (r[k]) f[k] = r[k];
    f.fields = guessFields(f.major).length ? guessFields(f.major) : f.fields;
    const old = f.facts.split('\n').map(x => x.trim()).filter(Boolean), nu = r.facts;
    f.facts = [...new Set(old.concat(nu))].slice(0, 80).join('\n');
    if (location.hash === '#profile') vProfile();
    say('Read ' + r.facts.length + ' facts. Check the details below, then save.');
  } catch { msg('That file could not be read. Paste its text instead.'); } finally { const b = $('#import'); if (b) b.disabled = false; }
}
function addSamples(xs) {
  const v = JSON.parse(JSON.stringify(voice())); for (const x of xs) { v.samples = v.samples.filter(s => s.name !== x.name); v.samples.push({name: x.name.slice(0, 80), text: x.text.slice(0, 20000)}); }
  v.samples = v.samples.slice(-8); return put('voice', v);
}
async function readSamples() {
  const msg = t => { const m = $('#vmsg'); if (m) m.textContent = t; }, files = [...$('#vfiles').files], paste = $('#vpaste').value.trim(), xs = [], bad = [];
  if (!files.length && !paste) return msg('Choose a file or paste some text first.'); msg('Reading.');
  for (const f of files) { try { const t = scrub(await fileText(f)).trim(); words(t) >= 30 ? xs.push({name: f.name, text: t}) : bad.push(f.name); } catch { bad.push(f.name); } }
  if (paste) words(paste) >= 30 ? xs.push({name: 'Pasted ' + new Date().toLocaleString('en-US', {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'}), text: scrub(paste)}) : bad.push('the pasted text');
  if (xs.length) { await addSamples(xs); if (location.hash === '#profile') { vProfile(); $('#voice').scrollIntoView(); } say(xs.length + (xs.length === 1 ? ' sample' : ' samples') + ' added.'); }
  if (bad.length) msg('Too short or unreadable: ' + bad.join(', ') + '.');
}
/* ---------- Events ---------- */
const edit = (id, ch) => put('t-' + id, {stage: 'saved', done: [], prompt: '', limit: '', draft: '', prev: '', ...track(id), ...ch});
let dt; const pend = {};
function flush() { clearTimeout(dt); for (const id in pend) { const c = pend[id]; delete pend[id]; edit(id, c); } }
/* Save one essay. The student's own question keeps the original fields, so older data still works. */
function saveEssay(id, ch) { const a = find(id), e = curEssay(a, track(id)); if (e.key === 'own') return later(id, ch); if (!('draft' in ch)) return; const all = pend[id]?.e || track(id)?.e || {}; later(id, {e: {...all, [e.key]: {q: e.q, limit: e.limit, unit: e.unit, draft: ch.draft}}}); }
function later(id, ch) { pend[id] = {...pend[id], ...ch}; clearTimeout(dt); dt = setTimeout(flush, 900); }
const cur = () => location.hash.startsWith('#award-') ? location.hash.slice(7) : '';

document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return; const id = cur(), d = b.dataset;
  if ('flag' in d) {
    flush(); const p = JSON.parse(JSON.stringify(profile())), v = d.v === '1' ? true : d.v === '0' ? false : d.v === 'u' ? 'unsure' : null;
    if (d.flag === 'need') { p.flags = p.flags || {}; if (v === 'unsure') p.flags.need = v; else delete p.flags.need; if (typeof v !== 'boolean') delete p.need; else p.need = v; } else { p.flags = p.flags || {}; if (v === null) delete p.flags[d.flag]; else p.flags[d.flag] = v; }
    S.form = null; put('profile', p);
    if (location.hash === '#questions') { const n = p.flags[d.flag]; b.closest('.row').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); const tot = document.querySelectorAll('.qg li').length; $('#qdone').textContent = [...document.querySelectorAll('.qg li')].filter(l => l.querySelector('[aria-pressed=true]')).length + ' of ' + tot + ' answered'; return; }
    const y = scrollY; route(); scrollTo(0, y); return;
  }
  if (d.tag) { const F = S.filt; F.tags = F.tags.includes(d.tag) ? F.tags.filter(x => x !== d.tag) : [...F.tags, d.tag]; const l = ranked(); $('#tagf').innerHTML = tagChips(l); drawList(l); $(`[data-tag="${d.tag}"]`)?.focus(); return; }
  if (d.goto) { S.filt.tags = [d.goto]; S.filt.tab = 'all'; S.filt.seen = true; S.filt.q = ''; location.hash = 'matches'; return; }
  if (d.like) { const p = JSON.parse(JSON.stringify(profile())), s = new Set(p.interests || []); s.has(d.like) ? s.delete(d.like) : s.add(d.like); p.interests = [...s]; S.form = null; put('profile', p); b.setAttribute('aria-pressed', s.has(d.like)); return; }
  if (d.vdel) { const v = JSON.parse(JSON.stringify(voice())); v.samples.splice(+d.vdel, 1); put('voice', v); vProfile(); $('#voice').scrollIntoView(); return; }
  if (d.reuse) {
    const a = find(id), e = curEssay(a, track(id)), p = rankPast($('#prompt').value || e.q, pastEssays(id, e.key))[+d.reuse], t = $('#draft'); if (!p) return;
    t.value = (t.value.trim() ? t.value.trim() + '\n\n' : '') + p.draft; t.dispatchEvent(new Event('input', {bubbles: true})); flush(); vAward(id); const old = leftovers(p.draft, p.a, a);
    $('#past').innerHTML = `<p class="warn">${old.length ? 'This still mentions ' + esc(old.join(', ')) + '. Change that before you send it.' : 'Copied in. Rework it so it answers this question.'}</p>`; $('#draft').focus(); return;
  }
  if (d.allsame) { for (const k of d.allsame.split(' ')) S.ans[k] = {s: 'same'}; const y = scrollY; await vReview(); scrollTo(0, y); return; }
  if (d.ans) { S.ans[d.ans]?.s === d.v ? delete S.ans[d.ans] : S.ans[d.ans] = {s: d.v}; b.closest('.row').querySelectorAll('[data-ans]').forEach(x => x.setAttribute('aria-pressed', S.ans[d.ans]?.s === x.dataset.v)); b.closest('.row').querySelector('[data-newdate]').value = ''; return ansDone(); }
  if (d.share) return share(find(d.share));
  if (d.copysug) { const text = suggestion(find(d.copysug)); try { await navigator.clipboard.writeText(text); say('Copied. Send it to the site\'s owner.'); } catch { saveFile('award-suggestion.txt', text, 'text/plain'); say('Copying was blocked, so it was saved as a file.'); } return; }
  if (d.tab) { S.filt.tab = d.tab; vMatches(); $(`[data-tab="${d.tab}"]`).focus(); return; }
  if (d.fact) { const t = $('#draft'), f = profile().facts[+d.fact]; t.value += (t.value && !/\s$/.test(t.value) ? ' ' : '') + f; t.dispatchEvent(new Event('input', {bubbles: true})); say('Added to your draft.'); return; }
  if (d.own) { if (b.textContent !== 'Remove for good') { b.textContent = 'Remove for good'; return; } put('x-' + d.own, null); put('t-' + d.own, null); return vDiscover(); }
  if (d.drop) { const k = d.drop; if (b.textContent !== 'Remove it and its draft') { b.textContent = 'Remove it and its draft'; return; } put('t-' + k, null); return vTracker(); }
  switch (b.id) {
    case 'reuse': { const on = b.getAttribute('aria-expanded') !== 'true'; b.setAttribute('aria-expanded', on); if (on) showPast(find(id)); else $('#past').innerHTML = ''; break; }
    case 'cal': S.filt.cal = !S.filt.cal; vMatches(); $('#cal').focus(); break;
    case 'save': edit(id, {}); say('Added to your tracker.'); route(); break;
    case 'import': importFiles(); break;
    case 'tagclear': { S.filt.tags = []; const l = ranked(); $('#tagf').innerHTML = tagChips(l); drawList(l); break; }
    case 'vadd': readSamples(); break;
    case 'vlinks': { const l = $('#v-linkedin').value.trim(), s = $('#v-site').value.trim(); if (l && !/^https:\/\/([\w-]+\.)?linkedin\.com\/in\/[^\s/]+/i.test(l)) { say('Use your full profile link, such as https://www.linkedin.com/in/you'); $('#v-linkedin').focus(); break; } if (s && !safeUrl(s)) { say('The website link must start with https://'); $('#v-site').focus(); break; } put('voice', {...voice(), linkedin: l, site: s}); say('Links saved.'); break; }
    case 'starter': { if (words($('#draft').value)) { say('Your draft already has text.'); break; } const a = find(id), best = bestFacts(a, $('#prompt').value).map(x => x.f), t = $('#draft'); t.value = starter(profile(), best, a.name); t.dispatchEvent(new Event('input', {bubbles: true})); b.remove(); t.focus(); say('Outline added. Replace everything in brackets.'); break; }
    case 'vcheck': { const r = compareVoice($('#draft').value, sampleText(), [...(profile().facts || []), $('#prompt').value, find(id).name, find(id).about, profile().goals || ''].join(' ')); $('#vout').innerHTML = r.error ? `<p>${esc(r.error)}</p>` : `${r.notes.length ? `<ul class="plain">${r.notes.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p>Nothing stands out. This is close to how you usually write.</p>'}${r.rough ? '<p class="s">This is a rough guide until you add about 300 words of samples.</p>' : ''}`; break; }
    case 'vcopy': { flush(); const a = find(id), o = voiceOf(sampleText()), text = helpRequest({award: a, question: $('#prompt').value.trim(), limit: $('#limit').value, unit: curEssay(a, track(id)).unit, facts: bestFacts(a, $('#prompt').value).map(x => x.f), goals: profile().goals, samples: sampleText(), voice: o ? describeVoice(o) : [], draft: $('#draft').value.trim()}); try { await navigator.clipboard.writeText(text); say('Copied. Paste it into the AI tool you use.'); } catch { saveFile('essay-request.txt', text, 'text/plain'); say('Copying was blocked, so it was saved as a file.'); } break; }
    case 'nums': { const x = unsupportedNumbers($('#draft').value, [...profile().facts, profile().gpa || '', $('#prompt').value]); $('#numout').textContent = x.length ? 'Not in your facts: ' + x.join(', ') : 'Every number matches your facts.'; break; }
    case 'bk': { flush(); await handOver('student-funding-backup-' + todayISO() + (phone() ? '.txt' : '.json'), JSON.stringify({app: LS, saved: S.mine}, null, 1), phone() ? 'text/plain' : 'application/json'); break; }
    case 'install': if (installEvent) { installEvent.prompt(); await installEvent.userChoice; installEvent = null; b.remove(); } break;
    case 'toessay': $('#essay').scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'}); break;
    case 'copy': try { await navigator.clipboard.writeText($('#draft').value); say('Copied.'); } catch { $('#draft').select(); say('Copying was blocked. The text is selected, so copy it from there.'); } break;
    case 'dlt': handOver(id + '-draft.txt', $('#draft').value, 'text/plain'); break;
    case 'ics': { const items = Object.keys(S.mine).filter(k => k.startsWith('t-') && ['saved', 'drafting'].includes(S.mine[k].stage)).map(k => find(k.slice(2))).filter(a => a && (daysLeft(a.deadline) ?? -1) >= 0); handOver('award-deadlines.ics', icsFor(items), 'text/calendar'); break; }
    case 'wipe': if (b.textContent !== 'Delete it for good') { b.textContent = 'Delete it for good'; break; } put('profile', null); S.form = null; vProfile(); say('Your profile is deleted. Tracker items and writing samples are still there.'); break;
  }
});
document.addEventListener('input', e => {
  const t = e.target, id = cur();
  if (t.id === 'q') { S.filt.q = t.value; return drawList(); }
  if (id && ['draft', 'prompt', 'limit'].includes(t.id)) {
    const e = curEssay(find(id), track(id)); if (t.id === 'draft') S.drafts[id + '|' + e.key] = t.value;
    $('#wc').innerHTML = sizeText($('#draft').value, {...e, limit: $('#limit').value});
    return saveEssay(id, {[t.id]: t.value});
  }
  if (t.id === 'kw') { const p = JSON.parse(JSON.stringify(profile())); p.keywords = t.value; S.form = null; put('profile', p); $('#kwout').innerHTML = kwNote(); return; }
  if (t.closest('#pf')) readForm();
  if (t.id === 'p-major') { const g = guessFields(t.value); document.querySelectorAll('[data-field]').forEach(c => c.checked = g.includes(c.dataset.field)); readForm(); }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (['kind', 'sort', 'due', 'min'].includes(t.id)) { S.filt[t.id] = t.value; drawList(); }
  if (t.id === 'bkin' && t.files[0]) t.files[0].text().then(x => { const d = JSON.parse(x); if (d.app !== LS || !d.saved || typeof d.saved !== 'object') throw 0; const ok = {}; for (const [k, v] of Object.entries(d.saved)) if (/^(profile$|voice$|[tx]-[\w-]+$)/.test(k) && v && typeof v === 'object') ok[k] = v; S.mine = {...S.mine, ...ok}; S.form = null; saveLocal(); vProfile(); say('Backup restored.'); }).catch(() => say('That is not a backup from this app.'));
  if (t.id === 'direct') { S.filt.direct = t.checked; drawList(); }
  if (t.id === 'eq') { flush(); S.eq[cur()] = t.value; const y = scrollY; vAward(cur()); scrollTo(0, y); $('#eq').focus(); }
  if (t.id === 'common' && t.value) { const p = $('#prompt'); p.value = t.value; p.dispatchEvent(new Event('input', {bubbles: true})); }
  if (t.dataset.newdate) { const id = t.dataset.newdate; if (t.value && daysLeft(t.value) < 0) { say('That date has passed. Choose Closed instead.'); t.value = ''; } t.value ? S.ans[id] = {s: 'new', d: t.value} : delete S.ans[id]; t.closest('.row').querySelectorAll('[data-ans]').forEach(x => x.setAttribute('aria-pressed', false)); ansDone(); }
  if (t.id === 'stage') { flush(); edit(cur(), {stage: t.value}); say('Stage updated.'); }
  if (t.dataset.step) { const a = find(t.dataset.id), k = steps(a)[+t.dataset.step], s = new Set(doneOf(track(a.id))); t.checked ? s.add(k) : s.delete(k); edit(a.id, {doneT: [...s]}); const y = scrollY, id = t.id; vTracker(); document.getElementById(id)?.closest('details')?.setAttribute('open', ''); document.getElementById(id)?.focus(); scrollTo(0, y); }
});
function readForm() { const f = S.form, v = k => $('#p-' + k).value; for (const k of ['name', 'school', 'level', 'major', 'gpa', 'cit', 'goals', 'facts']) f[k] = v(k); f.need = v('need') === '1' ? true : v('need') === '0' ? false : null; f.fields = [...document.querySelectorAll('[data-field]:checked')].map(c => c.dataset.field); }
document.addEventListener('submit', async e => {
  e.preventDefault();
  if (e.target.id === 'qs') { const v = k => $('#qs-' + k).value.trim(), g = v('gpa'); if (g && !(parseFloat(g) > 0 && parseFloat(g) <= 4.3)) { say('Enter a GPA between 0 and 4.3, or leave it empty.'); return $('#qs-gpa').focus(); }
    S.form = null; S.filt.tab = 'all'; S.filt.seen = false; document.activeElement?.blur(); if (await put('profile', {name: '', school: v('school'), level: v('level'), major: v('major'), fields: guessFields(v('major')), gpa: g, cit: v('cit'), goals: '', facts: [], flags: {}})) { route(); scrollTo(0, 0); } return; }
  if (e.target.id === 'own') { const v = k => $('#o-' + k).value.trim(), id = 'my-' + v('name').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50); if (!safeUrl(v('url'))) { say('The link must start with https://'); return $('#o-url').focus(); } if (daysLeft(v('deadline')) < 0) { say('That deadline has passed.'); return $('#o-deadline').focus(); }
    const who = [...document.querySelectorAll('[data-olv]:checked')], lv = who.flatMap(x => x.dataset.olv === 'gr' ? ['ma', 'phd1', 'phd2'] : [x.dataset.olv]);
    const rec = {id, name: v('name'), sponsor: v('sponsor'), kind: 'scholarship', amount: v('amount') || 'Not stated', amountMin: parseInt((v('amount').match(/\d[\d,]*/) || ['0'])[0].replace(/,/g, '')) || 0, school: $('#o-ud').checked ? 'udel' : '', who: who.map(x => x.value), ...(v('essay') ? {essays: [{q: v('essay')}]} : {}), levels: lv, fields: [], cit: [], conds: [], selfCheck: v('rules') ? [v('rules')] : [], deadline: v('deadline'), dlKind: 'exact', dlNote: '', materials: [], nominate: false, url: v('url'), source: v('url'), srcKind: 'mine', state: 'current', proof: 'Added by you.', checked: todayISO(), about: v('rules') || 'Added by you.', note: ''}; put('x-' + id, rec); if (e.submitter?.value === 'all') return share(rec); say('Added to your list.'); return vDiscover(); }
  if (e.target.id !== 'pf') return; readForm(); const f = S.form, g = f.gpa.trim();
  if (g && !(parseFloat(g) > 0 && parseFloat(g) <= 4.3)) { say('Enter a GPA between 0 and 4.3, or leave it empty.'); $('#p-gpa').focus(); return; }
  const p = {name: f.name.trim(), school: f.school.trim(), level: f.level, major: f.major.trim(), fields: f.fields, gpa: g, cit: f.cit, goals: f.goals.trim(), facts: f.facts.split('\n').map(x => x.trim()).filter(Boolean), flags: profile().flags || {}, interests: profile().interests || [], keywords: profile().keywords || ''};
  if (f.need !== null) p.need = f.need;
  S.form = null; if (await put('profile', p)) { say('Profile saved.'); location.hash = 'matches'; } else S.form = f;
});
addEventListener('hashchange', () => { flush(); route(); scrollTo(0, 0); });
addEventListener('pagehide', flush);
document.addEventListener('toggle', e => { if (e.target.classList?.contains('qg')) S.openQ = new Set([...document.querySelectorAll('.qg[open]')].map(x => x.dataset.g)); }, true);
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });

/* ---------- Start ---------- */
const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) && main.contains(document.activeElement);
const refresh = () => { if (!typing()) route(); };
async function start() {
  S.mine = readLocal(); route(); if (S.mine.profile) navigator.storage?.persist?.();
  try {
    const r = await fetch('data/awards.json', {cache: 'no-cache'}); if (!r.ok) throw 0;
    const d = await r.json(); S.awards = d.awards.filter(a => a.active !== false); S.meta = d; S.loaded = true;
  } catch { S.err = 'Check your connection, then reload the page.'; }
  route();
}
/* Hide the bottom bar while the keyboard is open. */
const typed = e => e.matches?.('textarea,input:not([type=checkbox]):not([type=file]):not([type=date])');
document.addEventListener('focusin', e => document.body.classList.toggle('typing', !!typed(e.target)));
document.addEventListener('focusout', () => setTimeout(() => { if (!typed(document.activeElement)) document.body.classList.remove('typing'); }, 80));
if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
addEventListener('storage', e => { if (e.key === LS) { S.mine = readLocal(); refresh(); } });
start();
}
