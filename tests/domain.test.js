import test from 'node:test';
import assert from 'node:assert/strict';
import { restrictedDomain, foreignDomain, domainProblem, normalizePhone, isUS, employerBlocked, domainMatches, dom, FREE_EMAIL } from '../js/domain.js';

test('government, military, education and health domains are blocked', () => {
  for (const x of ['a@epa.gov', 'a@army.mil', 'a@mit.edu', 'a@city.gov.au', 'a@x.k12.ca.us', 'a@dhs.state.ny.us', 'a@mayoclinic.org', 'a@massgeneralhospital.org', 'a@kp.health', 'a@bankofamerica.com', 'https://www.cityhospital.com/x'])
    assert.ok(restrictedDomain(x), x);
});
test('ordinary company domains are allowed', () => {
  for (const x of ['a@northwind.com', 'a@stripe.com', 'a@acme.io', 'a@acme.us', 'a@acme.org', 'acme.co']) assert.equal(domainProblem(x), '', x);
});
test('other countries are blocked, but .io/.ai/.co/.us are not', () => {
  for (const x of ['a@acme.co.uk', 'a@siemens.de', 'a@acme.com.au', 'acme.fr', 'a@acme.ca']) assert.ok(foreignDomain(x), x);
  for (const x of ['a@x.io', 'a@x.ai', 'a@x.co', 'a@x.us', 'a@x.com']) assert.ok(!foreignDomain(x), x);
});
test('phone numbers: US/Canada (+1) only', () => {
  assert.equal(normalizePhone('(555) 123-4567'), '+15551234567');
  assert.equal(normalizePhone('+1 555 123 4567'), '+15551234567');
  assert.equal(normalizePhone('+44 20 7123 4567'), null);
  assert.equal(normalizePhone('12345'), null);
});
test('country field: empty or US variants pass, others fail', () => {
  for (const c of ['', 'US', 'usa', 'United States', 'United States of America']) assert.ok(isUS(c), c);
  for (const c of ['Canada', 'France', 'UK']) assert.ok(!isUS(c), c);
});
test('employer types: the four excluded sectors are blocked', () => {
  for (const t of ['Government or public sector', 'Healthcare (hospital, clinic, health system)', 'Financial services (bank, insurance, investing)', 'Education (school, college, university)']) assert.ok(employerBlocked(t), t);
  for (const t of ['Technology or software company', 'Other private company']) assert.ok(!employerBlocked(t), t);
});
test('email domain must match the company website', () => {
  assert.ok(domainMatches('maya@northwind.com', 'https://www.northwind.com'));
  assert.ok(domainMatches('maya@sales.northwind.co.uk', 'northwind.co.uk'));
  assert.ok(!domainMatches('maya@other.com', 'northwind.com'));
  assert.ok(!domainMatches('maya@someone.github.io', 'someone.github.io'), 'shared hosting proves nothing');
});
test('free email addresses are recognized; website cleanup', () => {
  assert.ok(FREE_EMAIL.test('a@gmail.com') && !FREE_EMAIL.test('a@northwind.com'));
  assert.equal(dom('https://www.Northwind.com/about'), 'northwind.com');
});

import { titleMatch } from '../js/domain.js';
test('job-title keyword search', () => {
  assert.ok(titleMatch('Senior Product Manager', 'product manager'));
  assert.ok(titleMatch('Senior Product Manager', 'PRODUCT'), 'case does not matter');
  assert.ok(!titleMatch('Product Designer', 'product manager'), 'every word in a phrase must appear');
  assert.ok(titleMatch('PM', 'product manager, pm'), 'commas separate alternatives');
  assert.ok(titleMatch('Head of Product', 'product manager, head of product'));
  assert.ok(!titleMatch('Engineer', 'product manager, pm'));
  assert.ok(titleMatch('Anything', ''), 'no keyword matches everyone');
  assert.ok(titleMatch('Anything', ' , '), 'blank phrases are ignored');
  assert.ok(!titleMatch('', 'product'), 'no title never matches a keyword');
});

import { titleList, titleMatch as tm } from '../js/domain.js';
test('job titles: a list of titles, repeats dropped, commas stay inside a title; old comma strings still work', () => {
  assert.deepEqual(titleList(['Product Manager', ' product manager ', '', 'Head of Product']), ['Product Manager', 'Head of Product']);
  assert.deepEqual(titleList('pm, apm ,'), ['pm', 'apm']);
  assert.equal(titleList(Array.from({ length: 40 }, (_, i) => `t${i}`)).length, 20);
  assert.ok(tm('Senior Product Manager', ['head of product', 'product manager']));
  assert.ok(!tm('Designer', ['product manager'])); assert.ok(tm('anything', [])); assert.ok(tm('Senior PM', 'pm, apm'));
});
