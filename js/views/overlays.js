import { db, ui } from '../store.js';
import { MAX_GIFTS } from '../data.js';
import { filtersHtml } from './picker.js';
import { ic, esc, photoSrc } from '../ui.js';

const shipLine = (o) => {
  const a = db.me.address || {};
  return a.line1 && a.city
    ? `Your ${esc(o.item)} ships to ${esc([a.line1, a.city, a.region].filter(Boolean).join(', '))} within 3 days of the call.`
    : `Add a shipping address in <a href="#/people/profile" style="color:var(--sky-d);font-weight:500">your profile</a> so your ${esc(o.item)} can ship after the call.`;
};

export function bookModal() {
  if (ui.accepted) {   // after accepting: the team's booking link
    const { co, url } = ui.accepted, link = /^https:\/\//.test(url || '') ? url : '';
    return `<div class="scrim" data-close><div class="modal" role="dialog" aria-modal="true" aria-labelledby="bk-title">
      <div class="mtop"><div style="flex:1"><div class="muted" style="font-size:13px">${esc(co)}</div><h2 id="bk-title" style="font-size:26px">Offer accepted. Now pick a time.</h2></div>
        <button class="btn ghost icon" data-close aria-label="Close">${ic('x')}</button></div>
      <div class="mbody">
        ${link ? `<p>Choose a time that works for you on ${esc(co)}'s calendar. We also emailed you this link.</p>
          <p style="margin-top:16px"><a class="btn sky" href="${esc(link)}" target="_blank" rel="noopener noreferrer">${ic('calendar', 16)} Pick a time</a></p>`
          : `<p>${esc(co)} will send you a time to meet.</p>`}
        <p class="muted" style="font-size:13px;margin-top:20px;display:flex;gap:8px">${ic('truck', 16)} Your gift ships after the demo.</p>
      </div>
      <div class="mfoot"><span></span><button class="btn line" data-close>Done</button></div></div></div>`;
  }
  const o = db.offers.find((x) => x.id === ui.booking);
  if (!o) return '';
  return `<div class="scrim" data-close><div class="modal" role="dialog" aria-modal="true" aria-labelledby="bk-title">
    <div class="mtop"><div class="thumb" style="background:${o.bg};color:${o.fg};width:56px;height:56px;overflow:hidden">${photoSrc(o.photo) ? `<img src="${photoSrc(o.photo)}" alt="" style="width:100%;height:100%;object-fit:cover">` : ic(o.ic)}</div>
      <div style="flex:1"><div class="muted" style="font-size:13px">${esc(o.co)} · ${o.min} min video call</div><h2 id="bk-title" style="font-size:26px">Accept this offer?</h2></div>
      <button class="btn ghost icon" data-close aria-label="Close">${ic('x')}</button></div>
    <div class="mbody">
      <p>${esc(o.co)} offers you <b>${esc(o.item)}</b> for a ${o.min}-minute product demo. If you accept, you'll get their booking link to choose a time.</p>
      <p class="muted" style="font-size:13px;margin-top:16px;display:flex;gap:8px">${ic('user', 16)} When you accept, this team will see your name, job title, company and email.</p>
      <p class="muted" style="font-size:13px;margin-top:10px;display:flex;gap:8px">${ic('truck', 16)} ${shipLine(o)}</p>
    </div>
    <div class="mfoot"><span></span>
      <div style="display:flex;gap:8px"><button class="btn line" data-close>Not now</button><button class="btn sky" data-confirm="${o.id}">Accept and get booking link</button></div></div>
  </div></div>`;
}

export function tierDrawer() {
  if (ui.editTier === null) return '';
  const d = ui.draft, i = ui.editTier, existing = !!db.tiers[i];
  return `<div class="drawer-scrim" data-close></div>
  <aside class="drawer" role="dialog" aria-modal="true" aria-labelledby="td-title">
    <header><div><div class="eyebrow">Tier ${i + 1}</div><h2 id="td-title" style="font-size:26px">${existing ? 'Edit tier' : 'New tier'}</h2></div><button class="btn ghost icon" data-close aria-label="Close">${ic('x', 20)}</button></header>
    <div class="dbody">
      <div class="livereach">${ic('users', 22)}<div style="flex:1"><b id="reachn">${ui.reachN ?? '…'}</b> <span class="muted">people match right now</span></div><span class="muted" style="font-size:12px">Updates as you edit</span></div>
      <div class="field"><label for="td-name">Tier name</label><input id="td-name" data-draft="name" value="${esc(d.name)}"></div>
      ${filtersHtml(d)}
      <div><h4>${ic('gift', 16)} Gifts <span class="muted" style="font-weight:400;font-size:12px">· pick which one to send each time</span></h4>
        <div style="display:flex;flex-direction:column;gap:10px">${d.gifts.map((g, n) => `<div style="display:flex;gap:12px;align-items:center">
          <label class="photoup thumb" style="background:${g.bg};color:${g.fg}" title="${photoSrc(g.photo) ? 'Change photo' : 'Add a photo'}">${photoSrc(g.photo) ? `<img src="${photoSrc(g.photo)}" alt="Photo of gift ${n + 1}">` : ic(g.ic || 'gift', 24)}<span class="cam">${ic('camera', 12)}</span>
            <input type="file" accept="image/*" data-gphoto="${n}" style="position:absolute;opacity:0;inset:0;width:100%;height:100%;cursor:pointer" aria-label="${photoSrc(g.photo) ? 'Change' : 'Add'} photo for gift ${n + 1}"></label>
          <div class="field" style="flex:1"><label for="td-gift-${n}" style="position:absolute;left:-9999px">Gift ${n + 1} name</label><input id="td-gift-${n}" data-draft="giftName" data-gi="${n}" value="${esc(g.name)}" placeholder="Gift name"></div>
          <div class="field" style="width:110px"><label for="td-val-${n}" style="position:absolute;left:-9999px">Gift ${n + 1} value in dollars</label><div class="money"><span aria-hidden="true">$</span><input id="td-val-${n}" data-draft="giftVal" data-gi="${n}" type="number" min="0" step="1" inputmode="numeric" placeholder="0" value="${g.val === '' || g.val == null ? '' : g.val}"></div></div>
          ${photoSrc(g.photo) ? `<button class="btn ghost icon" data-rmphoto="${n}" aria-label="Remove photo of gift ${n + 1}" title="Remove photo">${ic('photo-off', 16)}</button>` : ''}${d.gifts.length > 1 ? `<button class="btn ghost icon" data-rmgift="${n}" aria-label="Remove gift ${n + 1}" title="Remove gift">${ic('trash', 16)}</button>` : ''}</div>`).join('')}</div>
        ${d.gifts.length < MAX_GIFTS ? `<button class="btn line sm" style="margin-top:12px" data-addgift>${ic('plus', 15)} Add another gift</button>` : ''}
      </div>
    </div>
    <footer>${existing && i === db.tiers.length - 1 ? `<button class="btn ghost sm" style="color:var(--rose)" data-rmtier>${ic('trash', 15)} Remove tier</button>` : ''}<span style="flex:1"></span><button class="btn line" data-close>Cancel</button><button class="btn dark" data-savetier ${d.name.trim() ? '' : 'disabled'}>Save tier</button></footer>
  </aside>`;
}
