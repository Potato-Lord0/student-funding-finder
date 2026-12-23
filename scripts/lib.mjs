// Date and page rules used by the weekly check. No AI and no network access here, so every rule can be tested.
import { createHash } from 'node:crypto';

const MONTHS = ['january','february','march','april','may','june','july','august','september','october','november','december'];
const M = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const pad = n => String(n).padStart(2, '0');
const monthNo = s => MONTHS.findIndex(m => m.startsWith(s.toLowerCase().replace('.', '').slice(0, 3))) + 1;

export const toDay = iso => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
export const daysBetween = (from, to) => toDay(to) - toDay(from);
export const hash = s => createHash('sha256').update(s).digest('hex').slice(0, 16);

export function todayIn(zone = 'America/New_York', now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '-', mdash: '-', rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"' };
export function htmlToText(html) {
  return String(html)
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<\/?(p|div|li|ul|ol|tr|table|h[1-6]|br|section|article|header|footer|dt|dd|hr|details|summary|option)\b[^>]*>/gi, '\n')
    .replace(/<\/t[dh]>/gi, '  ')
    .replace(/<sup[^>]*>\s*(st|nd|rd|th)\s*<\/sup>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#x?[0-9a-f]+|\w+);/gi, (all, e) => {
      if (e[0] === '#') { const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ' '; }
      return ENT[e.toLowerCase()] ?? all;
    })
    .replace(/[\u00a0\u2007\u202f]/g, ' ').replace(/[\u2010-\u2015]/g, '-').replace(/[\u2018\u2019]/g, "'")
    .split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
}

const valid = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCMonth() === m - 1 && t.getUTCDate() === d; };
const WEEK = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];

/** Every full date (with a year) in the text, plus whether a printed weekday contradicts it. */
export function findDates(text) {
  const out = [];
  const add = (index, length, y, m, d) => {
    if (!m || !valid(y, m, d)) return;
    const iso = `${y}-${pad(m)}-${pad(d)}`;
    const before = text.slice(Math.max(0, index - 14), index).match(/\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday),?\s*$/i);
    const weekdayWrong = !!before && WEEK[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] !== before[1].toLowerCase();
    out.push({ iso, index, length, weekdayWrong });
  };
  for (const x of text.matchAll(new RegExp(`\\b${M}\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(20\\d\\d)\\b`, 'gi'))) add(x.index, x[0].length, +x[3], monthNo(x[1]), +x[2]);
  for (const x of text.matchAll(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+${M},?\\s+(20\\d\\d)\\b`, 'gi'))) add(x.index, x[0].length, +x[3], monthNo(x[2]), +x[1]);
  for (const x of text.matchAll(/\b(\d{1,2})\/(\d{1,2})\/(20\d\d)\b/g)) add(x.index, x[0].length, +x[3], +x[1], +x[2]);
  for (const x of text.matchAll(/\b(20\d\d)-(\d\d)-(\d\d)\b/g)) add(x.index, x[0].length, +x[1], +x[2], +x[3]);
  return out.sort((a, b) => a.index - b.index);
}

const DUE = /deadline|\bdue\b|appl(?:y|ications?)[^.\n]{0,40}\bby\b|clos(?:e|es|ing)\b|submit(?:ted)?[^.\n]{0,30}\bby\b|no later than|open (?:through|until)|priority date|end date/gi;
const NOT = /\bopen(?:s|ed|ing)?\b(?! through| until)|notif|announc|letters?|recommend|referenc|webinar|\bbegin|\bstart|posted|updated|interview|decision|finalist|symposium|acceptance/gi;
const last = (re, s) => { let i = -1; for (const m of s.matchAll(re)) i = m.index; return i; };

/** Dates that the nearest earlier words present as an application deadline. */
export function deadlineDates(text) {
  return findDates(text).filter(d => {
    let from = Math.max(0, d.index - 160);
    // Stay on the date's line, but allow a label alone on the line above ("Application deadline:").
    const line = text.lastIndexOf('\n', d.index - 1), prev = text.lastIndexOf('\n', line - 1);
    const label = text.slice(prev + 1, Math.max(0, line));
    from = Math.max(from, label.length < 60 ? prev + 1 : line + 1);
    const before = text.slice(from, d.index), good = last(DUE, before), bad = last(NOT, before);
    return good >= 0 && good > bad;
  });
}

const CLOSED = /(?:applications?|application period|round|submissions?|registration|nominations?|competition)[^.\n]{0,60}\b(?:is|are|has|have)?\s*(?:now |currently )?closed\b|no longer (?:available|accepting)|deadline has passed|not (?:currently )?accepting applications|survey has already expired/i;
export const saysClosed = t => CLOSED.test(t);

// Pages where the deadline depends on who is applying. One date there is not everyone's date, so a person has to read it.
const SPLIT = /all other (?:eligible )?applicants|(?:deadline|closing date)s?[^.\n]{0,40}\b(?:depends?|depending|var(?:y|ies)|differs?)\b|citizens? (?:normally |ordinarily )?resident in|international applicants[^.\n]{0,40}deadline/i;
export const splitByApplicant = t => SPLIT.test(t);

const RULES = {
  // "The last Friday in January" is how the Goldwater Foundation states its deadline.
  'last-friday-january': today => {
    const y = +today.slice(0, 4);
    for (const year of [y, y + 1]) { const t = new Date(Date.UTC(year, 0, 31)); while (t.getUTCDay() !== 5) t.setUTCDate(t.getUTCDate() - 1); const iso = t.toISOString().slice(0, 10); if (iso >= today) return iso; }
  },
};

const norm = s => s.toLowerCase().replace(/&/g, ' and ').replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
/** The part of a shared page that belongs to one award. */
export function sectionFor(text, award, others = []) {
  const key = a => a.check?.anchor || a.name;
  const flat = [], map = [];
  const src = text.replace(/&/g, '\u0001');
  for (let i = 0; i < src.length; i++) { const ch = src[i]; if (ch === '\u0001') { for (const c of ' and ') { flat.push(c); map.push(i); } } else if (/['’.]/.test(ch)) continue; else { flat.push(/[a-z0-9]/i.test(ch) ? ch.toLowerCase() : ' '); map.push(i); } }
  let s = '', pos = [];
  flat.forEach((c, i) => { if (c === ' ' && s.endsWith(' ')) return; s += c; pos.push(map[i]); });
  const at = a => { const w = norm(key(a)).split(' '); for (let n = w.length; n >= Math.min(3, w.length); n--) { const i = s.indexOf(w.slice(0, n).join(' ')); if (i >= 0) return i; } return -1; };
  const start = at(award); if (start < 0) return null;
  let end = Math.min(s.length, start + 1100);
  for (const o of others) { if (o.id === award.id) continue; const i = at(o); if (i > start && i < end) end = i; }
  return text.slice(pos[start], pos[end] ?? text.length);
}

export const eligibilityLines = text => [...new Set(text.split('\n').filter(l => l.length < 600 && /\bGPA\b|citizen|permanent resident|eligib|must be enrolled|full-time/i.test(l)))].sort();

/**
 * Decide what one page says about one award.
 * page: {ok, status, text, blocked}. Returns {award, review: [reasons], change: text or ''}.
 */
export function decide(award, page, today, opts = {}) {
  const a = structuredClone(award), review = [], was = a.state;
  const done = (change = '') => ({ award: a, review, change });
  // Time alone can close an award, whether or not the page loads.
  let change = '';
  if (a.deadline && a.deadline < today && a.state === 'current') { a.state = 'closed'; a.proof = `The deadline passed on ${a.deadline}.`; change = `closed: the ${a.deadline} deadline passed`; }

  if (!page.ok) {
    a.misses = (a.misses || 0) + 1;
    if (page.status === 404 || page.status === 410) { if (a.state === 'current') { a.state = 'waiting'; change = 'hidden: its page is gone'; } a.proof = 'The official page is gone.'; review.push(`The page returned ${page.status}. Find its new address.`); }
    // A site that blocks checks needs a person only every few weeks, since a confirmation lasts 35 days.
    else if (page.blocked && daysBetween(a.checked, today) < 18) return done(change);
    else if (was === 'current' || a.misses >= 3) review.push(page.blocked ? 'The site blocks automatic checks. Open the page yourself, then use "Confirm an award".' : `The page could not be read (${page.status || page.error || 'no answer'}).`);
    return done(change);
  }
  const text = opts.section ?? page.text;
  if (text.length < (opts.section ? 1 : 400)) { if (was === 'current') review.push('The page has almost no readable text. It may need a sign-in or a full browser.'); return done(change); }

  const c = a.check || {}, dates = findDates(text), dues = deadlineDates(text).filter(d => !d.weekdayWrong);
  const future = [...new Set(dues.map(d => d.iso))].filter(d => d >= today && daysBetween(today, d) <= 420);
  const odd = deadlineDates(text).find(d => d.weekdayWrong);
  const seen = () => { a.checked = today; a.misses = 0; };

  if (c.rule && RULES[c.rule]) {
    const iso = RULES[c.rule](today), says = !c.keep || new RegExp(c.keep, 'i').test(text);
    if (says && a.state === 'current') { if (a.deadline !== iso) { change = `deadline moved to ${iso}`; a.deadline = iso; } seen(); return done(change); }
    if (!says) review.push('The wording that sets this deadline is no longer on the page.');
    return done(change);
  }

  if (a.state === 'current') {
    const keeps = c.keep && new RegExp(c.keep, 'i').test(text);
    const onPage = a.deadline && dates.some(d => d.iso === a.deadline);
    const undated = !a.deadline && ['rolling', 'varies'].includes(a.dlKind);
    if (onPage || keeps || (undated && !c.keep && !saysClosed(text))) { seen(); return done(change); }
    if (future.length === 1 && !opts.shared) { change = `deadline changed from ${a.deadline || 'none'} to ${future[0]}`; a.deadline = future[0]; a.dlKind = 'exact'; a.dlNote = ''; a.proof = `The page lists ${future[0]} as the deadline.`; seen(); review.push(`New deadline ${future[0]} was applied. Please glance at the page.`); return done(change); }
    a.misses = (a.misses || 0) + 1;
    if (future.length > 1) review.push(`The saved deadline is gone and the page lists several: ${future.join(', ')}.`);
    else review.push(odd ? 'The page prints a weekday that does not match its date.' : 'The saved deadline is no longer on the page.');
    if (a.misses >= 2) { a.state = 'waiting'; a.proof = 'The official page no longer shows this deadline.'; change = 'hidden: its deadline could not be confirmed twice in a row'; }
    return done(change);
  }

  // Waiting or closed: look for a new round. A date that belongs to another award on the same page is not this one's.
  for (const d of opts.taken || []) if (d !== a.deadline && future.includes(d)) future.splice(future.indexOf(d), 1);
  if (c.next && new RegExp(c.next, 'i').test(text)) review.push('A new yearly booklet is posted. Update every award from this sponsor.');
  if (future.length && splitByApplicant(text)) {
    const key = future.join(', ');
    if (a.splitSeen !== key) review.push(`The page gives different deadlines to different applicants: ${key}. Read it, then use "Confirm an award".`);
    a.splitSeen = key; seen(); return done(change);
  }
  if (future.length === 1 && !(was === 'closed' && future[0] === a.deadline)) {
    a.state = 'current'; a.deadline = future[0]; a.dlKind = 'exact'; a.dlNote = ''; a.proof = `The page lists ${future[0]} as the deadline.`; seen();
    return { award: a, review: [`Opened with deadline ${future[0]}. Please glance at the page.`], change: `opened: due ${future[0]}` };
  }
  if (future.length > 1) review.push(`The page lists several future deadlines: ${future.join(', ')}.`);
  else if (odd && odd.iso >= today) review.push('The page prints a weekday that does not match its date.');
  seen();
  return done(change);
}
