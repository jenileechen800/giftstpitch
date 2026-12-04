import { blank, giftsOf } from './data.js';
import { domainMatches, dom } from './domain.js';

/* State lives on the server (Postgres). `db`, `session` and `account` stay plain in-memory objects so the
   views are unchanged: mutate, then save() (debounced PUT). Falls back to localStorage if the
   API is unreachable (e.g. opened with a static server); sign-up, verification and review then run as a local demo. */
const KEY = 'giftspitch:v2'; // v1 held sample data from earlier versions
export const db = blank();
/** Which portals are signed in. */
export const session = { people: false, teams: false, admin: false };
/** Email verification and company review state: { email, verified, admin, company: {name,website,domain,status,note}|null }. */
export const account = { email: '', verified: false, admin: false, company: null };
let offline = false;

/** The portal the page is showing ('people' or 'teams'), from the address. One person can hold both accounts, so the server is told which. */
const hashSide = () => { const s = (typeof location !== 'undefined' ? location.hash : '').split('/')[1]; return s === 'admin' || s === 'legal' ? '' : s === 'teams' ? 'teams' : 'people'; }; // no/unknown portal in the address = people, as the router does
let loadedSide = '';   // which portal's data `db` and `account` currently hold

async function api(method, url, body, side = hashSide()) {
  const headers = { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(side ? { 'X-Side': side } : {}) };
  const r = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'Request failed'), { status: r.status });
  return j;
}
const replace = (target, src) => { for (const k of Object.keys(target)) delete target[k]; Object.assign(target, src); };
const NO_ACCOUNT = { email: '', verified: false, admin: false, company: null };

/** Tiers saved by older versions have one `gift`; a tier now holds a list of `gifts`. */
export function normalizeTiers() {
  db.tiers = (db.tiers || []).map(({ gift: _old, ...t }) => ({ ...t, gifts: giftsOf({ ..._old && { gift: _old }, gifts: t.gifts }) }));
}

/** How many people fit these tier filters right now (live count while editing a tier). 0 when offline. */
export async function fetchReach(f, titles = []) {
  if (offline) return 0;
  try { return (await api('POST', '/api/reach', { f, titles })).count; } catch { return null; }
}

/** Matches whose job title fits a keyword search. Resolves to a list of person ids (titles never leave the server), or null if it can't be checked. */
export async function searchMatches(q) {
  if (offline) return null;
  try { return (await api('POST', '/api/matches/search', { q })).ids; } catch { return null; }
}

/** Load state from the server (or localStorage when offline). */
export async function hydrate() {
  loadedSide = hashSide() || loadedSide;
  try {
    const s = await api('GET', '/api/state');
    offline = false;
    Object.assign(session, s.session);
    replace(account, s.account ?? NO_ACCOUNT);
    replace(db, s.db ?? blank());
    if (s.me) db.me = s.me; // profile comes from the profiles table
    normalizeTiers();
    if (!s.db && (s.session.people || s.session.teams)) await flush();
  } catch {
    offline = true;
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (raw) { replace(db, raw.db); Object.assign(session, raw.session); replace(account, raw.account ?? NO_ACCOUNT); normalizeTiers(); }
    } catch { /* corrupt: keep the blank start */ }
  }
}

let timer;
async function flush() {
  if (offline) { try { localStorage.setItem(KEY, JSON.stringify({ db, session, account })); } catch { /* ignore */ } return; }
  if (!session.people && !session.teams) return;
  try { await api('PUT', '/api/state', { db }, loadedSide); } catch (e) { console.warn('save failed', e); } // always the portal the data came from
}
/** Save what's pending, then pull fresh matches, tier counts and sent gifts from the server (no page reload needed). */
export async function refreshLive() {
  clearTimeout(timer);
  await flush();
  if (offline) return;
  try {
    const s = await api('GET', '/api/state', undefined, loadedSide);
    replace(db, s.db ?? db);
    if (s.me) db.me = s.me;
    normalizeTiers();
  } catch { /* keep what is on screen */ }
}
/** True when the page moved to the other portal (people <-> teams) while signed into it, so db/account must be reloaded. */
export const needsHydrate = () => { const s = hashSide(); return !offline && !!s && s !== loadedSide && !!session[s]; };
/** Save what's pending, then load the other portal's data. */
export async function switchSide() { clearTimeout(timer); await flush(); await hydrate(); }
export function save() { clearTimeout(timer); timer = setTimeout(flush, 300); }

const fail = (e) => e.message;
const nameFromEmail = (e) => e.split('@')[0].split(/[._-]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ') || 'New user';

/** Returns an error string, or '' on success. */
export async function login(side, email, password) {
  if (offline) { // local demo: no real accounts, so sign in as a verified demo user
    session[side] = true;
    if (db.me.email !== email) Object.assign(db.me, { email, name: nameFromEmail(email) }); // greet them by the name they signed in with
    replace(account, { ...account, email, verified: true, company: account.company ?? { name: 'Demo company', website: 'demo.com', domain: 'demo.com', status: 'verified', note: null } });
    flush(); return '';
  }
  try { await api('POST', '/api/login', { side, email, password }); } catch (e) { return fail(e); }
  await hydrate();
  return '';
}

/** Create an account, then the server emails a code. `d` is the sign-up form data. */
export async function signup(side, d) {
  if (offline) { // local demo only
    Object.assign(db.me, { name: d.name, email: d.email, role: d.role || '', company: d.company || d.companyName || '',
      emailOffers: d.emailOffers !== false, paused: d.visible === false, textOffers: !!d.textOffers, phone: d.phone || '' });
    const company = { name: d.companyName || d.company, website: dom(d.website), domain: dom(d.website), status: domainMatches(d.email, d.website) ? 'verified' : 'pending', note: null, invites: d.invites || '' };
    replace(account, { email: d.email, verified: false, admin: false, company });
    session[side] = true; flush();
    return '';
  }
  try { await api('POST', '/api/signup', { side, ...d }); } catch (e) { return fail(e); }
  await hydrate();
  return '';
}

export async function verifyCode(code) {
  if (offline) { if (!/^\d{6}$/.test(code)) return 'Enter the 6-digit code from your email.'; account.verified = true; flush(); return ''; }
  try { await api('POST', '/api/verify', { code }); } catch (e) { return fail(e); }
  await hydrate();
  return '';
}

export async function resendCode() {
  if (offline) return '';
  try { await api('POST', '/api/verify/resend'); } catch (e) { return fail(e); }
  return '';
}

/** Save or correct company details; the server re-runs the domain check. */
export async function saveCompany(name, website, side, bookingUrl) {
  if (offline) {
    const status = domainMatches(account.email, website) ? 'verified' : 'pending';
    account.company = { name, website: dom(website), domain: dom(website), status, note: null, bookingUrl: bookingUrl || '' };
    flush(); return '';
  }
  try { const r = await api('POST', '/api/company', side === 'teams' ? { name, website, side, bookingUrl: bookingUrl || '' } : { name, website, side }); replace(account, r.account); } catch (e) { return fail(e); }
  return '';
}

/* ---------- Admin console ---------- */
const tally = (rows) => rows.reduce((c, r) => ((c[r.status] = (c[r.status] || 0) + 1), c), {});

/** Admin forgot password. Step 1 emails a code; step 2 sets the new password. Each resolves to an error string or ''. */
export async function adminForgot(email) {
  try { await api('POST', '/api/admin/password/forgot', { email }); } catch (e) { return fail(e); }
  return '';
}
export async function adminReset(email, code, password) {
  try { await api('POST', '/api/admin/password/reset', { email, code, password }); } catch (e) { return fail(e); }
  return '';
}
/** Sign in to the admin console. Returns an error string, or '' on success. */
export async function adminLogin(email, password) {
  if (offline) { session.admin = true; ui.admin = { me: email, rows: [], counts: {} }; flush(); return ''; }
  try { await api('POST', '/api/admin/login', { email, password }); } catch (e) { return fail(e); }
  session.admin = true;
  return '';
}
export async function loadAdmin() {
  if (offline) { if (!ui.admin) ui.admin = { me: '', rows: [], counts: {} }; return; }
  try { ui.admin = await api('GET', '/api/admin/companies'); ui.adminError = ''; }
  catch (e) {
    if (e.status === 401) { session.admin = false; ui.admin = null; return; } // session expired
    ui.admin = { me: '', rows: [], counts: {} }; ui.adminError = e.message;
  }
}
export async function decideReview(id, decision, note) {
  if (offline) {
    if (decision === 'reject' && !note) return 'Add a short reason so the company knows what to fix.';
    const r = ui.admin.rows.find((x) => x.id === id);
    Object.assign(r, { status: decision === 'approve' ? 'approved' : 'rejected', note: note || null, reviewedBy: ui.admin.me, reviewedAt: new Date().toISOString() });
    ui.admin.counts = tally(ui.admin.rows); return '';
  }
  try { await api('POST', `/api/admin/reviews/${id}`, { decision, note }); } catch (e) { return fail(e); }
  await loadAdmin();
  return '';
}

/** Save profile fields. Returns an error string, or '' on success. */
export async function saveProfile({ role, company, email, password, phone, ...match }) {
  if (offline) { Object.assign(db.me, { role, company, email, phone: phone ?? db.me.phone }, match); return ''; }
  try {
    const r = await api('POST', '/api/profile', { role, company, email, password, phone, ...match });
    db.me = r.me;
    if (r.account) replace(account, r.account);
  } catch (e) { return fail(e); }
  return '';
}
/* ---------- Real offers (server only; the offline demo keeps working on local data) ---------- */

/** Team: send tier `tier` (1-based) to people by id. Resolves to { error } or { sent, skipped }. */
export async function sendGifts(tier, ids, gift = 0) {
  try { const r = await api('POST', '/api/send', { tier, ids, gift }); await hydrate(); return r; } catch (e) { return { error: e.message }; }
}
/** Person: accept an offer. Resolves to { error } or { url }, the team's booking link. */
export async function bookOffer(id) {
  try { const r = await api('POST', `/api/offers/${id}/book`, {}); await hydrate(); return { url: r.url || '' }; } catch (e) { await hydrate(); return { error: fail(e) }; }
}
export async function passOffer(id) {
  try { await api('POST', `/api/offers/${id}/pass`); await hydrate(); } catch (e) { await hydrate(); return fail(e); }
  return '';
}
/** Teams: mark an accepted gift as sent. Resolves to an error message, or ''. */
export async function markShipped(id) {
  try { await api('POST', `/api/offers/${id}/shipped`); await refreshLive(); } catch (e) { return fail(e); }
  return '';
}
/** People: confirm a gift arrived. Resolves to an error message, or ''. */
export async function markReceived(id) {
  try { await api('POST', `/api/offers/${id}/received`); await refreshLive(); } catch (e) { return fail(e); }
  return '';
}
/** Send yourself a sample offer by email/text per your settings. Resolves to a message for a toast. */
export async function testNotify() {
  if (offline) return 'Needs the server running (npm start). Notifications are not sent in demo mode.';
  try {
    const r = await api('POST', '/api/notify/test');
    if (r.paused) return 'Offers are paused, so nothing was sent. Resume offers first.';
    const say = (what, v) => ({ sent: `${what} sent`, logged: `${what} logged on the server (no ${what === 'email' ? 'mail' : 'SMS'} service set up)`, failed: `${what} failed, see the server log` })[v];
    const parts = [say('email', r.email), say('text', r.text)].filter(Boolean);
    return parts.length ? 'Test: ' + parts.join(' · ') : 'Email and texts are both off, so nothing was sent.';
  } catch (e) { return e.message; }
}
export async function logout(side) {
  session[side] = false;
  if (side === 'admin') ui.admin = null;
  if (offline) return flush();
  try { await api('POST', '/api/logout', { side }); } catch { /* ignore */ }
}
/** Google sign-in settings from the server ('' when GOOGLE_CLIENT_ID isn't set). */
export const config = { googleClientId: '' };
export async function loadConfig() {
  if (offline) return;
  try { config.googleClientId = (await api('GET', '/api/config', undefined, '')).googleClientId || ''; } catch { /* ignore */ }
}
/** Send Google's token to the server. Resolves to { error }, { signup, email, name } (no account yet) or {} (signed in). */
export async function googleSignIn(side, credential) {
  try {
    const r = await api('POST', '/api/google', { side, credential }, side);
    if (r.signup) return r;
    await hydrate(); return {};
  } catch (e) { return { error: e.message }; }
}
/** Forgot password, step 1: email a code. Resolves to an error string or ''. */
export async function forgotPassword(side, email) {
  if (offline) return 'Password reset needs the server running (npm start).';
  try { await api('POST', '/api/password/forgot', { side, email }, side); } catch (e) { return fail(e); }
  return '';
}
/** Step 2: code + new password. Resolves to an error string or ''. */
export async function resetPassword(side, email, code, password) {
  try { await api('POST', '/api/password/reset', { side, email, code, password }, side); } catch (e) { return fail(e); }
  return '';
}
/** Teams: go to Stripe Checkout to buy tokens. Resolves to an error string, or never returns (the page navigates away). */
export async function startCheckout(quantity) {
  if (offline) return 'Buying tokens needs the server running (npm start).';
  try { const r = await api('POST', '/api/tokens/checkout', { quantity }, 'teams'); location.href = r.url; return ''; } catch (e) { return fail(e); }
}
/** Back from Stripe: add the tokens now. Resolves to { added } or { error }. */
export async function confirmPayment(sessionId) {
  try { const r = await api('POST', '/api/tokens/confirm', { sessionId }, 'teams'); if (db.tokens) db.tokens = r.tokens; return { added: r.added, paid: r.paid }; } catch (e) { return { error: e.message }; }
}
/** Delete your own account (password required). Resolves to an error string or ''. */
export async function deleteAccount(side, password) {
  if (offline) { await resetAll(); return ''; }
  try { await api('DELETE', '/api/account', { password }, side); } catch (e) { return fail(e); }
  session[side] = false;
  return '';
}
/** Download everything we hold about this account as a JSON file. Resolves to an error string, or ''. */
export async function downloadMyData(side) {
  if (offline) {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), profile: db.me, company: account.company, tiers: db.tiers, history: db.history }, null, 2)], { type: 'application/json' });
    return saveBlob(blob);
  }
  try {
    const r = await fetch('/api/account/export', { headers: { 'X-Side': side }, credentials: 'same-origin' });
    if (!r.ok) return (await r.json().catch(() => ({}))).error || 'Could not download your data.';
    return saveBlob(await r.blob());
  } catch { return 'Could not download your data. Check your connection.'; }
}
function saveBlob(blob) {
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = 'giftspitch-my-data.json';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return '';
}
/** Admin: delete any account. Resolves to an error string or ''. */
export async function adminDelete(id, reason) {
  if (offline) {
    ui.admin.rows = ui.admin.rows.filter((x) => x.id !== id); ui.admin.counts = tally(ui.admin.rows); return '';
  }
  try { await api('DELETE', `/api/admin/accounts/${id}`, { reason }); } catch (e) { return fail(e); }
  await loadAdmin();
  return '';
}
export async function resetAll() {
  try { localStorage.removeItem(KEY); if (!offline) await api('DELETE', '/api/state'); } catch { /* ignore */ }
  location.hash = '#/people/login';
  location.reload();
}

await hydrate();
await loadConfig();

/** Transient UI state (resets on refresh). */
export const ui = {
  tokQty: 10, tokBusy: false, qIds: null,
  filter: 'all', mTier: 1, mGift: 0, reachN: null, q: '', sel: {}, sFilter: 'all',
  booking: null, accepted: null, day: 1, time: null,
  editTier: null, draft: null, fq: {}, tt: '',
  loginError: '', profileMsg: null,
  su: null,                         // sign-up form state
  code: '', codeErr: '', codeBusy: false,
  forgot: null, companyMsg: null, deleting: '', deleteMsg: '',
  adminForgot: null, admin: null, adminError: '', adminMsg: '', adminTab: 'pending', adminQ: '', adminPage: 'reviews', adminLoading: false, adminBusy: false,
};

/** True when the API is unreachable and sign-up / verification are running as a local demo. */
export const isOffline = () => offline;

/** Company name → up to 5 matches from The Companies API (via our server), shaped for the sign-up form. Never throws; [] when there are none. */
export async function lookupCompanies(name) {
  try {
    const r = await fetch(`/api/company/lookup?name=${encodeURIComponent(name)}`, { credentials: 'same-origin' });
    if (!r.ok) return [];
    const j = await r.json();
    return Array.isArray(j.results) ? j.results : [];
  } catch (_) { return []; }
}
