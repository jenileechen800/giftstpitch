# giftspitch

A two-sided "gift for a demo" web app:

- **People** (`#/people/...`) see gift offers from companies, book a short demo to claim one, track their gifts, and manage their profile.
- **Teams** (`#/teams/...`) define up to three ideal-customer tiers, attach a gift to each, send offers to matching people, and track every gift they've sent.

There's no backend yet. Data starts from `js/data.js` and is saved in the browser's localStorage, so your changes survive a refresh. Use **Profile → Reset demo data** to start over.

## Run it

ES modules don't load from `file://`, so serve the folder:

```bash
npm run dev                 # http://localhost:5173
# or, without Node:
python3 -m http.server 5173
```

Sign in with any valid-looking email and any password.

| Page | URL |
| --- | --- |
| People sign in | `#/people/login` |
| Offers / My gifts / Profile | `#/people/offers`, `#/people/history`, `#/people/profile` |
| Teams sign in | `#/teams/login` |
| Overview / Tiers / Matches / Sent | `#/teams/overview`, `#/teams/tiers`, `#/teams/matches`, `#/teams/sent` |

## Project layout

```
giftspitch/
├── index.html
├── css/styles.css          # Design tokens + all components (editorial look, sky-blue accent)
├── js/
│   ├── main.js             # render() and every event handler
│   ├── router.js           # hash routes + sign-in guard
│   ├── store.js            # db (persisted), session, ui (transient)
│   ├── data.js             # seed data and option lists
│   ├── ui.js               # HTML helpers: icons, avatars, money, toast
│   └── views/
│       ├── auth.js         # sign-in page (both portals)
│       ├── people.js       # Offers, My gifts, Profile
│       ├── teams.js        # Overview, Tiers & gifts, Matches, Sent gifts
│       └── overlays.js     # booking modal, tier editor drawer
└── mockups/editorial-blue-v2.html   # the approved design mockup
```

## Design

- Ground `#F6F2EB` (cream), ink `#1A1714`, accent sky blue `#4BA3E3` (text on light: `#1F6FAE`)
- Headings: Fraunces (serif). Body: DM Sans. Icons: Tabler.
- Tier colors: blue, violet `#7A5AF8`, green `#2F7A4F`

## Next steps

- Real auth and a backend replacing `store.js`
- A matching engine that scores people against tier criteria
- Calendar integration for demo slots; gift fulfillment after a completed demo
