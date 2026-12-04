import { ui, account, isOffline } from '../store.js';
import { ic, esc, socialLinks } from '../ui.js';
import { artPane, sideToggle } from './auth.js';
import { OPT } from '../data.js';
import { US_LOCATIONS, LOCATIONS, knownUSLocation, knownLocation } from '../locations.js';
import { INDUSTRIES } from '../industries.js';
import { FREE_EMAIL, EXCLUDED_MSG, US_ONLY_MSG, EMPLOYER_TYPES, employerBlocked, domainProblem, EMAIL_RE, dom, validDomain, emailDomain, domainMatches, normalizePhone, TEXTS_ENABLED } from '../domain.js';

const STEPS = { people: ['Account', 'About you', 'Privacy'], teams: ['Account', 'Company'] };

export function initSignup(side) {
  ui.su = {
    side, step: 0, err: {}, busy: false,
    d: side === 'people'
      ? { name: '', email: '', password: '', terms: false, role: '', function: '', seniority: '', geography: '', employer: '', sizeManual: '', industryManual: '', hqManual: '', company: '', website: '', visible: true, emailOffers: true, textOffers: false, phone: '' }
      : { name: '', email: '', password: '', terms: false, companyName: '', website: '', emailOffers: true },
  };
}

/** Errors for one step: { field: message }. The server re-checks everything. */
export function validateStep(side, step, d) {
  const e = {};
  if (step === 0) {
    if (!d.name.trim()) e.name = 'Enter your name.';
    if (!EMAIL_RE.test(d.email.trim())) e.email = 'Enter a valid email address.';
    else if (FREE_EMAIL.test(d.email)) e.email = 'Use your work email, not a personal one.';
    else if (domainProblem(d.email.trim())) e.email = domainProblem(d.email.trim());
    if (!ui.su?.google && d.password.length < 8) e.password = 'Use at least 8 characters.';
    if (!d.terms) e.terms = 'Please accept the terms to continue.';
  }
  if (side === 'people' && step === 1) {
    if (!d.role.trim()) e.role = 'Enter your job title.';
    if (!d.function) e.function = 'Choose your function.';
    if (!d.seniority) e.seniority = 'Choose your seniority.';
    if (!d.geography.trim()) e.geography = 'Choose where you are based.';
    else if (!knownUSLocation(d.geography)) e.geography = `Pick a city, state or “United States” from the list. ${US_ONLY_MSG}`;
    if (!d.sizeManual) e.sizeManual = 'Choose your company’s headcount.';
    if (!d.industryManual.trim()) e.industryManual = 'Choose your company’s industry.';
    else if (!INDUSTRIES.includes(d.industryManual.trim())) e.industryManual = 'Pick an industry from the list.';
    if (!d.hqManual.trim()) e.hqManual = 'Choose where your company is headquartered.';
    else if (!knownLocation(d.hqManual)) e.hqManual = 'Pick a location from the list.';
    if (!d.employer) e.employer = 'Choose who you work for.';
    else if (employerBlocked(d.employer)) e.employer = EXCLUDED_MSG;
    if (!d.company.trim()) e.company = 'Enter your company name.';
    if (!validDomain(dom(d.website))) e.website = 'Enter a valid website, like contoso.com.';
    else if (domainProblem(d.website)) e.website = domainProblem(d.website);
  }
  if (side === 'people' && step === 2 && d.textOffers && !normalizePhone(d.phone)) e.phone = 'Enter a valid mobile number.';
  if (side === 'teams' && step === 1) {
    if (!d.companyName.trim()) e.companyName = 'Enter your company name.';
    if (!validDomain(dom(d.website))) e.website = 'Enter a valid website, like northwind.com.';
    else if (domainProblem(d.website)) e.website = domainProblem(d.website);
  }
  return e;
}

/** Everything the server needs, from the form data. */
export function signupPayload(d) {
  const { website, ...rest } = d;
  if (ui.su?.google) rest.googleCredential = ui.su.google;
  return website === undefined ? { ...rest } : { ...rest, website: dom(website) };
}

/* ---------- pieces ---------- */
const strength = (pw) => {
  let s = 0;
  if (pw.length >= 8) s++;
  if (pw.length >= 12) s++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) s++;
  return pw ? Math.max(1, s) : 0;
};
export const meterHtml = (pw) => {
  const s = strength(pw), c = ['', '#C2416B', '#C98A1B', '#4BA3E3', '#2F7A4F'][s];
  return `<div class="meter" id="meter">${[1, 2, 3, 4].map((n) => `<i style="${n <= s ? `background:${c}` : ''}"></i>`).join('')}</div>
    <div class="hint" id="mtxt">${['At least 8 characters.', 'Too short or simple.', 'Okay, make it longer.', 'Good.', 'Strong.'][s]}</div>`;
};

/** Live "does your email match your website?" note on the teams company step. */
export function domNote() {
  const d = ui.su?.d, w = dom(d?.website);
  if (!w) return '';
  const e = emailDomain(d.email);
  return domainMatches(d.email, w)
    ? `<div class="hint ok">${ic('check', 14)} Matches your email domain (${esc(e)}).</div>`
    : `<div class="hint warn">${ic('alert-circle', 14)} Your email uses <b>${esc(e)}</b>, but this website is <b>${esc(w)}</b>. You can continue. We'll review it manually before ${ui.su.side === 'people' ? 'offers appear' : 'you can send gifts'}.</div>`;
}

/** The company suggestions under the company-name box (filled from The Companies API as someone types). */
export function suggestHtml() {
  const g = ui.su?.sugg || [], st = ui.su?.lk || '';
  if (!g.length) {
    return st === 'busy' ? `<p class="hint cs-status">${ic('loader-2', 14)} Looking up your company…</p>`
      : st === 'none' ? `<p class="hint cs-status">${ic('info-circle', 14)} No US company found with that name. Fill in the details below yourself.</p>` : '';
  }
  const bits = (x) => [x.website, x.industry || x.rawIndustry, x.size && `${x.size} employees`, x.hq].filter(Boolean).map(esc).join(' · ');
  return `<ul class="csugg" role="listbox" aria-label="Matching companies"><li class="cs-h">Pick yours and we'll fill in the fields below</li>${g.map((x, i) =>
    `<li><button type="button" class="cs-item" data-pickco="${i}"><b>${esc(x.name)}</b><span>${bits(x)}</span></button></li>`).join('')}</ul>`;
}
const autoNote = () => (ui.su?.auto ? `<p class="hint" style="color:var(--green)">${ic('circle-check', 14)} Filled in from company data. Check it and change anything that's wrong.</p>` : '');

const select = (k, label, options) => {
  const { d, err } = ui.su;
  return `<div class="field ${err[k] ? 'bad' : ''}"><label for="su-${k}">${label}</label>
    <select id="su-${k}" data-su="${k}"><option value="">Choose…</option>${options.map((o) => `<option ${d[k] === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>
    ${err[k] ? `<p class="err" role="alert">${ic('alert-circle', 14)} ${err[k]}</p>` : ''}</div>`;
};

const combo = (k, label, listId, list, ph) => {
  const { d, err } = ui.su;
  return `<div class="field ${err[k] ? 'bad' : ''}"><label for="su-${k}">${label}</label>
    <input id="su-${k}" data-su="${k}" list="${listId}" placeholder="${ph}" value="${esc(d[k])}" autocomplete="off">
    <datalist id="${listId}">${list.map((v) => `<option value="${esc(v)}"></option>`).join('')}</datalist>
    ${err[k] ? `<p class="err" role="alert">${ic('alert-circle', 14)} ${err[k]}</p>` : ''}</div>`;
};
const field = (k, label, type, ph, extra = '', auto = 'off') => {
  const { d, err } = ui.su;
  return `<div class="field ${err[k] ? 'bad' : ''}"><label for="su-${k}">${label}</label>
    <input id="su-${k}" data-su="${k}" type="${type}" placeholder="${ph}" value="${esc(d[k])}" autocomplete="${auto}" ${k === 'email' && ui.su.google ? 'readonly' : ''}>
    ${err[k] ? `<p class="err" role="alert">${ic('alert-circle', 14)} ${err[k]}</p>` : ''}${extra}</div>`;
};
const setRow = (k, title, desc) => `<div class="suset"><div><b>${title}</b><span>${desc}</span></div>
  <button type="button" class="toggle ${ui.su.d[k] ? 'on' : ''}" data-sutog="${k}" role="switch" aria-checked="${ui.su.d[k]}" aria-label="${title}"></button></div>`;

/* ---------- sign-up ---------- */
export function signupView(side) {
  if (!ui.su || ui.su.side !== side) initSignup(side);
  const { step, d, err, busy } = ui.su, p = side === 'people', labels = STEPS[side], last = step === labels.length - 1;
  let body = '';

  if (step === 0) {
    body = `<h2>${p ? 'Create your account' : 'Create your workspace'}</h2>
      <p class="muted">${p ? 'Free for people, always. It takes about a minute.' : 'Start with your own account. Teammates who sign up with your work email join the same company workspace.'}</p>
      <div style="display:flex;flex-direction:column;gap:14px;margin-top:22px">
        ${field('name', p ? 'Full name' : 'Your name', 'text', p ? 'Jordan Lee' : 'Maya Patel', '', 'name')}
        ${field('email', p ? 'Work email' : 'Work email', 'email', p ? 'you@company.com' : 'you@yourcompany.com',
          `<div class="hint">${p ? 'Use your work email so we can match you to companies.' : 'We compare your email domain with your company website.'} ${p ? 'Already send gifts here? Use the same email: receiving gifts is a separate account.' : 'Already receive gifts here? Use the same email: sending gifts is a separate account.'}</div>`, 'email')}
        ${ui.su.google ? '' : `<div class="field ${err.password ? 'bad' : ''}"><label for="su-password">Password</label>
          <input id="su-password" data-su="password" type="password" placeholder="At least 8 characters" autocomplete="new-password" value="${esc(d.password)}">
          ${err.password ? `<p class="err" role="alert">${ic('alert-circle', 14)} ${err.password}</p>` : ''}${meterHtml(d.password)}</div>`}
        <div><div class="agree ${d.terms ? 'on' : ''}" data-sutog="terms" role="checkbox" aria-checked="${d.terms}" tabindex="0"><span class="box">${ic('check', 14)}</span>
          <span>I agree to the <a href="#/legal/terms" target="_blank" rel="noopener">Terms</a> and <a href="#/legal/privacy" target="_blank" rel="noopener">Privacy Policy</a>.</span></div>
          ${err.terms ? `<p class="err" role="alert">${ic('alert-circle', 14)} ${err.terms}</p>` : ''}</div>
      </div>`;
  } else if (p && step === 1) {
    body = `<h2>Tell us about you</h2><p class="muted">So companies can tell if you're a fit. These details are how teams find you, and they never see your company name. We also check your work email matches your company website.</p>
      <div style="display:flex;flex-direction:column;gap:14px;margin-top:22px">
        ${field('role', 'Job title', 'text', 'Senior product manager', '<div class="hint">Teams can search by words in your title, like “product manager”. They never see it until you accept an offer.</div>')}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">${select('function', 'Function', OPT.Function)}${select('seniority', 'Seniority', OPT.Seniority)}</div>
        <div class="field ${err.geography ? 'bad' : ''}"><label for="su-geography">Where are you based?</label>
          <input id="su-geography" data-su="geography" list="dl-us" placeholder="Start typing a city or state" value="${esc(d.geography)}" autocomplete="off">
          <datalist id="dl-us">${US_LOCATIONS.map((v) => `<option value="${esc(v)}"></option>`).join('')}</datalist>
          ${err.geography ? `<p class="err" role="alert">${ic('alert-circle', 14)} ${err.geography}</p>` : ''}</div>
        ${field('company', `Company name <span class="autopill">${ic('wand', 12)} Fills in the rest</span>`, 'text', 'Start typing your company', '<div class="hint">US companies only</div><div id="csugg" aria-live="polite">' + suggestHtml() + '</div>')}
        <div class="codetails" id="codetails" ${(d.company || '').trim() ? '' : 'hidden'}>
        ${field('website', 'Company website', 'text', 'contoso.com', `<div id="domnote">${domNote()}</div>`)}
        ${autoNote()}
        ${select('employer', 'Who do you work for?', EMPLOYER_TYPES.map((x) => x[0]))}
        ${combo('industryManual', 'Company industry', 'dl-ind', INDUSTRIES, 'Start typing an industry')}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">${select('sizeManual', 'Company headcount', OPT['Company size'])}${combo('hqManual', 'Company headquarters', 'dl-hq', LOCATIONS, 'City or country')}</div></div></div>`;
  } else if (p && step === 2) {
    body = `<h2>Gifts and privacy</h2><p class="muted">Decide who can find you and how we contact you.</p>
      <div style="display:flex;flex-direction:column;gap:12px;margin-top:22px">
        ${setRow('visible', 'Show me to companies', 'Turn off to pause all offers. You can change this any time.')}
        ${setRow('emailOffers', 'Email me new offers', 'Only when a new match arrives, at most weekly.')}
        ${!TEXTS_ENABLED ? '' : setRow('textOffers', 'Text me new offers', 'A short text when a new match arrives. Reply STOP any time.')}
        ${TEXTS_ENABLED && d.textOffers ? field('phone', 'Mobile number', 'tel', '(555) 123-4567', '<div class="hint">By turning this on, you agree to receive texts from GiftsPitch. Message and data rates may apply.</div>', 'tel') : ''}
        <div class="preview"><div class="eyebrow">What companies see</div>
          <p>Only your function, seniority, region and company type. No name, no company name.</p>
          <p class="muted" style="font-size:12.5px">Your name, job title, company and email are shared with a team only when you book their demo.</p></div></div>`;
  } else {
    body = `<h2>About your company</h2><p class="muted">People see your company name on every offer, so make it recognisable.</p>
      <div style="display:flex;flex-direction:column;gap:14px;margin-top:22px">
        ${field('companyName', `Company name <span class="autopill">${ic('wand', 12)} Fills in the website</span>`, 'text', 'Start typing your company', '<div class="hint">US companies only</div><div id="csugg" aria-live="polite">' + suggestHtml() + '</div>')}
        ${field('website', 'Website', 'text', 'northwind.com', `<div id="domnote">${domNote()}</div>`)}
        ${setRow('emailOffers', 'Email me updates', 'When someone accepts an offer or your demo tokens run low. Verification and security emails are always sent.')}</div>`;
  }

  return `<div class="auth">${artPane(side)}
    <section class="auth-form"><form class="inner" data-form="signup" novalidate>
      ${sideToggle(side, 'signup')}
      <div class="steps" aria-label="Progress">${labels.map((l, i) => `<div class="${i < step ? 'on' : i === step ? 'now' : ''}"><i></i><small>${i + 1}. ${l}</small></div>`).join('')}</div>
      ${body}
      ${err.form ? `<p class="err" role="alert" style="margin-top:14px">${ic('alert-circle', 16)} ${esc(err.form)}</p>` : ''}
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:24px">
        ${step > 0 ? `<button type="button" class="btn ghost" data-act="suback">${ic('arrow-left')} Back</button>` : '<span></span>'}
        <button type="submit" class="btn ${p ? 'sky' : 'dark'}" ${busy ? 'disabled' : ''}>${busy ? 'Creating…' : last ? (p ? 'Create account' : 'Create workspace') : 'Continue'} ${ic(last ? 'check' : 'arrow-right')}</button>
      </div>
      <p class="muted" style="margin-top:22px;font-size:13px">Already have an account? <a href="#/${side}/login" style="color:var(--ink);font-weight:500">Sign in</a></p>
      <p class="muted" style="margin-top:22px;font-size:12px;line-height:1.8"><a href="#/legal/about" style="color:inherit">About Us</a> · <a href="#/legal/team" style="color:inherit">About the Team</a> · <a href="#/legal/contact" style="color:inherit">Contact Us</a> · <a href="#/legal/terms" style="color:inherit">Terms</a> · <a href="#/legal/privacy" style="color:inherit">Privacy</a><br>${socialLinks}</p>
    </form></section></div>`;
}

/* ---------- email verification ---------- */
export function verifyView(side) {
  const p = side === 'people', c = account.company, ed = emailDomain(account.email);
  const card = c
    ? (c.status === 'pending'
      ? `<div class="preview warn"><div class="eyebrow">Company review</div><p>Your email uses <b>${esc(ed)}</b> but your website is <b>${esc(c.domain)}</b>. After you verify, we'll review ${esc(c.name)} manually (usually within one business day). ${p ? 'Offers stay hidden and you can\'t book demos until it\'s approved.' : 'You can set up your workspace now, but gifts can\'t be sent until it\'s approved.'}</p></div>`
      : `<div class="preview"><div class="eyebrow">Domain check</div><p><b>${esc(ed)}</b> matches your website <b>${esc(c.domain)}</b>. ${p ? 'Your company is verified.' : `After you verify, ${esc(c.name)} gets a Verified badge.`}</p></div>`)
    : '';
  return `<div class="auth">${artPane(side)}
    <section class="auth-form"><form class="inner" data-form="verify" novalidate>
      <span class="pill ${p ? 'b' : ''}">${ic('mail', 13)} Verify your email</span>
      <h2 style="margin-top:12px">Check your email</h2>
      <p class="muted">We sent a 6-digit code to <b style="color:var(--ink)">${esc(account.email)}</b>. It expires in 10 minutes.</p>
      <div style="display:flex;flex-direction:column;gap:14px;margin-top:22px">
        <div class="field ${ui.codeErr ? 'bad' : ''}"><label for="vf-code">Verification code</label>
          <input id="vf-code" name="code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="000000" value="${esc(ui.code)}" class="codeinput">
          ${ui.codeErr ? `<p class="err" role="alert">${ic('alert-circle', 14)} ${esc(ui.codeErr)}</p>` : ''}
          ${isOffline() ? '<div class="hint">Demo mode: any 6 digits will work.</div>' : ''}</div>
        ${card}
        <button type="submit" class="btn ${p ? 'sky' : 'dark'} block" ${ui.codeBusy ? 'disabled' : ''}>${ui.codeBusy ? 'Verifying…' : 'Verify email'} ${ic('check')}</button>
      </div>
      <p class="muted" style="margin-top:22px;font-size:13px">Didn't get it? <a href="#" data-act="resend" style="color:var(--ink);font-weight:500">Resend code</a>
        &nbsp;·&nbsp; <a href="#" data-act="signout" style="color:var(--ink);font-weight:500">Wrong email? Sign out</a></p>
    </form></section></div>`;
}
