import { db, ui, session, account, save, fetchReach, searchMatches, login, logout, saveProfile, needsHydrate, switchSide, refreshLive, markShipped, markReceived, sendGifts, bookOffer, passOffer, isOffline, signup, verifyCode, resendCode, saveCompany, deleteAccount, adminDelete, forgotPassword, resetPassword, googleSignIn, startCheckout, confirmPayment, config, adminLogin, loadAdmin, decideReview, testNotify, downloadMyData , adminForgot, adminReset , lookupCompanies } from './store.js';
import { canSend, canBook, dom, validDomain, normalizePhone, titleList, TEXTS_ENABLED } from './domain.js';
import { DAYS, TIER_COLORS, MAX_GIFTS } from './data.js';
import { current, go } from './router.js';
import { toast } from './ui.js';
import { trackPage, trackSignUp, pixelEnabled, optedOut, setOptOut } from './pixel.js';
import { authView } from './views/auth.js';
import { peopleView } from './views/people.js';
import { teamsView } from './views/teams.js';
import { adminView, adminLoginView } from './views/admin.js';
import { legalView, legalTitle } from './views/legal.js';
import { bookModal, tierDrawer } from './views/overlays.js';
import { resultsHtml } from './views/picker.js';
import { emptyFilters, filtersOf } from './filters.js';
import { INDUSTRIES } from './industries.js';
import { knownUSLocation, knownLocation } from './locations.js';
import { initSignup, signupView, verifyView, validateStep, signupPayload, domNote, meterHtml, suggestHtml } from './views/signup.js';

const $root = document.getElementById('root');
const $overlay = document.getElementById('overlay');

const GIFT_STYLES = [
  { ic: 'headphones', bg: '#E2F0FB', fg: '#1F6FAE' },
  { ic: 'coffee', bg: '#ECE7FE', fg: '#7A5AF8' },
  { ic: 'notebook', bg: '#DCEFE2', fg: '#2F7A4F' },
];

function render() {
  if (needsHydrate()) { switchSide().then(render); return; } // moved between a person's two accounts: load the right one first
  const { side, page } = current();
  const want = `#/${side}/${page}`;
  if (location.hash !== want) history.replaceState(null, '', want);

  document.title = side === 'legal' ? `GiftsPitch · ${legalTitle(page)}` : side === 'admin' ? 'GiftsPitch · Admin' : `GiftsPitch · ${page[0].toUpperCase()}${page.slice(1)}`;
  $root.innerHTML = side === 'legal' ? legalView(page) : side === 'admin' ? (page === 'login' ? adminLoginView() : adminView())
    : page === 'login' ? authView(side) : page === 'signup' ? signupView(side) : page === 'verify' ? verifyView(side)
    : side === 'people' ? peopleView(page) : teamsView(page);
  if (side === 'legal' || ['login', 'signup', 'verify'].includes(page)) trackPage();   // public pages only, never signed-in pages
  // Re-rendering while a drawer or modal stays open (picking a chip, a day, a time) must not replay its opening
  // animation or lose its scroll position, so it doesn't look like it closed and reopened.
  const wasOpen = !!document.querySelector('.drawer, .modal');
  const keepScroll = document.querySelector('.drawer .dbody, .modal .mbody')?.scrollTop || 0;
  $overlay.innerHTML = (ui.booking ? bookModal() : '') + (ui.editTier !== null ? tierDrawer() : '');
  if (wasOpen) {
    $overlay.querySelectorAll?.('.drawer, .drawer-scrim, .scrim, .modal').forEach((el) => el.classList.add('again'));
    const body = $overlay.querySelector?.('.drawer .dbody, .modal .mbody');
    if (body) body.scrollTop = keepScroll;
  }
  document.body.style.overflow = ui.booking || ui.editTier !== null ? 'hidden' : '';

  // Admin console: load the company list when it opens; drop it when leaving so it is fresh next time.
  if (side !== 'admin') ui.admin = null;
  else if (page === 'reviews' && ui.admin === null && !ui.adminLoading) { ui.adminLoading = true; loadAdmin().then(() => { ui.adminLoading = false; render(); }); }
}

let reachSeq = 0;
/** Refresh the "N people match right now" count in the tier drawer without redrawing it. */
let qSeq = 0;
async function refreshReach() {
  const seq = ++reachSeq;
  const n = await fetchReach(ui.draft ? ui.draft.f : emptyFilters(), ui.draft?.titles || []);
  if (seq !== reachSeq || !ui.draft) return; // a newer edit superseded this one, or the drawer closed
  ui.reachN = n === null ? '–' : n;
  const el = document.getElementById('reachn');
  if (el) el.textContent = String(ui.reachN);
}

/** Add the job title typed in the tier editor (Return or the Add button), then put the cursor back in the box. */
function addTitle() {
  const before = ui.draft.titles.length;
  ui.draft.titles = titleList([...ui.draft.titles, ui.tt]);
  ui.tt = '';
  if (ui.draft.titles.length !== before) refreshReach();
  render();
  document.getElementById('td-titles')?.focus();
}
const rerender = () => { save(); render(); };
const closeOverlays = () => { ui.fq = {}; ui.tt = ''; ui.booking = null; ui.accepted = null; ui.editTier = null; ui.draft = null; };

/* ---------- forms ---------- */
document.addEventListener('submit', async (e) => {
  const form = e.target.closest('[data-form]');
  if (!form) return;
  e.preventDefault();
  const f = new FormData(form);
  const { side } = current();

  if (form.dataset.form === 'adminforgot' || form.dataset.form === 'adminreset') {
    const af = ui.adminForgot; if (!af || af.busy) return;
    af.err = '';
    if (form.dataset.form === 'adminforgot') {
      const email = String(f.get('email')).trim(); af.email = email;
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) af.err = 'Enter a valid email address.';
      else { af.busy = true; render(); af.err = await adminForgot(email); af.busy = false; if (!af.err) af.step = 2; }
    } else {
      const code = String(f.get('code')).trim(), pw = String(f.get('password'));
      if (!/^\d{6}$/.test(code)) af.err = 'Enter the 6-digit code from your email.';
      else if (pw.length < 8) af.err = 'Use at least 8 characters.';
      else {
        af.busy = true; render(); af.err = await adminReset(af.email, code, pw); af.busy = false;
        if (!af.err) { ui.adminForgot = null; ui.loginError = ''; render(); toast('Password updated. Sign in with your new password.'); return; }
      }
    }
    render(); return;
  }

  if (form.dataset.form === 'adminlogin') {
    const email = String(f.get('email')).trim(), pw = String(f.get('password'));
    ui.loginError = !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? 'Enter a valid email address.' : !pw ? 'Enter your password.' : await adminLogin(email, pw);
    if (!ui.loginError) { go('admin'); return; }
    render(); return;
  }

  if (form.dataset.form === 'login') {
    const email = String(f.get('email')).trim();
    const pw = String(f.get('password'));
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) ui.loginError = 'Enter a valid email address.';
    else if (!pw) ui.loginError = 'Enter your password.';
    else {
      ui.loginError = await login(side, email, pw);
      if (!ui.loginError) { go(side); return; }
    }
    render();
  }

  if (form.dataset.form === 'signup') {
    const su = ui.su;
    if (!su || su.busy) return;
    su.err = validateStep(side, su.step, su.d);
    if (Object.keys(su.err).length) { render(); document.querySelector('.field.bad input')?.focus(); return; }
    if (su.step < (side === 'people' ? 2 : 1)) { su.step++; render(); window.scrollTo(0, 0); return; }
    su.busy = true; render();
    const err = await signup(side, signupPayload(su.d));
    su.busy = false;
    if (err) { su.err = { form: err }; if (/email|password/i.test(err)) su.step = 0; render(); return; }
    trackSignUp(); ui.su = null; go(side); // router sends unverified accounts to the verify page
    return;
  }

  if (form.dataset.form === 'verify') {
    if (ui.codeBusy) return;
    ui.code = String(f.get('code') || '').replace(/\D/g, '');
    ui.codeBusy = true; ui.codeErr = ''; render();
    const err = await verifyCode(ui.code);
    ui.codeBusy = false; ui.codeErr = err;
    if (!err) { ui.code = ''; toast('Email verified'); go(side); return; }
    render();
    return;
  }

  if (form.dataset.form === 'company') {
    const name = String(f.get('name')).trim(), website = String(f.get('website')).trim(), booking = String(f.get('bookingUrl') || '').trim();
    if (!name) ui.companyMsg = { ok: false, text: 'Enter your company name.' };
    else if (side === 'teams' && !booking) ui.companyMsg = { ok: false, text: 'Add your Calendly link. People who accept your offer use it to pick a time.' };
    else if (side === 'teams' && !/^https:\/\/[^\s/]+\.[^\s/]+/.test(booking)) ui.companyMsg = { ok: false, text: 'Enter your Calendly link as a full address starting with https://' };
    else if (!validDomain(dom(website))) ui.companyMsg = { ok: false, text: 'Enter a valid website, like northwind.com.' };
    else {
      const err = await saveCompany(name, website, side, booking);
      const s = account.company?.status;
      ui.companyMsg = err ? { ok: false, text: err }
        : { ok: true, text: s === 'pending' ? "Saved. Your email domain doesn't match this website, so it's in the manual review queue." : s === 'approved' ? 'Saved.' : "Saved. Your email domain matches, so you're verified." };
    }
    render();
    return;
  }

  if (form.dataset.form === 'forgot') {
    const email = String(f.get('email')).trim();
    ui.forgot.email = email;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) ui.forgot.err = 'Enter a valid email address.';
    else {
      ui.forgot.busy = true; render();
      ui.forgot.err = await forgotPassword(side, email); ui.forgot.busy = false;
      if (!ui.forgot.err) ui.forgot.step = 2;
    }
    return render();
  }
  if (form.dataset.form === 'resetpw') {
    const code = String(f.get('code') || '').trim(), pw = String(f.get('password') || '');
    if (!/^\d{6}$/.test(code)) ui.forgot.err = 'Enter the 6-digit code from your email.';
    else if (pw.length < 8) ui.forgot.err = 'Use at least 8 characters.';
    else {
      ui.forgot.busy = true;
      ui.forgot.err = await resetPassword(side, ui.forgot.email, code, pw); ui.forgot.busy = false;
      if (!ui.forgot.err) { ui.forgot = null; ui.loginError = ''; render(); toast('Password updated. Sign in with your new password.'); return; }
    }
    return render();
  }
  if (form.dataset.form === 'delete') {
    const pw = String(f.get('password') || '');
    if (!pw) { ui.deleteMsg = 'Enter your password.'; return render(); }
    ui.deleteMsg = await deleteAccount(side, pw);
    if (!ui.deleteMsg) { ui.deleting = ''; closeOverlays(); go(side, 'login'); toast('Account deleted'); }
    else render();
    return;
  }

  if (form.dataset.form === 'profile') {
    const pw1 = String(f.get('pw1')), pw2 = String(f.get('pw2'));
    const email = String(f.get('email')).trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) ui.profileMsg = { ok: false, text: 'Enter a valid work email.' };
    else if (String(f.get('altEmail') || '').trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(f.get('altEmail')).trim())) ui.profileMsg = { ok: false, text: 'Enter a valid additional email, or leave it blank.' };
    else if (String(f.get('altEmail') || '').trim().toLowerCase() === email.toLowerCase()) ui.profileMsg = { ok: false, text: 'Your additional email should be different from your work email.' };
    else if (TEXTS_ENABLED && String(f.get('phone') || '').trim() && !normalizePhone(f.get('phone'))) ui.profileMsg = { ok: false, text: 'Enter a valid mobile number.' };
    else if (String(f.get('geography') || '').trim() && !knownUSLocation(String(f.get('geography')))) ui.profileMsg = { ok: false, text: 'Pick where you are based from the list (a city or state in the United States).' };
    else if (String(f.get('industryManual') || '').trim() && !INDUSTRIES.includes(String(f.get('industryManual')).trim())) ui.profileMsg = { ok: false, text: 'Pick your company’s industry from the list.' };
    else if (String(f.get('hqManual') || '').trim() && !knownLocation(String(f.get('hqManual')))) ui.profileMsg = { ok: false, text: 'Pick your company’s headquarters from the list.' };
    else if (TEXTS_ENABLED && db.me.textOffers && !String(f.get('phone') || '').trim()) ui.profileMsg = { ok: false, text: 'Add a mobile number, or turn off text offers.' };
    else if (pw1 && pw1.length < 8) ui.profileMsg = { ok: false, text: 'Use at least 8 characters.' };
    else if (pw1 !== pw2) ui.profileMsg = { ok: false, text: "Passwords don't match." };
    else {
      const err = await saveProfile({ role: String(f.get('role')).trim(), company: String(f.get('company')).trim(), email, password: pw1, phone: String(f.get('phone') || '').trim(), altEmail: String(f.get('altEmail') || '').trim(),
        func: String(f.get('func') ?? db.me.func ?? ''), seniority: String(f.get('seniority') ?? db.me.seniority ?? ''), geography: String(f.get('geography') ?? db.me.geography ?? ''),
        address: { line1: String(f.get('addr_line1') || '').trim(), line2: String(f.get('addr_line2') || '').trim(), city: String(f.get('addr_city') || '').trim(),
          region: String(f.get('addr_region') || '').trim(), postal: String(f.get('addr_postal') || '').trim(), country: String(f.get('addr_country') || '').trim() },
        sizeManual: String(f.get('sizeManual') ?? db.me.sizeManual ?? ''), industryManual: String(f.get('industryManual') ?? db.me.industryManual ?? '').trim(), hqManual: String(f.get('hqManual') ?? db.me.hqManual ?? '').trim() });
      ui.profileMsg = err ? { ok: false, text: err } : { ok: true, text: account.verified ? 'Profile saved' : 'Saved. Check your new email for a verification code.' };
    }
    rerender();
    if (!account.verified) go(side); // changed email must be verified again
  }
});

/* ---------- clicks ---------- */
document.addEventListener('click', (e) => {
  const el = e.target.closest('button, a, [data-close], [data-sutog]');
  if (!el) return;
  if (el.dataset && el.dataset.adoptout !== undefined) { e.preventDefault(); setOptOut(!optedOut()); toast(optedOut() ? 'Ad tracking is off for this browser' : 'Ad tracking is on for this browser'); const t = document.querySelector('[data-adoptout]'); if (t) t.textContent = optedOut() ? 'Turn ad tracking back on' : 'Opt out of ad tracking'; return; }
  if ((el.getAttribute && el.getAttribute('href') || '').startsWith('mailto:')) { // also copy the address, in case no mail app opens
    const addr = el.getAttribute('href').slice(7);
    try { navigator.clipboard.writeText(addr).then(() => toast(`${addr} copied`), () => {}); } catch (_) {}
    return;
  }
  if (el.classList.contains('scrim') && e.target !== el) return; // clicks inside the modal
  const d = el.dataset;
  const { side } = current();

  if (d.pickco !== undefined && ui.su) {   // chose a company from the suggestions: fill what we know, leave the rest as it is
    const x = (ui.su.sugg || [])[+d.pickco];
    if (x) {
      const set = (k, v) => { if (v) { ui.su.d[k] = v; delete ui.su.err[k]; } };
      set(ui.su.side === 'people' ? 'company' : 'companyName', x.name); set('website', x.website);
      if (ui.su.side === 'people') { set('employer', x.employer); set('industryManual', x.industry); set('sizeManual', x.size); set('hqManual', x.hq); ui.su.auto = true; }
      ui.su.sugg = []; ui.su.lk = ''; lookupSeq++; render();
    }
    return;
  }
  if (d.toast) { e.preventDefault(); toast(d.toast); return; }
  if (el.tagName === 'A' && el.getAttribute('href') === '#') e.preventDefault();

  switch (d.act) {
    case 'signout': closeOverlays(); logout(side).then(() => go(side, 'login')); return;
    case 'forgot': ui.forgot = { step: 1, email: document.getElementById('lg-email')?.value.trim() || '', err: '', busy: false }; return render();
    case 'forgotback': ui.forgot = null; return render();
    case 'adminforgot': ui.adminForgot = { step: 1, email: document.getElementById('ad-email')?.value.trim() || '', err: '', busy: false }; return render();
    case 'adminforgotback': ui.adminForgot = null; return render();
    case 'adminforgotresend':
      adminForgot(ui.adminForgot.email).then((err) => { ui.adminForgot.err = err; render(); if (!err) toast('New code sent'); });
      return;
    case 'forgotresend':
      forgotPassword(side, ui.forgot.email).then((err) => { ui.forgot.err = err; render(); if (!err) toast('New code sent'); });
      return;
    case 'exportdata': downloadMyData(side).then((err) => toast(err || 'Your data was downloaded')); return;
    case 'deletestart': ui.deleting = side; ui.deleteMsg = ''; return render();
    case 'deletecancel': ui.deleting = ''; ui.deleteMsg = ''; return render();
    case 'testnotify': testNotify().then((msg) => toast(msg)); return;
    case 'suback': ui.su.step--; ui.su.err = {}; return render();
    case 'resend':
      resendCode().then((err) => { if (err) { ui.codeErr = err; render(); } else toast('New code sent to ' + account.email); });
      return;
    case 'addtier': {
      const i = db.tiers.length;
      ui.editTier = i;
      ui.draft = { name: '', f: emptyFilters(), titles: [], gifts: [{ name: '', val: '', ...GIFT_STYLES[i % GIFT_STYLES.length] }] };
      ui.reachN = null; refreshReach();
      return render();
    }
  }

  // Sign-up form toggles and admin review
  if (d.sutog) { ui.su.d[d.sutog] = !ui.su.d[d.sutog]; delete ui.su.err[d.sutog]; return render(); }
  if (d.atab) { ui.adminTab = d.atab; return render(); }
  if (d.apage) { ui.adminPage = d.apage; ui.adminQ = ''; return render(); }
  if (d.adel) {
    if (ui.adminBusy) return;
    const id = +d.adel, x = ui.admin.rows.find((r) => r.id === id);
    if (!x || !confirm(`Permanently delete ${x.name} (${x.email})? This removes the account and its data and cannot be undone.`)) return;
    const reason = document.querySelector(`[data-note="${id}"]`)?.value.trim() || '';
    ui.adminMsg = ''; ui.adminBusy = true;
    adminDelete(id, reason).then((err) => { ui.adminBusy = false; ui.adminMsg = err ? { id, text: err } : ''; render(); if (!err) toast('Account deleted'); });
    return;
  }
  if (d.review) {
    if (ui.adminBusy) return;
    const id = +d.id, note = document.querySelector(`[data-note="${id}"]`)?.value.trim() || '';
    ui.adminMsg = ''; ui.adminBusy = true;
    decideReview(id, d.review, note).then((err) => {
      ui.adminBusy = false; ui.adminMsg = err ? { id, text: err } : '';
      if (ui.adminMsg === '' && !ui.admin) { render(); return; }
      render(); if (!err) toast(d.review === 'approve' ? 'Company approved' : 'Company rejected');
    });
    return;
  }

  // People
  if (d.filter) { ui.filter = d.filter; return render(); }
  if (d.pref) { db.me.prefs[d.pref] = !db.me.prefs[d.pref]; return rerender(); }
  if (d.setting === 'textOffers' && !db.me.textOffers && !db.me.phone) return toast('Add your mobile number below and save, then turn this on');
  if (d.setting) { db.me[d.setting] = !db.me[d.setting]; toast(d.setting === 'paused' ? (db.me.paused ? 'Offers paused' : 'Offers resumed') : 'Preference saved'); return rerender(); }
  if (d.book && !canBook(account)) return toast('Booking unlocks once your company is approved');
  if (d.book) { ui.booking = +d.book; ui.accepted = null; return render(); }
  if (d.pass && !isOffline()) {
    passOffer(+d.pass).then((err) => { render(); toast(err || 'Offer passed'); });
    return;
  }
  if (d.pass) {
    const i = db.offers.findIndex((o) => o.id === +d.pass);
    const [o] = db.offers.splice(i, 1);
    toast(`Passed on ${o.item}`, () => { db.offers.splice(i, 0, o); save(); }, render);
    return rerender();
  }
  if (d.confirm && !isOffline()) {
    if (ui.adminBusy) return;
    const co = db.offers.find((x) => x.id === +d.confirm)?.co || 'the team';
    ui.adminBusy = true;
    bookOffer(+d.confirm).then((r) => {
      ui.adminBusy = false;
      if (r.error) { closeOverlays(); render(); return toast(r.error); }
      ui.accepted = { co, url: r.url };                 // the popup now shows the booking link
      toMyGifts();                                      // ...while the page behind it moves to My gifts
      refreshLive().then(render);
    });
    return;
  }
  if (d.confirm) {   // demo mode: no server, so there is no real booking link
    const o = db.offers.find((x) => x.id === +d.confirm);
    db.history.unshift({ co: o.co, item: o.item, val: o.val, date: 'Accepted today', url: '', step: 0, ic: o.ic, bg: o.bg, fg: o.fg });
    db.offers.splice(db.offers.indexOf(o), 1);
    ui.accepted = { co: o.co, url: '' };
    save(); toMyGifts();
    return render();
  }

  // Teams
  if (d.edit) {
    const t = db.tiers[+d.edit];
    ui.editTier = +d.edit;
    ui.draft = { name: t.name, f: structuredClone(filtersOf(t)), titles: titleList(t.titles), gifts: t.gifts.map((g) => ({ ...g })) };
    ui.reachN = null; refreshReach();
    return render();
  }
  if (ui.draft && d.fa !== undefined) {   // Include / Exclude a value (clicking the active one again clears it)
    const f = ui.draft.f[d.fa], other = d.fm === 'inc' ? 'exc' : 'inc';
    f[other] = f[other].filter((v) => v !== d.fv);
    f[d.fm] = f[d.fm].includes(d.fv) ? f[d.fm].filter((v) => v !== d.fv) : [...f[d.fm], d.fv];
    refreshReach();
    return render();
  }
  if (ui.draft && d.fr !== undefined) { ui.draft.f[d.fr][d.fm] = ui.draft.f[d.fr][d.fm].filter((v) => v !== d.fv); refreshReach(); return render(); }
  if (ui.draft && d.tadd !== undefined) return addTitle();
  if (ui.draft && d.tr !== undefined) { ui.draft.titles.splice(+d.tr, 1); refreshReach(); return render(); }
  if (ui.draft && d.fh !== undefined) {   // headcount buckets
    const h = ui.draft.f.headcount, ix = h.indexOf(d.fh);
    ix > -1 ? h.splice(ix, 1) : h.push(d.fh);
    refreshReach();
    return render();
  }
  if ('addgift' in d && ui.draft && ui.draft.gifts.length < MAX_GIFTS) {
    ui.draft.gifts.push({ name: '', val: '', ...GIFT_STYLES[ui.draft.gifts.length % GIFT_STYLES.length] });
    return render();
  }
  if (d.rmphoto !== undefined && ui.draft?.gifts[+d.rmphoto]) { delete ui.draft.gifts[+d.rmphoto].photo; return render(); }
  if (d.rmgift !== undefined && ui.draft && ui.draft.gifts.length > 1) { ui.draft.gifts.splice(+d.rmgift, 1); return render(); }
  if (d.mgift !== undefined) { ui.mGift = +d.mgift; return render(); }
  if ('savetier' in d && ui.draft) {
    const i = ui.editTier, dr = ui.draft;
    if (!dr.name.trim()) return;
    if (ui.tt.trim()) dr.titles = titleList([...dr.titles, ui.tt]);   // a title typed but not yet added still counts
    let gifts = dr.gifts.map((g) => ({ ...g, name: g.name.trim(), val: Math.max(0, Number(g.val) || 0) }));
    gifts = gifts.filter((g, n) => g.name || g.val || n === 0).map((g) => ({ ...g, name: g.name || 'Untitled gift' })); // drop blank extra rows
    if (db.tiers[i]) Object.assign(db.tiers[i], { name: dr.name.trim(), who: [], f: dr.f, titles: titleList(dr.titles), gifts });
    else db.tiers.push({ name: dr.name.trim(), who: [], f: dr.f, titles: titleList(dr.titles), gifts, perf: [0, 0] });
    toast(`Tier ${i + 1} saved`);
    closeOverlays();
    refreshLive().then(render);   // matches and counts update by themselves
    return rerender();
  }
  if ('rmtier' in d) {
    const removed = db.tiers.pop();
    const n = db.tiers.length + 1;
    toast(`Tier ${n} removed`, () => { db.tiers.push(removed); save(); }, render);
    closeOverlays();
    return rerender();
  }
  if (d.tqty) { ui.tokQty = +d.tqty; return render(); }
  if (d.act === 'buytokens') {
    if (ui.tokBusy) return;
    ui.tokBusy = true; render();
    startCheckout(Math.max(1, Math.min(1000, ui.tokQty | 0 || 10))).then((err) => { if (err) { ui.tokBusy = false; render(); toast(err); } });
    return;
  }
  if (d.mtier) { ui.mTier = +d.mtier; ui.mGift = 0; ui.sel = {}; return render(); }
  if (d.pick) { ui.sel[d.pick] = !ui.sel[d.pick]; return render(); }
  const keyOf = (p) => String(p.id ?? p.n);
  if ('selall' in d) {
    const open = db.pool.filter((p) => p.tier === ui.mTier && !p.sentAt);
    const all = open.every((p) => ui.sel[keyOf(p)]);
    open.forEach((p) => { ui.sel[keyOf(p)] = !all; });
    return render();
  }
  if ('clear' in d) { ui.sel = {}; return render(); }
  if (d.send || 'sendsel' in d) {
    if (!canSend(account)) return toast(account.company?.status === 'rejected' ? 'Update your company details before sending gifts' : 'Sending unlocks once your company is approved');
    if (!account.company?.bookingUrl) return toast('Add your booking link on the Company page first');
    const names = d.send ? [d.send] : Object.keys(ui.sel).filter((k) => ui.sel[k]);
    const people = db.pool.filter((p) => names.includes(keyOf(p)) && !p.sentAt);
    const tier = db.tiers[ui.mTier - 1];
    if (!isOffline()) { // real send: the server re-checks each person against the tier, saves the offers and notifies them
      if (!people.length || ui.adminBusy) return;
      ui.adminBusy = true;
      sendGifts(ui.mTier, people.map((p) => p.id), ui.mGift).then((r) => {
        ui.adminBusy = false; ui.sel = {}; render();
        toast(r.error ? r.error : r.short ? `Sent ${r.sent}. Out of tokens for the rest.` : r.sent === 1 ? `Offer sent to ${people.length === 1 ? people[0].n : '1 person'}` : `${r.sent} offers sent${r.skipped ? ` (${r.skipped} no longer available)` : ''}`);
      });
      return;
    }
    const stamp = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    people.forEach((p) => {
      p.sentAt = stamp;
      db.sent.unshift({ who: p.n, role: `${p.t} · ${p.c}`, gift: tier.gifts[ui.mGift]?.name || tier.gifts[0].name, t: ui.mTier, date: stamp, st: 1, label: 'Awaiting reply' });
      tier.perf[0]++;
    });
    ui.sel = {};
    toast(people.length === 1 ? `Offer sent to ${people[0].n}` : `${people.length} offers sent`, () => {
      people.forEach((p) => { delete p.sentAt; tier.perf[0]--; });
      db.sent = db.sent.filter((s) => !(s.date === stamp && people.some((p) => p.n === s.who)));
      save();
    }, render);
    return rerender();
  }
  if (d.received) {
    markReceived(+d.received).then((err) => { toast(err || 'Marked as received. Enjoy!'); render(); });
    return;
  }
  if (d.ship) {
    markShipped(+d.ship).then((err) => { toast(err || 'Marked as sent. This gift is now complete.'); render(); });
    return;
  }
  if (d.sfilter) { ui.sFilter = d.sfilter; return render(); }

  if ('close' in d) { closeOverlays(); return render(); }
});


/** As someone types a company name, ask the server for matches (after a short pause) and show them under the box. */
let lookupTimer = 0, lookupSeq = 0;
function suggestCompanies(value) {
  clearTimeout(lookupTimer);
  const q = value.trim(), seq = ++lookupSeq;
  const show = (items, lk = '') => { if (ui.su) { ui.su.sugg = items; ui.su.lk = lk; } const box = document.getElementById('csugg'); if (box) box.innerHTML = suggestHtml(); };
  if (q.length < 3) { show([]); return; }
  lookupTimer = setTimeout(async () => {
    show([], 'busy');
    const items = await lookupCompanies(q);
    if (seq === lookupSeq && ui.su) show(items, items.length ? '' : 'none');   // ignore answers for text that has since changed
  }, 450);
}

/* ---------- text inputs (no full re-render while typing, except search) ---------- */
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.dataset.su && ui.su) {
    const k = t.dataset.su;
    ui.su.d[k] = t.value;
    if (ui.su.err[k]) { delete ui.su.err[k]; const fld = t.closest('.field'); fld?.classList.remove('bad'); fld?.querySelector('.err')?.remove(); }
    if (k === 'password') { document.getElementById('meter')?.remove(); document.getElementById('mtxt')?.remove(); t.insertAdjacentHTML('afterend', meterHtml(t.value)); }
    if (k === 'website' || k === 'email') { const n = document.getElementById('domnote'); if (n) n.innerHTML = domNote(); }
    if (k === 'company' || k === 'companyName') suggestCompanies(t.value);
    if (k === 'company') { const c = document.getElementById('codetails'); if (c) c.hidden = !t.value.trim(); }   // company details appear once a name is typed
    return;
  }
  if (t.id === 'aq') {                                   // admin search: keep focus while the list filters
    ui.adminQ = t.value; const pos = t.selectionStart; render();
    const q = document.getElementById('aq'); q.focus(); q.setSelectionRange(pos, pos); return;
  }
  if (t.id === 'vf-code') { t.value = t.value.replace(/\D/g, '').slice(0, 6); ui.code = t.value; return; }
  if (t.id === 'tq') {
    ui.tokQty = Math.max(1, Math.min(1000, parseInt(t.value, 10) || 1));
    const b = document.getElementById('tqbtn'), pr = db.tokens?.price || 10;
    if (b) b.textContent = `Pay $${(ui.tokQty * pr).toLocaleString('en-US')}`;
    document.querySelectorAll('[data-tqty]').forEach((c) => { const on = +c.dataset.tqty === ui.tokQty; c.classList.toggle('on', on); c.setAttribute('aria-pressed', on); });
    return;
  }
  if (t.id === 'q') {
    ui.q = t.value;
    const pos = t.selectionStart, seq = ++qSeq;
    const redraw = () => { render(); const q = document.getElementById('q'); q.focus(); q.setSelectionRange(pos, pos); };
    if (db.live && ui.q.trim()) {   // job titles live on the server: ask which matches fit
      searchMatches(ui.q.trim()).then((ids) => { if (seq !== qSeq) return; ui.qIds = ids ? new Set(ids) : null; redraw(); });
    } else { ui.qIds = null; redraw(); }
    return;
  }
  if ('tt' in t.dataset) { ui.tt = t.value; return; }   // the job-title box: remembered until Return adds it
  if (t.dataset.fq && ui.draft) {   // typing in a filter's search box: redraw only its list, so the box keeps focus
    ui.fq[t.dataset.fq] = t.value;
    const box = document.getElementById(`fr-${t.dataset.fq}`);
    if (box) box.innerHTML = resultsHtml(t.dataset.fq, ui.draft, t.value);
    return;
  }
  if (t.dataset.draft && ui.draft) {
    if (t.dataset.draft === 'name') {
      ui.draft.name = t.value;
      const save = document.querySelector('[data-savetier]');
      if (save) save.disabled = !t.value.trim();
    }
    const g = ui.draft.gifts[+t.dataset.gi];
    if (g && t.dataset.draft === 'giftName') g.name = t.value;
    if (g && t.dataset.draft === 'giftVal') g.val = t.value;
  }
});

/** Shrink a chosen photo to a small JPEG (about 480px, under 90 KB) so it is cheap to store and send. */
function shrinkPhoto(file) {
  return new Promise((ok, no) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      for (const max of [480, 360, 260]) {
        const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
        const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
        for (const q of [0.8, 0.65, 0.5]) { const out = c.toDataURL('image/jpeg', q); if (out.length <= 90000) return ok(out); }
      }
      no(new Error('too big'));
    };
    img.onerror = () => { URL.revokeObjectURL(url); no(new Error('bad image')); };
    img.src = url;
  });
}
document.addEventListener('change', async (e) => {
  const t = e.target;
  if (!t.matches?.('[data-gphoto]') || !ui.draft) return;
  const g = ui.draft.gifts[+t.dataset.gphoto], file = t.files?.[0];
  if (!g || !file) return;
  if (!file.type.startsWith('image/')) return toast('Choose an image file');
  try { g.photo = await shrinkPhoto(file); render(); } catch { toast("Couldn't use that photo. Try a different image."); }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target?.id === 'td-titles' && ui.draft) { e.preventDefault(); addTitle(); return; }
  if (e.key === 'Escape' && (ui.booking || ui.editTier !== null)) { closeOverlays(); render(); }
  if ((e.key === ' ' || e.key === 'Enter') && e.target.matches?.('.agree')) { e.preventDefault(); e.target.click(); }
});

/** Show My gifts behind the 'Offer accepted' popup without closing it. */
function toMyGifts() {
  if (location.hash === '#/people/history') return render();
  ui.keepPopup = true;
  location.hash = '#/people/history';
}
/* Keep what's on screen current without a manual refresh: re-pull the live data every 15 seconds, when the tab
   becomes visible again, and when a page opens. Skipped while a popup or drawer is open or someone is typing. */
let pulling = false;
async function pull() {
  if (pulling || isOffline() || document.hidden || ui.booking || ui.accepted || ui.editTier !== null || ui.adminBusy) return;
  const { side, page } = current();
  if (!['people', 'teams'].includes(side) || !session[side] || ['login', 'signup', 'verify', 'company', 'profile'].includes(page)) return;
  const a = document.activeElement;
  if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
  pulling = true;
  try { await refreshLive(); } finally { pulling = false; }
  if (!ui.booking && ui.editTier === null && !(document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName))) render();
}
setInterval(pull, 15000)?.unref?.();   // unref: lets test runs exit
document.addEventListener('visibilitychange', () => { if (!document.hidden) pull(); });

window.addEventListener('hashchange', () => {
  setTimeout(pull, 0);
  const keep = ui.keepPopup; ui.keepPopup = false;
  if (keep) { ui.sel = {}; render(); window.scrollTo(0, 0); return; }
  ui.forgot = null; ui.adminForgot = null; ui.loginError = ''; ui.profileMsg = null; ui.codeErr = ''; ui.companyMsg = null; ui.adminMsg = ''; ui.sel = {}; closeOverlays();
  render();
  window.scrollTo(0, 0);
});

// Back from Stripe Checkout: add the tokens, then clean the address bar.
(async () => {
  const p = new URLSearchParams(location.search);
  if (!p.has('paid') && !p.has('canceled')) return;
  const sid = p.get('session_id'), cancelled = p.has('canceled');
  history.replaceState(null, '', location.pathname + location.hash);
  if (cancelled) return toast('Checkout canceled. You were not charged.');
  if (!sid) return;
  const r = await confirmPayment(sid);
  render();
  toast(r.error ? r.error : r.added ? `${r.added} token${r.added === 1 ? '' : 's'} added` : 'Payment received. Tokens will appear shortly.');
})();

render();
