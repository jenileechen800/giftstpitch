# giftspitch — notes for Claude Code

Vanilla HTML/CSS/JS (ES modules), no build step. Run `npm run dev` or `python3 -m http.server 5173`.

## Conventions
- Views (`js/views/*.js`) are pure functions returning HTML strings. Never touch the DOM in a view.
- All events are delegated in `js/main.js`. Clickable elements use `data-*` attributes (`data-act`, `data-book`, `data-edit`…); add the handler there.
- Navigation uses real links (`href="#/teams/tiers"`); `router.js` guards signed-out routes.
- Persistent data lives in `db` (store.js). After changing it call `rerender()` (saves + renders). Transient UI state goes in `ui`.
- Always `esc()` user-entered text before interpolating into HTML.
- Use the CSS variables in `css/styles.css`; the approved look is `mockups/editorial-blue-v2.html`. Keep the sky-blue accent, Fraunces headings and DM Sans body.
