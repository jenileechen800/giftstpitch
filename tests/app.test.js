import { html, nav, click, submit, fill, store, key } from './helpers/dom.js';
import test from 'node:test';
import assert from 'node:assert/strict';

const clean = () => assert.ok(!/undefined|NaN|\[object/.test(html()), 'page shows undefined/NaN/[object]');

test('public pages render with the right content', () => {
  for (const [p, re] of [['terms', /Terms of Service/], ['privacy', /Privacy Policy/], ['about', /About Us/], ['team', /Jenilee Chen/], ['contact', /mailto:support@giftspitch\.com/]]) {
    nav('#/legal/' + p); assert.match(html(), re, p); clean();
  }
  nav('#/legal/terms');
  assert.doesNotMatch(html(), /class="todo"/, 'no unfilled [PLACEHOLDERS] in the terms');
  assert.match(html(), /GiftsPitch LLC/); assert.match(html(), /\$10 USD each/);
});

test('sign-in pages have the toggle and footer links', () => {
  for (const side of ['people', 'teams']) {
    nav(`#/${side}/login`); const h = html();
    assert.doesNotMatch(h, /Google/); assert.match(h, /#\/legal\/about/); assert.match(h, /#\/legal\/contact/); assert.match(h, /#\/legal\/privacy/);
    assert.doesNotMatch(h, /Trusted by/i); clean();
  }
});

test('people sign-up rejects personal, government, school, hospital and foreign emails', async () => {
  nav('#/people/signup');
  await submit('signup');
  assert.match(html(), /Enter your name/);
  fill({ name: 'Jordan Lee', password: 'longenough1' });
  await click({ sutog: 'terms' });
  for (const [email, msg] of [['jordan@gmail.com', /work email/], ['jordan@epa.gov', /not available to government/], ['jordan@mit.edu', /not available to government/],
                              ['jordan@mayoclinic.org', /not available to government/], ['jordan@acme.co.uk', /only available in the United States/]]) {
    fill({ email }); await submit('signup'); assert.match(html(), msg, email);
  }
  fill({ email: 'jordan@contoso.com' }); await submit('signup');
  assert.match(html(), /Tell us about you/);
});

test('people sign-up step 2 requires US location and a non-excluded employer', async () => {
  await submit('signup');
  assert.match(html(), /Enter your job title/);
  fill({ role: 'PM', company: 'Contoso', function: 'Product Management', seniority: 'Director', geography: 'London, United Kingdom', employer: 'Government or public sector' });
  await submit('signup');
  assert.match(html(), /only available in the United States/); assert.match(html(), /not available to government/);
  fill({ geography: 'Austin, Texas, United States', employer: 'Other private company', website: 'contoso.gov' });
  await submit('signup'); assert.match(html(), /Choose your company’s headcount/); assert.match(html(), /Choose your company’s industry/); assert.match(html(), /Choose where your company is headquartered/);
  fill({ sizeManual: '1,001-5,000', industryManual: 'Banana', hqManual: 'Atlantis' });
  await submit('signup'); assert.match(html(), /Pick an industry from the list/); assert.match(html(), /Pick a location from the list/);
  fill({ sizeManual: '1,001-5,000', industryManual: 'Software Development', hqManual: 'San Francisco, California, United States' });
  await submit('signup'); assert.match(html(), /not available to government/, '.gov company website');
  fill({ website: 'contoso.com' }); await submit('signup');
  assert.match(html(), /Gifts and privacy/);
  assert.match(html(), /No name, no company name/, 'tells people what companies see');
  clean();
});

test('teams sign-up blocks restricted company websites', async () => {
  nav('#/teams/signup');
  fill({ name: 'Maya', email: 'maya@northwind.com', password: 'longenough1' });
  await click({ sutog: 'terms' }); await submit('signup');
  fill({ companyName: 'Northwind', website: 'northwind.edu' }); await submit('signup');
  assert.match(html(), /not available to government/);
  fill({ website: 'northwind.co.uk' }); await submit('signup');
  assert.match(html(), /only available in the United States/);
});

test('teams area: tokens page, sidebar card and anonymous matches', async () => {
  const st = await store();
  nav('#/teams/login'); await submit('login', { email: 'maya@northwind.com', password: 'x' });
  nav('#/teams/tokens'); const h = html();
  assert.match(h, /Buy tokens/); assert.match(h, /\$10 per token/); assert.match(h, /Pay \$100/); assert.match(h, /Demo tokens/);
  assert.doesNotMatch(h, /budget/i, 'monthly budget box is gone');
  st.ui.tokQty = 25; nav('#/teams/tokens'); assert.match(html(), /Pay \$250/); st.ui.tokQty = 10;
  clean();
});

test('a tier holds at most 10 gifts, each with a photo button', async () => {
  nav('#/teams/tiers');
  await click({ act: 'addtier' });
  assert.match(html(), /data-gphoto="0"/, 'photo upload on the first gift');
  for (let i = 0; i < 12; i++) await click({ addgift: '' });
  assert.equal((html().match(/data-draft="giftName"/g) || []).length, 10);
  assert.doesNotMatch(html(), /data-addgift/, 'no more "Add another gift" at 10');
});

test('teams company page asks for a booking link; people company page does not', async () => {
  nav('#/teams/company');
  assert.match(html(), /Calendly link/); assert.match(html(), /calendly\.com/); assert.match(html(), /id="co-book"[^>]*required/);
  nav('#/people/company'); assert.doesNotMatch(html(), /Calendly link/);
});

test('invalid booking links are refused on the company form', async () => {
  nav('#/teams/company');
  await submit('company', { name: 'Northwind', website: 'northwind.com', bookingUrl: '' });
  assert.match(html(), /Add your Calendly link/);
  await submit('company', { name: 'Northwind', website: 'northwind.com', bookingUrl: 'calendly.com/maya' });
  assert.match(html(), /full address starting with https/);
  await submit('company', { name: 'Northwind', website: 'northwind.com', bookingUrl: 'http://calendly.com/maya' });
  assert.match(html(), /full address starting with https/);
});

test('tier drawer has job-title keywords and the matches search is by job title', async () => {
  const st = await store();
  nav('#/teams/tiers');
  await click({ act: 'addtier' });
  assert.match(html(), /Current job title/); assert.match(html(), /id="td-titles"/); assert.match(html(), /press Return/);
  assert.match(html(), /won.t see actual titles/i);
  st.ui.draft.name = 'PMs';
  st.ui.tt = 'product manager'; await key('Enter', { id: 'td-titles' });
  assert.deepEqual(st.ui.draft.titles, ['product manager']); assert.equal(st.ui.tt, '', 'box is cleared after Return');
  st.ui.tt = 'Product Manager'; await click({ tadd: '' });
  assert.deepEqual(st.ui.draft.titles, ['product manager'], 'repeats are ignored');
  st.ui.tt = 'head of product'; await click({ tadd: '' }); await click({ tr: '1' });
  assert.deepEqual(st.ui.draft.titles, ['product manager'], 'the x removes a title');
  st.ui.tt = 'pm, apm';   // a comma is part of one title now, not a separator
  await click({ savetier: '' });
  const t = st.db.tiers.at(-1);
  assert.deepEqual(t.titles, ['product manager', 'pm, apm'], 'titles are saved as a list, including one still typed');
  assert.match(html(), /Title: product manager/, 'tier card shows the titles');
  nav('#/teams/matches'); assert.match(html(), /placeholder="Search by job title"/);
});

test('tier drawer shows every filter in Company / Role / Personal groups', async () => {
  const st = await store();
  nav('#/teams/tiers');
  await click({ act: 'addtier' });
  const h = html();
  for (const l of ['Company headcount', 'Company headquarters location', 'Function', 'Current job title', 'Seniority level', 'Geography', 'Industry']) assert.ok(h.includes(l), l);
  assert.ok(h.indexOf('>Company<') < h.indexOf('>Role<') && h.indexOf('>Role<') < h.indexOf('>Personal<'));
  assert.ok((h.match(/data-fa="industry" data-fm="inc"/g) || []).length >= 494, 'whole list is there to scroll');
  assert.match(h, /data-fa="func" data-fm="inc"/); assert.match(h, /data-fa="func" data-fm="exc"/);
  assert.doesNotMatch(h, /data-fa="headcount"/, 'headcount is a plain multi-select');
});

test('include and exclude buttons set the draft, switch sides, and clear', async () => {
  const st = await store();
  nav('#/teams/tiers');
  await click({ act: 'addtier' });
  await click({ fa: 'func', fm: 'inc', fv: 'Sales' });
  await click({ fa: 'func', fm: 'exc', fv: 'Legal' });
  await click({ fa: 'industry', fm: 'exc', fv: 'Banking' });
  await click({ fh: '51-200' });
  assert.deepEqual(st.ui.draft.f.func, { inc: ['Sales'], exc: ['Legal'] });
  assert.deepEqual(st.ui.draft.f.industry.exc, ['Banking']); assert.deepEqual(st.ui.draft.f.headcount, ['51-200']);
  assert.match(html(), /class="fsel inc"/); assert.match(html(), /class="fsel exc"/);
  await click({ fa: 'func', fm: 'exc', fv: 'Sales' });   // switching sides moves it
  assert.deepEqual(st.ui.draft.f.func, { inc: [], exc: ['Legal', 'Sales'] });
  await click({ fa: 'func', fm: 'exc', fv: 'Sales' });   // clicking the active one clears it
  assert.deepEqual(st.ui.draft.f.func.exc, ['Legal']);
  await click({ fr: 'func', fm: 'exc', fv: 'Legal' });   // the x on a chip
  assert.deepEqual(st.ui.draft.f.func, { inc: [], exc: [] });
  st.ui.draft.name = 'Sales leaders'; await click({ fa: 'seniority', fm: 'inc', fv: 'Director' });
  await click({ savetier: '' });
  const t = st.db.tiers.at(-1);
  assert.deepEqual(t.f.seniority.inc, ['Director']); assert.deepEqual(t.f.industry.exc, ['Banking']);
  assert.match(html(), /Seniority level: Director/); assert.match(html(), /class="chip ex">Not industry: Banking/);
});

test('searching a long filter list narrows it', async () => {
  const { resultsHtml } = await import('../js/views/picker.js');
  const st = await store();
  const d = { f: { industry: { inc: ['Banking'], exc: [] } } };
  const r = resultsHtml('industry', { f: { ...d.f } }, 'bank');
  assert.match(r, /Banking/); assert.match(r, /Investment Banking/); assert.doesNotMatch(r, /Chiropractors/);
  assert.match(r, /frow inc/, 'selected values are highlighted');
  assert.match(resultsHtml('geo', { f: { geo: { inc: [], exc: [] } } }, 'austin'), /Austin, Texas, United States/);
  assert.match(resultsHtml('industry', { f: d.f }, 'zzzz'), /No matches/);
  for (const [k, q] of [['industry', ''], ['industry', 'e'], ['func', ''], ['seniority', 'e'], ['hq', 'a'], ['geo', 'new']]) {
    const n = (resultsHtml(k, { f: { [k]: { inc: [], exc: [] } } }, q).match(/class="frow/g) || []).length;
    assert.ok(n >= 1, `${k} "${q}" shows ${n} rows`);
  }
  assert.match(resultsHtml('func', { f: { func: { inc: [], exc: [] } } }, 'customer'), /Customer Success and Support/);
  assert.match(resultsHtml('seniority', { f: { seniority: { inc: [], exc: [] } } }, 'owner'), /Owner \/ Partner/);
});

test('a new gift has no pre-filled value and shows a $ in front; every filter list has a search', async () => {
  const st = await store();
  nav('#/teams/tiers');
  await click({ act: 'addtier' });
  assert.equal(st.ui.draft.gifts[0].val, '');
  await click({ addgift: '' });
  assert.equal(st.ui.draft.gifts[1].val, '');
  const h = html();
  assert.doesNotMatch(h, /data-draft="giftVal"[^>]*value="35"/); assert.match(h, /class="money"><span aria-hidden="true">\$<\/span>/);
  for (const k of ['hq', 'func', 'seniority', 'geo', 'industry']) assert.ok(h.includes(`data-fq="${k}"`), `search box for ${k}`);
  const { resultsHtml } = await import('../js/views/picker.js');
  const r = resultsHtml('func', st.ui.draft, 'sal');
  assert.match(r, /Sales/); assert.doesNotMatch(r, /Engineering/);
  assert.match(resultsHtml('seniority', st.ui.draft, 'direct'), /Director/);
});

test('every seniority and function option gets through sign-up step 2', async () => {
  const { SENIORITY, FUNCTIONS } = await import('../js/filters.js');
  const { validateStep } = await import('../js/views/signup.js');
  const base = { role: 'PM', company: 'Contoso', website: 'contoso.com', geography: 'Austin, Texas, United States', employer: 'Other private company', sizeManual: '51-200', industryManual: 'Software Development', hqManual: 'Boston, Massachusetts, United States' };
  for (const seniority of SENIORITY) for (const fn of [FUNCTIONS[0], FUNCTIONS.at(-1)]) assert.deepEqual(validateStep('people', 1, { ...base, function: fn, seniority }), {}, `${fn} / ${seniority}`);
  assert.equal(validateStep('people', 1, { ...base, function: 'Sales', seniority: '' }).seniority, 'Choose your seniority.');
});

test('teams sign-up and company page offer an email opt-in; people profile has an additional email', async () => {
  const { initSignup, signupView } = await import('../js/views/signup.js');
  const st = await store();
  initSignup('teams'); st.ui.su.step = 1;
  assert.match(signupView('teams'), /Email me updates/);
  assert.equal(st.ui.su.d.emailOffers, true);
  nav('#/teams/company');
  assert.match(html(), /data-setting="emailOffers"/);
  st.session.people = true; st.account.verified = true; st.account.company = { name: 'Contoso', website: 'contoso.com', domain: 'contoso.com', status: 'verified' };
  nav('#/people/profile');
  assert.match(html(), /name="altEmail"/); assert.match(html(), /Additional email/);
});

test('data download button is on both accounts; privacy page covers extra email and retention', async () => {
  const st = await store();
  st.session.people = true; st.account.verified = true; st.account.company = { name: 'Contoso', website: 'contoso.com', domain: 'contoso.com', status: 'verified' };
  nav('#/people/profile');
  assert.match(html(), /data-act="exportdata"/); assert.match(html(), /Download my data/);
  nav('#/legal/privacy');
  const h = html();
  assert.match(h, /additional \(non-work\) email/); assert.match(h, /Backups:/); assert.match(h, /turn them off and our mailing address/);
});

test('admin sign-in has a Forgot password flow (email, then code and new password)', async () => {
  nav('#/admin/login');
  assert.match(html(), /Forgot password\?/); clean();
  await click({ act: 'adminforgot' });
  assert.match(html(), /Reset your password/); assert.match(html(), /name="email"/); clean();
  const { ui } = await store();
  ui.adminForgot.email = 'boss@acme-test.com'; ui.adminForgot.step = 2;
  await click({ act: 'adminforgotresend' });   // no server in tests: it fails, and the screen redraws on step 2
  await tick2(); await tick2();
  assert.match(html(), /name="code"/); assert.match(html(), /boss@acme-test\.com/); assert.match(html(), /Set new password/); clean();
  await click({ act: 'adminforgotback' });
  assert.match(html(), /Review console/); assert.doesNotMatch(html(), /name="code"/);
});
const tick2 = () => new Promise((r) => setImmediate(r));

test('typing a company name offers matches; picking one fills employer, industry, headcount and headquarters', async () => {
  const realFetch = globalThis.fetch; let asked = '';
  globalThis.fetch = async (url) => { asked = String(url); return { ok: true, json: async () => ({ results: [{ name: 'Acme Software', website: 'acme.com', size: '51-200', industry: 'Software Development', hq: 'Austin, Texas, United States', employer: 'Technology or software company' }] }) }; };
  try {
    const { ui } = await store();
    const { initSignup, signupView } = await import('../js/views/signup.js');
    nav('#/people/signup'); await tick2(); initSignup('people'); ui.su.step = 1;
    fill({ company: 'Acme So' });
    for (let i = 0; i < 5; i++) await tick2();   // (the test helper runs timers at once, so the pause is skipped)
    assert.match(asked, /\/api\/company\/lookup\?name=Acme%20So/);
    assert.equal(ui.su.sugg.length, 1);
    assert.match(signupView('people'), /Fills in the rest/); assert.match(signupView('people'), /US companies only/);
    assert.match(signupView('people'), /data-pickco="0"/); assert.match(signupView('people'), /Acme Software/);
    await click({ pickco: '0' });
    assert.equal(ui.su.d.company, 'Acme Software'); assert.equal(ui.su.d.website, 'acme.com');
    assert.equal(ui.su.d.employer, 'Technology or software company'); assert.equal(ui.su.d.industryManual, 'Software Development');
    assert.equal(ui.su.d.sizeManual, '51-200'); assert.equal(ui.su.d.hqManual, 'Austin, Texas, United States');
    assert.match(signupView('people'), /Filled in from company data/); assert.equal(ui.su.sugg.length, 0);
    const { validateStep } = await import('../js/views/signup.js');
    assert.deepEqual(validateStep('people', 1, { ...ui.su.d, role: 'PM', function: 'Sales', seniority: 'Director', geography: 'Austin, Texas, United States' }), {}, 'the filled values pass the form checks');
  } finally { globalThis.fetch = realFetch; }
});

test('company page lists teammates in the shared workspace; a teammate sees details read-only', async () => {
  const st = await store();
  st.session.teams = true; st.account.verified = true; st.account.email = 'sam@contoso.com';
  st.account.company = { name: 'Contoso', website: 'contoso.com', domain: 'contoso.com', status: 'verified', bookingUrl: 'https://calendly.com/x' };
  const members = [{ name: 'Ana Lee', email: 'ana@contoso.com', role: 'CEO', owner: true, you: false }, { name: 'Sam Roe', email: 'sam@contoso.com', role: 'Sales', owner: false, you: true }];
  st.account.team = { owner: true, members: members.map((m) => ({ ...m, owner: m.email === 'ana@contoso.com', you: m.email === 'ana@contoso.com' })) };
  nav('#/teams/company');
  assert.match(html(), /Your team/); assert.match(html(), /sam@contoso\.com/); assert.match(html(), /Save and re-check/);
  st.account.team = { owner: false, members };
  nav('#/teams/tokens'); nav('#/teams/company');
  assert.match(html(), /Your team/); assert.match(html(), /managed by ana@contoso\.com/);
  assert.doesNotMatch(html(), /Save and re-check/); assert.match(html(), /readonly/);
});
