import { db, ui, account, session } from '../store.js';
import { TIER_COLORS, MAX_TIERS } from '../data.js';
import { ic, logo, money, av, esc, acceptRate, greeting, photoSrc } from '../ui.js';
import { filtersOf, describeFilters } from '../filters.js';
import { titleList } from '../domain.js';
import { statusPill, reviewBanner, companyForm } from './company.js';
import { tokenCard, tokensPage } from './tokens.js';

export function teamsView(page) {
  const open = db.pool.filter((p) => p.tier <= db.tiers.length && !p.sentAt).length;
  const nav = [['overview', 'layout-dashboard', 'Overview'], ['tiers', 'stack-2', 'Tiers & gifts', db.tiers.length],
               ['matches', 'users', 'Matches', open], ['sent', 'send', 'Sent gifts', db.sent.length],
               ['tokens', 'coins', 'Tokens', db.tokens?.balance], ['company', 'building', 'Company']];
  const body = reviewBanner('teams', page) + { overview, tiers, matches, sent, tokens: tokensPage, company: () => companyForm('teams') }[page]();
  return `<div class="shell">
    <aside class="side">${logo}
      <div class="ws"><div class="lg">${esc((account.company?.name || '?')[0].toUpperCase())}</div><div style="flex:1;min-width:0"><div style="font-weight:600;font-size:13px">${esc(account.company?.name || 'Your company')}</div><div class="muted" style="font-size:12px">${statusPill(account.company?.status)}</div></div>${ic('selector')}</div>
      <nav class="nav" aria-label="Workspace">${nav.map(([k, i, l, n]) =>
        `<a href="#/teams/${k}" class="${page === k ? 'on' : ''}" ${page === k ? 'aria-current="page"' : ''} style="display:flex;align-items:center;gap:10px;padding:9px 12px;border-radius:10px;font-weight:500;text-decoration:none;${page === k ? 'background:var(--card);color:var(--ink);box-shadow:0 1px 3px rgba(0,0,0,.06)' : 'color:var(--muted)'}">${ic(i)}${l}${n != null ? `<span class="n">${n}</span>` : ''}</a>`).join('')}</nav>
      <a href="#/people/${session.people ? 'offers' : 'login'}" class="muted" style="display:flex;align-items:center;gap:8px;padding:6px 12px;font-size:13px;text-decoration:none" title="Gifts you receive live in a separate people account">${ic('gift', 15)} ${session.people ? 'Switch to receiving gifts' : 'Receive gifts too?'}</a>
      ${tokenCard()}
      <div class="me">${av(db.me.name || 'You')}<div style="flex:1"><div style="font-weight:500;font-size:13px">${esc(db.me.name)}</div><div class="muted" style="font-size:12px;overflow:hidden;text-overflow:ellipsis">${esc(db.me.email)}</div></div>
        <button class="btn ghost icon" data-act="signout" aria-label="Sign out" title="Sign out">${ic('logout')}</button></div>
    </aside>
    <main class="main">${body}</main>
  </div>`;
}

/** Overview, built from the team's own sent gifts. */
function overview() {
  const sent = db.sent, booked = sent.filter((x) => x.st >= 2), answered = sent.filter((x) => x.st !== 1);
  const first = (db.me.name || '').split(' ')[0] || (db.me.email || '').split('@')[0] || 'there';
  const rate = answered.length ? Math.round((booked.length / answered.length) * 100) + '%' : '—';
  const spend = db.budget.used, perDemo = booked.length ? money(Math.round(spend / booked.length)) : '—';
  const weeks = [4, 3, 2, 1, 0].map((w) => { // oldest first; Monday-based weeks
    const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - ((start.getDay() + 6) % 7) - w * 7);
    const end = new Date(start); end.setDate(end.getDate() + 7);
    const inWk = sent.filter((x) => { const t = new Date(x.at); return t >= start && t < end; });
    return [start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), inWk.filter((x) => x.st < 2).length, inWk.filter((x) => x.st >= 2).length];
  });
  const max = Math.max(1, ...weeks.map((w) => w[1] + w[2]));
  if (!sent.length) return `<div class="mhead"><div><div class="eyebrow">Overview</div><h1>${greeting()}, ${esc(first)}.<br><em>Send your first gift.</em></h1></div></div>
    <div class="empty"><div class="ic">${ic('gift')}</div><h3>No gifts sent yet</h3><p class="muted">${db.tiers.length ? 'Pick people from your matches and send the first offer.' : 'Start by defining who you want to reach and the gift for each tier.'}</p>
      <a class="btn sky" style="margin-top:16px" href="#/teams/${db.tiers.length ? 'matches' : 'tiers'}">${ic(db.tiers.length ? 'send' : 'stack-2')} ${db.tiers.length ? 'Go to matches' : 'Create a tier'}</a></div>`;
  return `<div class="mhead"><div><div class="eyebrow">Overview</div><h1>${greeting()}, ${esc(first)}.<br><em>${booked.length} demo${booked.length === 1 ? '' : 's'}</em> booked.</h1></div>
    <a class="btn sky" href="#/teams/matches">${ic('send')} Send offers</a></div>
  <div class="kpis">
    <div class="card kpi"><div class="muted">Gifts sent</div><div class="n">${sent.length}</div><div class="d muted">${sent.filter((x) => x.st === 1).length} awaiting a reply</div></div>
    <div class="card kpi"><div class="muted">Demos booked</div><div class="n">${booked.length}</div><div class="d muted">${rate === '—' ? 'No replies yet' : rate + ' of replies'}</div></div>
    <div class="card kpi"><div class="muted">Declined</div><div class="n">${sent.filter((x) => x.st === 0).length}</div><div class="d muted">of ${sent.length} sent</div></div>
    <div class="card kpi"><div class="muted">Cost per demo</div><div class="n">${perDemo}</div><div class="d muted">${money(spend)} offered this month</div></div>
  </div>
  <div class="split" style="grid-template-columns:1fr 360px">
    <div class="card chart"><div style="display:flex;justify-content:space-between;align-items:center"><b style="font-weight:600">Offers by week</b>
      <div class="legend"><span><i style="background:var(--sky)"></i>Booked</span><span><i style="background:var(--sky-s)"></i>No booking yet</span></div></div>
      <div class="bars">${weeks.map(([l, a, b]) => `<div class="col"><span style="font-size:12px;font-weight:600">${a + b}</span><div class="stack" style="height:${((a + b) / max) * 120}px"><i style="flex:${b};background:var(--sky)"></i><i style="flex:${a};background:var(--sky-s)"></i></div><span class="lbl">${l}</span></div>`).join('')}</div>
    </div>
    <div class="card rows"><div class="row"><b style="font-weight:600">Booked demos</b><span class="pill b" style="margin-left:auto">${booked.length}</span></div>
      ${booked.length ? booked.slice(0, 6).map((x) => `<div class="row">${av(x.who)}<div class="grow"><div class="t">${esc(x.who)}</div><div class="s">${esc(x.bookedFor || '')}</div></div><span class="pill">${ic('gift', 13)} ${esc(x.gift)}</span></div>`).join('')
        : '<div class="row"><span class="muted">None yet. They show up when someone books.</span></div>'}
    </div>
  </div>`;
}

function tiers() {
  return `<div class="mhead"><div><div class="eyebrow">Tiers & gifts</div><h1>Who you want, <em>and what they get.</em></h1><p class="muted" style="margin-top:8px;max-width:520px">Each tier pairs an ideal customer profile with a gift. Higher tiers usually get the nicer gift.</p></div></div>
  <div class="tiers">${db.tiers.map((t, i) => {
    const reach = t.reach ?? 0;
    return `
    <div class="card tier" style="--tc:${TIER_COLORS[i]}">
      <div class="top"><div><div class="eyebrow">Tier</div><div class="num">${i + 1}</div></div><button class="btn line sm" data-edit="${i}">${ic('pencil', 15)} Edit</button></div>
      <div><div style="font-weight:600;font-size:17px">${esc(t.name)}</div>
        <div class="reach" style="margin-top:6px"><div class="track"><div class="fill" style="width:${Math.min(100, reach)}%"></div></div><span class="muted" style="font-size:12px">${reach} ${reach === 1 ? 'person matches' : 'people match'} now</span></div></div>
      <div><div class="lbl">Who</div><div class="chips">${(() => { const ch = describeFilters(filtersOf(t)); for (const x of titleList(t.titles)) ch.push({ text: `Title: ${x}`, ex: false }); return ch.length ? ch.map((c) => `<span class="chip ${c.ex ? 'ex' : ''}">${esc(c.text)}</span>`).join('') : '<span class="muted" style="font-size:13px">Anyone (no filters yet)</span>'; })()}</div></div>
      <div class="arrow">receives</div>
      ${t.gifts.map((g) => `<div class="giftbox" style="background:${g.bg};color:${g.fg}">${photoSrc(g.photo) ? `<img class="gimg" src="${photoSrc(g.photo)}" alt="">` : ic(g.ic, 28)}<div style="color:var(--ink)"><div style="font-weight:600">${esc(g.name || 'Untitled gift')}</div><div class="muted" style="font-size:13px">${money(g.val)} per demo</div></div></div>`).join('')}
      <div class="tperf"><div><b>${t.perf[0]}</b><span>sent</span></div><div><b>${t.perf[1]}</b><span>booked</span></div><div><b>${acceptRate(t.perf)}</b><span>accept rate</span></div></div>
    </div>`;
  }).join('')}
    ${db.tiers.length < MAX_TIERS ? `<button class="card tier add" data-act="addtier"><div class="plus">${ic('plus')}</div><div style="font-weight:600;color:var(--ink);margin-top:6px">Add tier ${db.tiers.length + 1}</div><div style="font-size:13px;max-width:210px">A broader audience with a lighter gift works well here.</div></button>` : ''}
  </div>`;
}

function matches() {
  if (!db.tiers.length) return `<div class="mhead"><div><div class="eyebrow">Matches</div><h1>People <em>ready for a gift.</em></h1></div></div>
    <div class="empty"><div class="ic">${ic('stack-2')}</div><h3>Create a tier first</h3><p class="muted">Matches appear once you define who you want to reach.</p><a class="btn line" style="margin-top:16px" href="#/teams/tiers">Go to tiers</a></div>`;
  if (ui.mTier > db.tiers.length) ui.mTier = 1;
  const t = db.tiers[ui.mTier - 1];
  if (ui.mGift >= t.gifts.length) ui.mGift = 0;
  const gift = t.gifts[ui.mGift] || { name: 'Untitled gift', val: 0 };
  const q = ui.q.trim().toLowerCase();
  const titleSearch = db.live && q && ui.qIds;   // live: the server answers title searches, since titles are private
  const list = db.pool.filter((p) => p.tier === ui.mTier && (!q || (titleSearch ? ui.qIds.has(p.id) : `${p.n} ${p.t} ${p.c}`.toLowerCase().includes(q))));
  const open = list.filter((p) => !p.sentAt);
  const nSel = open.filter((p) => ui.sel[p.id ?? p.n]).length;
  const allSel = open.length > 0 && nSel === open.length;
  return `<div class="mhead"><div><div class="eyebrow">Matches</div><h1>People <em>ready for a gift.</em></h1></div>
    <label class="search">${ic('search', 16)}<input id="q" type="search" placeholder="Search by job title" value="${esc(ui.q)}" aria-label="Search matches"></label></div>
  ${account.company?.bookingUrl ? '' : `<p class="err" role="alert" style="margin:0 0 12px">${ic('alert-circle', 16)} Add your booking link on the <a href="#/teams/company">Company page</a> before sending offers. People who accept get that link to pick a time.</p>`}
  <p class="muted" style="font-size:13px;margin:-6px 0 14px;max-width:640px">Matches are anonymous. You are sending offers of a gift, not the gift itself. When someone accepts, they get your booking link, 1 token is used, and you see their name, title, company and email. You have <b>${db.tokens?.available ?? 0}</b> available${(db.tokens?.available ?? 0) < 1 ? ` — <a href="#/teams/tokens">buy tokens</a> to send more` : ''}.</p>
  <div class="toolbar">${db.tiers.map((x, i) => `<button class="chipbtn ${ui.mTier === i + 1 ? 'on' : ''}" data-mtier="${i + 1}" aria-pressed="${ui.mTier === i + 1}">Tier ${i + 1} · ${esc(x.name)}</button>`).join('')}
    ${t.gifts.length > 1
      ? `<span class="muted" style="margin-left:auto;font-size:13px">Send:</span>${t.gifts.map((g, n) => `<button class="chipbtn ${ui.mGift === n ? 'on' : ''}" data-mgift="${n}" aria-pressed="${ui.mGift === n}">${esc(g.name || 'Untitled gift')} · ${money(g.val)}</button>`).join('')}`
      : `<span class="pill b" style="margin-left:auto;height:34px;padding:0 14px">${ic('gift', 14)} Each gets ${esc(gift.name)} · ${money(gift.val)}</span>`}</div>
  <div class="card table">
    <div class="tr th m-cols"><button class="check ${allSel ? 'on' : ''}" data-selall aria-label="Select all">${allSel ? ic('check') : ''}</button><span>Match</span><span>Company type</span><span>Fit</span><span></span></div>
    ${list.length ? list.map((p) => {
      const key = p.id ?? p.n, on = ui.sel[key] && !p.sentAt;
      return `<div class="tr m-cols ${on ? 'sel' : ''}">
        ${p.sentAt ? '<span></span>' : `<button class="check ${on ? 'on' : ''}" data-pick="${esc(key)}" aria-label="Select ${esc(p.n)}" aria-pressed="${!!on}">${on ? ic('check') : ''}</button>`}
        <div class="who">${av(p.n)}<div style="min-width:0"><div class="nm">${esc(p.n)}</div><div class="sb">${esc(p.t)}</div></div></div>
        <span>${esc(p.c)}</span>
        ${p.attrs ? `<div class="muted" style="font-size:13px">${esc(p.attrs)}</div>` : `<div class="score"><div class="track"><div class="fill" style="width:${p.s}%"></div></div><b style="font-size:13px;font-weight:600">${p.s}%</b></div>`}
        <div style="text-align:right">${p.sentAt ? `<span class="sent">${ic('check', 16)} Sent</span>` : `<button class="btn line sm" data-send="${esc(key)}">Send offer</button>`}</div>
      </div>`;
    }).join('') : `<div class="tr" style="justify-content:center;color:var(--muted);padding:32px">${q ? `No one matches “${esc(ui.q)}”.` : db.live ? 'No one fits this tier yet. People appear here once they sign up and match your filters.' : 'No matches in this tier yet.'}</div>`}
  </div>
  ${nSel ? `<div class="bulk"><b style="font-weight:500">${nSel} selected</b><span style="color:#bdb5aa">${money(nSel * gift.val)} if all accept</span><span class="sp"></span><button class="btn ghost sm" style="color:#bdb5aa" data-clear>Clear</button><button class="btn sky sm" data-sendsel>${ic('send', 15)} Send ${nSel} offer${nSel > 1 ? 's' : ''}</button></div>` : ''}`;
}

function sent() {
  const tabs = [['all', 'All'], ['active', 'In progress'], ['done', 'Completed']];
  const list = db.sent.filter((p) => ui.sFilter === 'all' || (ui.sFilter === 'done' ? !!p.got : !p.got));
  return `<div class="mhead"><div><div class="eyebrow">Sent gifts</div><h1>Every gift, <em>and where it stands.</em></h1></div></div>
  <div class="toolbar">${tabs.map(([k, l]) => `<button type="button" class="chipbtn ${ui.sFilter === k ? 'on' : ''}" data-sfilter="${k}" aria-pressed="${ui.sFilter === k}">${l} <span style="opacity:.7">${db.sent.filter((p) => k === 'all' || (k === 'done' ? !!p.got : !p.got)).length}</span></button>`).join('')}</div>
  <div class="card table">
    <div class="tr th s-cols"><span>Person</span><span>Gift</span><span>Sent</span><span>Progress</span><span>Status</span></div>
    ${list.length ? list.map((p) => `<div class="tr s-cols">
      <div class="who">${av(p.who)}<div style="min-width:0"><div class="nm">${esc(p.who)}</div><div class="sb">${esc(p.role)}</div></div></div>
      <div><div>${esc(p.gift)}</div><div class="muted" style="font-size:12px">Tier ${p.t}</div></div>
      <span class="muted">${esc(p.date)}</span>
      <div class="progress" aria-label="${esc(p.label)}">${['Sent', 'Accepted', 'Gift sent', 'Received'].map((s, i) => `<i class="${p.st === 0 ? '' : i < (p.got ? 4 : p.shipped ? 3 : p.st) ? (p.got ? 'g' : 'on') : ''}" title="${s}"></i>`).join('')}</div>
      <div><span class="pill ${p.st === 3 ? 'g' : p.st === 2 ? 'b' : p.st === 1 ? 'a' : 'r'}">${esc(p.label)}</span>${p.st === 2 && p.id ? `<div style="margin-top:6px"><button class="btn sky sm" data-ship="${p.id}">${ic('truck', 14)} Mark gift sent</button></div>` : ''}</div>
    </div>`).join('') : `<div class="tr" style="justify-content:center;color:var(--muted);padding:32px">${ui.sFilter === 'done' ? 'No received gifts yet. A gift moves here once the person marks it received.' : ui.sFilter === 'active' ? 'Nothing in progress right now.' : 'Nothing here yet.'}</div>`}
  </div>`;
}
