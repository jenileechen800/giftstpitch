// Company lookup (headcount, industry, revenue, type) from People Data Labs. https://docs.peopledatalabs.com
// Set COMPANIES_API_KEY (The Companies API, preferred) or PDL_API_KEY to turn it on (the free plan covers 100 companies a month). Results are cached in company_profiles
// by website, so each company is looked up once. Without a key nothing is looked up and people pick their
// company size and industry themselves.

const KEY = process.env.PDL_API_KEY || '';

import { bucketOf, placeFrom } from '../js/filters.js';
import { companiesKey, companyByDomain } from './companies.js';
export const sizeBucket = (n) => bucketOf(n);

// The provider's industries are far finer than our six verticals; first match wins.
const VERTICALS = [
  ['Fintech', /financ|bank|insur|capital markets|investment|payments|fintech|venture capital/],
  ['Healthcare', /health|hospital|pharma|biotech|medical|clinic/],
  ['SaaS', /software|internet|information technology|computer|cloud|saas|it services|data|cyber/],
  ['Media', /media|publishing|broadcast|entertainment|newspaper|music|film|gaming|advertising/],
  ['Retail', /retail|consumer|e-?commerce|apparel|fashion|food|beverage|cosmetic|supermarket|wholesale/],
  ['Manufacturing', /manufactur|machinery|automotive|electrical|semiconductor|industrial|chemical|aerospace|aviation|construction|mining|oil|energy/],
];
export const verticalOf = (industry) => { const s = String(industry || '').toLowerCase(); return s ? (VERTICALS.find(([, re]) => re.test(s))?.[0] ?? null) : null; };

/** Ask the provider about one website. Returns a plain object, { found: false } when unknown, or null when it could not be reached. */
export async function lookup(domain) {
  if (companiesKey()) {   // The Companies API is the preferred provider
    const d = await companyByDomain(domain);
    if (!d || !d.found) return d;
    return { found: true, name: d.name, employees: d.employees, size: d.size || null, industry: d.rawIndustry || null, vertical: verticalOf(d.rawIndustry),
      revenue: null, org_type: d.orgType, founded: d.founded, linkedin: d.linkedin, country: d.country, hq: d.hq || null };
  }
  if (!KEY) return null;
  try {
    const r = await fetch(`https://api.peopledatalabs.com/v5/company/enrich?website=${encodeURIComponent(domain)}&min_likelihood=6`,
      { headers: { 'X-Api-Key': KEY, Accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
    if (r.status === 404) return { found: false };
    if (!r.ok) { console.error('company lookup failed', r.status); return null; }
    const j = await r.json();
    const n = Number.isFinite(j.employee_count) ? j.employee_count : null;
    return {
      found: true, name: j.display_name || j.name || null, employees: n, size: sizeBucket(n), industry: j.industry || null,
      vertical: verticalOf(j.industry), revenue: j.inferred_revenue || null, org_type: j.type || null,
      founded: Number.isInteger(j.founded) ? j.founded : null, linkedin: j.linkedin_url || null, country: j.location?.country || null,
      hq: placeFrom(j.location?.locality, j.location?.region, j.location?.country) || null,
    };
  } catch (e) { console.error('company lookup error', e.message); return null; }
}

/** Cached lookup: fresh rows are reused (90 days if found, 7 days if not). Never throws. */
export async function enrich(pool, domain) {
  try {
    if (!domain) return;
    const c = (await pool.query('SELECT found, fetched_at FROM company_profiles WHERE domain=$1', [domain])).rows[0];
    const age = c ? (Date.now() - new Date(c.fetched_at).getTime()) / 864e5 : Infinity;
    if (c && age < (c.found ? 90 : 7)) return;
    const d = await lookup(domain);
    if (!d) return; // no key or provider down: try again next time
    await pool.query(
      `INSERT INTO company_profiles(domain,found,name,employees,size,industry,vertical,revenue,org_type,founded,linkedin,country,hq,fetched_at)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,now())
       ON CONFLICT (domain) DO UPDATE SET found=$2,name=$3,employees=$4,size=$5,industry=$6,vertical=$7,revenue=$8,org_type=$9,founded=$10,linkedin=$11,country=$12,hq=$13,fetched_at=now()`,
      [domain, d.found, d.name ?? null, d.employees ?? null, d.size ?? null, d.industry ?? null, d.vertical ?? null, d.revenue ?? null, d.org_type ?? null, d.founded ?? null, d.linkedin ?? null, d.country ?? null, d.hq ?? null]);
  } catch (e) { console.error('enrich failed', e.message); }
}
