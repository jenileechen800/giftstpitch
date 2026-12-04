# Backend (Replit + Postgres)

1. Put this folder in your Replit project and use the built-in PostgreSQL database. Replit sets `DATABASE_URL` for you.
2. `npm install`, then `npm start`. Tables are created and migrated automatically on boot from `server/schema.sql`.
3. Publish. The same server hosts the frontend and `/api/*`.

## Environment variables
| Name | Needed | What it does |
|---|---|---|
| `DATABASE_URL` | yes | Postgres connection (Replit sets it) |
| `ADMIN_EMAILS` | for reviews | Comma-separated emails allowed into the **admin console** (e.g. `you@yourco.com`). The account must already exist and have a verified email (sign up once through either portal). |
| `RESEND_API_KEY` | for real email | Sends verification and review emails through Resend. Without it, messages are printed in the server log (the Console tab), so you can copy the 6-digit code while developing. |
| `MAIL_FROM` | optional | From address, e.g. `GiftsPitch <hello@yourdomain.com>` (must be a domain verified in Resend). |
| `MAIL_ADDRESS` | recommended | Your business mailing address (a PO box is fine). Added to the footer of notice emails, as US anti-spam law (CAN-SPAM) requires. |
| `PUBLIC_URL` | in production | Your site's address, e.g. `https://GiftsPitch.yourname.replit.app`. Used for links in emails and texts, and to check Twilio's webhook. Also the link in the admin alert emails. Defaults to `http://localhost:3000`. |
| `COMPANIES_API_KEY` | optional | Your token from [The Companies API](https://www.thecompaniesapi.com). Turns on company autofill at sign-up: type a company name and pick a match to fill in the website, "Who do you work for?", industry, headcount and headquarters (each search costs 1 credit; results are cached and limited to 30 searches per visitor per 10 minutes). It also does the background lookup by website, and is used before People Data Labs when both keys are set. Without it, people fill the fields in themselves. |
| `PDL_API_KEY` | optional | Looks up each company's headcount, industry, revenue and type from [People Data Labs](https://www.peopledatalabs.com) (free plan: 100 companies a month). Results are cached per website. Without it, people pick their company size and industry themselves in Profile. |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` | for real texts | Sends text messages through Twilio. Without them, texts are printed in the server log. |
| `TWILIO_FROM` | for real texts | Your Twilio number (`+1555...`) or a Messaging Service SID (starts with `MG`). |

## Accounts, verification and company review
- **Sign-up:** `POST /api/signup` (people or teams). Signing in with an unknown email no longer creates an account.
- **Email verification:** a 6-digit code (valid 10 minutes, 5 attempts, resend every 30s). Unverified accounts are sent to the verify page and can't use the app. Changing your email resets verification.
- **Domain check (teams and people):** both sign-ups ask for a company website. The email's domain is compared with it (`js/domain.js`, shared by browser and server). Subdomains and country domains match. Free email providers and shared hosts (github.io, vercel.app...) never auto-match.
  - match -> `verified`
  - mismatch -> `pending`, a manual review
  - People and teams share the same table and rules. A person under review sees a banner, no offers, and can't book demos. A team under review can't send gifts.
- **Manual review:** admins approve or reject with a note (a reason is required to reject) in the **admin console** at `#/admin` (e.g. `https://your-app.replit.app/#/admin`). It has its own sign-in (same email and password as your normal account), search, status tabs (Needs review, Rejected, Approved, Auto-verified, All), quick Google/LinkedIn lookups, and lets you revoke an approval or approve a past rejection. The company is emailed the decision. Admins can't review their own company. A rejected company can fix its website on the Company page and is checked again.
- **Sending gifts and booking demos:** the UI blocks them, and the server also refuses to save new sent gifts or new booked demos, until the email is verified and the company is `verified` or `approved`. People under review also get no offer emails or texts.
- Accounts that existed before this change and have no company yet are asked to add one on the Company page.

## Two accounts per person
Giving gifts (teams) and receiving gifts (people) are separate accounts. The same work email can be used for both: each has its own password, email verification, company check and data. Email is unique per side (`users.side`). Signing in checks the side you're on (and tells you if the email only has an account on the other side). The browser tells the server which portal it is showing (`X-Side` header), so one person can stay signed into both and switch with the link in the header/sidebar. People can't gift their own company (same domain), so your two accounts never gift each other. Admin sign-in works with either account's password.

## Offers, matching and company lookup
- **What people tell us:** function, seniority and region (sign-up and Profile). **Company size and industry come from the company lookup** (People Data Labs, by website). If the lookup finds nothing or no `PDL_API_KEY` is set, Profile asks the person to choose them. A looked-up value wins over a manual one.
- **Matching (filters):** a tier has `f` (filters) plus `titles` (job-title keywords). Filters are Company headcount (multi-select), Company headquarters, Function, Seniority level, Geography and Industry. The last five are Include / Exclude lists. Every filter must pass. An include needs the person's value to be in the list; an exclude only rules out people we know are in it (an unknown value never satisfies an include and never trips an exclude). Places match by containment ("California, United States" includes San Francisco). Headcount compares a number, or an older coarse bucket by overlap. Rules live in `js/filters.js` (shared by browser and server); lists in `js/industries.js` and `js/locations.js`. Tiers saved with the old chips (`who`) are converted on read; old industry and region chips are dropped. A person's industry and headquarters come from the company lookup when it found them, otherwise from what they typed on their profile (`industry_manual`, `hq_manual`). Teams only ever see a person's location as far as the state.
- **Who a team sees:** verified, non-paused people whose company is `verified` or `approved`, who aren't at the team's own company (same registrable domain) and haven't been gifted by this team before. Teams see only name, title, company and the matched attributes.
- **Tiers and gifts:** a tier holds up to 10 gifts (each can have a photo; 3 tiers x 10 photos at 90 KB stays under the 5 MB request limit); the team chooses which gift to send each time (Matches page). The match count on a tier, and the live count while editing, are real: `reach` in the state and `POST /api/reach`.
- **Sending:** `POST /api/send` re-checks every person against the tier, creates the `offers` rows, and runs `notifyOffer`. A team can gift a person once.
- **People's side:** open offers last 14 days. `POST /api/offers/:id/book` (needs an approved company) and `/pass`. Booking emails the team the person's name and work email so they can send the invite.
- **Server-owned data:** a user's offers, history, sent gifts, matches and spend are rebuilt from the `offers` table on every `GET /api/state` and are never saved from the browser.
- **New accounts start empty.** The sample data only appears in the offline preview (static server).

## Email and text sending
- **Teammate invites:** emails go out once, right after the inviter verifies their email. Only addresses on the inviter's own company domain (max 10). The email links to the Teams sign-up.
- **Shared company workspace (one per work domain):** the first Teams account for a company owns the workspace (`users.workspace_id` is NULL for the owner). Anyone who signs up on Teams with an email on that company's main domain joins it automatically (`workspace_id` = owner's id, no new company row, no extra welcome tokens). Once they verify their email they share the owner's company details, gift tiers, token balance, offers and matches. Everything on the server keys off `dataId(userId)`. Sign-up with the company's website but a different email domain is refused. Teammates can't change the company details (the owner does), must keep an email on the company's domain, and keep their own login and profile. If the owner deletes their account, the workspace passes to the longest-standing verified teammate. Tier edits are last-write-wins if two teammates save at once.
- **Text opt-in:** after a person verifies their email, if they asked for texts they get one confirmation text ("Reply STOP to unsubscribe"). Texts are also confirmed when they're turned on later or the number changes.
- **STOP:** point your Twilio number's incoming-message webhook at `PUBLIC_URL/api/sms/inbound` (HTTP POST). STOP/STOPALL/UNSUBSCRIBE/CANCEL/END/QUIT turns off texts for that number. Requests without a valid Twilio signature are rejected. (Twilio itself also blocks further texts to a number that replied STOP.)
- **New-offer notifications:** when a team sends a gift, `notifyOffer()` emails and/or texts the person according to their settings (skips paused people and anyone whose company isn't verified or approved). The **Send me a test notification** button on the People profile uses the same code.
- **US texting rules:** to text US numbers from Twilio you must register your messaging use (10DLC for local numbers, or toll-free verification), which takes days. Until then, texts to US numbers can be blocked.

## API
`GET/PUT/DELETE /api/state`, `POST /api/notify/test`, `POST /api/sms/inbound`, `POST /api/login`, `/api/logout`, `/api/signup`, `/api/verify`, `/api/verify/resend`, `/api/profile`, `/api/company`, `POST /api/admin/login`, `GET /api/admin/companies`, `POST /api/admin/reviews/:id`, `DELETE /api/admin/accounts/:id`, `DELETE /api/account`, `POST /api/google`, `GET /api/config`, `POST /api/password/forgot`, `POST /api/password/reset`, `POST /api/send`, `POST /api/reach`, `POST /api/offers/:id/book`, `POST /api/offers/:id/pass`.

## Tables
`users`, `email_codes`, `sessions`, `profiles`, `companies`, `company_profiles` (looked-up company facts), `offers`, and `app_state` (JSONB for tiers, budget limit and settings).

- **Rate limits** (in memory, reset on restart): login 8 wrong tries per email+IP and 40 per IP per 15 min; admin login 5 and 20 per 15 min; sign-up 10 per IP per hour; password-reset emails 8 per IP per hour. Wrong-password counts clear after a successful login. Email codes keep their own 5-attempt and 30-second limits.

## Not built yet
- Later stages of a gift (demo done, shipped, delivered) can't be updated yet. Offers stop at Awaiting reply, Booked or Declined.
- Demo times are a fixed set of slots, not the person's or the team's real calendar.

Local dev without Postgres: `python3 -m http.server 5173` runs the app as a demo saved in your browser (sign-up and verification work locally, any 6 digits verify, and sign-in creates a demo user).

## Addresses and deleting accounts

- Shipping address is stored per person in `profiles.addr_*`. It starts empty and is never pre-filled. The booking modal tells people to add one if it is missing.
- `DELETE /api/account` (password required) deletes the account you're viewing. A team and an individual account on the same email are separate, so deleting one leaves the other.
- `DELETE /api/admin/accounts/:id` lets an admin delete a company or individual (not themselves, not another admin). An optional reason is emailed to the person.
- Deleting removes the user's data and any offers they sent that nobody booked. Demos already booked stay in the recipient's history (`offers.from_user` becomes NULL).

## Forgot password

`POST /api/password/forgot` emails a 6-digit code (15 minutes, 5 attempts, one per 30 seconds) and always answers OK, so it can't be used to check who has an account. `POST /api/password/reset` takes email, code and new password, then signs the account out everywhere. It applies to the portal (people or teams) the person started from. Email is sent through Resend, so set `RESEND_API_KEY` and `MAIL_FROM`.

## Google sign-in

Set `GOOGLE_CLIENT_ID` (Replit Secrets). Without it the Google button just says it isn't set up. The browser gets Google's ID token, `POST /api/google` verifies it with Google (audience, issuer, expiry, verified email). An existing account for that email and portal is signed in. Otherwise the sign-up form opens with Google's name and email filled in, no password step, and the email counts as verified. Work-email and company-domain checks still apply, and Teams and People stay separate accounts.

Setup: Google Cloud Console, APIs & Services, Credentials, Create OAuth client ID, type Web application. Under Authorized JavaScript origins add your app's address (for example `https://your-app.replit.app` and your custom domain). No redirect URI is needed. Copy the Client ID into `GOOGLE_CLIENT_ID`.

## Gift photos

A team can add a photo to each gift in the tier editor. The browser shrinks it to a JPEG under about 90 KB and saves it inside the tier. When a gift is sent, `POST /api/send` validates it (JPEG data URL, at most 100 KB) and copies it to `offers.photo`, so the person sees it on the offer card and in the booking window. The JSON body limit is 5 MB to allow for photos.

## Demo tokens and payments (Teams)

- Every Teams account starts with **10 free tokens**; extra tokens are **$10 each** (`TOKEN_PRICE` in `server/index.js`).
- **1 token is used when a person books a demo.** That is also when the team first sees the person's name, title, company and email. Until then, matches are anonymous ("Match 7F3A" plus function, seniority, region, company type).
- Sending an offer reserves nothing in the database, but the number of open offers is subtracted from what a team can send (balance minus open offers), so a team can never promise more demos than it has tokens for.
- If a team is out of tokens when someone books, the booking is refused politely and the team is emailed to buy more.
- Every change is a row in `token_ledger`. The balance is the sum. A unique index on (user, reason, ref) means a payment or a booking can never be counted twice.
- Existing teams get their 10 free tokens the next time the server boots.

### Stripe setup
1. Create a Stripe account at stripe.com and complete business verification. Add your business bank account under **Settings → Business → Bank accounts and currencies**. Stripe pays your balance out to that account.
2. Replit **Secrets**: `STRIPE_SECRET_KEY` (Developers → API keys, starts `sk_live_`; use `sk_test_` to try it first) and `PUBLIC_URL` (your site address).
3. Developers → Webhooks → Add endpoint: `PUBLIC_URL/api/stripe/webhook`, event `checkout.session.completed` (also `checkout.session.async_payment_succeeded`). Copy its signing secret into `STRIPE_WEBHOOK_SECRET`.
4. Test with card `4242 4242 4242 4242`, any future date and CVC.

Tokens are added by the webhook, and also when the buyer returns to the site (`/api/tokens/confirm`). Either one is enough; both together never double-credit.

## Tests

`npm test` (Node 20+, no extra packages). `tests/domain.test.js` and `tests/match.test.js` check the rules (blocked sectors and countries, phone numbers, who matches a tier). `tests/app.test.js` runs the real pages in a fake browser (`tests/helpers/dom.js`): sign-up rules, legal pages, tokens page, the 10-gift limit. Not covered yet: the Express server, the database and Stripe, which need a running server.

## One account per person

Sign-up (and an email change) is refused if the same person already has an account on that side: same email, same email with a `+tag`, the same mobile number, or the same name at the same company website. Teams accounts only check the email, since several people at one company can each have one. Checked in `findDuplicate` in `server/index.js`.

## Offers and booking links

A team sends an **offer** of a gift, not the gift. Before sending, the team must add a booking link (Calendly, Cal.com, Google Calendar appointments...) on its Company page; it is saved on each offer when sent. When a person **accepts**, one token is used, the team sees the person's name, title, company and email, and the person gets the team's booking link (in the app and by email) to pick a time. The team is emailed that the person accepted. The gift ships after the demo. There is no calendar inside GiftsPitch: scheduling happens in the team's own tool.

## Admin console extras
- **Two sections** at `#/admin`: **Company reviews** (the manual checks) and **People by function** (every verified person, grouped by the function they chose, with search).
- **Admin alert emails:** when a sign-up needs a manual check (work email doesn't match the company website), every address in `ADMIN_EMAILS` is emailed once the person has verified their email. Needs `RESEND_API_KEY`; the link uses `PUBLIC_URL`.

## Advertising tags
`js/domain.js` holds `REDDIT_PIXEL_ID`, `LINKEDIN_PARTNER_ID` and `LINKEDIN_SIGNUP_CONVERSION_ID`. An empty ID keeps that tag off. Tags load only on public pages (sign-in, sign-up, legal), skip visitors who opted out or send Global Privacy Control / Do Not Track, and the privacy policy names whichever tags are on.

## Moving from the sign-up-only site (`giftspitch_collection`) to this app
- Same database, same `server/schema.sql`: the schema only creates missing tables and adds missing columns, so existing accounts, profiles and companies carry over unchanged. Keep the same Replit project and `DATABASE_URL`. A new project would start with an empty database.
- Back up the production database first.
- Add the secrets this app needs on top of the sign-up site's: `PUBLIC_URL`, and for payments `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`.
- Files that only the sign-up site had (`server/admin.js`, `server/mail.js`, `server/export.js`, `js/admin.js`, `tests/signup.test.js`, `_unused/`) are not used by this app. They can stay or be removed. `npm run signups` (the sign-up export) is only in the sign-up site.
