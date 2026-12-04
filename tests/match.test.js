import test from 'node:test';
import assert from 'node:assert/strict';
import { fits, personAttrs, describe, emptyFilters, cleanFilters, filtersOf, describeFilters, industryOf, bucketOf, regionOf, FUNCTIONS, SENIORITY, HEADCOUNT, INDUSTRIES } from '../js/filters.js';
import { inPlace, knownUSLocation, knownLocation, LOCATIONS, US_LOCATIONS } from '../js/locations.js';

const person = personAttrs({ func: 'Product Management', seniority: 'Director', geography: 'San Francisco, California, United States', employees: 1500,
  industry: 'computer software', hq_manual: 'Austin, Texas, United States' });
const f = (patch = {}) => cleanFilters({ ...emptyFilters(), ...patch });

test('the lists have the values from the brief', () => {
  assert.equal(FUNCTIONS.length, 26); assert.ok(FUNCTIONS.includes('Customer Success and Support'));
  assert.equal(SENIORITY.length, 11); assert.ok(SENIORITY.includes('Owner / Partner'));
  assert.equal(HEADCOUNT.length, 8);
  assert.equal(INDUSTRIES.length, 494); assert.ok(INDUSTRIES.includes('Chiropractors') && INDUSTRIES.includes('Fire Protection'));
  assert.equal(new Set(INDUSTRIES.map((x) => x.toLowerCase())).size, INDUSTRIES.length);
});
test('an empty filter matches everyone', () => assert.ok(fits(person, emptyFilters())));
test('include: the value must be in the list', () => {
  assert.ok(fits(person, f({ func: { inc: ['Product Management', 'Sales'], exc: [] } })));
  assert.ok(!fits(person, f({ func: { inc: ['Sales'], exc: [] } })));
});
test('exclude: people with that value are ruled out', () => {
  assert.ok(!fits(person, f({ seniority: { inc: [], exc: ['Director'] } })));
  assert.ok(fits(person, f({ seniority: { inc: [], exc: ['Senior'] } })));
});
test('across filters every one must pass', () => assert.ok(!fits(person, f({ func: { inc: ['Product Management'], exc: [] }, seniority: { inc: ['CXO'], exc: [] } }))));
test('unknown values never satisfy an include, and never trip an exclude', () => {
  const none = personAttrs({});
  assert.ok(!fits(none, f({ func: { inc: ['Sales'], exc: [] } })));
  assert.ok(fits(none, f({ func: { inc: [], exc: ['Sales'] } })));
});
test('geography works by containment: a state includes its cities, a country its states', () => {
  assert.ok(fits(person, f({ geo: { inc: ['California, United States'], exc: [] } })));
  assert.ok(fits(person, f({ geo: { inc: ['United States'], exc: [] } })));
  assert.ok(!fits(person, f({ geo: { inc: ['New York, United States'], exc: [] } })));
  assert.ok(!fits(person, f({ geo: { inc: [], exc: ['San Francisco, California, United States'] } })));
  assert.ok(!fits(person, f({ geo: { inc: [], exc: ['California, United States'] } })));
});
test('headquarters filter uses the company location', () => {
  assert.ok(fits(person, f({ hq: { inc: ['Texas, United States'], exc: [] } })));
  assert.ok(!fits(person, f({ hq: { inc: ['California, United States'], exc: [] } })));
});
test('headcount matches a number against buckets, and an older bucket by overlap', () => {
  assert.equal(person.headcount, '1,001-5,000');
  assert.ok(fits(person, f({ headcount: ['1,001-5,000'] })));
  assert.ok(!fits(person, f({ headcount: ['1-10', '11-50'] })));
  const old = personAttrs({ size_manual: '201-1,000' });   // chosen from the old, coarser list
  assert.ok(fits(old, f({ headcount: ['501-1,000'] })) && fits(old, f({ headcount: ['201-500'] })) && !fits(old, f({ headcount: ['1,001-5,000'] })));
  assert.ok(!fits(personAttrs({}), f({ headcount: ['1-10'] })));
});
test('the looked-up industry is mapped to the list; the typed one is the fallback', () => {
  assert.equal(person.industry, 'Software Development');
  assert.equal(personAttrs({ industry: 'Information Technology & Services' }).industry, 'Information Technology & Services');
  assert.equal(personAttrs({ industry: 'zzz', industry_manual: 'Robotics Engineering' }).industry, 'Robotics Engineering');
  assert.ok(fits(person, f({ industry: { inc: ['Software Development'], exc: [] } })));
  assert.ok(!fits(person, f({ industry: { inc: [], exc: ['Software Development'] } })));
});
test('cleanFilters drops unknown values, repeats, and values both included and excluded', () => {
  const c = cleanFilters({ func: { inc: ['sales', 'Sales', 'Nonsense'], exc: ['Sales', 'Legal'] }, headcount: ['1-10', 'bad'], geo: 'x', industry: null });
  assert.deepEqual(c.func, { inc: ['Sales'], exc: ['Legal'] });
  assert.deepEqual(c.headcount, ['1-10']);
  assert.deepEqual(c.geo, { inc: [], exc: [] });
  assert.deepEqual(cleanFilters('junk'), emptyFilters());
});
test('tiers saved with the old chips still work', () => {
  const t = filtersOf({ who: ['Product', 'Director', 'VP', '1,001-5,000', '5,000+', 'SaaS', 'North America'] });
  assert.deepEqual(t.func.inc, ['Product Management']);
  assert.deepEqual(t.seniority.inc, ['Director', 'Vice President']);
  assert.deepEqual(t.headcount, ['1,001-5,000', '5,001-10,000', '10,001+']);
  assert.ok(fits(person, t));
});
test('describeFilters gives short labels, marking exclusions', () => {
  const d = describeFilters(f({ func: { inc: ['Sales'], exc: ['Legal'] }, headcount: ['51-200'] }));
  assert.deepEqual(d.map((x) => [x.text, x.ex]), [['Headcount: 51-200', false], ['Function: Sales', false], ['Not function: Legal', true]]);
});
test('describe shows no finer location than the state', () => {
  assert.match(describe(person), /Product Management · Director · 1,001-5,000 employees · Software Development · California$/);
  assert.equal(regionOf('San Francisco, California, United States'), 'California');
  assert.equal(regionOf('United States'), 'United States');
  assert.equal(regionOf('Paris, France'), 'France');
});
test('places', () => {
  assert.ok(inPlace('Austin, Texas, United States', 'texas, united states') && !inPlace('Austin, Texas, United States', 'Texas'));
  assert.ok(!inPlace('', 'United States'));
  assert.ok(knownUSLocation('Boston, Massachusetts, United States') && !knownUSLocation('London, United Kingdom') && !knownUSLocation('Canada'));
  assert.ok(knownLocation('Canada') && knownLocation('London, United Kingdom') && knownLocation('Tokyo, Japan'));
  assert.ok(LOCATIONS.length > 450 && US_LOCATIONS.length > 200 && US_LOCATIONS.every(knownLocation));
});
test('industryOf and bucketOf', () => { assert.equal(industryOf('hospital & health care'), 'Hospitals and Health Care'); assert.equal(industryOf('???'), ''); assert.equal(bucketOf(5000), '1,001-5,000'); assert.equal(bucketOf(20000), '10,001+'); assert.equal(bucketOf(null), null); });
