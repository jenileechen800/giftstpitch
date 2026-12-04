// The tier editor's filter section: one block per filter, grouped Company / Role / Personal.
// Filters marked with a star in the brief (function, seniority, industry, geography, headquarters) let a team
// Include or Exclude each value, with a search box for the long lists. Headcount is a plain multi-select, job title a keyword box.
import { ui } from '../store.js';
import { esc, ic } from '../ui.js';
import { FACETS, facet } from '../filters.js';
import { searchPlaces } from '../locations.js';

/** The values to list for a filter given what was typed (the box shows three at a time; the rest scroll). */
export function optionsFor(key, q) {
  return searchPlaces(facet(key).list, q, 1000);
}

/** The rows under a search box. Rebuilt on its own while typing, so the box keeps focus. */
export function resultsHtml(key, draft, q = '') {
  const f = draft.f[key], list = facet(key).list, rows = optionsFor(key, q);
  const body = rows.map((v) => {
    const inc = f.inc.includes(v), exc = f.exc.includes(v);
    const btn = (mode, text, on) => `<button type="button" class="fbtn ${mode} ${on ? 'on' : ''}" data-fa="${key}" data-fm="${mode}" data-fv="${esc(v)}" aria-pressed="${on}" aria-label="${text} ${esc(v)}">${text}</button>`;
    return `<div class="frow ${inc ? 'inc' : exc ? 'exc' : ''}"><span class="fname">${esc(v)}</span>${btn('inc', 'Include', inc)}${btn('exc', 'Exclude', exc)}</div>`;
  }).join('');
  return rows.length ? body : `<div class="fhint">No matches for “${esc(q)}”.</div>`;
}

const pill = (key, mode, v) => `<span class="fsel ${mode}">${mode === 'inc' ? ic('check', 12) : ic('x', 12)} ${esc(v)}<button type="button" class="fx" data-fr="${key}" data-fm="${mode}" data-fv="${esc(v)}" aria-label="Remove ${esc(v)}">${ic('x', 12)}</button></span>`;

function ieBlock(fc, d) {
  const f = d.f[fc.key], q = ui.fq?.[fc.key] || '';
  const sel = [...f.inc.map((v) => pill(fc.key, 'inc', v)), ...f.exc.map((v) => pill(fc.key, 'exc', v))].join('');
  return `<div class="facet"><h5>${fc.label}</h5>
    ${sel ? `<div class="fsels">${sel}</div>` : ''}
    <input class="fsearch" type="search" data-fq="${fc.key}" value="${esc(q)}" placeholder="Search ${esc(fc.label.toLowerCase())}…" autocomplete="off" aria-label="Search ${esc(fc.label.toLowerCase())}">
    <div class="fres" id="fr-${fc.key}">${resultsHtml(fc.key, d, q)}</div></div>`;
}

function field(fc, d) {
  if (fc.kind === 'ie') return ieBlock(fc, d);
  if (fc.kind === 'chips') {
    return `<div class="facet"><h5>${fc.label}</h5><div class="chips">${fc.list.map((v) => `<button type="button" class="chip ${d.f.headcount.includes(v) ? 'on' : ''}" data-fh="${esc(v)}" aria-pressed="${d.f.headcount.includes(v)}">${esc(v)}</button>`).join('')}</div></div>`;
  }
  const titles = (d.titles || []).map((t, i) => `<span class="fsel inc">${esc(t)}<button type="button" class="fx" data-tr="${i}" aria-label="Remove ${esc(t)}">${ic('x', 12)}</button></span>`).join('');
  return `<div class="facet"><h5><label for="td-titles">${fc.label}</label></h5>
    ${titles ? `<div class="fsels">${titles}</div>` : ''}
    <div class="tadd"><input id="td-titles" data-tt type="text" value="${esc(ui.tt || '')}" placeholder="Type a job title, then press Return" autocomplete="off" maxlength="80"><button type="button" class="btn line sm" data-tadd>${ic('plus', 14)} Add</button></div>
    <div class="fhint">Add as many as you like. A person matches if their title contains the words of any one of them. You won't see actual titles until someone accepts.</div></div>`;
}

/** All filter blocks for the open tier. */
export function filtersHtml(d) {
  return ['Company', 'Role', 'Personal'].map((g) => `<section class="fgroup"><h4>${g}</h4>${FACETS.filter((f) => f.group === g).map((f) => field(f, d)).join('')}</section>`).join('');
}
