// Who fits a tier. Pure functions, no database, so they are easy to test.
import { OPT } from '../js/data.js';

// chip text -> category ("Director" -> "Seniority")
const CAT = {};
for (const [cat, list] of Object.entries(OPT)) for (const v of list) CAT[v] = cat;

/** A tier's `who` chips, grouped by category: { Seniority: ['Director','VP'], ... }. Unknown chips are ignored. */
export function criteria(who) {
  const out = {};
  for (const chip of who || []) if (CAT[chip]) (out[CAT[chip]] ??= []).push(chip);
  return out;
}

/** A person's attributes for matching: { Function, Seniority, 'Company size', Vertical, Geography } (empty string when unknown). */
export function attrs(row) {
  return {
    Function: row.func || '', Seniority: row.seniority || '', Geography: row.geography || '',
    'Company size': row.size || row.size_manual || '',   // looked-up value wins, the person's own answer is the fallback
    Vertical: row.vertical || row.vertical_manual || '',
  };
}

/** Within a category any chip may match; across categories every one must. An unknown attribute never matches a filter on it. */
export function fits(a, who) {
  const c = criteria(who);
  return Object.entries(c).every(([cat, chips]) => a[cat] && chips.includes(a[cat]));
}

/** "Product · Director · 1,001-5,000" for the matches table. */
export const describe = (a) => ['Function', 'Seniority', 'Company size', 'Vertical', 'Geography'].map((k) => a[k]).filter(Boolean).join(' · ');
