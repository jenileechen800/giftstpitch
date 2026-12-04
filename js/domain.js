// Email/website domain matching. Shared by the browser and the server (server/index.js imports it),
// so the live hint in the sign-up form and the server's decision always agree.

export const FREE_EMAIL = /@(gmail|googlemail|yahoo|outlook|hotmail|live|msn|icloud|me|proton|protonmail|aol|gmx|mail)\./i;
export const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

// Domains anyone can get a subdomain on: matching these proves nothing.
const SHARED = new Set(['github.io', 'vercel.app', 'netlify.app', 'herokuapp.com', 'pages.dev', 'wixsite.com',
  'blogspot.com', 'wordpress.com', 'notion.site', 'webflow.io', 'framer.app', 'carrd.co', 'my.id', 'repl.co', 'replit.app']);
const SLD = new Set(['co', 'com', 'org', 'net', 'ac', 'gov', 'edu']);

/** "https://www.Northwind.com/about" -> "northwind.com" */
export const dom = (s) => String(s || '').trim().toLowerCase()
  .replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').split(/[/?#:]/)[0];

/** Registrable domain: "sales.northwind.co.uk" -> "northwind.co.uk" (small built-in list, not the full public-suffix list). */
export const root = (d) => {
  const p = d.split('.');
  return p.length > 2 && SLD.has(p[p.length - 2]) && p[p.length - 1].length === 2 ? p.slice(-3).join('.') : p.slice(-2).join('.');
};

export const emailDomain = (email) => dom(String(email || '').split('@')[1] || '');
export const validDomain = (d) => /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/.test(d);

/** True when the email's domain belongs to the same company website. Anything else goes to manual review. */
export function domainMatches(email, site) {
  const e = emailDomain(email), w = dom(site);
  if (!validDomain(e) || !validDomain(w)) return false;
  const r = root(e);
  return r === root(w) && !SHARED.has(r);
}

/** Company review states: verified (auto), pending (manual review), approved (admin), rejected (admin). */
export const canSend = (account) => !!account?.verified && ['verified', 'approved'].includes(account?.company?.status);

/* ---------- who we do not accept (US-only launch; no government, healthcare, finance or education) ---------- */
export const EXCLUDED_MSG = 'GiftsPitch is not available to government, healthcare, financial-services or education organizations. If we got this wrong, email support@giftspitch.com.';
export const NON_US_DOMAIN_MSG = 'GiftsPitch is only available in the United States for now. Use a US work email and company website.';
export const US_ONLY_MSG = 'GiftsPitch is only available in the United States for now.';
/** The "who do you work for" choices. `no` marks the types we cannot accept. */
export const EMPLOYER_TYPES = [
  ['Technology or software company', false], ['Other private company', false], ['Startup or small business', false], ['Nonprofit (not a school or hospital)', false],
  ['Government or public sector', true], ['Healthcare (hospital, clinic, health system)', true], ['Financial services (bank, insurance, investing)', true], ['Education (school, college, university)', true]];
export const employerBlocked = (label) => !!EMPLOYER_TYPES.find((x) => x[0] === label)?.[1];
/** True for email or website domains of government, military, education, hospital/health and bank organizations. A best-effort screen: the employer question is the second check. */
export function restrictedDomain(value) {
  const d = emailDomain(String(value).includes('@') ? value : '@' + dom(value)) || dom(value);
  if (!d) return false;
  if (/\.(gov|mil|edu|health)$/.test(d) || /\.(gov|edu|ac|mil)\.[a-z]{2}$/.test(d)) return true;
  if (/\.(k12|state|cc|lib)\.[a-z]{2}\.us$/.test(d)) return true;
  return /(hospital|health|medical|clinic|medcenter|bank|creditunion|university|college)/.test(root(d).split('.')[0]);
}
/** Country-code endings that US companies commonly use like .com, so they are allowed. Every other two-letter ending except .us is another country. */
const GENERIC_CC = new Set(['us', 'io', 'ai', 'co', 'me', 'tv', 'fm', 'ly', 'gg', 'sh', 'so', 'to', 'cc', 'ws']);
export const foreignDomain = (value) => {
  const d = emailDomain(String(value).includes('@') ? value : '@' + dom(value)) || dom(value), tld = d.split('.').pop();
  return /^[a-z]{2}$/.test(tld) && !GENERIC_CC.has(tld);
};
/** The reason a domain is not accepted, or '' when it is fine. */
export const domainProblem = (value) => (restrictedDomain(value) ? EXCLUDED_MSG : foreignDomain(value) ? NON_US_DOMAIN_MSG : '');
export const isUS = (c) => !String(c || '').trim() || /^(us|usa|u\.s\.a?\.?|united states( of america)?)$/i.test(String(c).trim());

/** "(555) 123-4567" -> "+15551234567". Accepts US numbers or full +country numbers; null if it isn't a plausible number. */
export function normalizePhone(s) {
  const raw = String(s || '').trim(), digits = raw.replace(/\D/g, '');
  if (raw.startsWith('+')) return digits.length === 11 && digits[0] === '1' ? '+' + digits : null;   // US/Canada (+1) numbers only
  if (digits.length === 10) return '+1' + digits;
  if (digits.length === 11 && digits[0] === '1') return '+' + digits;
  return null;
}

/** People can see offers and book demos under the same rule: verified email and a verified/approved company. */
export const canBook = canSend;

/** A tier's job titles as a clean list. Accepts a list, or an older comma-separated string. Max 20, each up to 80 characters, no repeats. */
export function titleList(v) {
  const raw = Array.isArray(v) ? v : String(v || '').split(',');
  const seen = new Set(), out = [];
  for (const x of raw) {
    const t = String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (t && !seen.has(t.toLowerCase())) { seen.add(t.toLowerCase()); out.push(t); }
    if (out.length >= 20) break;
  }
  return out;
}

/** Job-title keywords: any one title may match; within one, every word must appear. ["product manager", "pm"] finds "Senior Product Manager" and "PM". Also takes a comma-separated string (the matches search box). Empty matches everyone. */
export const titleMatch = (role, q) => {
  const phrases = titleList(q).map((p) => p.toLowerCase().split(/\s+/).filter(Boolean)).filter((w) => w.length);
  if (!phrases.length) return true;
  const r = String(role || '').toLowerCase();
  return phrases.some((words) => words.every((w) => r.includes(w)));
};

/** Text-message offers are switched off for now. Set to true (and set the TWILIO_* secrets) to bring back the sign-up toggle, the profile
    settings, the server's texting and the text-message wording in the Terms and Privacy pages. */
export const TEXTS_ENABLED = false;

/** Reddit Ads Pixel ID (looks like "a2_xxxxxxxx"). Leave empty to keep the pixel off. When set, the pixel loads only on public pages and respects opt-outs. */
export const REDDIT_PIXEL_ID = 'a2_k3qrsity35ic';
/** LinkedIn Insight Tag. Paste your Partner ID (digits only, from LinkedIn Campaign Manager > Analyze > Insight Tag) to turn it on. */
export const LINKEDIN_PARTNER_ID = '10503548';
/** Optional: the Conversion ID of your "sign up" conversion (Campaign Manager > Analyze > Conversions > event-specific). Leave blank to skip. */
export const LINKEDIN_SIGNUP_CONVERSION_ID = '30783452';
