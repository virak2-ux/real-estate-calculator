-- Seed Cambodia defaults and one sample scenario.

BEGIN;

INSERT INTO assumption_profiles (
  name,
  description,
  is_default,
  exchange_rate_khr_per_usd,
  transfer_tax_pct,
  agent_fee_pct,
  legal_fee_usd,
  title_admin_fee_usd,
  default_down_payment_pct,
  default_interest_rate_pct,
  default_loan_years,
  default_vacancy_pct,
  default_management_pct,
  default_dsr_pct
) VALUES (
  'Cambodia default planning assumptions',
  'General planning defaults for Cambodia property transactions. Verify all tax, legal, bank, and title assumptions before use.',
  true,
  4100,
  4,
  3,
  800,
  500,
  30,
  8.5,
  20,
  8,
  8,
  40
)
ON CONFLICT (name) DO UPDATE SET
  description = EXCLUDED.description,
  is_default = EXCLUDED.is_default,
  exchange_rate_khr_per_usd = EXCLUDED.exchange_rate_khr_per_usd,
  transfer_tax_pct = EXCLUDED.transfer_tax_pct,
  agent_fee_pct = EXCLUDED.agent_fee_pct,
  legal_fee_usd = EXCLUDED.legal_fee_usd,
  title_admin_fee_usd = EXCLUDED.title_admin_fee_usd,
  default_down_payment_pct = EXCLUDED.default_down_payment_pct,
  default_interest_rate_pct = EXCLUDED.default_interest_rate_pct,
  default_loan_years = EXCLUDED.default_loan_years,
  default_vacancy_pct = EXCLUDED.default_vacancy_pct,
  default_management_pct = EXCLUDED.default_management_pct,
  default_dsr_pct = EXCLUDED.default_dsr_pct;

INSERT INTO exchange_rates (base_currency, quote_currency, rate, rate_date, source)
VALUES ('USD', 'KHR', 4100, CURRENT_DATE, 'seed_default')
ON CONFLICT (base_currency, quote_currency, rate_date, source) DO UPDATE SET rate = EXCLUDED.rate;

WITH profile AS (
  SELECT id FROM assumption_profiles WHERE name = 'Cambodia default planning assumptions'
), scenario AS (
  INSERT INTO scenarios (assumption_profile_id, name, notes, status, active_calculator)
  SELECT id, 'Sample Phnom Penh borey purchase', 'Seed scenario matching the standalone calculator defaults.', 'saved', 'purchase'
  FROM profile
  WHERE NOT EXISTS (SELECT 1 FROM scenarios WHERE name = 'Sample Phnom Penh borey purchase')
  RETURNING id
), existing_or_new AS (
  SELECT id FROM scenario
  UNION ALL
  SELECT id FROM scenarios WHERE name = 'Sample Phnom Penh borey purchase' LIMIT 1
)
INSERT INTO property_snapshots (
  scenario_id,
  property_type,
  title_type,
  city,
  district,
  price_usd,
  exchange_rate_khr_per_usd,
  bedrooms,
  bathrooms
)
SELECT id, 'borey', 'hard_title', 'Phnom Penh', 'Sen Sok', 120000, 4100, 3, 3
FROM existing_or_new
ON CONFLICT (scenario_id) DO UPDATE SET
  property_type = EXCLUDED.property_type,
  title_type = EXCLUDED.title_type,
  city = EXCLUDED.city,
  district = EXCLUDED.district,
  price_usd = EXCLUDED.price_usd,
  exchange_rate_khr_per_usd = EXCLUDED.exchange_rate_khr_per_usd,
  bedrooms = EXCLUDED.bedrooms,
  bathrooms = EXCLUDED.bathrooms;

WITH sc AS (SELECT id FROM scenarios WHERE name = 'Sample Phnom Penh borey purchase' LIMIT 1)
INSERT INTO purchase_cost_calculations (
  scenario_id,
  price_usd,
  down_payment_pct,
  down_payment_usd,
  transfer_tax_pct,
  transfer_tax_usd,
  agent_fee_pct,
  agent_fee_usd,
  legal_fee_usd,
  title_admin_fee_usd,
  renovation_budget_usd,
  estimated_loan_usd,
  cash_to_close_usd,
  cash_to_close_pct
)
SELECT id, 120000, 30, 36000, 4, 4800, 3, 3600, 800, 500, 5000, 84000, 50700, 42.25
FROM sc
ON CONFLICT (scenario_id) DO UPDATE SET
  price_usd = EXCLUDED.price_usd,
  down_payment_pct = EXCLUDED.down_payment_pct,
  down_payment_usd = EXCLUDED.down_payment_usd,
  transfer_tax_pct = EXCLUDED.transfer_tax_pct,
  transfer_tax_usd = EXCLUDED.transfer_tax_usd,
  agent_fee_pct = EXCLUDED.agent_fee_pct,
  agent_fee_usd = EXCLUDED.agent_fee_usd,
  legal_fee_usd = EXCLUDED.legal_fee_usd,
  title_admin_fee_usd = EXCLUDED.title_admin_fee_usd,
  renovation_budget_usd = EXCLUDED.renovation_budget_usd,
  estimated_loan_usd = EXCLUDED.estimated_loan_usd,
  cash_to_close_usd = EXCLUDED.cash_to_close_usd,
  cash_to_close_pct = EXCLUDED.cash_to_close_pct;

WITH sc AS (SELECT id FROM scenarios WHERE name = 'Sample Phnom Penh borey purchase' LIMIT 1)
INSERT INTO mortgage_calculations (
  scenario_id,
  loan_amount_usd,
  annual_interest_rate_pct,
  loan_years,
  monthly_bank_fees_usd,
  principal_interest_payment_usd,
  total_monthly_payment_usd,
  total_interest_usd,
  ltv_pct
)
SELECT id, 84000, 8.5, 20, 20, 728.97, 748.97, 90952.68, 70.00
FROM sc
ON CONFLICT (scenario_id) DO UPDATE SET
  loan_amount_usd = EXCLUDED.loan_amount_usd,
  annual_interest_rate_pct = EXCLUDED.annual_interest_rate_pct,
  loan_years = EXCLUDED.loan_years,
  monthly_bank_fees_usd = EXCLUDED.monthly_bank_fees_usd,
  principal_interest_payment_usd = EXCLUDED.principal_interest_payment_usd,
  total_monthly_payment_usd = EXCLUDED.total_monthly_payment_usd,
  total_interest_usd = EXCLUDED.total_interest_usd,
  ltv_pct = EXCLUDED.ltv_pct;

WITH sc AS (SELECT id FROM scenarios WHERE name = 'Sample Phnom Penh borey purchase' LIMIT 1)
INSERT INTO rental_yield_calculations (
  scenario_id,
  property_price_usd,
  monthly_rent_usd,
  vacancy_pct,
  management_pct,
  hoa_service_monthly_usd,
  maintenance_monthly_usd,
  annual_property_tax_usd,
  annual_gross_rent_usd,
  annual_expenses_usd,
  net_operating_income_usd,
  gross_yield_pct,
  net_yield_pct
)
SELECT id, 120000, 650, 8, 8, 70, 80, 120, 7800, 3184, 4616, 6.50, 3.8467
FROM sc
ON CONFLICT (scenario_id) DO UPDATE SET
  property_price_usd = EXCLUDED.property_price_usd,
  monthly_rent_usd = EXCLUDED.monthly_rent_usd,
  vacancy_pct = EXCLUDED.vacancy_pct,
  management_pct = EXCLUDED.management_pct,
  hoa_service_monthly_usd = EXCLUDED.hoa_service_monthly_usd,
  maintenance_monthly_usd = EXCLUDED.maintenance_monthly_usd,
  annual_property_tax_usd = EXCLUDED.annual_property_tax_usd,
  annual_gross_rent_usd = EXCLUDED.annual_gross_rent_usd,
  annual_expenses_usd = EXCLUDED.annual_expenses_usd,
  net_operating_income_usd = EXCLUDED.net_operating_income_usd,
  gross_yield_pct = EXCLUDED.gross_yield_pct,
  net_yield_pct = EXCLUDED.net_yield_pct;

WITH sc AS (SELECT id FROM scenarios WHERE name = 'Sample Phnom Penh borey purchase' LIMIT 1)
INSERT INTO affordability_calculations (
  scenario_id,
  monthly_household_income_usd,
  existing_monthly_debt_usd,
  max_dsr_pct,
  planned_down_payment_pct,
  mortgage_rate_pct,
  mortgage_years,
  available_monthly_payment_usd,
  maximum_loan_usd,
  affordable_purchase_price_usd,
  estimated_down_payment_cash_usd,
  estimated_closing_reserve_usd
)
SELECT id, 2500, 250, 40, 30, 8.5, 20, 750, 86422.07, 123460.10, 37038.03, 9142.21
FROM sc
ON CONFLICT (scenario_id) DO UPDATE SET
  monthly_household_income_usd = EXCLUDED.monthly_household_income_usd,
  existing_monthly_debt_usd = EXCLUDED.existing_monthly_debt_usd,
  max_dsr_pct = EXCLUDED.max_dsr_pct,
  planned_down_payment_pct = EXCLUDED.planned_down_payment_pct,
  mortgage_rate_pct = EXCLUDED.mortgage_rate_pct,
  mortgage_years = EXCLUDED.mortgage_years,
  available_monthly_payment_usd = EXCLUDED.available_monthly_payment_usd,
  maximum_loan_usd = EXCLUDED.maximum_loan_usd,
  affordable_purchase_price_usd = EXCLUDED.affordable_purchase_price_usd,
  estimated_down_payment_cash_usd = EXCLUDED.estimated_down_payment_cash_usd,
  estimated_closing_reserve_usd = EXCLUDED.estimated_closing_reserve_usd;

COMMIT;
