// Reddit Ads Pixel and LinkedIn Insight Tag. Each is off unless its ID is set in domain.js. Runs only on public pages (sign-in, sign-up, legal), never inside a signed-in account,
// and is skipped when the visitor opted out here or sends a Global Privacy Control / Do Not Track signal.
import { REDDIT_PIXEL_ID, LINKEDIN_PARTNER_ID, LINKEDIN_SIGNUP_CONVERSION_ID } from './domain.js';

const KEY = 'gp_ad_optout';
export const pixelEnabled = () => !!(REDDIT_PIXEL_ID || LINKEDIN_PARTNER_ID);
const signal = () => navigator.globalPrivacyControl === true || navigator.doNotTrack === '1';
export const optedOut = () => { try { return localStorage.getItem(KEY) === '1'; } catch (_) { return false; } };
export const setOptOut = (v) => { try { v ? localStorage.setItem(KEY, '1') : localStorage.removeItem(KEY); } catch (_) {} };
const allowed = () => pixelEnabled() && !optedOut() && !signal();

let started = false;
function start() {
  if (started) return true;
  if (!allowed()) return false;
  try {
   if (REDDIT_PIXEL_ID) {
    !function (w, d) { if (!w.rdt) { const p = w.rdt = function () { p.sendEvent ? p.sendEvent.apply(p, arguments) : p.callQueue.push(arguments); }; p.callQueue = []; const t = d.createElement('script'); t.src = 'https://www.redditstatic.com/ads/pixel.js'; t.async = true; const s = d.getElementsByTagName('script')[0]; s.parentNode.insertBefore(t, s); } }(window, document);
    window.rdt('init', REDDIT_PIXEL_ID, { optOut: false, useDecimalCurrencyValues: true });
   }
  } catch (_) { /* never let tracking break the page */ }
  try {
   if (LINKEDIN_PARTNER_ID) {
    window._linkedin_partner_id = String(LINKEDIN_PARTNER_ID);
    window._linkedin_data_partner_ids = window._linkedin_data_partner_ids || [];
    window._linkedin_data_partner_ids.push(window._linkedin_partner_id);
    if (!window.lintrk) { window.lintrk = function (a, b) { window.lintrk.q.push([a, b]); }; window.lintrk.q = []; const t = document.createElement('script'); t.async = true; t.src = 'https://snap.licdn.com/li.lms-analytics/insight.min.js'; const s = document.getElementsByTagName('script')[0]; s.parentNode.insertBefore(t, s); }
   }
  } catch (_) { /* never let tracking break the page */ }
  started = true; return true;
}

/** Call on public pages only. */
export function trackPage() { if (start() && REDDIT_PIXEL_ID) window.rdt('track', 'PageVisit'); }   // LinkedIn counts the page view itself when its tag loads
/** Call once when an account is created. Sends no personal data. */
export function trackSignUp() {
  if (!start()) return;
  try {
    if (REDDIT_PIXEL_ID) window.rdt('track', 'SignUp');
    if (LINKEDIN_PARTNER_ID && LINKEDIN_SIGNUP_CONVERSION_ID && window.lintrk) window.lintrk('track', { conversion_id: Number(LINKEDIN_SIGNUP_CONVERSION_ID) });
  } catch (_) { /* ignore */ }
}
