import { ui, account, db } from '../store.js';
import { ic, esc } from '../ui.js';
import { emailDomain } from '../domain.js';

// Company review states. Used by both portals: teams (to send gifts) and people (to see offers and book demos).
const STATUS = {
  verified: ['g', 'shield-check', 'Verified'], approved: ['g', 'shield-check', 'Approved'],
  pending: ['a', 'clock', 'Under review'], rejected: ['r', 'alert-circle', 'Needs changes'],
};

export function statusPill(s) {
  const x = STATUS[s];
  return x ? `<span class="pill ${x[0]}" style="padding:1px 8px">${ic(x[1], 12)} ${x[2]}</span>` : 'No company yet';
}

/** Shown on every page while the company is under review or rejected. */
export function reviewBanner(side, page) {
  const c = account.company, p = side === 'people';
  if (!c || page === 'company') return '';
  const back = `#/${side}/company`;
  const limits = p ? 'Until it\'s approved, offers stay hidden and you can\'t book demos.' : 'You can set up tiers now, but gifts can\'t be sent until it\'s approved.';
  if (c.status === 'pending') return `<div class="banner warn" role="status">${ic('clock', 20)}<div><b>${esc(c.name)} is under review.</b>
    Your email uses <b>${esc(emailDomain(account.email))}</b> but the website is <b>${esc(c.domain)}</b>, so we check these by hand (usually within one business day).
    ${limits} <a href="${back}">Fix the website</a></div></div>`;
  if (c.status === 'rejected') return `<div class="banner bad" role="alert">${ic('alert-circle', 20)}<div><b>We couldn't approve ${esc(c.name)} yet.</b>
    ${c.note ? esc(c.note) + ' ' : ''}<a href="${back}">Update your company details</a> and we'll look again.</div></div>`;
  return '';
}

/** "Your data" and delete-account cards. Delete asks for the password, then removes this account. */
export function dangerZone(side) {
  const m = ui.deleteMsg, open = ui.deleting === side;
  const mine = `<div class="card" style="max-width:${side === 'teams' ? '520px' : '100%'};margin-top:24px;padding:22px">
    <h3 style="font-size:20px">Your data</h3>
    <p class="muted" style="font-size:13px;margin:6px 0 12px">Download a copy of everything we hold about this account as a file.</p>
    <button class="btn line sm" data-act="exportdata">${ic('download', 15)} Download my data</button></div>`;
  return mine + `<div class="card" style="max-width:${side === 'teams' ? '520px' : '100%'};margin-top:24px;padding:22px;border-color:var(--rose)">
    <h3 style="font-size:20px">Delete account</h3>
    <p class="muted" style="font-size:13px;margin:6px 0 12px">${side === 'teams'
      ? 'Removes your login. If teammates share your company workspace, it passes to one of them with its tiers, tokens and offers; if you are the only one, it removes the company, tiers and any offers nobody has booked yet. Demos people already booked stay in their history. Your individual account (if you have one) is not affected.'
      : 'Removes your profile, address and offers. Your company account (if you have one) is not affected.'} This cannot be undone.</p>
    ${open ? `<form data-form="delete" style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end" novalidate>
      <div class="field" style="flex:1;min-width:200px"><label for="del-pw">Enter your password to confirm</label><input id="del-pw" name="password" type="password" autocomplete="current-password"></div>
      <button class="btn dark sm" type="submit" style="background:var(--rose)">Delete forever</button><button class="btn line sm" type="button" data-act="deletecancel">Cancel</button></form>
      ${m ? `<p class="err" role="alert" style="margin-top:8px">${ic('alert-circle', 16)} ${esc(m)}</p>` : ''}`
    : `<button class="btn line sm" style="color:var(--rose)" data-act="deletestart">${ic('trash', 15)} Delete account</button>`}
  </div>`;
}

/** Company name + website form with the current review status. */
/** Teammates in the shared company workspace. Everyone at the same work domain sees the same tiers, tokens and offers. */
function teamPanel(t) {
  if (!t) return '';
  const rows = t.members.map((m) => `<div class="setrow"><div><b style="font-weight:500">${esc(m.name || m.email)}${m.you ? ' (you)' : ''}</b>
    <div class="muted" style="font-size:12px">${esc(m.email)}${m.role ? ` · ${esc(m.role)}` : ''}</div></div>${m.owner ? '<span class="pill" style="padding:1px 8px">Owner</span>' : ''}</div>`).join('');
  return `<div class="card" style="max-width:520px;padding:8px 22px;margin-top:18px"><h3 style="font-size:20px;margin:14px 0 4px">Your team</h3>
    <p class="muted" style="font-size:13px;margin:0 0 6px">One workspace per company. Teammates who sign up with a ${esc(account.company?.domain || 'company')} work email join it and share the gift tiers, demo tokens and offers.</p>${rows}</div>`;
}

export function companyForm(side) {
  const c = account.company, m = ui.companyMsg, p = side === 'people';
  const member = !p && account.team && !account.team.owner;   // a teammate: the owner manages the company's details
  const ro = member ? ' readonly' : '';
  const lead = p
    ? `We compare your work email domain (<b>${esc(emailDomain(account.email))}</b>) with your company's website. A match is verified automatically. Anything else is reviewed by hand before offers appear.`
    : `We compare your email domain (<b>${esc(emailDomain(account.email))}</b>) with your website. A match is verified automatically. Anything else is reviewed by hand before you can send gifts.`;
  return `<div class="mhead"><div><div class="eyebrow">Company</div><h1>${c ? 'Your company,<br><em>checked.</em>' : 'Tell us about<br><em>your company.</em>'}</h1>
    <p class="muted" style="margin-top:8px;max-width:520px">${lead}</p></div></div>
  <form class="card" style="max-width:520px;padding:24px;display:flex;flex-direction:column;gap:16px" data-form="company" novalidate>
    ${c ? `<div style="display:flex;align-items:center;gap:8px"><b>Status</b>${statusPill(c.status)}</div>
      ${c.status === 'pending' ? '<p class="muted" style="font-size:13px">In the review queue. Changing the website sends it back through the domain check.</p>' : ''}
      ${c.note ? `<p class="muted" style="font-size:13px"><b>Reviewer note:</b> ${esc(c.note)}</p>` : ''}` : ''}
    <div class="field"><label for="co-name">Company name</label><input id="co-name" name="name" value="${esc(c?.name || '')}" placeholder="Northwind"${ro}></div>
    <div class="field"><label for="co-site">Website</label><input id="co-site" name="website" value="${esc(c?.website || '')}" placeholder="northwind.com"${ro}></div>
    ${p ? '' : `<div class="field"><label for="co-book">Calendly link</label><input id="co-book" name="bookingUrl" type="url" required value="${esc(c?.bookingUrl || '')}" placeholder="https://calendly.com/your-name/demo"${ro}>
      <div class="hint">Required. People who accept your offer get this link to choose a time. Calendly is the usual choice; Cal.com or a Google Calendar appointment page also work.</div></div>`}
    ${m ? `<p class="${m.ok ? 'ok' : 'err'}" role="alert">${ic(m.ok ? 'circle-check' : 'alert-circle', 16)} ${esc(m.text)}</p>` : ''}
    ${member ? `<p class="muted" style="font-size:13px">Company details are managed by ${esc(account.team.members.find((x) => x.owner)?.email || 'the account owner')}.</p>`
      : `<div><button class="btn dark" type="submit">${c ? 'Save and re-check' : 'Save company'}</button></div>`}
  </form>${p ? '' : teamPanel(account.team)}${p ? '' : `<div class="card" style="max-width:520px;padding:8px 22px;margin-top:18px"><div class="setrow"><div><b style="font-weight:500">Email me updates</b><div class="muted" style="font-size:12px">When someone accepts an offer or your demo tokens run low. Verification and security emails are always sent.</div></div><button class="toggle ${db.me?.emailOffers !== false ? 'on' : ''}" data-setting="emailOffers" role="switch" aria-checked="${db.me?.emailOffers !== false}" aria-label="Email me updates"></button></div></div>`}${p ? '' : dangerZone('teams')}`;
}
