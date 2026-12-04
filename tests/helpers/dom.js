// A tiny fake browser, enough to run the real app (js/main.js) with no dependencies.
// Import this file FIRST in a test file; it installs the globals and loads the app.
const els = {}, H = {}, ls = {};
const mk = (id) => ({ id, innerHTML: '', value: '', disabled: false, dataset: {}, style: {}, classList: { contains: () => false, toggle() {} },
  focus() {}, setSelectionRange() {}, remove() {}, querySelector: () => ({ onclick: null }), setAttribute() {} });
let hash = '';
globalThis.location = { get hash() { return hash; }, set hash(v) { hash = v; H.hashchange?.forEach((f) => f()); }, search: '', pathname: '/', reload() {} };
globalThis.history = { replaceState(_, __, h) { hash = h; } };
globalThis.localStorage = { getItem: (k) => ls[k] ?? null, setItem: (k, v) => (ls[k] = v), removeItem: (k) => delete ls[k] };
globalThis.document = { title: '', body: { style: {}, appendChild() {} }, getElementById: (id) => (els[id] ??= mk(id)),
  querySelector: () => null, querySelectorAll: () => [], createElement: () => mk(), addEventListener: (t, f) => (H[t] ??= []).push(f) };
globalThis.window = { addEventListener: (t, f) => (H[t] ??= []).push(f), dispatchEvent: () => H.hashchange?.forEach((f) => f()), scrollTo() {} };
globalThis.HashChangeEvent = class {};
globalThis.confirm = () => true;
globalThis.setTimeout = (f) => { f(); return 0; };
globalThis.clearTimeout = () => {};
globalThis.FormData = class { constructor(f) { this.f = f.fields; } get(k) { return this.f[k] ?? ''; } };
globalThis.fetch = async () => { throw new Error('offline'); };   // no server in tests: the app runs in its offline demo mode

await import('../../js/main.js');

/** The page as text (main area plus any open popup). */
export const html = () => els.root.innerHTML + els.overlay.innerHTML;
export const tick = () => new Promise((r) => setImmediate(r));
export const nav = (h) => { location.hash = h; };
export const click = async (ds) => { H.click.forEach((f) => f({ preventDefault() {}, target: { closest: () => ({ dataset: ds, tagName: 'BUTTON', getAttribute: () => null, classList: { contains: () => false } }) } })); await tick(); };
export const submit = async (form, fields = {}) => { await Promise.all(H.submit.map((f) => f({ preventDefault() {}, target: { closest: () => ({ dataset: { form }, fields }) } }))); await tick(); };
/** Type into a sign-up field: fill({ email: 'a@b.com' }) */
export const fill = (obj) => { for (const [k, v] of Object.entries(obj)) H.input.forEach((f) => f({ target: { id: '', dataset: { su: k }, value: v, closest: () => null, insertAdjacentHTML() {} } })); };
export const store = () => import('../../js/store.js');

/** Press a key in an element (for example `key('Enter', { id: 'td-titles' })`). */
export const key = async (k, target = {}) => { (H.keydown || []).forEach((f) => f({ key: k, preventDefault() {}, target: { id: '', matches: () => false, ...target } })); await tick(); };
