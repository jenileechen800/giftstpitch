import express from 'express';
import pg from 'pg';
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { domainMatches, FREE_EMAIL, EXCLUDED_MSG, US_ONLY_MSG, EMPLOYER_TYPES, employerBlocked, titleMatch, titleList, restrictedDomain, foreignDomain, domainProblem, isUS, TEXTS_ENABLED, EMAIL_RE, dom, validDomain, root as rootDomain, emailDomain, normalizePhone } from '../js/domain.js';
import { sendMail, sendSms as sendSmsReal, validTwilioSignature, STOP_WORDS } from './notify.js';
import { canSend } from '../js/domain.js';
import { blank, TIER_COLORS, giftsOf } from '../js/data.js';
import { enrich } from './enrich.js';
import { searchCompanies, companiesKey } from './companies.js';
import { filtersOf, cleanFilters, countFilters, personAttrs, fits, describe, regionOf, bucketOf, industryOf, FUNCTIONS, SENIORITY, HEADCOUNT, INDUSTRIES } from '../js/filters.js';
import { knownLocation, knownUSLocation } from '../js/locations.js';

const scrypt = promisify(crypto.scrypt);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORTALS = ['people', 'teams'];   // the two user-facing portals
const SIDES = [...PORTALS, 'admin'];  // admin console has its own cookie and sign-in
const DAYS30 = 30 * 24 * 3600 * 1000;
const PORT = process.env.PORT || 3000;
// Used in links inside emails and texts. Set PUBLIC_URL in production, e.g. https://giftspitch.yourname.replit.app
const BASE = (process.env.PUBLIC_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
// Emails allowed to review companies, e.g. ADMIN_EMAILS="you@yourco.com,partner@yourco.com"
const ADMINS = new Set((process.env.ADMIN_EMAILS || '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean));

if (!process.env.DATABASE_URL) { console.error('DATABASE_URL is not set.'); process.exit(1); }
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
await pool.query(readFileSync(path.join(root, 'server/schema.sql'), 'utf8'));
// Early versions saved two sample tiers into every new account. Clear them (only the untouched sample pair).
await pool.query(`UPDATE app_state SET data = jsonb_set(data, '{tiers}', '[]'::jsonb)
  WHERE data #>> '{tiers,0,name}' = 'Product leaders' AND data #>> '{tiers,0,gift,name}' = 'Sony WH-1000XM6'
    AND data #>> '{tiers,1,name}' = 'Hands-on PMs' AND data #>> '{tiers,1,gift,name}' = 'Blue Bottle box + Yeti tumbler'`);

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
async function hashPw(pw) {
  const salt = crypto.randomBytes(16);
  return `${salt.toString('hex')}:${(await scrypt(pw, salt, 64)).toString('hex')}`;
}
async function checkPw(pw, stored) {
  const [salt, hash] = stored.split(':');
  const got = await scrypt(pw, Buffer.from(salt, 'hex'), 64);
  return crypto.timingSafeEqual(got, Buffer.from(hash, 'hex'));
}
const cookies = (req) => Object.fromEntries((req.headers.cookie || '').split(/;\s*/).filter(Boolean).map((c) => [c.slice(0, c.indexOf('=')), decodeURIComponent(c.slice(c.indexOf('=') + 1))]));
const cookieName = (side) => `gs_${side}`;
const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';

/** Which portals this browser is signed into, and as whom. */
async function who(req) {
  const c = cookies(req); const out = {}; const users = {}; let userId = null;
  for (const side of PORTALS) {
    if (!c[cookieName(side)]) continue;
    const r = await pool.query('SELECT user_id FROM sessions WHERE token_hash=$1 AND side=$2 AND expires_at>now()', [sha(c[cookieName(side)]), side]);
    if (r.rows[0]) { out[side] = true; users[side] = r.rows[0].user_id; userId = r.rows[0].user_id; }
  }
  // The browser says which portal it is showing (X-Side). Someone signed into both accounts then gets that portal's data.
  const want = String(req.headers['x-side'] || '');
  if (PORTALS.includes(want)) userId = users[want] ?? null;
  return { session: { people: !!out.people, teams: !!out.teams, admin: !!(await adminSession(req)) }, userId, users };
}

/** The admin console's own session: { userId, email } when signed in as an admin (ADMIN_EMAILS, verified email), else null. */
async function adminSession(req) {
  const t = cookies(req)[cookieName('admin')];
  if (!t) return null;
  const r = (await pool.query(
    `SELECT s.user_id, u.email, u.email_verified_at FROM sessions s JOIN users u ON u.id=s.user_id
     WHERE s.token_hash=$1 AND s.side='admin' AND s.expires_at>now()`, [sha(t)])).rows[0];
  return r && r.email_verified_at && ADMINS.has(r.email) ? { userId: r.user_id, email: r.email } : null;
}

/** Save a shipping address (every part optional; blank clears it). */
const saveAddress = (userId, a) => pool.query(
  'UPDATE profiles SET addr_line1=$2, addr_line2=$3, addr_city=$4, addr_region=$5, addr_postal=$6, addr_country=$7 WHERE user_id=$1',
  [userId, str(a.line1, 120), str(a.line2, 120), str(a.city, 80), str(a.region, 80), str(a.postal, 20), str(a.country, 80)]);

const SAME_PERSON = 'You already have a GiftsPitch account. Sign in instead, or use "Forgot?" to reset your password.';
/** Why this sign-up looks like someone who already has an account on this side, or '' when it does not. */
async function findDuplicate(side, { email, phone, name, site }) {
  const alias = (col) => `regexp_replace(lower(${col}), '\\+[^@]*@', '@')`;
  if ((await pool.query(`SELECT 1 FROM users WHERE side=$1 AND ${alias('email')} = ${alias('$2::text')} LIMIT 1`, [side, email])).rowCount) return SAME_PERSON;
  if (side !== 'people') return '';       // several people at one company may each run a Teams account
  if (phone && (await pool.query('SELECT 1 FROM profiles p JOIN users u ON u.id=p.user_id WHERE u.side=$1 AND p.phone=$2 LIMIT 1', [side, phone])).rowCount)
    return 'That mobile number is already on a GiftsPitch account. Sign in instead.';
  if (name && site && (await pool.query("SELECT 1 FROM profiles p JOIN users u ON u.id=p.user_id JOIN companies c ON c.user_id=u.id WHERE u.side=$1 AND lower(trim(p.name))=lower(trim($2)) AND c.domain=$3 LIMIT 1", [side, name, site])).rowCount) return SAME_PERSON;
  return '';
}

/** One shared workspace per company. Finds the existing Teams workspace for this website or email domain (matching on the main domain,
    so a subdomain can't open a second one). Rejected companies don't hold a claim. `emailMatch` is true when the email is on that
    company's own domain, which is what lets a teammate join it. Returns null when the company has no workspace yet. */
async function findWorkspace(site, email, exceptUserId = 0) {
  const mineEmail = rootDomain(emailDomain(email));
  const mine = [rootDomain(site), mineEmail].filter(Boolean);
  for (const d of new Set(mine)) {
    const rows = (await pool.query(
      `SELECT c.user_id, c.name, c.domain, split_part(u.email,'@',2) AS edom FROM companies c JOIN users u ON u.id=c.user_id
       WHERE u.side='teams' AND c.kind='team' AND c.status <> 'rejected' AND u.id <> $2 AND (c.domain = $1 OR c.domain LIKE '%.' || $1 OR split_part(u.email,'@',2) = $1 OR split_part(u.email,'@',2) LIKE '%.' || $1)
       ORDER BY c.user_id`, [d, exceptUserId])).rows;
    const hit = rows.find((r) => rootDomain(r.domain) === d || rootDomain(r.edom) === d);
    if (hit) {
      const roots = [rootDomain(hit.domain), rootDomain(hit.edom)];
      return { ownerId: hit.user_id, name: hit.name, domain: rootDomain(hit.domain) || d, emailMatch: !!mineEmail && roots.includes(mineEmail) };
    }
  }
  return null;
}
const CLAIMED = (d) => `${d} already has a GiftsPitch company workspace. To join it, sign up with your own @${d} work email. Teammates share one workspace.`;

/** Whose data a Teams user works on. Teammates who joined a workspace and verified their email share the owner's tiers, tokens,
    offers and company details; everyone else (and every People account) uses their own id. */
async function dataId(userId, q = pool) {
  const r = (await q.query('SELECT CASE WHEN email_verified_at IS NOT NULL AND workspace_id IS NOT NULL THEN workspace_id ELSE id END AS w FROM users WHERE id=$1', [userId])).rows[0];
  return r ? r.w : userId;
}

/** Delete an account and everything tied to it. Offers it sent that nobody booked are withdrawn; booked demos stay in the recipient's history. */
async function eraseUser(userId) {
  // The owner of a shared workspace leaving hands it (company, tiers, tokens, offers) to the longest-standing verified teammate.
  const heir = (await pool.query('SELECT id FROM users WHERE workspace_id=$1 AND email_verified_at IS NOT NULL ORDER BY id LIMIT 1', [userId])).rows[0];
  if (heir) {
    const h = heir.id, client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('DELETE FROM app_state WHERE user_id=$1', [h]);
      for (const sql of ['UPDATE app_state SET user_id=$2 WHERE user_id=$1', 'UPDATE companies SET user_id=$2 WHERE user_id=$1', 'UPDATE token_ledger SET user_id=$2 WHERE user_id=$1', 'UPDATE offers SET from_user=$2 WHERE from_user=$1'])
        await client.query(sql, [userId, h]);
      await client.query('UPDATE users SET workspace_id=NULL WHERE id=$1', [h]);
      await client.query('UPDATE users SET workspace_id=$2 WHERE workspace_id=$1', [userId, h]);
      await client.query('COMMIT');
    } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; } finally { client.release(); }
  } else {
    await pool.query("DELETE FROM offers WHERE from_user=$1 AND status<>'booked'", [userId]);
    await pool.query('UPDATE users SET workspace_id=NULL WHERE workspace_id=$1', [userId]);   // unverified teammates start their own
  }
  await pool.query('DELETE FROM users WHERE id=$1', [userId]);
}

/** A value from a fixed list of choices; anything else keeps the old value ('' clears it). */
const pick = (list, v, old) => (v === '' || list.includes(v) ? v : (old ?? ''));
/** A place from the lists (US-only for where a person is based, anywhere for a headquarters); blank clears it; anything else keeps the old value. */
const pickUS = (v, old) => (v === '' || knownUSLocation(v) ? v : (old ?? ''));
const pickPlace = (v, old) => (v === '' || knownLocation(v) ? v : (old ?? ''));
const str = (v, n) => String(v ?? '').trim().slice(0, n);
const nameFromEmail = (e) => e.split('@')[0].split(/[._-]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ') || 'New user';

/** Profile (profiles table + login email), creating the row on first use. */
async function getMe(userId) {
  const q = `SELECT p.name,p.role,p.company,p.email_offers,p.alt_email,p.text_offers,p.phone,p.paused,p.prefs,p.func,p.seniority,p.geography,p.size_manual,p.industry_manual,p.hq_manual,p.addr_line1,p.addr_line2,p.addr_city,p.addr_region,p.addr_postal,p.addr_country,u.email,
    cp.size AS co_size, cp.hq AS co_hq, cp.industry AS co_industry, cp.employees AS co_employees
    FROM users u LEFT JOIN profiles p ON p.user_id=u.id LEFT JOIN companies c ON c.user_id=COALESCE(u.workspace_id,u.id) LEFT JOIN company_profiles cp ON cp.domain=c.domain AND cp.found WHERE u.id=$1`;
  let row = (await pool.query(q, [userId])).rows[0];
  if (row.name === null) {
    await pool.query('INSERT INTO profiles(user_id,name) VALUES($1,$2) ON CONFLICT DO NOTHING', [userId, nameFromEmail(row.email)]);
    row = (await pool.query(q, [userId])).rows[0];
  }
  return { name: row.name, role: row.role, company: row.company, email: row.email, emailOffers: row.email_offers, altEmail: row.alt_email || '', textOffers: row.text_offers, phone: row.phone, paused: row.paused, prefs: row.prefs,
    address: { line1: row.addr_line1, line2: row.addr_line2, city: row.addr_city, region: row.addr_region, postal: row.addr_postal, country: row.addr_country },
    func: row.func, seniority: row.seniority, geography: row.geography, sizeManual: row.size_manual, industryManual: row.industry_manual, hqManual: row.hq_manual,
    // what we looked up about their company (empty when unknown): shown in Profile, with a manual fallback
    companyInfo: { size: row.co_employees ? (bucketOf(row.co_employees) || '') : (row.co_size || ''), industry: industryOf(row.co_industry), rawIndustry: row.co_industry || '', hq: row.co_hq || '', employees: row.co_employees || null } };
}

/** Verification + company review state for the signed-in user. A teammate sees their workspace's company, plus the teammates list. */
async function account(userId) {
  const u = (await pool.query('SELECT email, email_verified_at, workspace_id FROM users WHERE id=$1', [userId])).rows[0];
  const cid = u.workspace_id ?? userId;
  const c = (await pool.query('SELECT name,website,domain,status,review_note,invites,kind,booking_url FROM companies WHERE user_id=$1', [cid])).rows[0];
  const verified = !!u.email_verified_at;
  let team = null;
  if (verified && c?.kind === 'team') {
    const rows = (await pool.query(
      `SELECT u.id, u.email, p.name, p.role FROM users u LEFT JOIN profiles p ON p.user_id=u.id
       WHERE u.email_verified_at IS NOT NULL AND (u.id=$1 OR u.workspace_id=$1) ORDER BY (u.id=$1) DESC, u.id`, [cid])).rows;
    team = { owner: cid === userId, members: rows.map((r) => ({ name: r.name || '', email: r.email, role: r.role || '', owner: r.id === cid, you: r.id === userId })) };
  }
  return {
    email: u.email, verified, admin: verified && ADMINS.has(u.email), team,
    company: c ? { name: c.name, website: c.website, domain: c.domain, status: c.status, note: c.review_note, invites: c.invites, kind: c.kind, bookingUrl: c.booking_url || '' } : null,
  };
}

/** A scheduling link must be a full https address (Calendly, Cal.com, Google Calendar...). Returns the cleaned link, '' for none, or null when invalid. */
const cleanBookingUrl = (v) => {
  const s = String(v ?? '').trim();
  if (!s) return '';
  try { const u = new URL(s); return u.protocol === 'https:' && u.hostname.includes('.') && s.length <= 300 ? u.href : null; } catch { return null; }
};

/** Texting is off while TEXTS_ENABLED is false (js/domain.js): nothing is sent and no one can opt in. */
const sendSms = (...a) => (TEXTS_ENABLED ? sendSmsReal(...a) : Promise.resolve('skipped'));
const TEXT_OPT_IN = "GiftsPitch: you're subscribed to new-offer texts. Msg & data rates may apply. Reply STOP to unsubscribe, HELP for help.";

/** Tell the user one of their offers arrived, by email and/or text per their settings. Returns what happened per channel. */
/** Footer for notice emails: where to turn them off, and our mailing address (set MAIL_ADDRESS in the environment). */
const mailFooter = (side) => `\n\n--\nGiftsPitch${process.env.MAIL_ADDRESS ? `, ${process.env.MAIL_ADDRESS}` : ''}\nLinkedIn: https://www.linkedin.com/company/giftspitch/ · Support: support@giftspitch.com\nDon't want these emails? Turn them off any time: ${BASE}/#/${side === 'teams' ? 'teams/company' : 'people/profile'}`;

async function notifyOffer(userId, { company, item }) {
  const r = (await pool.query(
    'SELECT u.email,u.email_verified_at,c.status AS company_status,p.name,p.paused,p.email_offers,p.alt_email,p.text_offers,p.phone FROM users u JOIN profiles p ON p.user_id=u.id LEFT JOIN companies c ON c.user_id=u.id WHERE u.id=$1', [userId])).rows[0];
  const out = { email: 'skipped', text: 'skipped', paused: false };
  if (!r || !r.email_verified_at || !['verified', 'approved'].includes(r.company_status)) return out; // no offers until the company is checked
  if (r.paused) return { ...out, paused: true };
  const first = r.name.split(' ')[0], link = `${BASE}/#/people/offers`;
  if (r.email_offers) {
    const subject = `${company} sent you a gift offer`, text = `Hi ${first},\n\n${company} would like to send you ${item} in exchange for a short demo.\n\nSee the offer: ${link}\n\nYou can turn these emails off any time in your profile.${mailFooter('people')}`;
    out.email = await sendMail(r.email, subject, text);
    if (r.alt_email) sendMail(r.alt_email, subject, text).catch((e) => console.error('mail failed', e));   // their extra, non-work address
  }
  if (r.text_offers && r.phone) out.text = await sendSms(r.phone, `GiftsPitch: ${company} offered you ${item} for a short demo. ${link} Reply STOP to opt out.`);
  return out;
}

/** One-time invite emails after the inviter verifies. Only addresses on the inviter's own company domain, max 10. */
async function sendInvites(userId) {
  const c = (await pool.query(
    'SELECT c.name,c.invites,c.invites_sent_at,u.email,p.name AS inviter FROM companies c JOIN users u ON u.id=c.user_id JOIN profiles p ON p.user_id=c.user_id WHERE c.user_id=$1', [userId])).rows[0];
  if (!c || c.invites_sent_at || !c.invites) return;
  await pool.query('UPDATE companies SET invites_sent_at=now() WHERE user_id=$1', [userId]); // mark first so it can never double-send
  const mine = rootDomain(emailDomain(c.email));
  const list = c.invites.split(',').map((s) => s.trim()).filter((e) => e && e !== c.email && rootDomain(emailDomain(e)) === mine).slice(0, 10);
  for (const to of list) {
    await sendMail(to, `${c.inviter} invited you to ${c.name} on GiftsPitch`,
      `${c.inviter} (${c.email}) invited you to join ${c.name} on GiftsPitch, where teams send gifts in exchange for product demos.\n\nSign up with this work email address and you'll join ${c.name}'s shared workspace: the same gift tiers, demo tokens and offers.\n\nCreate your account: ${BASE}/#/teams/signup\n\nIf you weren't expecting this, you can ignore this email.`);
  }
}

/** Create and email a 6-digit code (valid 10 minutes). Returns {wait:true} if one was sent under 30s ago. */
async function issueCode(userId, email) {
  const r = (await pool.query('SELECT sent_at FROM email_codes WHERE user_id=$1', [userId])).rows[0];
  if (r && Date.now() - new Date(r.sent_at).getTime() < 30000) return { wait: true };
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  await pool.query(
    `INSERT INTO email_codes(user_id,code_hash,expires_at,attempts,sent_at) VALUES($1,$2,now()+interval '10 minutes',0,now())
     ON CONFLICT (user_id) DO UPDATE SET code_hash=$2, expires_at=now()+interval '10 minutes', attempts=0, sent_at=now()`,
    [userId, sha(`${userId}:${code}`)]);
  await sendMail(email, 'Your GiftsPitch verification code', `Your verification code is ${code}. It expires in 10 minutes. If you didn't sign up, ignore this email.`);
  return {};
}

async function startSession(res, userId, side) {
  const token = crypto.randomBytes(32).toString('hex');
  await pool.query('INSERT INTO sessions(token_hash,user_id,side,expires_at) VALUES($1,$2,$3,$4)', [sha(token), userId, side, new Date(Date.now() + DAYS30)]);
  res.setHeader('Set-Cookie', `${cookieName(side)}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${DAYS30 / 1000}${secure}`);
}

/** Company status after a (re)submission: domain match -> verified, otherwise manual review. */
const statusFor = (email, website) => (domainMatches(email, website) ? 'verified' : 'pending');

/** Emails every admin when a company needs a manual check (its website doesn't match the person's work email).
 *  Sent only once the sign-up's email is verified, so typos and abandoned sign-ups never ping anyone. */
async function notifyAdmins(userId) {
  if (!ADMINS.size) return;
  const r = (await pool.query('SELECT c.name,c.website,c.kind,c.status,u.email,u.email_verified_at,p.name AS person,p.role FROM companies c JOIN users u ON u.id=c.user_id LEFT JOIN profiles p ON p.user_id=c.user_id WHERE c.user_id=$1', [userId])).rows[0];
  if (!r || r.status !== 'pending' || !r.email_verified_at) return;
  const text = `A ${r.kind === 'team' ? 'team' : 'person'} needs to be verified.\n\nCompany: ${r.name}\nWebsite: ${r.website}\nName: ${r.person || ''}${r.role ? `, ${r.role}` : ''}\nEmail: ${r.email}\n\nTheir work email doesn't match the company website. Review it here: ${BASE}/#/admin`;
  for (const to of ADMINS) sendMail(to, `New ${r.kind === 'team' ? 'team' : 'person'} to verify: ${r.name}`, text).catch((e) => console.error('admin notice failed', e));
}

/** People who fit at least one of this team's tiers and can be offered a gift right now. Each carries the tiers they fit. */
async function poolFor(userId, tiers) {
  if (!tiers.length) return [];
  const mine = (await pool.query('SELECT domain FROM companies WHERE user_id=$1', [userId])).rows[0];
  const myRoot = mine ? rootDomain(mine.domain) : '';
  const rows = (await pool.query(
    `SELECT u.id,u.email,p.name,p.role,p.company,p.func,p.seniority,p.geography,p.size_manual,p.industry_manual,p.hq_manual,c.domain,cp.size,cp.employees,cp.industry,cp.hq
     FROM users u JOIN profiles p ON p.user_id=u.id JOIN companies c ON c.user_id=u.id AND c.kind='person'
     LEFT JOIN company_profiles cp ON cp.domain=c.domain AND cp.found
     WHERE u.email_verified_at IS NOT NULL AND c.status IN ('verified','approved') AND NOT p.paused AND u.id<>$1
       AND NOT EXISTS (SELECT 1 FROM offers o WHERE o.from_user=$1 AND o.to_user=u.id)
     ORDER BY u.id LIMIT 2000`, [userId])).rows;
  const out = [], filterSets = tiers.map(filtersOf);
  for (const r of rows) {
    if (restrictedDomain(r.email) || restrictedDomain(r.domain) || foreignDomain(r.email) || foreignDomain(r.domain)) continue; // never match government, healthcare, finance or education
    if (myRoot && rootDomain(r.domain) === myRoot) continue;          // never gift your own colleagues
    const a = personAttrs(r);
    const tiersFit = filterSets.map((f, i) => (fits(a, f) && titleMatch(r.role, tiers[i].titles) ? i + 1 : 0)).filter(Boolean);
    if (tiersFit.length) out.push({ id: r.id, n: `Match ${matchCode(userId, r.id)}`, t: [a.seniority, a.func].filter(Boolean).join(' · ') || 'Match', c: [a.headcount && `${a.headcount} employees`, a.industry].filter(Boolean).join(' · ') || '—', tier: tiersFit[0], tiers: tiersFit, s: 100, attrs: describe(a), _role: r.role });
  }
  return out;
}

const shortDate = (d) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const OFFER_DAYS = 14; // an offer expires if nobody responds

// ---- Demo tokens ----
const TOKEN_PRICE = 10, FREE_TOKENS = 10, MAX_BUY = 1000;   // US$ per token, welcome tokens, most a single checkout can add
const STRIPE_KEY = (process.env.STRIPE_SECRET_KEY || '').trim();
const STRIPE_WEBHOOK_SECRET = (process.env.STRIPE_WEBHOOK_SECRET || '').trim();
// Stripe Managed Payments needs a product tax code on every line item. Default: SaaS, business use. Override with STRIPE_TAX_CODE.
const STRIPE_TAX_CODE = (process.env.STRIPE_TAX_CODE || 'txcd_10103001').trim();
// Set STRIPE_MANAGED_PAYMENTS=off to charge as your own business instead of through Stripe Managed Payments.
const STRIPE_MANAGED_OFF = /^(off|false|0|no)$/i.test((process.env.STRIPE_MANAGED_PAYMENTS || '').trim());

const tokenBalance = async (q, userId) => Number((await q.query('SELECT COALESCE(SUM(delta),0) AS n FROM token_ledger WHERE user_id=$1', [userId])).rows[0].n);
/** Add or remove tokens once per (user, reason, ref). Resolves to true if it was recorded, false if it had already been. */
async function addTokens(q, userId, delta, reason, ref, note) {
  const r = await q.query('INSERT INTO token_ledger(user_id,delta,reason,ref,note) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING id', [userId, delta, reason, String(ref), note || '']);
  return !!r.rows[0];
}
/** A team's balance, how many are spoken for by open offers, and recent activity. */
async function tokenInfo(userId) {
  const balance = await tokenBalance(pool, userId);
  const reserved = Number((await pool.query("SELECT count(*) AS n FROM offers WHERE from_user=$1 AND status='open' AND created_at > now() - make_interval(days => $2)", [userId, OFFER_DAYS])).rows[0].n);
  const ledger = (await pool.query('SELECT delta, reason, note, created_at, SUM(delta) OVER (ORDER BY id) AS bal FROM token_ledger WHERE user_id=$1 ORDER BY id DESC LIMIT 50', [userId])).rows
    .map((r) => ({ delta: r.delta, reason: r.reason, note: r.note, at: r.created_at, balance: Number(r.bal) }));
  return { balance, reserved, available: Math.max(0, balance - reserved), ledger, price: TOKEN_PRICE, free: FREE_TOKENS, canBuy: !!STRIPE_KEY };
}
/** What a team may see about a person before they book: no name, title, company or email. */
const matchCode = (teamId, personId) => crypto.createHash('sha256').update(`${teamId}:${personId}`).digest('hex').slice(0, 4).toUpperCase();

/** Fill in the parts of a user's state the server owns: their offers and history (people), and matches, sent gifts and spend (teams). */
async function liveState(userId, acct, data) {
  const out = { ...data, live: true };
  const tiers = Array.isArray(data.tiers) ? data.tiers : [];
  const got = (await pool.query(
    `SELECT o.*, COALESCE(NULLIF(o.booking_url,''), c.booking_url, '') AS link FROM offers o LEFT JOIN companies c ON c.user_id=o.from_user
     WHERE o.to_user=$1 AND (o.status='booked' OR (o.status='open' AND o.created_at > now() - make_interval(days => $2))) ORDER BY o.created_at DESC`, [userId, OFFER_DAYS])).rows;
  out.offers = got.filter((o) => o.status === 'open').map((o) => ({
    id: o.id, co: o.company, coC: TIER_COLORS[(o.tier - 1) % TIER_COLORS.length], item: o.item, val: o.val, min: o.minutes,
    days: Math.max(1, Math.ceil(OFFER_DAYS - (Date.now() - new Date(o.created_at)) / 864e5)), ic: o.ic, bg: o.bg, fg: o.fg, photo: o.photo || '', why: o.why }));
  out.history = got.filter((o) => o.status === 'booked').sort((a, b) => new Date(b.responded_at) - new Date(a.responded_at))
    .map((o) => ({ id: o.id, co: o.company, item: o.item, val: o.val, date: `Accepted ${shortDate(o.responded_at)}`, url: o.link, step: o.received_at ? 3 : o.shipped_at ? 2 : 0, ic: o.ic, bg: o.bg, fg: o.fg }));
  const sent = (await pool.query(
    `SELECT o.*, p.name, p.role, p.company AS pco, p.func, p.seniority FROM offers o JOIN profiles p ON p.user_id=o.to_user WHERE o.from_user=$1 ORDER BY o.created_at DESC LIMIT 500`, [userId])).rows;
  // A person's identity is only revealed once they have booked (and a token was used).
  out.sent = sent.map((o) => ({ id: o.id, shipped: !!o.shipped_at, got: !!o.received_at, who: o.status === 'booked' ? o.name : `Match ${matchCode(userId, o.to_user)}`, role: o.status === 'booked' ? `${o.role} · ${o.pco}` : [o.seniority, o.func].filter(Boolean).join(' · '), gift: o.item, t: o.tier, date: shortDate(o.created_at), at: o.created_at, bookedFor: o.status === 'booked' ? `Accepted ${shortDate(o.responded_at)}` : '', st: o.status === 'booked' ? (o.shipped_at ? 3 : 2) : o.status === 'passed' ? 0 : 1,
    label: o.status === 'booked' ? (o.received_at ? `Received · ${shortDate(o.received_at)}` : o.shipped_at ? `Gift sent · ${shortDate(o.shipped_at)}` : `Accepted · ${shortDate(o.responded_at)}`) : o.status === 'passed' ? 'Declined' : 'Awaiting reply' }));
  const matchesNow = await poolFor(userId, tiers);
  out.tiers = tiers.map((t, i) => ({ ...t, f: filtersOf(t), who: [], gifts: giftsOf(t), gift: undefined, reach: matchesNow.filter((p) => p.tiers.includes(i + 1)).length, perf: [sent.filter((o) => o.tier === i + 1).length, sent.filter((o) => o.tier === i + 1 && o.status === 'booked').length] }));
  const month = new Date(); month.setDate(1); month.setHours(0, 0, 0, 0);
  out.budget = { limit: data.budget?.limit ?? 3000, used: sent.filter((o) => o.status !== 'passed' && new Date(o.created_at) >= month).reduce((a, o) => a + o.val, 0) };
  out.pool = canSend(acct) ? matchesNow.map(({ _role, ...p }) => p) : [];   // job titles stay on the server until someone accepts
  out.tokens = await tokenInfo(userId);   // only meaningful for teams; people never see it
  return out;
}

const app = express();
app.set('trust proxy', 1);   // behind Replit's proxy: req.ip is the visitor, not the proxy (used by the lookup limit)
app.use(express.json({ limit: '5mb',   // tiers can carry small gift photos
  verify: (req, _res, buf) => { if (req.originalUrl === '/api/stripe/webhook') req.rawBody = buf; } }));   // Stripe's signature needs the exact bytes
const wrap = (fn) => (req, res) => fn(req, res).catch((e) => { console.error(e); res.status(500).json({ error: 'Server error' }); });

app.get('/api/state', wrap(async (req, res) => {
  const { session, userId } = await who(req);
  if (!userId) return res.json({ session, db: null, me: null, account: null });
  const me = await getMe(userId);
  const did = await dataId(userId);   // a teammate sees the workspace's data
  const row = (await pool.query('SELECT data FROM app_state WHERE user_id=$1', [did])).rows[0];
  const acct = await account(userId);
  res.json({ session, db: await liveState(did, acct, row?.data ?? blank()), me, account: acct });
}));

app.put('/api/state', wrap(async (req, res) => {
  const { userId } = await who(req);
  if (!userId) return res.status(401).json({ error: 'Not signed in' });
  if (!req.body || typeof req.body.db !== 'object') return res.status(400).json({ error: 'Bad body' });
  // Offers, history, sent gifts, matches and spend are owned by the server (see liveState), so they are never saved from the browser.
  const { me, offers: _o, history: _h, sent: _s, pool: _p, live: _l, tokens: _t, ...rest } = req.body.db;
  if (me && typeof me === 'object') {
    const prev = await getMe(userId); // also makes sure the profile row exists
    const typed = str(me.phone, 30);
    const phone = typed === '' ? '' : (normalizePhone(typed) || prev.phone);
    const textOn = TEXTS_ENABLED && !!me.textOffers && !!phone; // texts need a valid number
    await pool.query(
      'UPDATE profiles SET name=$2, role=$3, company=$4, email_offers=$5, paused=$6, prefs=$7, text_offers=$8, phone=$9, func=$10, seniority=$11, geography=$12, size_manual=$13, industry_manual=$14, hq_manual=$15, updated_at=now() WHERE user_id=$1',
      [userId, str(me.name, 120) || 'New user', str(me.role, 120), str(me.company, 120), !!me.emailOffers, !!me.paused,
        me.prefs && typeof me.prefs === 'object' ? me.prefs : {}, textOn, phone,
        pick(FUNCTIONS, me.func, prev.func), pick(SENIORITY, me.seniority, prev.seniority), pickUS(me.geography, prev.geography),
        pick(HEADCOUNT, me.sizeManual, prev.sizeManual), pick(INDUSTRIES, me.industryManual, prev.industryManual), pickPlace(me.hqManual, prev.hqManual)]);
    if (me.address && typeof me.address === 'object') {
      if (!isUS(me.address.country)) return res.status(400).json({ error: US_ONLY_MSG });
      await saveAddress(userId, me.address);
    }
    // Confirm opt-in by text when texts are newly turned on or the number changed (verified accounts only).
    if (textOn && (!prev.textOffers || prev.phone !== phone) && (await account(userId)).verified) {
      sendSms(phone, TEXT_OPT_IN).catch((e) => console.error('sms failed', e));
    }
  }
  await pool.query(
    `INSERT INTO app_state(user_id,data) VALUES($1,$2)
     ON CONFLICT (user_id) DO UPDATE SET data=$2, updated_at=now()`, [await dataId(userId), rest]);
  res.json({ ok: true });
}));

// Save profile: login email, role, company and (optionally) a new password.
app.post('/api/profile', wrap(async (req, res) => {
  const { userId } = await who(req);
  if (!userId) return res.status(401).json({ error: 'Not signed in' });
  const { role, company, email, password } = req.body || {};
  const b0 = req.body || {};
  const typedPhone = req.body?.phone === undefined ? null : str(req.body.phone, 30);
  const phone = typedPhone ? normalizePhone(typedPhone) : typedPhone; // null = leave as is, '' = clear
  const e = str(email, 254).toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return res.status(400).json({ error: 'Enter a valid work email.' });
  if (password && String(password).length < 8) return res.status(400).json({ error: 'Use at least 8 characters.' });
  if (typedPhone && !phone) return res.status(400).json({ error: 'Enter a valid mobile number.' });
  const before = await getMe(userId);
  const alt = b0.altEmail === undefined ? null : str(b0.altEmail, 254).toLowerCase();   // null = leave as is, '' = clear
  if (alt && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(alt)) return res.status(400).json({ error: 'Enter a valid additional email, or leave it blank.' });
  if (alt && alt === e) return res.status(400).json({ error: 'Your additional email should be different from your work email.' });
  const cur = (await pool.query('SELECT email FROM users WHERE id=$1', [userId])).rows[0].email;
  const changed = e !== cur;
  const wsId = (await pool.query('SELECT workspace_id FROM users WHERE id=$1', [userId])).rows[0].workspace_id;
  const ws = wsId ? (await pool.query('SELECT c.name, c.domain, split_part(u.email,\'@\',2) AS edom FROM companies c JOIN users u ON u.id=c.user_id WHERE c.user_id=$1', [wsId])).rows[0] : null;
  if (changed && ws && ![rootDomain(ws.domain), rootDomain(ws.edom)].includes(rootDomain(emailDomain(e)))) return res.status(400).json({ error: `Your email must stay on your company's domain (${rootDomain(ws.domain)}) so you keep access to the shared workspace.` });
  if (changed && FREE_EMAIL.test(e)) return res.status(400).json({ error: 'Use your work email, not a personal one.' });
  if (changed && domainProblem(e)) return res.status(400).json({ error: domainProblem(e) });
  if (changed && (await pool.query("SELECT 1 FROM users WHERE id<>$1 AND side=(SELECT side FROM users WHERE id=$1) AND regexp_replace(lower(email), '\\+[^@]*@', '@') = regexp_replace($2::text, '\\+[^@]*@', '@')", [userId, e])).rowCount) return res.status(409).json({ error: 'That email is already in use.' });
  try { await pool.query('UPDATE users SET email=$2, email_verified_at = CASE WHEN $3 THEN NULL ELSE email_verified_at END WHERE id=$1', [userId, e, changed]); }
  catch (err) { if (err.code === '23505') return res.status(409).json({ error: 'That email is already in use.' }); throw err; }
  if (changed) {
    // A new email must be verified again, and the company's domain check is redone (a rejected company stays rejected).
    const c = (await pool.query('SELECT website,status FROM companies WHERE user_id=$1', [userId])).rows[0];
    if (c && c.status !== 'rejected') {
      await pool.query('UPDATE companies SET status=$2, review_note=NULL, reviewed_by=NULL, reviewed_at=NULL WHERE user_id=$1', [userId, statusFor(e, c.website)]);
    }
    await issueCode(userId, e);
  }
  await pool.query('UPDATE profiles SET role=$2, company=$3, updated_at=now() WHERE user_id=$1', [userId, str(role, 120), ws ? ws.name : str(company, 120)]);
  const b = req.body || {};
  if (b.address && typeof b.address === 'object') await saveAddress(userId, b.address);
  await pool.query('UPDATE profiles SET func=$2, seniority=$3, geography=$4, size_manual=$5, industry_manual=$6, hq_manual=$7 WHERE user_id=$1',
    [userId, pick(FUNCTIONS, b.func, before.func), pick(SENIORITY, b.seniority, before.seniority), pickUS(b.geography, before.geography),
      pick(HEADCOUNT, b.sizeManual, before.sizeManual), pick(INDUSTRIES, b.industryManual, before.industryManual), pickPlace(b.hqManual, before.hqManual)]);
  if (str(company, 120) && !ws) await pool.query('UPDATE companies SET name=$2 WHERE user_id=$1', [userId, str(company, 120)]);
  if (alt !== null) await pool.query('UPDATE profiles SET alt_email=$2 WHERE user_id=$1', [userId, alt]);
  if (phone !== null) {
    await pool.query('UPDATE profiles SET phone=$2, text_offers = (text_offers AND $2 <> \'\') WHERE user_id=$1', [userId, phone]);
    if (phone && before.textOffers && phone !== before.phone && !changed) sendSms(phone, TEXT_OPT_IN).catch((e) => console.error('sms failed', e));
  }
  if (password) {
    await pool.query('UPDATE users SET pw_hash=$2 WHERE id=$1', [userId, await hashPw(String(password))]);
    // Sign out other devices; keep this browser's sessions.
    const keep = Object.values(cookies(req)).map(sha);
    await pool.query('DELETE FROM sessions WHERE user_id=$1 AND NOT (token_hash = ANY($2))', [userId, keep]);
  }
  res.json({ me: await getMe(userId), account: await account(userId) });
}));

// ---- Google sign-in (Google Identity Services). Set GOOGLE_CLIENT_ID to turn it on. ----
const GOOGLE_CLIENT_ID = (process.env.GOOGLE_CLIENT_ID || '').trim();
// Which version of the code is running, so a stale server is easy to spot: open /api/version in the browser.
app.get('/api/version', (req, res) => res.json({ build: 'filters-v2', seniorityOptions: SENIORITY, functionOptions: FUNCTIONS.length, industries: INDUSTRIES.length }));
app.get('/api/config', (req, res) => res.json({ googleClientId: GOOGLE_CLIENT_ID }));

/** Check a Google ID token with Google and return the verified { email, name }, or null. */
async function googleProfile(credential) {
  if (!GOOGLE_CLIENT_ID || typeof credential !== 'string' || credential.length < 20 || credential.length > 4096) return null;
  try {
    const r = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
    if (!r.ok) return null;
    const t = await r.json();
    if (t.aud !== GOOGLE_CLIENT_ID || !['accounts.google.com', 'https://accounts.google.com'].includes(t.iss)) return null;
    if (String(t.email_verified) !== 'true' || !t.email || Number(t.exp) * 1000 < Date.now()) return null;
    return { email: String(t.email).toLowerCase(), name: str(t.name || '', 120) };
  } catch { return null; }
}

// Sign in with Google. Existing account: signed in. No account yet: the client finishes sign-up with the profile we return.
app.post('/api/google', wrap(async (req, res) => {
  const side = req.body?.side;
  if (!PORTALS.includes(side)) return res.status(400).json({ error: 'Bad request' });
  if (!GOOGLE_CLIENT_ID) return res.status(503).json({ error: 'Google sign-in is not set up yet.' });
  const g = await googleProfile(req.body?.credential);
  if (!g) return res.status(401).json({ error: 'Google sign-in failed. Try again.' });
  const u = (await pool.query('SELECT id FROM users WHERE email=$1 AND side=$2', [g.email, side])).rows[0];
  if (!u) return res.json({ signup: true, email: g.email, name: g.name });
  await pool.query('UPDATE users SET email_verified_at=COALESCE(email_verified_at, now()) WHERE id=$1', [u.id]);
  await startSession(res, u.id, side);
  res.json({ account: await account(u.id) });
}));

// Forgot password: emails a 6-digit code (15 minutes, 5 tries). Answers the same whether or not the email has an account.
app.post('/api/password/forgot', wrap(async (req, res) => {
  const { side, email } = req.body || {};
  if (tooMany(`forgot:${req.ip}`, 8, 3600e3)) return WAIT(res, 60);
  noteHit(`forgot:${req.ip}`);
  const e = String(email || '').trim().toLowerCase();
  if (!PORTALS.includes(side) || !EMAIL_RE.test(e)) return res.status(400).json({ error: 'Enter a valid email address.' });
  const u = (await pool.query('SELECT id FROM users WHERE email=$1 AND side=$2', [e, side])).rows[0];
  if (u) {
    const r = (await pool.query('SELECT sent_at FROM password_resets WHERE user_id=$1', [u.id])).rows[0];
    if (!r || Date.now() - new Date(r.sent_at).getTime() >= 30000) {
      const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
      await pool.query(
        `INSERT INTO password_resets(user_id,code_hash,expires_at,attempts,sent_at) VALUES($1,$2,now()+interval '15 minutes',0,now())
         ON CONFLICT (user_id) DO UPDATE SET code_hash=$2, expires_at=now()+interval '15 minutes', attempts=0, sent_at=now()`,
        [u.id, sha(`reset:${u.id}:${code}`)]);
      sendMail(e, 'Reset your GiftsPitch password', `Your password reset code is ${code}. It expires in 15 minutes. If you didn't ask for this, ignore this email and your password stays the same.`)
        .catch((err) => console.error('mail failed', err));
    }
  }
  res.json({ ok: true });
}));

app.post('/api/password/reset', wrap(async (req, res) => {
  const { side, email, code, password } = req.body || {};
  const e = String(email || '').trim().toLowerCase();
  if (!PORTALS.includes(side) || !EMAIL_RE.test(e)) return res.status(400).json({ error: 'Enter a valid email address.' });
  if (!/^\d{6}$/.test(String(code || '').trim())) return res.status(400).json({ error: 'Enter the 6-digit code from your email.' });
  if (typeof password !== 'string' || password.length < 8) return res.status(400).json({ error: 'Use at least 8 characters.' });
  const bad = { error: 'That code is wrong or has expired. Request a new one.' };
  const u = (await pool.query('SELECT id FROM users WHERE email=$1 AND side=$2', [e, side])).rows[0];
  if (!u) return res.status(400).json(bad);
  const r = (await pool.query('SELECT code_hash, attempts, expires_at FROM password_resets WHERE user_id=$1', [u.id])).rows[0];
  if (!r || new Date(r.expires_at) < new Date()) return res.status(400).json(bad);
  if (r.attempts >= 5) { await pool.query('DELETE FROM password_resets WHERE user_id=$1', [u.id]); return res.status(429).json({ error: 'Too many attempts. Request a new code.' }); }
  if (!crypto.timingSafeEqual(Buffer.from(sha(`reset:${u.id}:${String(code).trim()}`)), Buffer.from(r.code_hash))) {
    await pool.query('UPDATE password_resets SET attempts=attempts+1 WHERE user_id=$1', [u.id]);
    return res.status(400).json({ error: 'Incorrect code. Try again.' });
  }
  await pool.query('UPDATE users SET pw_hash=$2, email_verified_at=COALESCE(email_verified_at, now()) WHERE id=$1', [u.id, await hashPw(password)]);
  await pool.query('DELETE FROM password_resets WHERE user_id=$1', [u.id]);
  await pool.query('DELETE FROM sessions WHERE user_id=$1', [u.id]);   // sign out everywhere
  res.json({ ok: true });
}));

// Sign in. Accounts are created through /api/signup.
const DUMMY = `${'0'.repeat(32)}:${'0'.repeat(128)}`;
/** Simple in-memory rate limiter (resets on restart; fine for one server). tooMany() counts failures, clear() forgets them after a success. */
const _hits = new Map();
const tooMany = (key, max, windowMs) => {
  const now = Date.now(), a = (_hits.get(key) || []).filter((t) => now - t < windowMs);
  _hits.set(key, a);
  return a.length >= max;
};
const noteHit = (key) => { const a = _hits.get(key) || []; a.push(Date.now()); _hits.set(key, a); };
const clearHits = (key) => _hits.delete(key);
setInterval(() => { const now = Date.now(); for (const [k, a] of _hits) if (!a.some((t) => now - t < 3600e3)) _hits.delete(k); }, 600e3).unref();
const WAIT = (res, mins) => res.status(429).json({ error: `Too many attempts. Please wait ${mins} minutes and try again.` });

app.post('/api/login', wrap(async (req, res) => {
  const { side, email, password } = req.body || {};
  const e = String(email || '').trim().toLowerCase();
  if (!PORTALS.includes(side) || !EMAIL_RE.test(e) || !password) return res.status(400).json({ error: 'Enter a valid email and password.' });
  const kA = `login:${req.ip}:${e}`, kI = `login:${req.ip}`;
  if (tooMany(kA, 8, 15 * 60e3) || tooMany(kI, 40, 15 * 60e3)) return WAIT(res, 15);
  const u = (await pool.query('SELECT id, pw_hash FROM users WHERE email=$1 AND side=$2', [e, side])).rows[0];
  const ok = await checkPw(String(password), u ? u.pw_hash : DUMMY);
  if (!u || !ok) {
    noteHit(kA); noteHit(kI);
    // Signed up on the other side only? Say so, but only to someone who knows that account's password.
    const other = !u && (await pool.query('SELECT pw_hash FROM users WHERE email=$1 AND side<>$2', [e, side])).rows[0];
    if (other && await checkPw(String(password), other.pw_hash))
      return res.status(401).json({ error: side === 'teams' ? "You have a people account with this email, but no teams account yet. Create one to send gifts." : "You have a teams account with this email, but no people account yet. Create one to receive gifts." });
    return res.status(401).json({ error: 'Incorrect email or password.' });
  }
  clearHits(kA);
  await startSession(res, u.id, side);
  res.json({ ok: true });
}));

// Admin console sign-in. Same accounts and passwords as the portals, but only ADMIN_EMAILS with a verified email get in.
app.post('/api/admin/login', wrap(async (req, res) => {
  const e = String(req.body?.email || '').trim().toLowerCase(), password = String(req.body?.password || '');
  if (!EMAIL_RE.test(e) || !password) return res.status(400).json({ error: 'Enter a valid email and password.' });
  const kA = `admin:${req.ip}:${e}`, kI = `admin:${req.ip}`;
  if (tooMany(kA, 5, 15 * 60e3) || tooMany(kI, 20, 15 * 60e3)) return WAIT(res, 15);
  // The email may have a teams and a people account; sign in with whichever one the password fits.
  const rows = (await pool.query('SELECT id, pw_hash, email_verified_at FROM users WHERE email=$1 ORDER BY (email_verified_at IS NULL), id', [e])).rows;
  let u = null;
  for (const r of rows.length ? rows : [{ pw_hash: DUMMY }]) if (await checkPw(password, r.pw_hash) && r.id) { u = r; break; }
  if (!u) { noteHit(kA); noteHit(kI); return res.status(401).json({ error: 'Incorrect email or password.' }); }
  clearHits(kA);
  if (!ADMINS.has(e) || !u.email_verified_at) return res.status(403).json({ error: "This account isn't an admin. Add the email to ADMIN_EMAILS (and verify it) first." });
  await startSession(res, u.id, 'admin');
  res.json({ ok: true });
}));

// Admin forgot password: only emails in ADMIN_EMAILS. Emails a 6-digit code (15 minutes, 5 tries, one email per 30 seconds).
// Answers the same for any email, so it doesn't reveal who is an admin. Resets the account the admin sign-in would use.
const adminAccount = async (e) => (ADMINS.has(e) ? (await pool.query('SELECT id FROM users WHERE email=$1 ORDER BY (email_verified_at IS NULL), id LIMIT 1', [e])).rows[0] : null);
app.post('/api/admin/password/forgot', wrap(async (req, res) => {
  if (tooMany(`forgot:${req.ip}`, 8, 3600e3)) return WAIT(res, 60);
  noteHit(`forgot:${req.ip}`);
  const e = String(req.body?.email || '').trim().toLowerCase();
  if (!EMAIL_RE.test(e)) return res.status(400).json({ error: 'Enter a valid email address.' });
  const u = await adminAccount(e);
  if (u) {
    const r = (await pool.query('SELECT sent_at FROM password_resets WHERE user_id=$1', [u.id])).rows[0];
    if (!r || Date.now() - new Date(r.sent_at).getTime() >= 30000) {
      const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
      await pool.query(
        `INSERT INTO password_resets(user_id,code_hash,expires_at,attempts,sent_at) VALUES($1,$2,now()+interval '15 minutes',0,now())
         ON CONFLICT (user_id) DO UPDATE SET code_hash=$2, expires_at=now()+interval '15 minutes', attempts=0, sent_at=now()`,
        [u.id, sha(`adminreset:${u.id}:${code}`)]);
      sendMail(e, 'Reset your GiftsPitch admin password', `Your admin password reset code is ${code}. It expires in 15 minutes. If you didn't ask for this, ignore this email and your password stays the same.`)
        .catch((err) => console.error('mail failed', err));
    }
  }
  res.json({ ok: true });
}));

app.post('/api/admin/password/reset', wrap(async (req, res) => {
  const { email, code, password } = req.body || {};
  const e = String(email || '').trim().toLowerCase();
  if (!EMAIL_RE.test(e)) return res.status(400).json({ error: 'Enter a valid email address.' });
  if (!/^\d{6}$/.test(String(code || '').trim())) return res.status(400).json({ error: 'Enter the 6-digit code from your email.' });
  if (typeof password !== 'string' || password.length < 8) return res.status(400).json({ error: 'Use at least 8 characters.' });
  const bad = { error: 'That code is wrong or has expired. Request a new one.' };
  const u = await adminAccount(e);
  if (!u) return res.status(400).json(bad);
  const r = (await pool.query('SELECT code_hash, attempts, expires_at FROM password_resets WHERE user_id=$1', [u.id])).rows[0];
  if (!r || new Date(r.expires_at) < new Date()) return res.status(400).json(bad);
  if (r.attempts >= 5) { await pool.query('DELETE FROM password_resets WHERE user_id=$1', [u.id]); return res.status(429).json({ error: 'Too many attempts. Request a new code.' }); }
  if (!crypto.timingSafeEqual(Buffer.from(sha(`adminreset:${u.id}:${String(code).trim()}`)), Buffer.from(r.code_hash))) {
    await pool.query('UPDATE password_resets SET attempts=attempts+1 WHERE user_id=$1', [u.id]);
    return res.status(400).json({ error: 'Incorrect code. Try again.' });
  }
  await pool.query('UPDATE users SET pw_hash=$2, email_verified_at=COALESCE(email_verified_at, now()) WHERE id=$1', [u.id, await hashPw(password)]);
  await pool.query('DELETE FROM password_resets WHERE user_id=$1', [u.id]);
  await pool.query('DELETE FROM sessions WHERE user_id=$1', [u.id]);   // sign out everywhere
  res.json({ ok: true });
}));

// Company name → suggestions that fill the sign-up form (employer type, industry, headcount, headquarters, website).
// Public, because it runs while someone is signing up, so it is limited per address: each provider search costs a credit.
const lookupHits = new Map();
app.get('/api/company/lookup', wrap(async (req, res) => {
  const name = String(req.query.name || '').trim().slice(0, 100);
  if (name.length < 3 || !companiesKey()) return res.json({ results: [] });
  const now = Date.now(), h = (lookupHits.get(req.ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  if (h.length >= 30) return res.status(429).json({ error: 'Too many lookups. Fill the fields in yourself, or try again in a few minutes.' });
  h.push(now); lookupHits.set(req.ip, h);
  if (lookupHits.size > 5000) lookupHits.delete(lookupHits.keys().next().value);
  res.json({ results: await searchCompanies(name) });
}));

// Create an account (people or teams), sign in, and email a verification code.
app.post('/api/signup', wrap(async (req, res) => {
  const b = req.body || {};
  const side = b.side;
  if (!PORTALS.includes(side)) return res.status(400).json({ error: 'Bad request' });
  if (tooMany(`signup:${req.ip}`, 10, 3600e3)) return WAIT(res, 60);
  noteHit(`signup:${req.ip}`);
  const fail = (error) => res.status(400).json({ error });
  // Signing up with Google: the token proves the email, so there is no password to choose.
  const g = b.googleCredential ? await googleProfile(b.googleCredential) : null;
  if (b.googleCredential && !g) return fail('Google sign-in expired. Click Continue with Google again.');
  const name = str(b.name || g?.name, 120), email = str(g ? g.email : b.email, 254).toLowerCase(), pw = g ? crypto.randomBytes(24).toString('hex') : String(b.password || '');
  if (!name) return fail('Enter your name.');
  if (!EMAIL_RE.test(email)) return fail('Enter a valid email address.');
  if (FREE_EMAIL.test(email)) return fail('Use your work email, not a personal one.');
  if (domainProblem(email)) return fail(domainProblem(email));
  if (pw.length < 8) return fail('Use at least 8 characters for your password.');
  if (b.terms !== true) return fail('Please accept the terms to continue.');

  let joinOwner = null, role = '', company = '', site = '', invites = '', textOffers = false, phone = '', func = '', seniority = '', geography = '', sizeM = '', industryM = '', hqM = '';
  if (side === 'people') {
    role = str(b.role, 120); company = str(b.company, 120); site = dom(b.website);
    if (!role) return fail('Enter your job title.');
    if (!company) return fail('Enter your company name.');
    if (!validDomain(site)) return fail('Enter a valid website, like contoso.com.');
    textOffers = TEXTS_ENABLED && b.textOffers === true; phone = TEXTS_ENABLED ? str(b.phone, 30) : '';
    phone = normalizePhone(phone) || '';
    if (textOffers && !phone) return fail('Enter a valid mobile number.');
    if (!FUNCTIONS.includes(b.function)) { console.log('signup rejected: function', JSON.stringify(b.function)); return fail('Choose your function.'); }
    if (!SENIORITY.includes(b.seniority)) { console.log('signup rejected: seniority', JSON.stringify(b.seniority)); return fail('Choose your seniority.'); }
    if (!knownUSLocation(b.geography)) return fail(b.geography ? US_ONLY_MSG : 'Choose where you are based.');
    if (!HEADCOUNT.includes(b.sizeManual)) return fail('Choose your company’s headcount.');
    if (!INDUSTRIES.includes(b.industryManual)) return fail('Choose your company’s industry from the list.');
    if (!knownLocation(b.hqManual)) return fail('Choose where your company is headquartered from the list.');
    if (!EMPLOYER_TYPES.some((x) => x[0] === b.employer)) return fail('Choose who you work for.');
    if (employerBlocked(b.employer)) return fail(EXCLUDED_MSG);
    if (domainProblem(site)) return fail(domainProblem(site));
    func = b.function; seniority = b.seniority; geography = b.geography; sizeM = b.sizeManual; industryM = b.industryManual; hqM = b.hqManual;
  } else {
    company = str(b.companyName, 120); site = dom(b.website);
    if (!company) return fail('Enter your company name.');
    if (domainProblem(site)) return fail(domainProblem(site));
    if (!validDomain(site)) return fail('Enter a valid website, like northwind.com.');
    const found = await findWorkspace(site, email);
    if (found) {
      if (!found.emailMatch) return res.status(409).json({ error: CLAIMED(found.domain) });
      joinOwner = found.ownerId; company = found.name; site = found.domain;   // same work domain: join the existing workspace
    }
  }

  // One account per person. Besides the exact email (also enforced by a unique index), refuse the same
  // email with a +tag, the same mobile number, and the same name at the same company website.
  const dupe = await findDuplicate(side, { email, phone, name, site });
  if (dupe) return res.status(409).json({ error: dupe });

  const client = await pool.connect();
  let userId;
  try {
    await client.query('BEGIN');
    userId = (await client.query('INSERT INTO users(email,pw_hash,side) VALUES($1,$2,$3) RETURNING id', [email, await hashPw(pw), side])).rows[0].id;
    if (joinOwner) await client.query('UPDATE users SET workspace_id=$2 WHERE id=$1', [userId, joinOwner]);
    await client.query('INSERT INTO profiles(user_id,name,role,company,email_offers,paused,text_offers,phone,func,seniority,geography,employer_type,size_manual,industry_manual,hq_manual) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)',
      [userId, name, role, company, b.emailOffers !== false, b.visible === false, textOffers, phone, func, seniority, geography, side === 'people' ? b.employer : '', sizeM, industryM, hqM]);
    // Teams and people are checked the same way: email domain vs company website, else manual review.
    if (!joinOwner) await client.query('INSERT INTO companies(user_id,name,website,domain,status,invites,kind) VALUES($1,$2,$3,$4,$5,$6,$7)',
      [userId, company, site, site, statusFor(email, site), invites, side === 'teams' ? 'team' : 'person']);
    if (side === 'teams' && !joinOwner) await client.query("INSERT INTO token_ledger(user_id,delta,reason,ref,note) VALUES($1,$2,'signup_grant','','Welcome tokens') ON CONFLICT DO NOTHING", [userId, FREE_TOKENS]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') return res.status(409).json({ error: `A ${side} account with this email already exists. Sign in instead.` });
    throw err;
  } finally { client.release(); }

  enrich(pool, site); // look up headcount and industry in the background (cached by website)
  await startSession(res, userId, side);
  if (g) {   // Google already verified the address
    await pool.query('UPDATE users SET email_verified_at=now() WHERE id=$1', [userId]);
    notifyAdmins(userId).catch((e) => console.error('admin notice failed', e));
    sendInvites(userId).catch((e) => console.error('invites failed', e));
    if (textOffers && phone) sendSms(phone, TEXT_OPT_IN).catch((e) => console.error('sms failed', e));
  } else await issueCode(userId, email);
  res.json({ account: await account(userId) });
}));

// Email verification
app.post('/api/verify', wrap(async (req, res) => {
  const { userId } = await who(req);
  if (!userId) return res.status(401).json({ error: 'Not signed in' });
  const code = String(req.body?.code || '').trim();
  if (!/^\d{6}$/.test(code)) return res.status(400).json({ error: 'Enter the 6-digit code from your email.' });
  const r = (await pool.query('SELECT code_hash, attempts, expires_at FROM email_codes WHERE user_id=$1', [userId])).rows[0];
  if (!r || new Date(r.expires_at) < new Date()) return res.status(400).json({ error: 'That code has expired. Request a new one.' });
  if (r.attempts >= 5) {
    await pool.query('DELETE FROM email_codes WHERE user_id=$1', [userId]);
    return res.status(429).json({ error: 'Too many attempts. Request a new code.' });
  }
  const ok = crypto.timingSafeEqual(Buffer.from(sha(`${userId}:${code}`)), Buffer.from(r.code_hash));
  if (!ok) { await pool.query('UPDATE email_codes SET attempts=attempts+1 WHERE user_id=$1', [userId]); return res.status(400).json({ error: 'Incorrect code. Try again.' }); }
  await pool.query('UPDATE users SET email_verified_at=now() WHERE id=$1', [userId]);
  await pool.query('DELETE FROM email_codes WHERE user_id=$1', [userId]);
  // Now that the email is verified: send teammate invites, and confirm text opt-in if they asked for texts.
  notifyAdmins(userId).catch((e) => console.error('admin notice failed', e));
  sendInvites(userId).catch((e) => console.error('invites failed', e));
  const p = (await pool.query('SELECT text_offers, phone FROM profiles WHERE user_id=$1', [userId])).rows[0];
  if (p?.text_offers && p.phone) sendSms(p.phone, TEXT_OPT_IN).catch((e) => console.error('sms failed', e));
  res.json({ account: await account(userId) });
}));

app.post('/api/verify/resend', wrap(async (req, res) => {
  const { userId } = await who(req);
  if (!userId) return res.status(401).json({ error: 'Not signed in' });
  const a = await account(userId);
  if (a.verified) return res.json({ ok: true });
  if ((await issueCode(userId, a.email)).wait) return res.status(429).json({ error: 'Please wait 30 seconds before requesting another code.' });
  res.json({ ok: true });
}));

// Save or correct company details. A domain match is verified automatically; a mismatch goes to manual review.
app.post('/api/company', wrap(async (req, res) => {
  const { userId } = await who(req);
  if (!userId) return res.status(401).json({ error: 'Not signed in' });
  const name = str(req.body?.name, 120), site = dom(req.body?.website);
  if (!name) return res.status(400).json({ error: 'Enter your company name.' });
  if (!validDomain(site)) return res.status(400).json({ error: 'Enter a valid website, like northwind.com.' });
  const isTeam = req.body?.side === 'teams';
  if (isTeam) {
    const mine = (await pool.query('SELECT u.workspace_id, o.email AS owner_email FROM users u LEFT JOIN users o ON o.id=u.workspace_id WHERE u.id=$1', [userId])).rows[0];
    if (mine?.workspace_id) return res.status(403).json({ error: `Your company's details are managed by ${mine.owner_email}. Ask them to make this change.` });
    const found = await findWorkspace(site, (await account(userId)).email, userId);
    if (found) return res.status(409).json({ error: CLAIMED(found.domain) });
  }
  const link = isTeam ? cleanBookingUrl(req.body?.bookingUrl) : '';
  if (isTeam && !link) return res.status(400).json({ error: link === '' ? 'Add your Calendly link. People who accept your offer use it to pick a time.' : 'Enter your Calendly link as a full address starting with https://' });
  const a = await account(userId);
  const prev = a.company;
  let status = statusFor(a.email, site);
  if (prev?.status === 'approved' && prev.domain === site) status = 'approved'; // unchanged website keeps the admin's approval
  await pool.query(
    `INSERT INTO companies(user_id,name,website,domain,status,kind) VALUES($1,$2,$3,$3,$4,$5)
     ON CONFLICT (user_id) DO UPDATE SET name=$2, website=$3, domain=$3, status=$4,
       review_note = CASE WHEN $4='approved' THEN companies.review_note ELSE NULL END,
       reviewed_by = CASE WHEN $4='approved' THEN companies.reviewed_by ELSE NULL END,
       reviewed_at = CASE WHEN $4='approved' THEN companies.reviewed_at ELSE NULL END`,
    [userId, name, site, status, req.body?.side === 'teams' ? 'team' : 'person']);
  if (isTeam) await pool.query('UPDATE companies SET booking_url=$2 WHERE user_id=$1', [userId, link]);
  await pool.query('UPDATE profiles SET company=$2 WHERE user_id=$1', [userId, name]);
  if (status === 'pending' && a.verified) notifyAdmins(userId).catch((e) => console.error('admin notice failed', e));
  enrich(pool, site);
  res.json({ account: await account(userId) });
}));

// Admin console (ADMIN_EMAILS only, own sign-in at /api/admin/login).
async function adminOnly(req, res) {
  const a = await adminSession(req);
  if (!a) { res.status(401).json({ error: 'Not signed in as an admin' }); return null; }
  return a;
}
const reviewRow = (r) => ({ kind: r.kind, person: r.person, role: r.role, id: r.user_id, func: r.func || '', name: r.name, website: r.website, domain: r.domain, status: r.status, note: r.review_note,
  email: r.email, emailDomain: dom(r.email.split('@')[1]), emailVerified: !!r.email_verified_at, createdAt: r.created_at, reviewedBy: r.reviewed_by, reviewedAt: r.reviewed_at,
  info: r.cp_found ? { employees: r.employees, industry: r.industry, revenue: r.revenue, type: r.org_type, founded: r.founded, linkedin: r.linkedin, country: r.country } : null });
const REVIEW_SQL = 'SELECT c.kind,p.name AS person,p.role,p.func,c.user_id,c.name,c.website,c.domain,c.status,c.review_note,c.reviewed_by,c.reviewed_at,c.created_at,u.email,u.email_verified_at,cp.found AS cp_found,cp.employees,cp.industry,cp.revenue,cp.org_type,cp.founded,cp.linkedin,cp.country FROM companies c JOIN users u ON u.id=c.user_id JOIN profiles p ON p.user_id=c.user_id LEFT JOIN company_profiles cp ON cp.domain=c.domain';

// Every company (newest first, max 500) plus counts per status; the console filters and searches in the browser.
app.get('/api/admin/companies', wrap(async (req, res) => {
  const a = await adminOnly(req, res);
  if (!a) return;
  const rows = (await pool.query(`${REVIEW_SQL} ORDER BY (c.status='pending') DESC, c.created_at DESC LIMIT 500`)).rows.map(reviewRow);
  const counts = Object.fromEntries((await pool.query('SELECT status, count(*)::int AS n FROM companies GROUP BY status')).rows.map((r) => [r.status, r.n]));
  const people = (await pool.query("SELECT u.id, p.name, p.role, p.company, u.email, u.created_at, COALESCE(NULLIF(p.func,''),'Not set') AS func FROM users u JOIN profiles p ON p.user_id=u.id WHERE u.side='people' AND u.email_verified_at IS NOT NULL ORDER BY u.created_at DESC LIMIT 5000")).rows;   // everyone signed up (verified)
  res.json({ me: a.email, counts, people, rows });
}));

// Admin: delete any account (a company or an individual). Not your own, and not another admin.
app.delete('/api/admin/accounts/:id', wrap(async (req, res) => {
  const admin = await adminOnly(req, res);
  if (!admin) return;
  const id = parseInt(req.params.id, 10);
  const t = Number.isInteger(id) ? (await pool.query('SELECT u.email, c.name, c.kind FROM users u LEFT JOIN companies c ON c.user_id=u.id WHERE u.id=$1', [id])).rows[0] : null;
  if (!t) return res.status(404).json({ error: 'Account not found' });
  if (id === admin.userId || t.email === admin.email) return res.status(403).json({ error: "You can't delete your own account here. Use Delete account in your profile." });
  if (ADMINS.has(t.email)) return res.status(403).json({ error: 'That email is an admin. Remove it from ADMIN_EMAILS first.' });
  const reason = str(req.body?.reason, 500);
  await eraseUser(id);
  sendMail(t.email, 'Your GiftsPitch account was removed', `Your GiftsPitch account${t.name ? ` for ${t.name}` : ''} was removed by an administrator.${reason ? `\n\nReason: ${reason}` : ''}\n\nIf you think this is a mistake, reply to this email.`)
    .catch((e) => console.error('mail failed', e));
  const pickMail = [`Pick a time with ${o.company}`,
    `You accepted ${o.company}'s offer of ${o.item} for a ${o.minutes}-minute demo.\n\nPick a time here: ${o.link}\n\nYour gift ships after the demo. ${o.company} can see your name, job title, company and email.${mailFooter('people')}`];
  for (const to of [me.email, me.altEmail].filter(Boolean)) sendMail(to, ...pickMail).catch((e) => console.error('mail failed', e));
  res.json({ ok: true, url: o.link });
}));

app.post('/api/admin/reviews/:id', wrap(async (req, res) => {
  const admin = await adminOnly(req, res);
  if (!admin) return;
  const id = parseInt(req.params.id, 10);
  const decision = req.body?.decision, note = str(req.body?.note, 500);
  if (!Number.isInteger(id) || !['approve', 'reject'].includes(decision)) return res.status(400).json({ error: 'Bad request' });
  const target = (await pool.query('SELECT email FROM users WHERE id=$1', [id])).rows[0];
  if (id === admin.userId || target?.email === admin.email) return res.status(403).json({ error: "You can't review your own company." });
  if (decision === 'reject' && !note) return res.status(400).json({ error: 'Add a short reason so the company knows what to fix.' });
  const status = decision === 'approve' ? 'approved' : 'rejected';
  const r = await pool.query('UPDATE companies SET status=$2, review_note=$3, reviewed_by=$4, reviewed_at=now() WHERE user_id=$1 RETURNING name, kind', [id, status, note || null, admin.email]);
  if (!r.rows[0]) return res.status(404).json({ error: 'Company not found' });
  const to = (await pool.query('SELECT email FROM users WHERE id=$1', [id])).rows[0].email;
  await sendMail(to, `Your GiftsPitch company review: ${status}`, decision === 'approve'
    ? `${r.rows[0].name} is approved. ${r.rows[0].kind === 'person' ? 'Your offers are now visible and you can book demos.' : 'You can now send gifts.'}`
    : `We couldn't approve ${r.rows[0].name} yet. ${note}\nYou can correct your company details in GiftsPitch and resubmit.`);
  res.json({ ok: true });
}));

// Delete your own account (asks for the password again). Only the account you are viewing: your other side's account is separate.
app.delete('/api/account', wrap(async (req, res) => {
  const { userId } = await who(req);
  if (!userId) return res.status(401).json({ error: 'Not signed in' });
  const u = (await pool.query('SELECT pw_hash FROM users WHERE id=$1', [userId])).rows[0];
  if (!u || !(await checkPw(String(req.body?.password || ''), u.pw_hash))) return res.status(403).json({ error: 'Incorrect password.' });
  await eraseUser(userId);
  const side = String(req.headers['x-side'] || '');
  if (PORTALS.includes(side)) res.setHeader('Set-Cookie', `${cookieName(side)}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`);
  res.json({ ok: true });
}));

// Download everything we hold about this account (the portal in X-Side) as JSON. Never includes the password hash, session tokens, or other people's details.
app.get('/api/account/export', wrap(async (req, res) => {
  const { userId } = await who(req);
  if (!userId) return res.status(401).json({ error: 'Not signed in' });
  const one = async (sql) => (await pool.query(sql, [userId])).rows[0] || null;
  const user = await one('SELECT * FROM users WHERE id=$1'); if (user) { delete user.pw_hash; delete user.google_sub; }
  const profile = await one('SELECT * FROM profiles WHERE user_id=$1');
  const wid = await dataId(userId);   // a teammate's export includes the shared workspace's company, offers and tokens
  const company = (await pool.query('SELECT * FROM companies WHERE user_id=$1', [wid])).rows[0] || null;
  const slim = (rows) => rows.map(({ photo, from_user, to_user, id, booking_url, ...o }) => o);
  const received = (await pool.query('SELECT * FROM offers WHERE to_user=$1 ORDER BY created_at', [userId])).rows;
  const sent = (await pool.query('SELECT * FROM offers WHERE from_user=$1 ORDER BY created_at', [wid])).rows;
  const tokens = (await pool.query('SELECT delta,reason,note,created_at FROM token_ledger WHERE user_id=$1 ORDER BY id', [wid])).rows;
  const state = (await pool.query('SELECT data FROM app_state WHERE user_id=$1', [wid])).rows[0]?.data ?? null;
  if (state) { for (const k of ['offers', 'history', 'sent', 'pool', 'tokens', 'live']) delete state[k]; }
  res.setHeader('Content-Disposition', 'attachment; filename="giftspitch-my-data.json"');
  res.json({ exportedAt: new Date().toISOString(), account: user, profile, company, offersReceived: slim(received), offersSent: slim(sent), tokenHistory: tokens, savedSettings: state,
    note: 'Offers you sent show the gift, status and dates only. Details of the people you sent them to are not included.' });
}));

// ---- Buying tokens with Stripe Checkout (US$10 each). Stripe pays out to the bank account set up in your Stripe dashboard. ----
async function stripeCall(method, path, form) {
  const r = await fetch(`https://api.stripe.com/v1${path}`, {
    method, headers: { Authorization: `Bearer ${STRIPE_KEY}`, ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
    body: form ? new URLSearchParams(form).toString() : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error?.message || 'Payment service error'), { status: 502 });
  return j;
}
/** Add the tokens for a paid Checkout session, once. Safe to call from both the return page and the webhook. */
async function creditCheckout(sess) {
  if (!sess || sess.payment_status !== 'paid') return 0;
  const userId = parseInt(sess.client_reference_id || sess.metadata?.user_id, 10), n = parseInt(sess.metadata?.tokens, 10);
  if (!Number.isInteger(userId) || !Number.isInteger(n) || n < 1 || n > MAX_BUY) return 0;
  if (sess.currency !== 'usd' || sess.amount_total !== n * TOKEN_PRICE * 100) { console.error('token purchase amount mismatch', sess.id); return 0; }
  const isNew = await addTokens(pool, userId, n, 'purchase', sess.id, `Bought ${n} token${n === 1 ? '' : 's'} ($${n * TOKEN_PRICE})`).catch((e) => { console.error('credit failed', e); return false; });
  return isNew ? n : 0;
}

app.post('/api/tokens/checkout', wrap(async (req, res) => {
  const { users } = await who(req);
  const userId = users.teams;
  if (!userId) return res.status(401).json({ error: 'Not signed in' });
  if (!STRIPE_KEY) return res.status(503).json({ error: 'Payments are not set up yet.' });
  const acct = await account(userId);
  if (!acct.verified) return res.status(403).json({ error: 'Verify your email before buying tokens.' });
  const did = await dataId(userId);   // tokens belong to the shared workspace
  const n = parseInt(req.body?.quantity, 10);
  if (!Number.isInteger(n) || n < 1 || n > MAX_BUY) return res.status(400).json({ error: `Choose between 1 and ${MAX_BUY} tokens.` });
  let s;
  try { s = await stripeCall('POST', '/checkout/sessions', {
    mode: 'payment', ...(STRIPE_MANAGED_OFF ? { 'managed_payments[enabled]': 'false' } : {}), customer_email: acct.email, client_reference_id: String(did),
    'line_items[0][quantity]': String(n), 'line_items[0][price_data][currency]': 'usd', 'line_items[0][price_data][unit_amount]': String(TOKEN_PRICE * 100),
    'line_items[0][price_data][product_data][name]': 'GiftsPitch demo tokens', 'line_items[0][price_data][product_data][tax_code]': STRIPE_TAX_CODE, 'line_items[0][price_data][product_data][description]': 'One token is used each time someone books a demo with you.',
    'metadata[user_id]': String(did), 'metadata[tokens]': String(n), 'payment_intent_data[metadata][user_id]': String(did),
    success_url: `${BASE}/?paid=1&session_id={CHECKOUT_SESSION_ID}#/teams/tokens`, cancel_url: `${BASE}/?canceled=1#/teams/tokens` }); }
  catch (e) { console.error('stripe checkout failed:', e.message); return res.status(502).json({ error: `Stripe said: ${e.message}` }); }
  if (!s?.url) return res.status(502).json({ error: 'Stripe did not return a payment page. Check the Stripe key in your Replit secrets.' });
  res.json({ url: s.url });
}));

// The buyer comes back from Stripe: credit right away, without waiting for the webhook.
app.post('/api/tokens/confirm', wrap(async (req, res) => {
  const { users } = await who(req);
  const userId = users.teams;
  if (!userId) return res.status(401).json({ error: 'Not signed in' });
  const id = String(req.body?.sessionId || '');
  if (!STRIPE_KEY || !/^cs_[A-Za-z0-9_]+$/.test(id)) return res.status(400).json({ error: 'Bad request' });
  const sess = await stripeCall('GET', `/checkout/sessions/${id}`);
  const did = await dataId(userId);
  if (String(sess.client_reference_id) !== String(did)) return res.status(403).json({ error: 'That payment belongs to another account.' });
  const added = await creditCheckout(sess);
  res.json({ added, paid: sess.payment_status === 'paid', tokens: await tokenInfo(did) });
}));

// Stripe tells us a payment finished (set this URL in your Stripe dashboard: PUBLIC_URL/api/stripe/webhook).
app.post('/api/stripe/webhook', wrap(async (req, res) => {
  const raw = req.rawBody, header = String(req.headers['stripe-signature'] || '');
  if (!STRIPE_WEBHOOK_SECRET || !raw) return res.status(503).end();
  const parts = Object.fromEntries(header.split(',').map((p) => p.split('=')));
  const t = parseInt(parts.t, 10);
  const want = crypto.createHmac('sha256', STRIPE_WEBHOOK_SECRET).update(`${parts.t}.${raw.toString('utf8')}`).digest('hex');
  const okSig = parts.v1 && parts.v1.length === want.length && crypto.timingSafeEqual(Buffer.from(parts.v1), Buffer.from(want));
  if (!okSig || !Number.isFinite(t) || Math.abs(Date.now() / 1000 - t) > 300) return res.status(400).end();
  const ev = req.body;
  if (['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(ev?.type)) await creditCheckout(ev.data?.object);
  res.json({ received: true });
}));

// ---- Offers ----
const hexColor = (c, d) => (/^#[0-9a-fA-F]{6}$/.test(c) ? c : d);

// A team sends its tier's gift to people from its matches list. Every person is re-checked against the tier on the server.
app.post('/api/send', wrap(async (req, res) => {
  const { users } = await who(req);
  const userId = users.teams;
  if (!userId) return res.status(401).json({ error: 'Not signed in' });
  const acct = await account(userId);
  if (!canSend(acct)) return res.status(403).json({ error: 'Your company is not approved to send gifts yet.' });
  const tierNo = parseInt(req.body?.tier, 10);
  const ids = [...new Set((Array.isArray(req.body?.ids) ? req.body.ids : []).map((x) => parseInt(x, 10)).filter(Number.isInteger))].slice(0, 100);
  const did = await dataId(userId);   // the workspace's tiers, tokens and offers
  const data = (await pool.query('SELECT data FROM app_state WHERE user_id=$1', [did])).rows[0]?.data ?? blank();
  const tiers = Array.isArray(data.tiers) ? data.tiers : [];
  const tier = tiers[tierNo - 1];
  const gift = giftsOf(tier)[parseInt(req.body?.gift ?? 0, 10) || 0];   // a tier can have several gifts; the team picks one per send
  if (!tier || !gift?.name || !ids.length) return res.status(400).json({ error: 'Choose a tier and at least one person.' });
  const fit = new Map((await poolFor(did, tiers)).filter((p) => p.tiers.includes(tierNo)).map((p) => [p.id, p]));
  const item = str(gift.name, 120), val = Math.max(0, Math.min(100000, Math.round(Number(gift.val) || 0)));
  const photo = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(gift.photo || '') && gift.photo.length <= 100000 ? gift.photo : '';
  if (!acct.company.bookingUrl) return res.status(400).json({ error: 'Add your booking link (Calendly, Cal.com or similar) on the Company page before sending offers.' });
  const tk = await tokenInfo(did);   // each offer that gets booked will use one token, so open offers are capped by what's left
  if (tk.available < 1) return res.status(402).json({ error: tk.balance < 1 ? 'You are out of demo tokens. Buy more to send new offers.' : `All ${tk.balance} of your tokens are already spoken for by open offers. Buy more tokens to send more.` });
  let sent = 0, short = 0;
  for (const id of ids) {
    const p = fit.get(id);
    if (!p) continue;
    if (sent >= tk.available) { short++; continue; }
    const why = `You fit ${acct.company.name}'s “${str(tier.name, 60)}” tier: ${p.attrs}`.slice(0, 300);
    const r = await pool.query(
      `INSERT INTO offers(from_user,to_user,tier,tier_name,company,item,val,ic,bg,fg,why,photo,booking_url) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
       ON CONFLICT (from_user,to_user) DO NOTHING RETURNING id`,
      [did, id, tierNo, str(tier.name, 60), acct.company.name, item, val, str(gift.ic, 40) || 'gift', hexColor(gift.bg, '#E2F0FB'), hexColor(gift.fg, '#1F6FAE'), why, photo, acct.company.bookingUrl]);
    if (!r.rows[0]) continue;
    sent++;
    notifyOffer(id, { company: acct.company.name, item }).catch((e) => console.error('notify failed', e));
  }
  res.json({ sent, skipped: ids.length - sent - short, short });
}));

// How many people currently fit a set of filters (for the live count while editing a tier).
app.post('/api/reach', wrap(async (req, res) => {
  const { users } = await who(req);
  if (!users.teams) return res.status(401).json({ error: 'Not signed in' });
  res.json({ count: (await poolFor(await dataId(users.teams), [{ f: cleanFilters(req.body?.f), titles: titleList(req.body?.titles) }])).length });
}));

// Why does (or doesn't) anyone match? Counts at each step, for the signed-in team. No names or emails. Open /api/matches/why in the browser.
app.get('/api/matches/why', wrap(async (req, res) => {
  const { users } = await who(req);
  if (!users.teams) return res.status(401).json({ error: 'Sign in to the Teams portal first, then open this address again.' });
  const me = await dataId(users.teams), acct = await account(users.teams);
  const data = (await pool.query('SELECT data FROM app_state WHERE user_id=$1', [me])).rows[0]?.data ?? blank();
  const n = async (where) => Number((await pool.query(`SELECT count(*) AS n FROM users u JOIN profiles p ON p.user_id=u.id JOIN companies c ON c.user_id=u.id AND c.kind='person' WHERE $1::int IS NOT NULL AND ${where}`, [me])).rows[0].n);
  const step = {};
  step['1 people accounts'] = await n('true');
  step['2 + email verified'] = await n('u.email_verified_at IS NOT NULL');
  step['3 + company verified or approved'] = await n("u.email_verified_at IS NOT NULL AND c.status IN ('verified','approved')");
  step['4 + not paused'] = await n("u.email_verified_at IS NOT NULL AND c.status IN ('verified','approved') AND NOT p.paused");
  step['5 + not already offered by you'] = await n("u.email_verified_at IS NOT NULL AND c.status IN ('verified','approved') AND NOT p.paused AND NOT EXISTS (SELECT 1 FROM offers o WHERE o.from_user=$1 AND o.to_user=u.id)");
  const everyone = await poolFor(me, [{ f: cleanFilters(null), titles: [] }]);
  const tiers = Array.isArray(data.tiers) ? data.tiers : [];
  const tierPool = await poolFor(me, tiers);
  res.json({ build: 'filters-v2', yourCompany: { website: acct.company?.domain, status: acct.company?.status, emailVerified: acct.verified, canSendOffers: canSend(acct), hasBookingLink: !!acct.company?.bookingUrl },
    stepsEachRuleAppliedInTurn: step, '6 after domain rules (no government, healthcare, finance, education, non-US) and skipping your own colleagues': everyone.length,
    savedTiers: tiers.map((t, i) => ({ tier: i + 1, name: t.name, filterCount: countFilters(filtersOf(t)), titles: titleList(t.titles), matches: tierPool.filter((p) => p.tiers.includes(i + 1)).length })) });
}));

// Search the team's matches by job title. Returns only which matches fit, never the titles themselves.
app.post('/api/matches/search', wrap(async (req, res) => {
  const { users } = await who(req);
  if (!users.teams) return res.status(401).json({ error: 'Not signed in' });
  const acct = await account(users.teams);
  if (!canSend(acct)) return res.json({ ids: [] });
  const q = str(req.body?.q, 200);
  const did = await dataId(users.teams);
  const data = (await pool.query('SELECT data FROM app_state WHERE user_id=$1', [did])).rows[0]?.data ?? blank();
  const all = await poolFor(did, Array.isArray(data.tiers) ? data.tiers : []);
  res.json({ ids: all.filter((p) => titleMatch(p._role, q)).map((p) => p.id) });
}));

/** The signed-in person's open offer, or null. */
async function myOffer(userId, id) {
  return (await pool.query(`SELECT o.*, u.email AS from_email, COALESCE((SELECT pr.email_offers FROM profiles pr WHERE pr.user_id=o.from_user), true) AS from_mail_on, COALESCE(NULLIF(o.booking_url,''), c.booking_url, '') AS link FROM offers o LEFT JOIN users u ON u.id=o.from_user
    LEFT JOIN companies c ON c.user_id=o.from_user
    WHERE o.id=$1 AND o.to_user=$2 AND o.status='open' AND o.created_at > now() - make_interval(days => $3)`, [id, userId, OFFER_DAYS])).rows[0] || null;
}

app.post('/api/offers/:id/book', wrap(async (req, res) => {
  const { users } = await who(req);
  const userId = users.people;
  if (!userId) return res.status(401).json({ error: 'Not signed in' });
  const acct = await account(userId);
  if (!canSend(acct)) return res.status(403).json({ error: 'Your company is not approved yet, so demos can\'t be booked.' });
  const o = await myOffer(userId, parseInt(req.params.id, 10));
  if (!o) return res.status(404).json({ error: 'This offer is no longer available.' });
  if (!o.link) return res.status(409).json({ error: `${o.company} hasn't added a booking link yet. Please check back soon.` });
  const me = await getMe(userId);
  // Booking uses one of the team's tokens. Charge and booking happen together, once.
  const client = await pool.connect();
  let left;
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [o.from_user]);
    const cur = (await client.query("SELECT status FROM offers WHERE id=$1 FOR UPDATE", [o.id])).rows[0];
    if (!cur || cur.status !== 'open') { await client.query('ROLLBACK'); return res.status(409).json({ error: 'This offer is no longer available.' }); }
    if (await tokenBalance(client, o.from_user) < 1) {
      await client.query('ROLLBACK');
      if (o.from_mail_on) sendMail(o.from_email, 'Someone tried to book a demo, but you are out of tokens', `Someone just tried to book a demo for your offer, but your account has no demo tokens left. Buy more so they can book: ${BASE}/#/teams/tokens${mailFooter('teams')}`).catch((e) => console.error('mail failed', e));
      return res.status(409).json({ error: `${o.company} can't take new bookings right now. Please check back soon.` });
    }
    await addTokens(client, o.from_user, -1, 'demo_booked', o.id, `Demo booked by ${me.name}`);
    await client.query("UPDATE offers SET status='booked', booked_for='', responded_at=now() WHERE id=$1", [o.id]);
    left = await tokenBalance(client, o.from_user);
    await client.query('COMMIT');
  } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; } finally { client.release(); }
  if (o.from_mail_on) sendMail(o.from_email, `${me.name} accepted your offer`,
    `${me.name} (${me.role} at ${me.company}) accepted your offer of ${o.item} for a ${o.minutes}-minute demo. Reach them at ${me.email}.\n\nWe sent them your booking link (${o.link}) so they can pick a time. You'll get the booking confirmation from your scheduling tool.\n\nOne token was used. You have ${left} left.${left <= 2 ? ` Buy more: ${BASE}/#/teams/tokens` : ''}\n\nSee all your gifts: ${BASE}/#/teams/sent${mailFooter('teams')}`)
    .catch((e) => console.error('mail failed', e));
  res.json({ ok: true });
}));

app.post('/api/offers/:id/pass', wrap(async (req, res) => {
  const { users } = await who(req);
  const userId = users.people;
  if (!userId) return res.status(401).json({ error: 'Not signed in' });
  const o = await myOffer(userId, parseInt(req.params.id, 10));
  if (!o) return res.status(404).json({ error: 'This offer is no longer available.' });
  await pool.query("UPDATE offers SET status='passed', responded_at=now() WHERE id=$1", [o.id]);
  res.json({ ok: true });
}));

app.post('/api/offers/:id/shipped', wrap(async (req, res) => {
  const { users } = await who(req);
  const userId = users.teams;
  if (!userId) return res.status(401).json({ error: 'Not signed in' });
  const r = await pool.query("UPDATE offers SET shipped_at=COALESCE(shipped_at, now()) WHERE id=$1 AND from_user=$2 AND status='booked' RETURNING id", [parseInt(req.params.id, 10), await dataId(userId)]);
  if (!r.rowCount) return res.status(404).json({ error: 'That gift can only be marked as sent after the person accepts.' });
  res.json({ ok: true });
}));

app.post('/api/offers/:id/received', wrap(async (req, res) => {
  const { users } = await who(req);
  const userId = users.people;
  if (!userId) return res.status(401).json({ error: 'Not signed in' });
  const r = await pool.query("UPDATE offers SET received_at=COALESCE(received_at, now()) WHERE id=$1 AND to_user=$2 AND status='booked' AND shipped_at IS NOT NULL RETURNING id", [parseInt(req.params.id, 10), userId]);
  if (!r.rowCount) return res.status(404).json({ error: 'You can mark a gift received once the team has sent it.' });
  res.json({ ok: true });
}));

app.post('/api/logout', wrap(async (req, res) => {
  const { side } = req.body || {};
  if (!SIDES.includes(side)) return res.status(400).json({ error: 'Bad side' });
  const t = cookies(req)[cookieName(side)];
  if (t) await pool.query('DELETE FROM sessions WHERE token_hash=$1', [sha(t)]);
  res.setHeader('Set-Cookie', `${cookieName(side)}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`);
  res.json({ ok: true });
}));

// Clear the signed-in user's saved settings (tiers, budget limit); the app starts them from blank again.
app.delete('/api/state', wrap(async (req, res) => {
  const { userId } = await who(req);
  if (userId) await pool.query('DELETE FROM app_state WHERE user_id=$1', [await dataId(userId)]);
  res.json({ ok: true });
}));

// Twilio inbound texts (set the number's webhook to PUBLIC_URL/api/sms/inbound). STOP turns texts off.
app.post('/api/sms/inbound', express.urlencoded({ extended: false }), wrap(async (req, res) => {
  const token = process.env.TWILIO_AUTH_TOKEN;
  if (!token || !process.env.PUBLIC_URL) return res.status(503).end();
  const params = req.body || {};
  if (!validTwilioSignature(token, `${BASE}/api/sms/inbound`, params, req.headers['x-twilio-signature'])) return res.status(403).end();
  const word = String(params.Body || '').trim().toUpperCase(), from = normalizePhone(params.From);
  let reply = '';
  if (STOP_WORDS.includes(word) && from) await pool.query('UPDATE profiles SET text_offers=false WHERE phone=$1', [from]); // Twilio sends the STOP confirmation itself
  else if (word === 'HELP') reply = 'GiftsPitch: offers of gifts for short product demos. Reply STOP to unsubscribe.';
  res.type('text/xml').send(`<Response>${reply ? `<Message>${reply}</Message>` : ''}</Response>`);
}));

// Send yourself a sample offer notification to check email/text delivery. Once a minute.
const lastTest = new Map();
app.post('/api/notify/test', wrap(async (req, res) => {
  const { userId } = await who(req);
  if (!userId) return res.status(401).json({ error: 'Not signed in' });
  if (Date.now() - (lastTest.get(userId) || 0) < 60000) return res.status(429).json({ error: 'Please wait a minute before sending another test.' });
  lastTest.set(userId, Date.now());
  res.json(await notifyOffer(userId, { company: 'GiftsPitch', item: 'a sample gift (test)' }));
}));

app.use(express.static(root, { index: 'index.html', dotfiles: 'ignore', setHeaders: (r) => r.setHeader('Cache-Control', 'no-cache') }));
// Never serve server code or config as static files.
app.use(['/server', '/package.json', '/node_modules'], (_q, r) => r.status(404).end());

app.listen(PORT, '0.0.0.0', () => console.log(`GiftsPitch on :${PORT}`));
