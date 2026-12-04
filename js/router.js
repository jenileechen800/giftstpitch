import { session, account } from './store.js';

export const ROUTES = {
  people: ['login', 'signup', 'verify', 'company', 'offers', 'history', 'profile'],
  teams: ['login', 'signup', 'verify', 'company', 'overview', 'tiers', 'matches', 'sent', 'tokens'],
  admin: ['login', 'reviews'],   // staff console at #/admin, separate sign-in
  legal: ['terms', 'privacy', 'about', 'team', 'contact'],   // public pages, no sign-in
};
const HOME = { people: 'offers', teams: 'overview', admin: 'reviews' };
const PUBLIC = ['login', 'signup'];

/** Parse location.hash into { side, page }, redirecting as the sign-in, verification and company state require. */
export function current() {
  const [, side = 'people', page = ''] = location.hash.split('/');
  const s = ROUTES[side] ? side : 'people';
  if (s === 'legal') return { side: s, page: ROUTES.legal.includes(page) ? page : 'terms' };
  if (s === 'admin') return { side: s, page: session.admin ? 'reviews' : 'login' };
  let p = ROUTES[s].includes(page) ? page : HOME[s];
  if (!session[s]) return { side: s, page: PUBLIC.includes(p) ? p : 'login' };
  if (PUBLIC.includes(p)) p = HOME[s];
  if (!account.verified) return { side: s, page: 'verify' };        // email must be verified first
  if (p === 'verify') p = HOME[s];
  if (!account.company) p = 'company';                                // both sides need company details
  return { side: s, page: p };
}

export function go(side, page) {
  const target = `#/${side}/${page ?? HOME[side]}`;
  if (location.hash === target) window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = target;
}

export const home = (side) => HOME[side];
