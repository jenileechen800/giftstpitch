// Small HTML-string helpers shared by every view.

export const esc = (s) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const ic = (name, size) =>
  `<i class="ti ti-${name}" aria-hidden="true"${size ? ` style="font-size:${size}px"` : ''}></i>`;

/** "Good morning" / "Good afternoon" / "Good evening" for the viewer's own clock (so their time zone). */
export const greeting = (d = new Date()) => { const h = d.getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };

/** A gift photo is only ever a small JPEG we made ourselves, so anything else is ignored. */
export const photoSrc = (s) => (typeof s === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(s) ? s : '');

export const money = (n) => '$' + Number(n || 0).toLocaleString();

export const logo = `<div class="logo"><svg class="lmark" viewBox="0 0 120 120" width="34" height="34" aria-hidden="true"><g fill="none" stroke="#4BA3E3" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"><rect x="22" y="56" width="76" height="50" rx="8"/><rect x="14" y="38" width="92" height="18" rx="6"/><path d="M60 38V106"/><path d="M60 38C48 16 28 24 38 36C44 42 54 40 60 38Z"/><path d="M60 38C72 16 92 24 82 36C76 42 66 40 60 38Z"/></g><path d="M98 6L101 15L110 18L101 21L98 30L95 21L86 18L95 15Z" fill="#E4624A"/></svg><span class="lname">Gifts<em>Pitch</em></span></div>`;

const AV = ['#E2F0FB:#1F6FAE', '#ECE7FE:#7A5AF8', '#DCEFE2:#2F7A4F', '#F7EACB:#9A6A12', '#FBE4EC:#C2416B'];
export function av(name, size) {
  const [b, f] = AV[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % AV.length].split(':');
  const initials = name.split(' ').map((w) => w[0]).join('').slice(0, 2);
  return `<div class="av" style="background:${b};color:${f}${size ? `;width:${size}px;height:${size}px` : ''}">${esc(initials)}</div>`;
}

export const expiry = (d) => d <= 3
  ? `<span class="pill r">${ic('flame', 13)} ${d} days left</span>`
  : `<span class="pill">Expires in ${d < 14 ? d + ' days' : Math.round(d / 7) + ' weeks'}</span>`;

export const acceptRate = ([sent, booked]) => (sent ? Math.round((booked / sent) * 100) + '%' : '—');

let toastTimer;
/** Bottom toast; pass `undo` to show an Undo button. `rerender` is called after undo. */
export function toast(msg, undo, rerender) {
  document.querySelector('.toast')?.remove();
  clearTimeout(toastTimer);
  const t = document.createElement('div');
  t.className = 'toast';
  t.setAttribute('role', 'status');
  t.innerHTML = ic('circle-check') + `<span>${esc(msg)}</span>` + (undo ? '<button>Undo</button>' : '');
  if (undo) t.querySelector('button').onclick = () => { undo(); t.remove(); rerender?.(); };
  document.body.appendChild(t);
  toastTimer = setTimeout(() => t.remove(), 3500);
}

export const socialLinks = `<span class="social"><a href="https://www.linkedin.com/company/giftspitch/" target="_blank" rel="noopener" aria-label="GiftsPitch on LinkedIn" title="LinkedIn"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M20.45 20.45h-3.56v-5.57c0-1.33-.03-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z"/></svg></a><a href="mailto:support@giftspitch.com" aria-label="Email GiftsPitch support" title="support@giftspitch.com"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="4.5" width="19" height="15" rx="3"/><path d="M3 7l9 6.5L21 7"/></svg></a></span>`;
