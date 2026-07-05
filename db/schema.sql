-- Cambodia Real Estate Calculator PostgreSQL schema
-- PostgreSQL 13+

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TYPE property_type AS ENUM ('condo', 'borey', 'villa', 'shophouse', 'land', 'apartment', 'other');
CREATE TYPE title_type AS ENUM ('hard_title', 'soft_title', 'strata_title', 'lmapp_title', 'unknown');
CREATE TYPE scenario_status AS ENUM ('draft', 'saved', 'archived');
CREATE TYPE currency_code AS ENUM ('USD', 'KHR');
CREATE TYPE calculator_kind AS ENUM ('purchase', 'mortgage', 'rental_yield', 'affordability');

CREATE TABLE app_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text UNIQUE,
  display_name text,
  preferred_currency currency_code NOT NULL DEFAULT 'USD',
  locale text NOT NULL DEFAULT 'en-KH',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT email_format CHECK (email IS NULL OR email ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$')
);

CREATE TABLE assumption_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  description text,
  is_default boolean NOT NULL DEFAULT false,
  exchange_rate_khr_per_usd numeric(12,2) NOT NULL DEFAULT 4100 CHECK (exchange_rate_khr_per_usd > 0),
  transfer_tax_pct numeric(7,4) NOT NULL DEFAULT 4.0000 CHECK (transfer_tax_pct >= 0),
  agent_fee_pct numeric(7,4) NOT NULL DEFAULT 3.0000 CHECK (agent_fee_pct >= 0),
  legal_fee_usd numeric(14,2) NOT NULL DEFAULT 800 CHECK (legal_fee_usd >= 0),
  title_admin_fee_usd numeric(14,2) NOT NULL DEFAULT 500 CHECK (title_admin_fee_usd >= 0),
  default_down_payment_pct numeric(7,4) NOT NULL DEFAULT 30.0000 CHECK (default_down_payment_pct BETWEEN 0 AND 100),
  default_interest_rate_pct numeric(7,4) NOT NULL DEFAULT 8.5000 CHECK (default_interest_rate_pct >= 0),
  default_loan_years integer NOT NULL DEFAULT 20 CHECK (default_loan_years BETWEEN 1 AND 50),
  default_vacancy_pct numeric(7,4) NOT NULL DEFAULT 8.0000 CHECK (default_vacancy_pct BETWEEN 0 AND 100),
  default_management_pct numeric(7,4) NOT NULL DEFAULT 8.0000 CHECK (default_management_pct BETWEEN 0 AND 100),
  default_dsr_pct numeric(7,4) NOT NULL DEFAULT 40.0000 CHECK (default_dsr_pct BETWEEN 1 AND 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX only_one_default_assumption_profile
  ON assumption_profiles (is_default)
  WHERE is_default;

CREATE TABLE exchange_rates (
  id bigserial PRIMARY KEY,
  base_currency currency_code NOT NULL DEFAULT 'USD',
  quote_currency currency_code NOT NULL DEFAULT 'KHR',
  rate numeric(14,4) NOT NULL CHECK (rate > 0),
  rate_date date NOT NULL DEFAULT CURRENT_DATE,
  source text NOT NULL DEFAULT 'manual',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT different_exchange_currencies CHECK (base_currency <> quote_currency),
  UNIQUE (base_currency, quote_currency, rate_date, source)
);

CREATE TABLE scenarios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES app_users(id) ON DELETE SET NULL,
  assumption_profile_id uuid REFERENCES assumption_profiles(id) ON DELETE SET NULL,
  name text NOT NULL DEFAULT 'Untitled scenario',
  notes text,
  status scenario_status NOT NULL DEFAULT 'draft',
  active_calculator calculator_kind NOT NULL DEFAULT 'purchase',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE property_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scenario_id uuid NOT NULL REFERENCES scenarios(id) ON DELETE CASCADE,
  property_type property_type NOT NULL DEFAULT 'borey',
  title_type title_type NOT NULL DEFAULT 'unknown',
  city text NOT NULL DEFAULT 'Phnom Penh',
  district text,
  neighborhood text,
  address_note text,
  price_usd numeric(14,2) NOT NULL CHECK (price_usd >= 0),
  exchange_rate_khr_per_usd numeric(12,2) NOT NULL DEFAULT 4100 CHECK (exchange_rate_khr_per_usd > 0),
  size_sqm numeric(12,2) CHECK (size_sqm IS NULL OR size_sqm > 0),
  bedrooms integer CHECK (bedrooms IS NULL OR bedrooms >= 0),
  bathrooms integer CHECK (bathrooms IS NULL OR bathrooms >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (scenario_id)
);

CREATE TABLE purchase_cost_calculations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scenario_id uuid NOT NULL REFERENCES scenarios(id) ON DELETE CASCADE,
  price_usd numeric(14,2) NOT NULL CHECK (price_usd >= 0),
  down_payment_pct numeric(7,4) NOT NULL CHECK (down_payment_pct BETWEEN 0 AND 100),
  down_payment_usd numeric(14,2) NOT NULL CHECK (down_payment_usd >= 0),
  transfer_tax_pct numeric(7,4) NOT NULL CHECK (transfer_tax_pct >= 0),
  transfer_tax_usd numeric(14,2) NOT NULL CHECK (transfer_tax_usd >= 0),
  agent_fee_pct numeric(7,4) NOT NULL CHECK (agent_fee_pct >= 0),
  agent_fee_usd numeric(14,2) NOT NULL CHECK (agent_fee_usd >= 0),
  legal_fee_usd numeric(14,2) NOT NULL DEFAULT 0 CHECK (legal_fee_usd >= 0),
  title_admin_fee_usd numeric(14,2) NOT NULL DEFAULT 0 CHECK (title_admin_fee_usd >= 0),
  renovation_budget_usd numeric(14,2) NOT NULL DEFAULT 0 CHECK (renovation_budget_usd >= 0),
  estimated_loan_usd numeric(14,2) NOT NULL CHECK (estimated_loan_usd >= 0),
  cash_to_close_usd numeric(14,2) NOT NULL CHECK (cash_to_close_usd >= 0),
  cash_to_close_pct numeric(7,4) NOT NULL CHECK (cash_to_close_pct >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (scenario_id)
);

CREATE TABLE mortgage_calculations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scenario_id uuid NOT NULL REFERENCES scenarios(id) ON DELETE CASCADE,
  loan_amount_usd numeric(14,2) NOT NULL CHECK (loan_amount_usd >= 0),
  annual_interest_rate_pct numeric(7,4) NOT NULL CHECK (annual_interest_rate_pct >= 0),
  loan_years integer NOT NULL CHECK (loan_years BETWEEN 1 AND 50),
  monthly_bank_fees_usd numeric(14,2) NOT NULL DEFAULT 0 CHECK (monthly_bank_fees_usd >= 0),
  principal_interest_payment_usd numeric(14,2) NOT NULL CHECK (principal_interest_payment_usd >= 0),
  total_monthly_payment_usd numeric(14,2) NOT NULL CHECK (total_monthly_payment_usd >= 0),
  total_interest_usd numeric(14,2) NOT NULL CHECK (total_interest_usd >= 0),
  ltv_pct numeric(7,4) CHECK (ltv_pct IS NULL OR ltv_pct >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (scenario_id)
);

CREATE TABLE rental_yield_calculations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scenario_id uuid NOT NULL REFERENCES scenarios(id) ON DELETE CASCADE,
  property_price_usd numeric(14,2) NOT NULL CHECK (property_price_usd >= 0),
  monthly_rent_usd numeric(14,2) NOT NULL CHECK (monthly_rent_usd >= 0),
  vacancy_pct numeric(7,4) NOT NULL CHECK (vacancy_pct BETWEEN 0 AND 100),
  management_pct numeric(7,4) NOT NULL CHECK (management_pct BETWEEN 0 AND 100),
  hoa_service_monthly_usd numeric(14,2) NOT NULL DEFAULT 0 CHECK (hoa_service_monthly_usd >= 0),
  maintenance_monthly_usd numeric(14,2) NOT NULL DEFAULT 0 CHECK (maintenance_monthly_usd >= 0),
  annual_property_tax_usd numeric(14,2) NOT NULL DEFAULT 0 CHECK (annual_property_tax_usd >= 0),
  annual_gross_rent_usd numeric(14,2) NOT NULL CHECK (annual_gross_rent_usd >= 0),
  annual_expenses_usd numeric(14,2) NOT NULL CHECK (annual_expenses_usd >= 0),
  net_operating_income_usd numeric(14,2) NOT NULL,
  gross_yield_pct numeric(7,4) NOT NULL CHECK (gross_yield_pct >= 0),
  net_yield_pct numeric(7,4) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (scenario_id)
);

CREATE TABLE affordability_calculations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scenario_id uuid NOT NULL REFERENCES scenarios(id) ON DELETE CASCADE,
  monthly_household_income_usd numeric(14,2) NOT NULL CHECK (monthly_household_income_usd >= 0),
  existing_monthly_debt_usd numeric(14,2) NOT NULL DEFAULT 0 CHECK (existing_monthly_debt_usd >= 0),
  max_dsr_pct numeric(7,4) NOT NULL CHECK (max_dsr_pct BETWEEN 1 AND 100),
  planned_down_payment_pct numeric(7,4) NOT NULL CHECK (planned_down_payment_pct BETWEEN 0 AND 100),
  mortgage_rate_pct numeric(7,4) NOT NULL CHECK (mortgage_rate_pct >= 0),
  mortgage_years integer NOT NULL CHECK (mortgage_years BETWEEN 1 AND 50),
  available_monthly_payment_usd numeric(14,2) NOT NULL CHECK (available_monthly_payment_usd >= 0),
  maximum_loan_usd numeric(14,2) NOT NULL CHECK (maximum_loan_usd >= 0),
  affordable_purchase_price_usd numeric(14,2) NOT NULL CHECK (affordable_purchase_price_usd >= 0),
  estimated_down_payment_cash_usd numeric(14,2) NOT NULL CHECK (estimated_down_payment_cash_usd >= 0),
  estimated_closing_reserve_usd numeric(14,2) NOT NULL CHECK (estimated_closing_reserve_usd >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (scenario_id)
);

CREATE TABLE scenario_events (
  id bigserial PRIMARY KEY,
  scenario_id uuid NOT NULL REFERENCES scenarios(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_scenarios_user_created ON scenarios(user_id, created_at DESC);
CREATE INDEX idx_property_snapshots_location ON property_snapshots(city, district, property_type);
CREATE INDEX idx_scenario_events_scenario_created ON scenario_events(scenario_id, created_at DESC);
CREATE INDEX idx_scenario_events_payload_gin ON scenario_events USING gin(payload);

CREATE OR REPLACE FUNCTION touch_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER touch_app_users_updated_at
  BEFORE UPDATE ON app_users
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER touch_assumption_profiles_updated_at
  BEFORE UPDATE ON assumption_profiles
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER touch_scenarios_updated_at
  BEFORE UPDATE ON scenarios
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER touch_property_snapshots_updated_at
  BEFORE UPDATE ON property_snapshots
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE OR REPLACE VIEW scenario_summary AS
SELECT
  s.id AS scenario_id,
  s.name,
  s.status,
  s.active_calculator,
  ps.city,
  ps.district,
  ps.property_type,
  ps.title_type,
  ps.price_usd,
  ps.exchange_rate_khr_per_usd,
  pc.cash_to_close_usd,
  pc.estimated_loan_usd,
  mc.total_monthly_payment_usd,
  ry.net_yield_pct,
  ac.affordable_purchase_price_usd,
  s.created_at,
  s.updated_at
FROM scenarios s
LEFT JOIN property_snapshots ps ON ps.scenario_id = s.id
LEFT JOIN purchase_cost_calculations pc ON pc.scenario_id = s.id
LEFT JOIN mortgage_calculations mc ON mc.scenario_id = s.id
LEFT JOIN rental_yield_calculations ry ON ry.scenario_id = s.id
LEFT JOIN affordability_calculations ac ON ac.scenario_id = s.id;

CREATE OR REPLACE VIEW latest_exchange_rate AS
SELECT DISTINCT ON (base_currency, quote_currency)
  base_currency,
  quote_currency,
  rate,
  rate_date,
  source
FROM exchange_rates
ORDER BY base_currency, quote_currency, rate_date DESC, created_at DESC;

COMMIT;


-- Seed data lives in db/seed/001_seed_cambodia_defaults.sql
