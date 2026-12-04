// The filters a team can put on a tier, and the rules for who fits them. Pure functions with no database, shared by the
// browser (live count, tier cards) and the server (who actually matches), so both always agree.
import { INDUSTRIES } from './industries.js';
import { LOCATIONS, inPlace } from './locations.js';

export const FUNCTIONS = ['Accounting', 'Administrative', 'Arts and Design', 'Business Development', 'Community and Social Services', 'Consulting', 'Education', 'Engineering',
  'Entrepreneurship', 'Finance', 'Healthcare Services', 'Human Resources', 'Information Technology', 'Legal', 'Marketing', 'Media and Communication',
  'Military and Protective Services', 'Operations', 'Product Management', 'Program and Project Management', 'Purchasing', 'Quality Assurance', 'Real Estate',
  'Research', 'Sales', 'Customer Success and Support'];

export const SENIORITY = ['In Training', 'Entry Level', 'Mid-Level', 'Senior', 'Strategic', 'Entry Level Manager', 'Experienced Manager', 'Director', 'Vice President', 'CXO', 'Owner / Partner'];

export const HEADCOUNT = ['1-10', '11-50', '51-200', '201-500', '501-1,000', '1,001-5,000', '5,001-10,000', '10,001+'];
// Older sign-ups picked from coarser sizes. They still count, as the range they cover.
const RANGES = { '1-10': [1, 10], '11-50': [11, 50], '51-200': [51, 200], '201-500': [201, 500], '501-1,000': [501, 1000], '1,001-5,000': [1001, 5000], '5,001-10,000': [5001, 10000], '10,001+': [10001, Infinity],
  '1-50': [1, 50], '201-1,000': [201, 1000], '5,000+': [5000, Infinity] };
export const bucketRange = (b) => RANGES[b] || null;
export const bucketOf = (n) => (Number.isFinite(n) && n > 0 ? HEADCOUNT.find((b) => n <= RANGES[b][1]) : null);

export { INDUSTRIES };
export const PLACES = LOCATIONS;

/** The filters, in the order the tier editor shows them. `ie` ones let a team include and exclude values. */
export const FACETS = [
  { group: 'Company', key: 'headcount', label: 'Company headcount', kind: 'chips', list: HEADCOUNT },
  { group: 'Company', key: 'hq', label: 'Company headquarters location', kind: 'ie', list: PLACES, place: true },
  { group: 'Role', key: 'func', label: 'Function', kind: 'ie', list: FUNCTIONS },
  { group: 'Role', key: 'titles', label: 'Current job title', kind: 'text' },
  { group: 'Role', key: 'seniority', label: 'Seniority level', kind: 'ie', list: SENIORITY },
  { group: 'Personal', key: 'geo', label: 'Geography', kind: 'ie', list: PLACES, place: true },
  { group: 'Personal', key: 'industry', label: 'Industry', kind: 'ie', list: INDUSTRIES },
];
export const IE_KEYS = FACETS.filter((f) => f.kind === 'ie').map((f) => f.key);
export const facet = (key) => FACETS.find((f) => f.key === key);

export const emptyFilters = () => ({ headcount: [], hq: { inc: [], exc: [] }, func: { inc: [], exc: [] }, seniority: { inc: [], exc: [] }, geo: { inc: [], exc: [] }, industry: { inc: [], exc: [] } });

const MAX_VALUES = 150;
const canon = {};   // lowercase -> the spelling we store, per list
const canonical = (key, list) => (canon[key] ??= new Map(list.map((v) => [v.toLowerCase(), v])));

/** Make untrusted filters safe: only known values, canonical spelling, no repeats, a value never both included and excluded. */
export function cleanFilters(f) {
  const out = emptyFilters();
  if (!f || typeof f !== 'object') return out;
  const pickAll = (key, list, arr) => {
    const m = canonical(key, list), seen = new Set(), res = [];
    for (const v of Array.isArray(arr) ? arr : []) {
      const c = typeof v === 'string' ? m.get(v.trim().toLowerCase()) : null;
      if (c && !seen.has(c)) { seen.add(c); res.push(c); if (res.length >= MAX_VALUES) break; }
    }
    return res;
  };
  out.headcount = pickAll('headcount', HEADCOUNT, f.headcount);
  for (const k of IE_KEYS) {
    const list = facet(k).list;
    const inc = pickAll(k, list, f[k]?.inc);
    out[k] = { inc, exc: pickAll(k, list, f[k]?.exc).filter((v) => !inc.includes(v)) };
  }
  return out;
}

// ---- Tiers saved before these filters existed used a flat list of chips (`who`). They still work. ----
const OLD_FUNC = { Product: 'Product Management', Engineering: 'Engineering', Sales: 'Sales', Marketing: 'Marketing', Operations: 'Operations', Finance: 'Finance' };
const OLD_SENIORITY = { 'Individual contributor': 'Mid-Level', Manager: 'Experienced Manager', Director: 'Director', VP: 'Vice President', 'C-level': 'CXO' };
const OLD_SIZE = { '1-50': ['1-10', '11-50'], '51-200': ['51-200'], '201-1,000': ['201-500', '501-1,000'], '1,001-5,000': ['1,001-5,000'], '5,000+': ['5,001-10,000', '10,001+'] };
/** Old industry ("vertical") and region chips have no equivalent and are dropped. */
export function filtersFromChips(who) {
  const f = emptyFilters();
  for (const c of Array.isArray(who) ? who : []) {
    if (OLD_FUNC[c]) f.func.inc.push(OLD_FUNC[c]);
    else if (OLD_SENIORITY[c]) f.seniority.inc.push(OLD_SENIORITY[c]);
    else if (OLD_SIZE[c]) f.headcount.push(...OLD_SIZE[c]);
  }
  return cleanFilters(f);
}
/** The filters of a saved tier, whichever way it was saved. */
export const filtersOf = (tier) => (tier?.f ? cleanFilters(tier.f) : filtersFromChips(tier?.who));

export const countFilters = (f) => f.headcount.length + IE_KEYS.reduce((n, k) => n + f[k].inc.length + f[k].exc.length, 0);

/** Short chips for a tier card: [{ text, ex }]. `ex` marks exclusions. */
export function describeFilters(f) {
  const out = [], list = (a) => (a.length > 3 ? `${a.slice(0, 3).join(', ')} +${a.length - 3}` : a.join(', '));
  if (f.headcount.length) out.push({ text: `Headcount: ${list(f.headcount)}`, ex: false });
  for (const k of IE_KEYS) {
    const lab = facet(k).label.replace('Company headquarters location', 'HQ');
    if (f[k].inc.length) out.push({ text: `${lab}: ${list(f[k].inc)}`, ex: false });
    if (f[k].exc.length) out.push({ text: `Not ${lab.toLowerCase().replace('hq', 'HQ')}: ${list(f[k].exc)}`, ex: true });
  }
  return out;
}

// ---- What we know about a person ----
const normInd = (s) => String(s || '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim();
const INDUSTRY_BY_NAME = new Map(INDUSTRIES.map((v) => [normInd(v), v]));
// The data provider still uses some older industry names.
const INDUSTRY_ALIASES = { 'computer software': 'Software Development', internet: 'Technology, Information and Internet', 'hospital and health care': 'Hospitals and Health Care',
  'marketing and advertising': 'Advertising Services', 'management consulting': 'Business Consulting and Services', 'information technology and services': 'IT Services and IT Consulting',
  'computer and network security': 'Computer and Network Security', 'government administration': 'Government Administration', 'higher education': 'Higher Education',
  'online media': 'Online Audio and Video Media', 'mechanical or industrial engineering': 'Mechanical Or Industrial Engineering', 'oil and energy': 'Oil and Gas', 'nonprofit organization management': 'Non-profit Organizations',
  'consumer goods': 'Consumer Goods', 'food and beverages': 'Food and Beverage Services', 'health wellness and fitness': 'Wellness and Fitness Services' };
/** A provider industry name -> our list, or '' when we don't recognise it. */
export function industryOf(s) {
  const n = normInd(s);
  return INDUSTRY_BY_NAME.get(n) || INDUSTRY_ALIASES[n] || '';
}

const titleCase = (s) => String(s || '').trim().replace(/\b([a-z])/g, (m) => m.toUpperCase());
/** A provider headquarters ("san francisco", "california", "united states") -> "San Francisco, California, United States". */
export const placeFrom = (...parts) => parts.map(titleCase).filter(Boolean).join(', ');

/** Where someone sits for matching, from a database row. Blank string/null when unknown. */
export function personAttrs(r) {
  const n = Number.isFinite(r.employees) ? r.employees : null;
  const bucket = bucketOf(n) || r.size_manual || r.size || '';
  return {
    func: r.func || '', seniority: r.seniority || '', geo: r.geography || '',
    hq: r.hq || r.hq_manual || '',
    industry: industryOf(r.industry) || r.industry_manual || '',
    headcount: bucket,
    range: n ? [n, n] : bucketRange(bucket),
  };
}

const overlaps = (a, b) => a && b && a[0] <= b[1] && b[0] <= a[1];
const same = (a, b) => a === b;
/** An include list needs the person's value to be in it; an exclude list only rules out people we know are in it. */
function passes(value, { inc, exc }, test) {
  if (inc.length && !(value && inc.some((x) => test(value, x)))) return false;
  if (exc.length && value && exc.some((x) => test(value, x))) return false;
  return true;
}
/** Every filter must pass. An unknown value never satisfies an include, and never trips an exclude. */
export function fits(a, f) {
  if (f.headcount.length && !f.headcount.some((b) => overlaps(a.range, bucketRange(b)))) return false;
  return passes(a.func, f.func, same) && passes(a.seniority, f.seniority, same) && passes(a.industry, f.industry, same)
    && passes(a.geo, f.geo, inPlace) && passes(a.hq, f.hq, inPlace);
}

/** Where someone is, but no finer than the state: enough for a team to see, not enough to find a person. */
export function regionOf(place) {
  const p = String(place || '').split(',').map((s) => s.trim()).filter(Boolean);
  return p.length >= 3 ? p[1] : p.length === 2 && p[1] === 'United States' ? p[0] : p[p.length - 1] || '';
}

/** "Product Management · Director · 1,001-5,000 · Software Development · California" for the matches table. */
export const describe = (a) => [a.func, a.seniority, a.headcount && `${a.headcount} employees`, a.industry, regionOf(a.geo)].filter(Boolean).join(' · ');
