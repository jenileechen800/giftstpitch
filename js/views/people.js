import { db, ui, account, session } from '../store.js';
import { canBook, TEXTS_ENABLED } from '../domain.js';
import { statusPill, reviewBanner, companyForm, dangerZone } from './company.js';
import { STEPS, GIFT_PREFS, OPT } from '../data.js';
import { INDUSTRIES } from '../industries.js';
import { US_LOCATIONS, LOCATIONS } from '../locations.js';
import { ic, logo, money, av, esc, expiry, greeting, photoSrc } from '../ui.js';

export function peopleView(page) {
  const tabs = [['offers', 'Offers', db.offers.length], ['history', 'My gifts'], ['profile', 'Profile']];
  const body = reviewBanner('people', page) + { offers: offersPage, history: historyPage, profile: profilePage, company: () => `<div style="max-width:640px;margin:0 auto">${companyForm('people')}</div>` }[page]();
  return `<header class="topnav">${logo}
    <nav class="tabs" aria-label="Main">${tabs.map(([k, l, c]) =>
      `<a href="#/people/${k}" class="${page === k ? 'on' : ''}" ${page === k ? 'aria-current="page"' : ''} style="padding:7px 16px;border-radius:999px;font-weight:500;display:flex;align-items:center;${page === k ? 'background:var(--card);color:var(--ink);box-shadow:0 1px 3px rgba(0,0,0,.08)' : 'color:var(--muted)'}">${l}${c ? `<span class="count">${c}</span>` : ''}</a>`).join('')}</nav>
    <div style="display:flex;align-items:center;gap:8px">
      <button class="btn ghost icon bell" data-toast="No new notifications" aria-label="Notifications">${ic('bell')}<span class="dot"></span></button>
      <a class="btn ghost sm" href="#/teams/${session.teams ? 'overview' : 'login'}" title="Gifts you send for your company live in a separate teams account">${ic('send', 15)} ${session.teams ? 'Switch to giving gifts' : 'Give gifts'}</a>
      ${av(db.me.name)}
      <button class="btn ghost sm" data-act="signout">Sign out</button>
    </div>
  </header>
  <main class="page">${body}</main>`;
}

function offersPage() {
  const offers = db.offers;
  const total = offers.reduce((a, o) => a + o.val, 0);
  const earned = db.history.reduce((a, h) => a + h.val, 0);
  let list = [...offers];
  if (ui.filter === 'soon') list = list.filter((o) => o.days <= 7);
  if (ui.filter === 'value') list.sort((a, b) => b.val - a.val);
  if (ui.filter === 'quick') list = list.filter((o) => o.min <= 25);

  const first = db.me.name.split(' ')[0];
  const head = `<div class="hero"><div><div class="eyebrow">${greeting()}, ${esc(first)}</div>
      <h1 style="margin-top:8px">${offers.length ? `${offers.length} gift${offers.length > 1 ? 's' : ''} worth <em>${money(total)}</em><br>${offers.length > 1 ? 'are' : 'is'} waiting for you.` : `You're <em>all caught up.</em>`}</h1></div>
      <div class="summary"><div><b>${db.history.length}</b><span>demos taken</span></div><div><b>${money(earned)}</b><span>earned so far</span></div></div></div>`;

  if (!canBook(account)) return head + `<div class="empty"><div class="ic">${ic('lock')}</div><h3>Offers unlock after review</h3><p class="muted">We're checking that your email matches your company. Once it's approved, your offers appear here.</p><a class="btn line" style="margin-top:16px" href="#/people/company">Check company details</a></div>`;
  if (db.me.paused) return head + `<div class="empty"><div class="ic">${ic('player-pause')}</div><h3>Offers are paused</h3><p class="muted">Companies can't see you right now.</p><a class="btn line" style="margin-top:16px" href="#/people/profile">Resume in profile</a></div>`;
  if (!offers.length) return head + `<div class="empty"><div class="ic">${ic('gift')}</div><h3>No open offers right now</h3><p class="muted">New gifts land here when companies match your profile. Keeping it up to date helps.</p><a class="btn line" style="margin-top:16px" href="#/people/profile">Update profile</a></div>`;

  const filters = [['all', 'All'], ['soon', 'Expiring soon'], ['value', 'Highest value'], ['quick', '25 min or less']];
  return head + `<div class="toolbar">${filters.map(([k, l]) => `<button class="chipbtn ${ui.filter === k ? 'on' : ''}" data-filter="${k}" aria-pressed="${ui.filter === k}">${l}</button>`).join('')}
      <span class="muted" style="margin-left:auto;font-size:13px">Accept an offer to get a booking link. The gift ships after the demo.</span></div>
    ${list.length ? `<div class="offers">${list.map(offerCard).join('')}</div>`
      : `<div class="empty"><h3>Nothing matches this filter</h3><button class="btn line" style="margin-top:12px" data-filter="all">Show all offers</button></div>`}`;
}

const offerCard = (o) => `
  <article class="card offer">
    <div class="vis" style="background:${o.bg};color:${o.fg}">${photoSrc(o.photo) ? `<img class="gcover" src="${photoSrc(o.photo)}" alt="${esc(o.item)}">` : ic(o.ic).replace('class="ti', 'class="big ti')}<span class="val">${money(o.val)}</span>${o.days <= 3 ? `<span class="urgent pill r" style="background:#fff">${ic('flame', 13)} Ends soon</span>` : ''}</div>
    <div class="body">
      <div class="from"><i style="background:${o.coC}">${esc(o.co[0])}</i>${esc(o.co)}</div>
      <h3>${esc(o.item)}</h3>
      <div class="meta"><span class="pill">${ic('clock', 13)} ${o.min} min demo</span>${expiry(o.days)}</div>
      <div class="why">${ic('sparkles')}<span>${esc(o.why)}</span></div>
    </div>
    <div class="acts"><button class="btn line sm" data-pass="${o.id}">Pass</button><button class="btn sky sm" data-book="${o.id}">Accept offer</button></div>
  </article>`;

function historyPage() {
  const h = db.history;
  const tot = h.reduce((a, x) => a + x.val, 0);
  return `<div class="hero"><div><div class="eyebrow">My gifts</div><h1 style="margin-top:8px">You've earned <em>${money(tot)}</em><br>in gifts so far.</h1></div></div>
  <div class="stat-row">
    <div class="card stat"><div class="muted">Demos taken</div><div class="n">${h.filter((x) => x.step >= 1).length}</div></div>
    <div class="card stat"><div class="muted">Gifts delivered</div><div class="n">${h.filter((x) => x.step === 3).length}</div></div>
    <div class="card stat"><div class="muted">Upcoming demos</div><div class="n">${h.filter((x) => x.step === 0).length}</div></div>
  </div>
  ${h.length ? `<div class="timeline">${h.map((x) => `<div class="tl"><div class="node ${x.step === 3 ? 'done' : x.step === 0 ? 'up' : ''}">${ic(x.step === 3 ? 'check' : x.step === 0 ? 'calendar' : 'truck')}</div>
    <div class="card"><div class="thumb" style="background:${x.bg};color:${x.fg}">${ic(x.ic)}</div>
      <div style="flex:1;min-width:0"><div style="font-weight:500">${esc(x.item)}</div><div class="muted" style="font-size:13px">${esc(x.co)} · ${esc(x.date)}</div>
        <div class="steps" style="max-width:220px" aria-label="${STEPS[x.step]}">${STEPS.map((s, i) => `<i class="${i <= x.step ? 'on' : ''}" title="${s}"></i>`).join('')}</div></div>
      <div style="text-align:right"><div style="font-weight:600">${money(x.val)}</div><span class="pill ${x.step === 3 ? 'g' : 'b'}" style="margin-top:4px">${STEPS[x.step]}</span>${x.step === 2 && x.id ? `<div style="margin-top:8px"><button class="btn sky sm" data-received="${x.id}">${ic('check', 14)} Mark received</button></div>` : ''}${x.step < 2 && /^https:\/\//.test(x.url || '') ? `<div style="margin-top:8px"><a class="btn sky sm" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">Pick a time</a></div>` : ''}</div></div></div>`).join('')}</div>`
    : `<div class="empty"><h3>No gifts yet</h3><a class="btn line" style="margin-top:12px" href="#/people/offers">Browse offers</a></div>`}`;
}

function profilePage() {
  const m = db.me;
  const filled = [m.role, m.company, m.email, m.func, m.seniority, m.geography, m.sizeManual || m.companyInfo?.size, m.industryManual || m.companyInfo?.industry, m.hqManual || m.companyInfo?.hq].filter(Boolean).length + (Object.values(m.prefs).some(Boolean) ? 1 : 0);
  const strength = Math.round((filled / 10) * 100);
  const info = m.companyInfo || {};
  const sel = (id, name, label, list, val) => `<div class="field"><label for="${id}">${label}</label><select id="${id}" name="${name}"><option value="">Choose…</option>${list.map((o) => `<option ${val === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></div>`;
  const known = [info.size && `${info.size} employees`, info.industry, info.hq && `HQ ${info.hq}`].filter(Boolean).join(' · ');
  const combo = (id, name, label, listId, list, val, ph) => `<div class="field"><label for="${id}">${label}</label><input id="${id}" name="${name}" list="${listId}" value="${esc(val || '')}" placeholder="${ph}" autocomplete="off"><datalist id="${listId}">${list.map((v) => `<option value="${esc(v)}"></option>`).join('')}</datalist></div>`;
  const msg = ui.profileMsg, ad = m.address || {};
  return `<div class="hero"><div><div class="eyebrow">Profile</div><h1 style="margin-top:8px">Better details,<br><em>better gifts.</em></h1></div>
    <div class="card" style="padding:14px 18px;display:flex;gap:14px;align-items:center"><div style="font-family:var(--serif);font-size:30px;color:var(--sky-d)">${strength}%</div><div style="font-size:13px"><b>Profile strength</b><div class="muted">${strength < 100 ? 'Fill in every field to reach 100%' : 'Looking great'}</div></div></div></div>
  <div class="split">
    <form style="display:flex;flex-direction:column;gap:18px" data-form="profile" novalidate>
      <div class="card" style="padding:24px;display:flex;flex-direction:column;gap:16px">
        <h3 style="font-size:22px">About you</h3>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
          <div class="field"><label for="pf-role">Current role</label><input id="pf-role" name="role" value="${esc(m.role)}"></div>
          <div class="field"><label for="pf-co">Company</label><input id="pf-co" name="company" value="${esc(m.company)}"></div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
          ${sel('pf-func', 'func', 'Function', OPT.Function, m.func)}${sel('pf-sen', 'seniority', 'Seniority', OPT.Seniority, m.seniority)}</div>
        ${combo('pf-geo', 'geography', 'Where are you based?', 'dl-us', US_LOCATIONS, m.geography, 'Start typing a city or state')}
        <p class="hint" style="margin-top:-4px">Company website: <b>${esc(account.company?.domain || '')}</b> ${statusPill(account.company?.status)} · <a href="#/people/company" style="color:var(--sky-d);font-weight:500">Change</a></p>
        ${known ? `<p class="hint">${ic('building', 14)} We found: <b>${esc(known)}</b></p>` : ''}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">${sel('pf-size', 'sizeManual', 'Company headcount', OPT['Company size'], m.sizeManual)}${combo('pf-ind', 'industryManual', 'Company industry', 'dl-ind', INDUSTRIES, m.industryManual, 'Start typing an industry')}</div>
        ${combo('pf-hq', 'hqManual', 'Company headquarters', 'dl-hq', LOCATIONS, m.hqManual, 'Start typing a city or country')}
        <p class="hint" style="margin-top:-4px">Teams filter on these and never see your company name. ${known ? 'Where we could look your company up, we use what we found instead of your answer.' : ''}</p>
        <div class="field"><label for="pf-email">Work email</label><input id="pf-email" name="email" type="email" value="${esc(m.email)}"><p class="hint" style="color:var(--green)">${ic('circle-check', 14)} Verified · used to confirm where you work</p></div>
        <div class="field"><label for="pf-alt">Additional email <span class="muted" style="font-weight:400">(optional, non-work)</span></label><input id="pf-alt" name="altEmail" type="email" autocomplete="off" value="${esc(m.altEmail || '')}" placeholder="you@gmail.com">
          <p class="hint">We'll send offer emails and booking links here too. Companies never see it, and you still sign in with your work email.</p></div>
        ${TEXTS_ENABLED ? `        <div class="field"><label for="pf-phone">Mobile number <span class="muted" style="font-weight:400">(for text offers)</span></label><input id="pf-phone" name="phone" type="tel" autocomplete="tel" value="${esc(m.phone || '')}" placeholder="(555) 123-4567">
          <p class="hint">Only used if you turn on texts. Message and data rates may apply. Reply STOP any time.</p></div>` : ''}
      </div>
      <div class="card" style="padding:24px;display:flex;flex-direction:column;gap:14px">
        <div><h3 style="font-size:22px">Shipping address</h3><p class="muted" style="font-size:13px">Where gifts go after a demo. Only shared with a team once you book with them.</p></div>
        <div class="field"><label for="ad-1">Street address</label><input id="ad-1" name="addr_line1" autocomplete="address-line1" value="${esc(ad.line1 || '')}"></div>
        <div class="field"><label for="ad-2">Apt, suite <span class="muted" style="font-weight:400">(optional)</span></label><input id="ad-2" name="addr_line2" autocomplete="address-line2" value="${esc(ad.line2 || '')}"></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
          <div class="field"><label for="ad-c">City</label><input id="ad-c" name="addr_city" autocomplete="address-level2" value="${esc(ad.city || '')}"></div>
          <div class="field"><label for="ad-r">State / region</label><input id="ad-r" name="addr_region" autocomplete="address-level1" value="${esc(ad.region || '')}"></div>
          <div class="field"><label for="ad-p">Postal code</label><input id="ad-p" name="addr_postal" autocomplete="postal-code" value="${esc(ad.postal || '')}"></div>
          <div class="field"><label for="ad-k">Country</label><input id="ad-k" name="addr_country" autocomplete="country-name" value="${esc(ad.country || '')}"></div>
        </div>
      </div>
      <div class="card prefs" style="padding:24px;display:flex;flex-direction:column;gap:14px">
        <div><h3 style="font-size:22px">Gifts you'd like</h3><p class="muted" style="font-size:13px">Companies see these when picking what to send you.</p></div>
        <div class="chips">${GIFT_PREFS.map((k) => `<button type="button" class="chip ${m.prefs[k] ? 'on' : ''}" data-pref="${k}" aria-pressed="${!!m.prefs[k]}">${m.prefs[k] ? ic('check', 13) + ' ' : ''}${k}</button>`).join('')}</div>
      </div>
      <div class="card" style="padding:24px;display:flex;flex-direction:column;gap:14px">
        <h3 style="font-size:22px">Password</h3>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
          <div class="field"><label for="pw1">New password</label><input id="pw1" name="pw1" type="password" autocomplete="new-password" placeholder="At least 8 characters"></div>
          <div class="field"><label for="pw2">Confirm password</label><input id="pw2" name="pw2" type="password" autocomplete="new-password" placeholder="Repeat password"></div>
        </div>
      </div>
      <div style="display:flex;align-items:center;gap:14px"><button type="submit" class="btn dark">Save changes</button>
        ${msg ? `<span class="${msg.ok ? 'ok' : 'err'}" role="status">${ic(msg.ok ? 'circle-check' : 'alert-circle', 16)} ${msg.text}</span>` : ''}</div>
    </form>
    <div style="display:flex;flex-direction:column;gap:18px">
      <div class="card" style="padding:8px 22px">
        <div class="setrow"><div><b style="font-weight:500">Email me new offers</b><div class="muted" style="font-size:12px">At most once a day</div></div><button class="toggle ${m.emailOffers ? 'on' : ''}" data-setting="emailOffers" role="switch" aria-checked="${!!m.emailOffers}" aria-label="Email me new offers"></button></div>
        ${TEXTS_ENABLED ? `        <div class="setrow"><div><b style="font-weight:500">Text me new offers</b><div class="muted" style="font-size:12px">${m.phone ? 'Sent to ' + esc(m.phone) : 'Add a mobile number first'}</div></div><button class="toggle ${m.textOffers ? 'on' : ''}" data-setting="textOffers" role="switch" aria-checked="${!!m.textOffers}" aria-label="Text me new offers"></button></div>` : ''}
        <div class="setrow"><div><b style="font-weight:500">Pause offers</b><div class="muted" style="font-size:12px">Hide me from companies</div></div><button class="toggle ${m.paused ? 'on' : ''}" data-setting="paused" role="switch" aria-checked="${!!m.paused}" aria-label="Pause offers"></button></div>
      </div>
      <button class="btn line sm" data-act="testnotify">${ic('send', 15)} Send me a test notification</button>
    </div>
  </div>
  ${dangerZone('people')}`;
}
