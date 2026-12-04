import { db, ui } from '../store.js';
import { ic, esc, money } from '../ui.js';

export const tokenState = () => db.tokens || { balance: 0, reserved: 0, available: 0, ledger: [], price: 10, free: 10, canBuy: false };
const PRESETS = [5, 10, 25, 50];
const when = (d) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

/** Sidebar card: how many tokens are left, with a way to buy more. */
export function tokenCard() {
  const t = tokenState(), low = t.balance <= 2;
  return `<a class="tokcard ${low ? 'low' : ''}" href="#/teams/tokens" style="text-decoration:none;color:inherit">
    <div style="display:flex;justify-content:space-between;align-items:center;font-size:13px"><b style="font-weight:500">${ic('coins', 15)} Demo tokens</b><span class="n">${t.balance}</span></div>
    <div class="muted" style="font-size:12px">${t.reserved ? `${t.reserved} held by open offers · ` : ''}${low ? 'Running low. Buy more' : '1 per booked demo'}</div></a>`;
}

/** Tokens page: balance, buy more, and every change to the balance. */
export function tokensPage() {
  const t = tokenState(), q = Math.max(1, Math.min(1000, ui.tokQty | 0 || 10));
  const label = (r) => r.note || ({ signup_grant: 'Welcome tokens', purchase: 'Tokens bought', demo_booked: 'Demo booked' }[r.reason] || r.reason);
  return `<div class="mhead"><div><div class="eyebrow">Tokens</div><h1>One token <em>per booked demo.</em></h1>
    <p class="muted" style="margin-top:8px;max-width:560px">You are charged a token only when someone accepts and books a demo. That is also when you see their name, title, company and email. Offers that are passed on or expire cost nothing.</p></div></div>
  <div class="kpis" style="grid-template-columns:repeat(3,minmax(0,1fr));max-width:720px">
    <div class="card kpi"><div class="muted">Balance</div><div class="n">${t.balance}</div><div class="d muted">tokens</div></div>
    <div class="card kpi"><div class="muted">Held by open offers</div><div class="n">${t.reserved}</div><div class="d muted">for people who haven’t replied</div></div>
    <div class="card kpi"><div class="muted">Available to send</div><div class="n">${t.available}</div><div class="d muted">more offers</div></div>
  </div>
  <div class="card" style="max-width:720px;margin:22px 0;padding:24px;display:flex;flex-direction:column;gap:16px">
    <div><h3 style="font-size:22px">Buy tokens</h3><p class="muted" style="font-size:13px">${money(t.price)} per token. You get ${t.free} free when you start. Paid securely by card through Stripe.</p></div>
    <div class="chips" role="group" aria-label="Number of tokens">${PRESETS.map((n) => `<button type="button" class="chip ${q === n ? 'on' : ''}" data-tqty="${n}" aria-pressed="${q === n}">${n} tokens · ${money(n * t.price)}</button>`).join('')}</div>
    <div style="display:flex;gap:14px;align-items:flex-end;flex-wrap:wrap">
      <div class="field" style="width:140px"><label for="tq">Or choose a number</label><input id="tq" type="number" min="1" max="1000" value="${q}" inputmode="numeric"></div>
      <button class="btn sky" data-act="buytokens" ${ui.tokBusy ? 'disabled' : ''}>${ic('credit-card', 16)} <span id="tqbtn">${ui.tokBusy ? 'Opening checkout…' : `Pay ${money(q * t.price)}`}</span></button>
    </div>
    ${t.canBuy ? '' : '<p class="muted" style="font-size:12.5px">Card payments aren’t switched on for this site yet.</p>'}
  </div>
  <div class="card table" style="max-width:720px">
    <div class="tr th" style="grid-template-columns:1fr 110px 90px 90px;display:grid"><span>Activity</span><span>Date</span><span style="text-align:right">Change</span><span style="text-align:right">Balance</span></div>
    ${t.ledger.length ? t.ledger.map((r) => `<div class="tr" style="grid-template-columns:1fr 110px 90px 90px;display:grid"><span>${esc(label(r))}</span><span class="muted">${when(r.at)}</span>
      <b style="text-align:right;font-weight:600;color:${r.delta < 0 ? 'var(--rose)' : 'var(--green)'}">${r.delta > 0 ? '+' : ''}${r.delta}</b><span style="text-align:right">${r.balance}</span></div>`).join('')
      : '<div class="tr" style="justify-content:center;color:var(--muted);padding:32px">No activity yet.</div>'}
  </div>`;
}
