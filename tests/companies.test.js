import test from 'node:test';
import assert from 'node:assert/strict';
import { industryFor, sizeFor, hqFor, employerFor, shape, searchCompanies, regionalSite } from '../server/companies.js';

test('headcount: exact numbers and the provider ranges map to our buckets', () => {
  assert.equal(sizeFor(250, null), '201-500');
  assert.equal(sizeFor(null, '1-10'), '1-10');
  assert.equal(sizeFor(null, '10-50'), '11-50');
  assert.equal(sizeFor(null, '50-200'), '51-200');
  assert.equal(sizeFor(null, '1k-5k'), '1,001-5,000');
  assert.equal(sizeFor(null, '5k-10k'), '5,001-10,000');
  assert.equal(sizeFor(null, 'over-10k'), '10,001+');
  assert.equal(sizeFor(null, ''), ''); assert.equal(sizeFor(null, 'unknown'), '');
});

test('headquarters only returns places our list knows', () => {
  assert.equal(hqFor('Austin', 'Texas', 'United States'), 'Austin, Texas, United States');
  assert.equal(hqFor('Tinytown', 'Texas', 'United States'), 'Texas, United States');
  assert.equal(hqFor('London', '', 'United Kingdom'), 'London, United Kingdom');
  assert.equal(hqFor('', '', 'Narnia'), '');
});

test('industry maps to a name in our list, or to nothing', () => {
  assert.equal(industryFor('Software Development'), 'Software Development');
  assert.equal(industryFor('computer software'), 'Software Development');
  assert.equal(industryFor('zzzz qqqq'), '');
});

test('"who do you work for" follows the industry, type, size and age', () => {
  assert.equal(employerFor({ industry: 'Hospitals and Health Care', size: '201-500' }), 'Healthcare (hospital, clinic, health system)');
  assert.equal(employerFor({ industry: 'Banking', size: '1,001-5,000' }), 'Financial services (bank, insurance, investing)');
  assert.equal(employerFor({ industry: 'Higher Education', size: '1,001-5,000' }), 'Education (school, college, university)');
  assert.equal(employerFor({ industry: 'Government Administration', size: '501-1,000' }), 'Government or public sector');
  assert.equal(employerFor({ industry: 'Non-profit Organizations', size: '51-200' }), 'Nonprofit (not a school or hospital)');
  assert.equal(employerFor({ industry: 'Software Development', size: '11-50', founded: 2022, now: 2026 }), 'Startup or small business');
  assert.equal(employerFor({ industry: 'Software Development', size: '201-500', founded: 2005, now: 2026 }), 'Technology or software company');
  assert.equal(employerFor({ industry: 'Manufacturing', size: '501-1,000' }), 'Other private company');
  assert.equal(employerFor({ industry: 'Financial Software Technology', size: '501-1,000' }), 'Technology or software company', 'fintech software is not a bank');
});

test('a provider record becomes the form values', () => {
  const s = shape({ about: { name: 'Acme', industry: 'Software Development', totalEmployees: '10-50', yearFounded: 2021, businessType: 'privately-held' },
    domain: { domain: 'https://www.acme.com/' }, locations: { headquarters: { city: { name: 'Austin' }, state: { name: 'Texas' }, country: { name: 'United States' } } } });
  assert.equal(s.name, 'Acme'); assert.equal(s.website, 'acme.com'); assert.equal(s.size, '11-50');
  assert.equal(s.industry, 'Software Development'); assert.equal(s.hq, 'Austin, Texas, United States');
  assert.equal(shape(null), null); assert.equal(shape({ about: {} }), null);
});

test('search: needs a key, sends it as Basic auth, shapes and de-duplicates results, caches by name', async () => {
  const realFetch = globalThis.fetch; let calls = 0, seen = null;
  globalThis.fetch = async (url, opts) => { calls++; seen = { url: String(url), auth: opts.headers.Authorization };
    const co = (n, d) => ({ about: { name: n, industry: 'Software Development', totalEmployees: '50-200' }, domain: { domain: d } });
    return { ok: true, json: async () => ({ companies: [co('Acme', 'acme.com'), co('Acme Inc', 'acme.com'), co('Acme Two', 'acme2.com')] }) }; };
  try {
    delete process.env.COMPANIES_API_KEY;
    assert.deepEqual(await searchCompanies('Acme'), []); assert.equal(calls, 0, 'no key, no request');
    process.env.COMPANIES_API_KEY = 'tok_123';
    assert.deepEqual(await searchCompanies('ab'), [], 'too short');
    const r = await searchCompanies('Acme Search');
    assert.equal(seen.auth, 'Basic tok_123'); assert.match(seen.url, /\/v2\/companies\/by-name\?name=Acme\+Search/); assert.match(seen.url, /countries=us/, 'asks for US companies only');
    assert.deepEqual(r.map((x) => x.website), ['acme.com', 'acme2.com']);
    await searchCompanies('acme search'); assert.equal(calls, 1, 'second search comes from the cache');
  } finally { globalThis.fetch = realFetch; delete process.env.COMPANIES_API_KEY; }
});

test('search is US only: other countries and country-code websites are dropped', async () => {
  const realFetch = globalThis.fetch; process.env.COMPANIES_API_KEY = 'tok';
  const co = (n, d, country) => ({ about: { name: n, industry: 'Software Development', totalEmployees: '50-200' }, domain: { domain: d }, locations: { headquarters: { country: { name: country } } } });
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ companies: [co('Zeta US', 'zeta.com', 'United States'), co('Zeta UK', 'zeta.co.uk', 'United Kingdom'), co('Zeta DE', 'zeta.de', ''), co('Zeta CA', 'zetaca.com', 'Canada'), co('Zeta Unknown', 'zetaio.io', '')] }) });
  try {
    const r = await searchCompanies('Zeta only');
    assert.deepEqual(r.map((x) => x.name), ['Zeta US', 'Zeta Unknown']);
  } finally { globalThis.fetch = realFetch; delete process.env.COMPANIES_API_KEY; }
});

test('regional versions of a site (pt.linkedin.com) are dropped, and subdomains become the main website', async () => {
  assert.equal(regionalSite('pt.linkedin.com'), true); assert.equal(regionalSite('linkedin.com'), false); assert.equal(regionalSite('careers.acme.com'), false);
  assert.equal(shape({ about: { name: 'A' }, domain: { domain: 'careers.acme.com' } }).website, 'acme.com');
  const realFetch = globalThis.fetch; process.env.COMPANIES_API_KEY = 'tok';
  const co = (n, d) => ({ about: { name: n, industry: 'Software Development', totalEmployees: '50-200' }, domain: { domain: d }, locations: { headquarters: { country: { name: 'United States' } } } });
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ companies: [co('LinkedIn Portugal', 'pt.linkedin.com'), co('LinkedIn', 'linkedin.com'), co('Careers Co', 'careers.cosite.com')] }) });
  try { assert.deepEqual((await searchCompanies('Linkedin regional')).map((x) => x.website), ['linkedin.com', 'cosite.com']); }
  finally { globalThis.fetch = realFetch; delete process.env.COMPANIES_API_KEY; }
});
