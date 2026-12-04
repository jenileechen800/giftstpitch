import { ui } from '../store.js';
import { ic, logo, esc } from '../ui.js';
import { statusPill } from './company.js';

/** Admin "forgot password": step 1 asks for the email, step 2 for the emailed code and a new password. */
function adminForgotView() {
  const f = ui.adminForgot, two = f.step === 2;
  return `<div class="adminlogin"><form class="card" data-form="${two ? 'adminreset' : 'adminforgot'}" novalidate>
    ${logo}
    <span class="pill" style="align-self:flex-start">${ic('shield-check', 13)} Admin</span>
    <h2>${two ? 'Check your email' : 'Reset your password'}</h2>
    <p class="muted">${two ? `If ${esc(f.email)} is an admin email, we sent a 6-digit code. It expires in 15 minutes.` : 'Enter your admin email and we will send you a code.'}</p>
    ${two ? `<div class="field"><label for="af-code">6-digit code</label><input id="af-code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="123456"></div>
    <div class="field"><label for="af-pw">New password</label><input id="af-pw" name="password" type="password" autocomplete="new-password" placeholder="At least 8 characters"></div>`
    : `<div class="field"><label for="af-email">Email</label><input id="af-email" name="email" type="email" autocomplete="email" value="${esc(f.email)}" placeholder="you@yourcompany.com"></div>`}
    ${f.err ? `<p class="err" role="alert">${ic('alert-circle', 16)} ${esc(f.err)}</p>` : ''}
    <button type="submit" class="btn dark block"${f.busy ? ' disabled' : ''}>${two ? 'Set new password' : 'Send code'} ${ic('arrow-right')}</button>
    <p class="muted" style="font-size:13px">${two ? '<a href="#" data-act="adminforgotresend">Send a new code</a> · ' : ''}<a href="#" data-act="adminforgotback">Back to sign in</a></p>
  </form></div>`;
}

/** Staff sign-in at #/admin. Uses the same email and password as your normal account; the email must be in ADMIN_EMAILS. */
export function adminLoginView() {
  if (ui.adminForgot) return adminForgotView();
  return `<div class="adminlogin"><form class="card" data-form="adminlogin" novalidate>
    ${logo}
    <span class="pill" style="align-self:flex-start">${ic('shield-check', 13)} Admin</span>
    <h2>Review console</h2>
    <p class="muted">Check companies whose email domain doesn't match their website.</p>
    <div class="field"><label for="ad-email">Email</label><input id="ad-email" name="email" type="email" autocomplete="email" placeholder="you@yourcompany.com"></div>
    <div class="field"><label for="ad-pw" style="display:flex;justify-content:space-between">Password <a class="muted" style="font-weight:400" href="#" data-act="adminforgot">Forgot password?</a></label><input id="ad-pw" name="password" type="password" autocomplete="current-password"></div>
    ${ui.loginError ? `<p class="err" role="alert">${ic('alert-circle', 16)} ${esc(ui.loginError)}</p>` : ''}
    <button type="submit" class="btn dark block">Sign in ${ic('arrow-right')}</button>
    <p class="muted" style="font-size:13px">Only emails listed in <code>ADMIN_EMAILS</code> can sign in.</p>
  </form></div>`;
}

const TABS = [['pending', 'Needs review'], ['rejected', 'Rejected'], ['approved', 'Approved'], ['verified', 'Auto-verified'], ['all', 'All']];
const when = (d) => (d ? new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '');
const kindPill = (x) => x.kind === 'person' ? `<span class="pill v">Person${x.role ? ' · ' + esc(x.role) : ''}</span>` : '<span class="pill b">Team</span>';

function card(x) {
  const open = x.status === 'pending', approved = x.status === 'approved' || x.status === 'verified';
  const msg = ui.adminMsg && ui.adminMsg.id === x.id ? `<p class="err" role="alert">${esc(ui.adminMsg.text)}</p>` : '';
  const actions = open
    ? `<button class="btn dark sm" data-review="approve" data-id="${x.id}">${ic('check', 15)} Approve</button><button class="btn line sm" style="color:var(--rose)" data-review="reject" data-id="${x.id}">Reject</button>`
    : approved ? `<button class="btn line sm" style="color:var(--rose)" data-review="reject" data-id="${x.id}">Revoke (reject)</button>`
    : `<button class="btn line sm" data-review="approve" data-id="${x.id}">Approve instead</button>`;
  return `<div class="card review">
    <div class="rtop"><div><b style="font-size:16px">${esc(x.name)}</b> ${kindPill(x)} ${statusPill(x.status)}
      <div class="muted" style="font-size:13px">${esc(x.person || '')} · ${esc(x.email)} ${x.emailVerified ? '<span class="pill g" style="padding:1px 8px">email verified</span>' : '<span class="pill a" style="padding:1px 8px">email not verified</span>'}</div>
      <div class="muted" style="font-size:12px">Submitted ${when(x.createdAt)}${x.reviewedAt ? ` · decided ${when(x.reviewedAt)} by ${esc(x.reviewedBy || '')}` : ''}</div></div></div>
    <div class="rdom"><div><span class="lbl">Email domain</span><b>${esc(x.emailDomain)}</b></div><div class="rarrow">${ic(x.emailDomain === x.domain ? 'equal' : 'arrows-diff')}</div>
      <div><span class="lbl">Website</span><a href="https://${esc(x.domain)}" target="_blank" rel="noopener noreferrer"><b>${esc(x.domain)}</b> ${ic('external-link', 14)}</a></div>
      <div class="rlinks"><a href="https://www.google.com/search?q=${encodeURIComponent(x.name + ' ' + x.domain)}" target="_blank" rel="noopener noreferrer">Search ${ic('external-link', 13)}</a>
        <a href="https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(x.person + ' ' + x.name)}" target="_blank" rel="noopener noreferrer">LinkedIn ${ic('external-link', 13)}</a></div></div>
    ${x.info ? `<div class="muted" style="font-size:13px">${ic('building', 14)} ${[x.info.employees && `${Number(x.info.employees).toLocaleString()} employees`, x.info.industry, x.info.revenue && `revenue ${esc(x.info.revenue)}`, x.info.type, x.info.founded && `founded ${x.info.founded}`, x.info.country].filter(Boolean).map((v) => esc(v)).join(' · ')}${x.info.linkedin ? ` · <a href="https://${esc(String(x.info.linkedin).replace(/^https?:\/\//, ''))}" target="_blank" rel="noopener noreferrer">LinkedIn page</a>` : ''}</div>` : ''}
    ${x.note ? `<div class="muted" style="font-size:13px">Note sent: ${esc(x.note)}</div>` : ''}
    <div class="field"><label for="rn-${x.id}">Note <span class="muted" style="font-weight:400">(required to reject; also emailed if you delete)</span></label><input id="rn-${x.id}" data-note="${x.id}" placeholder="e.g. Please sign up with your @${esc(x.domain)} email"></div>
    ${msg}<div style="display:flex;gap:8px">${actions}<span class="grow"></span><button class="btn line sm" style="color:var(--rose)" data-adel="${x.id}">${ic('trash', 15)} Delete account</button></div></div>`;
}


const PAGES = [['reviews', 'Company reviews'], ['people', 'People by function']];
const pageNav = (a) => `<nav class="adminpages" aria-label="Admin sections">${PAGES.map(([k, l]) => {
  const n = k === 'reviews' ? (a.counts.pending || 0) : (a.people || []).length;
  return `<button class="${ui.adminPage === k ? 'on' : ''}" aria-current="${ui.adminPage === k}" data-apage="${k}">${l}<span class="n" style="margin-left:6px">${n}</span></button>`;
}).join('')}</nav>`;

/** Everyone who has signed up (verified email), grouped by job function, biggest group first. */
function peoplePage(a) {
  const q = ui.adminQ.trim().toLowerCase(), all = a.people || [];
  const shown = all.filter((x) => !q || [x.name, x.role, x.company, x.email, x.func].some((v) => String(v || '').toLowerCase().includes(q)));
  const groups = new Map();
  shown.forEach((x) => { const k = x.func || 'Not set'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(x); });
  const list = [...groups.entries()].sort((x, y) => y[1].length - x[1].length || x[0].localeCompare(y[0]));
  const person = (x) => `<div class="prow"><div><b>${esc(x.name || '')}</b><div class="muted" style="font-size:13px">${esc([x.role, x.company].filter(Boolean).join(' · '))}</div></div><div class="muted pemail">${esc(x.email)}</div><div class="muted pdate">${when(x.created_at)}</div></div>`;
  return `<main class="adminmain">${pageNav(a)}
    <div class="eyebrow">Signed-up users</div><h1>People by <em>function.</em></h1>
    <p class="muted" style="margin:8px 0 18px;max-width:620px">${all.length} verified ${all.length === 1 ? 'person' : 'people'}, grouped by the function they chose at sign-up.</p>
    <div class="adminfilter"><input id="aq" type="search" value="${esc(ui.adminQ)}" placeholder="Search name, title, company, email or function" aria-label="Search people"></div>
    ${list.length ? list.map(([f, xs]) => `<details class="card fngroup" open><summary><b>${esc(f)}</b><span class="pill">${xs.length}</span></summary><div class="plist">${xs.map(person).join('')}</div></details>`).join('')
      : `<div class="empty"><h3>${all.length ? 'No matches' : 'No one yet'}</h3><p class="muted">${all.length ? 'Try another search.' : 'People appear here once they verify their email.'}</p></div>`}
  </main>`;
}

export function adminView() {
  const a = ui.admin;
  const head = `<header class="adminbar">${logo}<span class="pill">${ic('shield-check', 13)} Admin</span><span class="grow"></span>
    <span class="muted" style="font-size:13px">${esc(a?.me || '')}</span><button class="btn line sm" data-act="signout">${ic('logout', 15)} Sign out</button></header>`;
  if (!a) return head + '<main class="adminmain"><p class="muted">Loading…</p></main>';
  if (ui.adminPage === 'people') return head + peoplePage(a);
  const n = (s) => (s === 'all' ? a.rows.length : a.counts[s] || 0);
  const q = ui.adminQ.trim().toLowerCase();
  const list = a.rows.filter((x) => (ui.adminTab === 'all' || x.status === ui.adminTab) &&
    (!q || [x.name, x.domain, x.email, x.person].some((v) => String(v || '').toLowerCase().includes(q))));
  const empty = ui.adminTab === 'pending' && !q
    ? `<div class="empty"><div class="ic">${ic('shield-check')}</div><h3>Nothing to review</h3><p class="muted">Mismatched domains show up here as soon as someone signs up.</p></div>`
    : `<div class="empty"><h3>No matches</h3><p class="muted">Try another tab or search.</p></div>`;
  return head + `<main class="adminmain">${pageNav(a)}
    <div class="eyebrow">Manual checks</div><h1>Company <em>reviews.</em></h1>
    <p class="muted" style="margin:8px 0 22px;max-width:620px">These companies signed up with an email on a different domain than their website. Check they're real and own that address, then approve, or reject with a reason they can act on.</p>
    <div class="adminfilter"><div class="tabs" role="tablist">${TABS.map(([k, l]) =>
      `<button role="tab" aria-selected="${ui.adminTab === k}" class="${ui.adminTab === k ? 'on' : ''}" data-atab="${k}">${l}<span class="n" style="margin-left:6px">${n(k)}</span></button>`).join('')}</div>
      <input id="aq" type="search" value="${esc(ui.adminQ)}" placeholder="Search name, domain or email" aria-label="Search companies"></div>
    ${ui.adminError ? `<p class="err">${esc(ui.adminError)}</p>` : ''}
    ${list.length ? `<div class="reviews">${list.map(card).join('')}</div>` : empty}
  </main>`;
}
