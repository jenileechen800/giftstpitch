import { FUNCTIONS, SENIORITY, HEADCOUNT } from './filters.js';

// Seed data. On first load this is copied into localStorage (see store.js);
// replace store.js with API calls when a backend exists.

export const STEPS = ['Booked', 'Demo done', 'Shipped', 'Delivered'];

// Bookable days for the demo picker: [weekday, date, times]
// The next five weekdays, starting tomorrow. Booked as e.g. "Wed, Dec 2 · 2:30 PM" (Pacific).
const SLOTS = [['9:00 AM', '1:00 PM'], ['10:00 AM', '11:30 AM', '3:00 PM'], ['2:30 PM', '4:00 PM'], ['11:00 AM', '3:30 PM'], ['9:30 AM', '2:00 PM']];
export const DAYS = (() => {
  const out = [], d = new Date();
  while (out.length < 5) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() === 0 || d.getDay() === 6) continue;
    out.push([d.toLocaleDateString('en-US', { weekday: 'short' }), d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), SLOTS[out.length]]);
  }
  return out;
})();

export const TIER_COLORS = ['#4BA3E3', '#7A5AF8', '#2F7A4F'];
export const MAX_TIERS = 3;
export const MAX_GIFTS = 10;
/** A tier's gifts. Older saved tiers had a single `gift`; they read as a list of one. */
export const giftsOf = (t) => (Array.isArray(t?.gifts) && t.gifts.length ? t.gifts : t?.gift ? [t.gift] : []);

export const OPT = {
  Function: FUNCTIONS,
  Seniority: SENIORITY,
  'Company size': HEADCOUNT,
};

export const GIFT_PREFS = ['Tech', 'Coffee', 'Books', 'Outdoors', 'Home', 'Wellness'];


/** What every new account starts with: no offers, history, tiers, matches or sent gifts. */
export function blank() {
  const s = seed();
  return { ...s, me: { ...s.me, name: '', role: '', company: '', email: '', prefs: {}, address: { line1: '', line2: '', city: '', region: '', postal: '', country: '' } }, offers: [], history: [], tiers: [], pool: [], sent: [], budget: { used: 0, limit: 3000 }, tokens: { balance: 10, reserved: 0, available: 10, ledger: [], price: 10, free: 10, canBuy: false } };
}

/** Sample data. Only used by the test scripts; the app itself always starts from blank(). */
export function seed() {
  return {
    me: { name: 'Jordan Lee', role: 'Senior product manager', company: 'Contoso', email: 'jordan.lee@contoso.com',
          prefs: { Tech: true, Coffee: true, Books: true }, emailOffers: true, paused: false },
    offers: [
      { id: 1, co: 'Northwind', coC: '#4BA3E3', item: 'Sony WH-1000XM6', val: 349, min: 30, days: 2, ic: 'headphones', bg: '#E2F0FB', fg: '#1F6FAE', why: 'You fit their Tier 1: product leaders at companies with 1,000+ people' },
      { id: 2, co: 'Lattice Cloud', coC: '#7A5AF8', item: 'Kindle Paperwhite', val: 160, min: 25, days: 10, ic: 'book-2', bg: '#ECE7FE', fg: '#7A5AF8', why: 'Matched on function and seniority' },
      { id: 3, co: 'Fieldnote', coC: '#9A6A12', item: 'Blue Bottle, 3 months', val: 75, min: 30, days: 14, ic: 'coffee', bg: '#F7EACB', fg: '#9A6A12', why: 'Matched on your role and your coffee preference' },
      { id: 4, co: 'Beacon Security', coC: '#2F7A4F', item: 'Yeti Rambler set', val: 45, min: 20, days: 21, ic: 'cup', bg: '#DCEFE2', fg: '#2F7A4F', why: 'Matched on your industry' },
    ],
    history: [
      { co: 'Orbit CRM', item: 'Anker power bank', val: 60, date: 'Oct 14', step: 3, ic: 'battery-charging', bg: '#DCEFE2', fg: '#2F7A4F' },
      { co: 'Tessera', item: 'Moleskine notebook set', val: 35, date: 'Sep 3', step: 3, ic: 'notebook', bg: '#F7EACB', fg: '#9A6A12' },
    ],
    tiers: [
      { name: 'Product leaders', who: ['Product', 'Director', 'VP', '1,001-5,000', '5,000+', 'SaaS', 'Fintech', 'North America'],
        gift: { name: 'Sony WH-1000XM6', val: 349, ic: 'headphones', bg: '#E2F0FB', fg: '#1F6FAE' }, perf: [9, 7] },
      { name: 'Hands-on PMs', who: ['Product', 'Engineering', 'Manager', '201-1,000', 'SaaS'],
        gift: { name: 'Blue Bottle box + Yeti tumbler', val: 110, ic: 'coffee', bg: '#ECE7FE', fg: '#7A5AF8' }, perf: [15, 7] },
    ],
    pool: [
      { n: 'Daniel Wu', t: 'VP of Product', c: 'Fabrikam', tier: 1, s: 96 },
      { n: 'Sofia Alvarez', t: 'Director of Product', c: 'Contoso', tier: 1, s: 91 },
      { n: 'Ben Carter', t: 'Head of Product', c: 'Initech', tier: 1, s: 88 },
      { n: 'Rachel Kim', t: 'VP of Product', c: 'Globex', tier: 1, s: 85 },
      { n: 'Jordan Lee', t: 'Senior PM', c: 'Contoso', tier: 2, s: 90 },
      { n: 'Aisha Khan', t: 'Product Manager', c: 'Hooli', tier: 2, s: 87 },
      { n: 'Luis Romero', t: 'Engineering Manager', c: 'Umbrella', tier: 2, s: 82 },
      { n: 'Nina Patel', t: 'Product Manager', c: 'Vandelay', tier: 2, s: 79 },
      { n: 'Tom Reyes', t: 'Associate PM', c: 'Pied Piper', tier: 3, s: 74 },
      { n: 'Grace Park', t: 'Product Analyst', c: 'Soylent', tier: 3, s: 70 },
    ],
    sent: [
      { who: 'Priya Nair', role: 'VP of Product · Fabrikam', gift: 'Sony WH-1000XM6', t: 1, date: 'Nov 18', st: 3, label: 'Demo done' },
      { who: 'Marcus Chen', role: 'Director of Product · Contoso', gift: 'Sony WH-1000XM6', t: 1, date: 'Nov 15', st: 2, label: 'Booked · Dec 2' },
      { who: 'Elena Garcia', role: 'Product Manager · Globex', gift: 'Blue Bottle box', t: 2, date: 'Nov 9', st: 1, label: 'Awaiting reply' },
      { who: 'Omar Haddad', role: 'Senior PM · Stark', gift: 'Blue Bottle box', t: 2, date: 'Nov 2', st: 0, label: 'Declined' },
    ],
    budget: { used: 2331, limit: 3000 },
  };
}
