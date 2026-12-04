// The Companies API (https://www.thecompaniesapi.com): look a company up by name or website and turn the answer into the
// values our sign-up form uses (employer type, industry, headcount range, headquarters). Set COMPANIES_API_KEY to turn it on.
// Every mapper only returns a value our lists accept, or '' when it is not sure, so the form never gets a value it can't show.
import { HEADCOUNT, bucketOf } from '../js/filters.js';
import { INDUSTRIES } from '../js/industries.js';
import { knownLocation } from '../js/locations.js';
import { dom, root, isUS, foreignDomain } from '../js/domain.js';

const BASE = 'https://api.thecompaniesapi.com/v2';
export const companiesKey = () => process.env.COMPANIES_API_KEY || '';
const headers = () => ({ Authorization: `Basic ${companiesKey()}`, Accept: 'application/json' });

const norm = (s) => String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
const STOP = new Set(['and', 'of', 'the', 'services', 'service', 'products', 'product', 'general', 'other', 'activities']);
const toks = (s) => new Set(norm(s).split(' ').filter((w) => w && !STOP.has(w)));

// Common provider wording → the exact name in our list (used only when that name exists in INDUSTRIES).
const ALIASES = [
  [/computer software|software|saas/, 'Software Development'], [/information technology|it services|it consulting/, 'Information Technology & Services'],
  [/internet|online/, 'Technology, Information and Internet'], [/artificial intelligence|machine learning/, 'Artificial Intelligence'],
  [/financial services|fintech|payments/, 'Financial Services'], [/health ?care|medical/, 'Hospitals and Health Care'],
  [/marketing|advertising/, 'Advertising Services'], [/consulting/, 'Business Consulting and Services'],
];

/** The industry from our list that best matches the provider's wording, or ''. */
export function industryFor(...texts) {
  const list = INDUSTRIES;
  for (const t of texts.flat().filter(Boolean)) {
    const n = norm(t);
    const exact = list.find((x) => norm(x) === n);
    if (exact) return exact;
  }
  for (const t of texts.flat().filter(Boolean)) {
    const n = norm(t);
    for (const [re, name] of ALIASES) if (re.test(n) && list.includes(name)) return name;
  }
  let best = '', score = 0;
  for (const t of texts.flat().filter(Boolean)) {
    const a = toks(t);
    if (!a.size) continue;
    for (const x of list) {
      const b = toks(x); let hit = 0;
      for (const w of a) if (b.has(w)) hit++;
      const s = hit / Math.max(a.size, b.size);
      if (s > score) { score = s; best = x; }
    }
  }
  return score >= 0.6 ? best : '';
}

/** Our headcount range from an exact number or the provider's range text such as "10-50", "1k-5k" or "over-10k". */
export function sizeFor(exact, range) {
  if (Number.isFinite(exact) && exact > 0) return bucketOf(exact) || '';
  const m = String(range || '').toLowerCase().replace(/,/g, '').match(/(over|\d+k?)[^0-9a-z]*(\d+k?)?/);
  if (!m) return '';
  const n = (v) => (v == null ? NaN : v.endsWith('k') ? parseInt(v, 10) * 1000 : parseInt(v, 10));
  const upper = m[1] === 'over' ? n(m[2]) + 1 : (m[2] ? n(m[2]) : n(m[1]));
  return Number.isFinite(upper) && upper > 0 ? bucketOf(upper) || '' : '';
}

/** A headquarters our location list knows: "City, State, United States", else the state, else the country, else ''. */
export function hqFor(city, state, country) {
  const c = String(country || '').trim(), us = /^(united states( of america)?|usa|us)$/i.test(c) ? 'United States' : c;
  const tries = us === 'United States'
    ? [`${city}, ${state}, United States`, `${state}, United States`, 'United States']
    : [`${city}, ${us}`, us];
  return tries.find((t) => !/^(, |undefined)/.test(t) && knownLocation(t)) || '';
}

/** Which "Who do you work for?" choice fits. Prefers the safer, non-excluded answer unless the data clearly says otherwise. */
export function employerFor({ industry, industries, businessType, size, founded, now = new Date().getFullYear() }) {
  const text = norm([industry, ...(industries || [])].join(' '));
  const bt = norm(businessType);
  if (/government|public sector|military|armed forces/.test(bt + ' ' + text)) return 'Government or public sector';
  if (/educat|school|universit|college/.test(bt) || /higher education|primary and secondary|education administration|e learning providers/.test(text)) return 'Education (school, college, university)';
  if (/hospital|health ?care|medical practice|mental health|clinic|public health/.test(text)) return 'Healthcare (hospital, clinic, health system)';
  if (/^(banking|insurance|investment|capital markets|credit|financial services)|\b(banking|insurance carriers)\b/.test(text) && !/software|technology/.test(text)) return 'Financial services (bank, insurance, investing)';
  if (/non ?profit/.test(bt) || /non ?profit|philanthropic|civic and social/.test(text)) return 'Nonprofit (not a school or hospital)';
  const small = ['1-10', '11-50'].includes(size), mid = size === '51-200';
  if (small || (mid && Number.isFinite(founded) && now - founded <= 12)) return 'Startup or small business';
  if (/software|information technology|it services|internet|technology|saas|artificial intelligence|data infrastructure|computer/.test(text)) return 'Technology or software company';
  return 'Other private company';
}

// A first label like "pt." in pt.linkedin.com is a country or language version of a company's site, not a US company's own website.
const REGIONAL = new Set('pt br uk fr de es it nl se no dk fi pl ru jp cn kr in au nz ca mx ar cl co za ie ch at be tr gr il sg hk tw id th vn ph my ae sa eg ng ke cz hu ro ua pk bd'.split(' '));
export const regionalSite = (host) => { const p = String(host || '').split('.'); return p.length > 2 && REGIONAL.has(p[0]); };

/** One provider record → the plain object the sign-up form uses. */
export function shape(c) {
  if (!c || typeof c !== 'object') return null;
  const about = c.about || {}, hq = c.locations?.headquarters || {};
  const name = about.name || (typeof c.name === 'string' ? c.name : '');
  const host = dom((c.domain && c.domain.domain) || (typeof c.domain === 'string' ? c.domain : ''));
  const regional = regionalSite(host), domain = host ? root(host) : '';   // the website is the company's main domain, not a subdomain
  if (!name) return null;
  const exact = Number.isFinite(about.totalEmployeesExact) ? about.totalEmployeesExact : null;
  const size = sizeFor(exact, about.totalEmployees);
  const industries = Array.isArray(about.industries) ? about.industries : [];
  const founded = Number.isInteger(about.yearFounded) ? about.yearFounded : null;
  return {
    name, website: domain || '', regional, size,
    industry: industryFor(about.industry, industries),
    hq: hqFor(hq.city?.name, hq.state?.name, hq.country?.name),
    employer: employerFor({ industry: about.industry, industries, businessType: about.businessType, size, founded }),
    rawIndustry: about.industry || industries[0] || '', employees: exact, founded,
    orgType: about.businessType || null, linkedin: c.socials?.linkedin?.url || c.socials?.linkedin || null,
    country: hq.country?.name || null,
  };
}

const cache = new Map();   // normalized name → { at, items }. Names repeat a lot, and every provider call costs a credit.
const TTL = 7 * 864e5, MAX = 500;

/** Up to 5 US companies matching a name, shaped for the form. Returns [] when there is no key, no match or the provider is down. */
export async function searchCompanies(name) {
  const key = norm(name);
  if (!companiesKey() || key.length < 3) return [];
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.items;
  try {
    const r = await fetch(`${BASE}/companies/by-name?${new URLSearchParams({ name: String(name).trim().slice(0, 100), size: '10', countries: 'us' })}`,
      { headers: headers(), signal: AbortSignal.timeout(6000) });
    if (!r.ok) { console.error('company search failed', r.status); return []; }
    const j = await r.json();
    const seen = new Set();
    // GiftsPitch is US-only: the request asks for US companies, and anything with a non-US headquarters or country-code website is dropped too.
    const items = (Array.isArray(j.companies) ? j.companies : []).map(shape)
      .filter((x) => x && !x.regional && isUS(x.country) && !foreignDomain(x.website) && (!x.website || !seen.has(x.website) && seen.add(x.website))).slice(0, 5);
    if (cache.size >= MAX) cache.delete(cache.keys().next().value);
    cache.set(key, { at: Date.now(), items });
    return items;
  } catch (e) { console.error('company search error', e.message); return []; }
}

/** One company by website, for the background lookup that fills our cache table. null = unreachable, { found: false } = unknown. */
export async function companyByDomain(domain) {
  if (!companiesKey() || !domain) return null;
  try {
    const r = await fetch(`${BASE}/companies/${encodeURIComponent(domain)}`, { headers: headers(), signal: AbortSignal.timeout(8000) });
    if (r.status === 404) return { found: false };
    if (!r.ok) { console.error('company lookup failed', r.status); return null; }
    const s = shape(await r.json());
    return s ? { found: true, ...s } : { found: false };
  } catch (e) { console.error('company lookup error', e.message); return null; }
}
