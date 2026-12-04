-- 10 fake people for testing. Placeholder emails (they can't receive mail). Password for all: GiftsTest-2026!
-- Matching skips anyone at the same company website as the team, so don't give your team account one of these websites.
WITH seed(email, name, role, company, site, func, seniority, geography, headcount, industry, hq) AS (VALUES
  ('ava.thompson@northpeak.com', 'Ava Thompson', 'Senior Product Manager', 'NorthPeak', 'northpeak.com', 'Product Management', 'Senior', 'San Francisco, California, United States', '201-500', 'Software Development', 'San Francisco, California, United States'),
  ('marcus.lee@cedarworks.com', 'Marcus Lee', 'VP of Engineering', 'CedarWorks', 'cedarworks.com', 'Engineering', 'Vice President', 'Austin, Texas, United States', '1,001-5,000', 'Technology, Information and Internet', 'Austin, Texas, United States'),
  ('priya.nair@brightlane.com', 'Priya Nair', 'Director of Marketing', 'Brightlane', 'brightlane.com', 'Marketing', 'Director', 'New York, New York, United States', '501-1,000', 'Advertising Services', 'New York, New York, United States'),
  ('daniel.ortiz@pinecrest-labs.com', 'Daniel Ortiz', 'Account Executive', 'Pinecrest Labs', 'pinecrest-labs.com', 'Sales', 'Mid-Level', 'Chicago, Illinois, United States', '51-200', 'Software Development', 'Chicago, Illinois, United States'),
  ('sofia.rossi@harborline.com', 'Sofia Rossi', 'Head of Customer Success', 'Harborline', 'harborline.com', 'Customer Success and Support', 'Director', 'Boston, Massachusetts, United States', '201-500', 'IT Services and IT Consulting', 'Boston, Massachusetts, United States'),
  ('kenji.tanaka@tidalwave.io', 'Kenji Tanaka', 'Chief Technology Officer', 'Tidalwave', 'tidalwave.io', 'Engineering', 'CXO', 'Seattle, Washington, United States', '11-50', 'Software Development', 'Seattle, Washington, United States'),
  ('hannah.brooks@summitgrove.com', 'Hannah Brooks', 'Operations Manager', 'Summit Grove', 'summitgrove.com', 'Operations', 'Experienced Manager', 'Denver, Colorado, United States', '5,001-10,000', 'Retail', 'Dallas, Texas, United States'),
  ('omar.haddad@lumenstudio.co', 'Omar Haddad', 'Founder & CEO', 'Lumen Studio', 'lumenstudio.co', 'Entrepreneurship', 'Owner / Partner', 'Los Angeles, California, United States', '1-10', 'Entertainment Providers', 'Los Angeles, California, United States'),
  ('emily.chen@ironvale.com', 'Emily Chen', 'HR Business Partner', 'Ironvale', 'ironvale.com', 'Human Resources', 'Mid-Level', 'Atlanta, Georgia, United States', '10,001+', 'Manufacturing', 'Detroit, Michigan, United States'),
  ('lucas.meyer@oakandorchard.com', 'Lucas Meyer', 'Marketing Associate', 'Oak & Orchard', 'oakandorchard.com', 'Marketing', 'Entry Level', 'Portland, Oregon, United States', '51-200', 'Consumer Goods', 'Portland, Oregon, United States')
),
u AS (
  INSERT INTO users(email, pw_hash, side, email_verified_at)
  SELECT email, '13b0ffa621ecb5d4a51fe25809710515:9da1226aae13312f0ce2cdf0a90c8ec56d639a2535de38c99225c2b5ee66b372025d649784993a7ad0ddd70da2a63fb2630a1336afb010b3fd8a6b257df2434a', 'people', now() FROM seed
  RETURNING id, email
),
p AS (
  INSERT INTO profiles(user_id, name, role, company, func, seniority, geography, size_manual, industry_manual, hq_manual, employer_type, email_offers, paused)
  SELECT u.id, s.name, s.role, s.company, s.func, s.seniority, s.geography, s.headcount, s.industry, s.hq, 'Other private company', true, false
  FROM u JOIN seed s ON s.email = u.email
  RETURNING user_id
)
INSERT INTO companies(user_id, name, website, domain, status, kind)
SELECT u.id, s.company, s.site, s.site, 'verified', 'person' FROM u JOIN seed s ON s.email = u.email;

