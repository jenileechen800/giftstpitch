-- giftspitch schema. Safe to run repeatedly.
CREATE TABLE IF NOT EXISTS users (
  id         SERIAL PRIMARY KEY,
  email      TEXT UNIQUE NOT NULL,
  pw_hash    TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- One person can hold two separate accounts on the same email: one that gives gifts (teams) and one that receives them (people).
-- Each has its own password, verification, company and data. The email is unique per side, not overall.
ALTER TABLE users ADD COLUMN IF NOT EXISTS side TEXT NOT NULL DEFAULT 'people';
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_side_check;
ALTER TABLE users ADD CONSTRAINT users_side_check CHECK (side IN ('people','teams'));
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_email_key;
CREATE UNIQUE INDEX IF NOT EXISTS users_email_side_idx ON users(email, side);

-- Email verification. Accounts that existed before this column are treated as verified once.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='users' AND column_name='email_verified_at') THEN
    ALTER TABLE users ADD COLUMN email_verified_at TIMESTAMPTZ;
    UPDATE users SET email_verified_at = now();
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS email_codes (
  user_id    INT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  code_hash  TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts   INT NOT NULL DEFAULT 0,
  sent_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- One row per signed-in portal per browser. Cookie holds the token; only a hash is stored.
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  side       TEXT NOT NULL CHECK (side IN ('people','teams','admin')),
  expires_at TIMESTAMPTZ NOT NULL
);
-- Older databases only allowed people/teams: widen the check so the admin console can sign in.
ALTER TABLE sessions DROP CONSTRAINT IF EXISTS sessions_side_check;
ALTER TABLE sessions ADD CONSTRAINT sessions_side_check CHECK (side IN ('people','teams','admin'));

-- Profile data. Email lives on users (it is the login).
CREATE TABLE IF NOT EXISTS profiles (
  user_id      INT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  role         TEXT NOT NULL DEFAULT '',
  company      TEXT NOT NULL DEFAULT '',
  email_offers BOOLEAN NOT NULL DEFAULT true,
  paused       BOOLEAN NOT NULL DEFAULT false,
  prefs        JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS text_offers BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS phone TEXT NOT NULL DEFAULT '';

-- Teams: one company per account, with its review state.
-- status: verified (email domain matches website) | pending (manual review) | approved | rejected
CREATE TABLE IF NOT EXISTS companies (
  user_id     INT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  website     TEXT NOT NULL,
  domain      TEXT NOT NULL,
  status      TEXT NOT NULL CHECK (status IN ('verified','pending','approved','rejected')),
  review_note TEXT,
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  invites     TEXT NOT NULL DEFAULT '',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE companies ADD COLUMN IF NOT EXISTS invites_sent_at TIMESTAMPTZ;
-- team = a company sending gifts, person = someone's employer, checked the same way
ALTER TABLE companies ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'team' CHECK (kind IN ('team','person'));
-- Accounts made before sides existed: a team company means a teams account.
UPDATE users u SET side='teams' FROM companies c WHERE c.user_id=u.id AND c.kind='team' AND u.side<>'teams';
CREATE INDEX IF NOT EXISTS companies_status_idx ON companies(status);

-- Other app data for each user (offers, history, tiers, pool, sent, budget) as JSONB.
CREATE TABLE IF NOT EXISTS app_state (
  user_id    INT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  data       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- What a person tells us about themselves (used to match team tiers), plus fallbacks when we can't look their company up.
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS func         TEXT NOT NULL DEFAULT '';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS seniority    TEXT NOT NULL DEFAULT '';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS geography    TEXT NOT NULL DEFAULT '';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS size_manual     TEXT NOT NULL DEFAULT '';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS vertical_manual TEXT NOT NULL DEFAULT '';

-- Company facts looked up from a data provider (People Data Labs), cached by website so each company is fetched once.
CREATE TABLE IF NOT EXISTS company_profiles (
  domain     TEXT PRIMARY KEY,
  found      BOOLEAN NOT NULL,
  name       TEXT,
  employees  INT,
  size       TEXT,        -- our bucket: 1-50, 51-200, 201-1,000, 1,001-5,000, 5,000+
  industry   TEXT,        -- provider's industry
  vertical   TEXT,        -- our vertical (SaaS, Fintech, ...) or NULL
  revenue    TEXT,        -- provider's revenue range
  org_type   TEXT,        -- public, private, nonprofit, ...
  founded    INT,
  linkedin   TEXT,
  country    TEXT,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Where a person's gifts ship. Empty until they enter it.
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS addr_line1 TEXT NOT NULL DEFAULT '';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS addr_line2 TEXT NOT NULL DEFAULT '';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS addr_city TEXT NOT NULL DEFAULT '';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS addr_region TEXT NOT NULL DEFAULT '';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS addr_postal TEXT NOT NULL DEFAULT '';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS addr_country TEXT NOT NULL DEFAULT '';

-- A gift offer from a team to a person. Status moves open -> booked | passed.
CREATE TABLE IF NOT EXISTS offers (
  id           SERIAL PRIMARY KEY,
  from_user    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user      INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tier         INT NOT NULL,
  tier_name    TEXT NOT NULL DEFAULT '',
  company      TEXT NOT NULL,
  item         TEXT NOT NULL,
  val          INT NOT NULL DEFAULT 0,
  minutes      INT NOT NULL DEFAULT 30,
  ic           TEXT NOT NULL DEFAULT 'gift',
  bg           TEXT NOT NULL DEFAULT '#E2F0FB',
  fg           TEXT NOT NULL DEFAULT '#1F6FAE',
  why          TEXT NOT NULL DEFAULT '',
  status       TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','booked','passed')),
  booked_for   TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  responded_at TIMESTAMPTZ,
  UNIQUE (from_user, to_user)          -- a team gifts a person once
);
ALTER TABLE offers ADD COLUMN IF NOT EXISTS shipped_at TIMESTAMPTZ;   -- set when the team marks the gift as sent after the demo
ALTER TABLE offers ADD COLUMN IF NOT EXISTS received_at TIMESTAMPTZ;  -- set when the person confirms the gift arrived
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS alt_email TEXT NOT NULL DEFAULT '';   -- optional second, non-work address for updates
CREATE INDEX IF NOT EXISTS offers_to_idx ON offers(to_user, status);
CREATE INDEX IF NOT EXISTS offers_from_idx ON offers(from_user);

-- If a team's account is deleted, demos that people already booked stay in those people's history (sender becomes unknown).
ALTER TABLE offers ALTER COLUMN from_user DROP NOT NULL;
ALTER TABLE offers DROP CONSTRAINT IF EXISTS offers_from_user_fkey;
ALTER TABLE offers ADD CONSTRAINT offers_from_user_fkey FOREIGN KEY (from_user) REFERENCES users(id) ON DELETE SET NULL;

-- One-time codes for resetting a forgotten password.
CREATE TABLE IF NOT EXISTS password_resets (
  user_id    INT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  code_hash  TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts   INT NOT NULL DEFAULT 0,
  sent_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- A photo of the gift (small JPEG as a data URL), set by the team on the tier.
ALTER TABLE offers ADD COLUMN IF NOT EXISTS photo TEXT NOT NULL DEFAULT '';

-- Demo tokens for teams. Balance = sum of delta. A booked demo costs 1 token. New teams start with 10.
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS employer_type TEXT NOT NULL DEFAULT '';

-- The team's scheduling link (Calendly, Cal.com, ...). A person who accepts an offer is sent it to pick a time.
ALTER TABLE companies ADD COLUMN IF NOT EXISTS booking_url TEXT NOT NULL DEFAULT '';
ALTER TABLE offers ADD COLUMN IF NOT EXISTS booking_url TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS token_ledger (
  id         SERIAL PRIMARY KEY,
  user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  delta      INT NOT NULL,
  reason     TEXT NOT NULL,                 -- signup_grant | purchase | demo_booked
  ref        TEXT NOT NULL DEFAULT '',      -- Stripe session id, or the offer id; makes each credit/charge happen once
  note       TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS token_ledger_once ON token_ledger(user_id, reason, ref);
INSERT INTO token_ledger(user_id, delta, reason, ref, note)
  SELECT id, 10, 'signup_grant', '', 'Welcome tokens' FROM users WHERE side='teams' ON CONFLICT DO NOTHING;

-- Filters v2: industry and company headquarters (looked up, or answered by the person), finer function/seniority lists.
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS industry_manual TEXT NOT NULL DEFAULT '';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS hq_manual TEXT NOT NULL DEFAULT '';
ALTER TABLE company_profiles ADD COLUMN IF NOT EXISTS hq TEXT;
UPDATE profiles SET func = 'Product Management' WHERE func = 'Product';
UPDATE profiles SET seniority = CASE seniority WHEN 'Individual contributor' THEN 'Mid-Level' WHEN 'Manager' THEN 'Experienced Manager' WHEN 'VP' THEN 'Vice President' WHEN 'C-level' THEN 'CXO' ELSE seniority END
  WHERE seniority IN ('Individual contributor', 'Manager', 'VP', 'C-level');

-- Teammates at one company share a single workspace: workspace_id points at the account that owns the company, tiers, tokens and offers (NULL = owner, or not in a workspace).
ALTER TABLE users ADD COLUMN IF NOT EXISTS workspace_id INT;
CREATE INDEX IF NOT EXISTS users_workspace_idx ON users(workspace_id);
