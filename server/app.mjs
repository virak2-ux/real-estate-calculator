import cors from 'cors';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const CALCULATORS = new Set(['purchase', 'mortgage', 'rental_yield', 'affordability']);
const PROPERTY_TYPES = new Set(['condo', 'borey', 'villa', 'shophouse', 'land', 'apartment', 'other']);
const TITLE_TYPES = new Set(['hard_title', 'soft_title', 'strata_title', 'lmapp_title', 'unknown']);

export function createApp({ db }) {
  if (!db) throw new Error('createApp requires a db client');

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));
  app.use(express.static(appRoot));

  app.get('/', (_req, res) => {
    res.sendFile(path.join(appRoot, 'index.html'));
  });

  app.get('/api/health', async (_req, res, next) => {
    try {
      await db.query('SELECT now() AS now');
      res.json({ ok: true, database: 'connected' });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/assumptions/default', async (_req, res, next) => {
    try {
      const { rows } = await db.query(`
        SELECT *
        FROM assumption_profiles
        WHERE is_default = true
        LIMIT 1
      `);
      if (!rows[0]) return res.status(404).json({ error: 'Default assumptions not found' });
      res.json(rows[0]);
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/scenarios', async (_req, res, next) => {
    try {
      const { rows } = await db.query(`
        SELECT *
        FROM scenario_summary
        ORDER BY updated_at DESC
        LIMIT 50
      `);
      res.json({ scenarios: rows });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/scenarios/:id', async (req, res, next) => {
    try {
      const { rows } = await db.query(`
        SELECT
          s.*,
          row_to_json(ps.*) AS property,
          row_to_json(pc.*) AS purchase,
          row_to_json(mc.*) AS mortgage,
          row_to_json(ry.*) AS rental,
          row_to_json(ac.*) AS affordability
        FROM scenarios s
        LEFT JOIN property_snapshots ps ON ps.scenario_id = s.id
        LEFT JOIN purchase_cost_calculations pc ON pc.scenario_id = s.id
        LEFT JOIN mortgage_calculations mc ON mc.scenario_id = s.id
        LEFT JOIN rental_yield_calculations ry ON ry.scenario_id = s.id
        LEFT JOIN affordability_calculations ac ON ac.scenario_id = s.id
        WHERE s.id = $1
        LIMIT 1
      `, [req.params.id]);
      if (!rows[0]) return res.status(404).json({ error: 'Scenario not found' });
      res.json(rows[0]);
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/scenarios', async (req, res, next) => {
    try {
      const scenario = normalizeScenario(req.body);
      if (!scenario.ok) return res.status(400).json({ error: 'Invalid scenario payload', details: scenario.errors });
      const id = await saveScenario(db, scenario.value);
      res.status(201).json({ id });
    } catch (error) {
      next(error);
    }
  });

  app.delete('/api/scenarios/:id', async (req, res, next) => {
    try {
      const result = await db.query('DELETE FROM scenarios WHERE id = $1 RETURNING id', [req.params.id]);
      if (!result.rows[0]) return res.status(404).json({ error: 'Scenario not found' });
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  app.use((error, _req, res, _next) => {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}

function normalizeScenario(input) {
  const errors = [];
  const name = cleanText(input?.name) || 'Untitled scenario';
  const activeCalculator = input?.activeCalculator || 'purchase';
  const property = input?.property || {};

  if (!CALCULATORS.has(activeCalculator)) errors.push('activeCalculator is invalid');
  if (!PROPERTY_TYPES.has(property.propertyType)) errors.push('property.propertyType is invalid');
  if (property.titleType && !TITLE_TYPES.has(property.titleType)) errors.push('property.titleType is invalid');
  if (!positiveNumber(property.priceUsd)) errors.push('property.priceUsd must be positive');
  if (!positiveNumber(property.exchangeRateKhrPerUsd)) errors.push('property.exchangeRateKhrPerUsd must be positive');

  const value = {
    name,
    notes: cleanText(input?.notes),
    activeCalculator,
    property: {
      propertyType: property.propertyType,
      titleType: property.titleType || 'unknown',
      city: cleanText(property.city) || 'Phnom Penh',
      district: cleanText(property.district),
      neighborhood: cleanText(property.neighborhood),
      addressNote: cleanText(property.addressNote),
      priceUsd: number(property.priceUsd),
      exchangeRateKhrPerUsd: number(property.exchangeRateKhrPerUsd),
      sizeSqm: optionalNumber(property.sizeSqm),
      bedrooms: optionalInteger(property.bedrooms),
      bathrooms: optionalInteger(property.bathrooms)
    },
    purchase: input?.purchase ? normalizePurchase(input.purchase, errors) : null,
    mortgage: input?.mortgage ? normalizeMortgage(input.mortgage, errors) : null,
    rental: input?.rental ? normalizeRental(input.rental, errors) : null,
    affordability: input?.affordability ? normalizeAffordability(input.affordability, errors) : null
  };

  if (!value.purchase && !value.mortgage && !value.rental && !value.affordability) {
    errors.push('at least one calculator result is required');
  }

  return errors.length ? { ok: false, errors } : { ok: true, value };
}

function normalizePurchase(input, errors) {
  const required = ['priceUsd', 'downPaymentPct', 'downPaymentUsd', 'transferTaxPct', 'transferTaxUsd', 'agentFeePct', 'agentFeeUsd', 'estimatedLoanUsd', 'cashToCloseUsd', 'cashToClosePct'];
  requireNumbers(input, required, 'purchase', errors);
  return {
    priceUsd: number(input.priceUsd),
    downPaymentPct: number(input.downPaymentPct),
    downPaymentUsd: number(input.downPaymentUsd),
    transferTaxPct: number(input.transferTaxPct),
    transferTaxUsd: number(input.transferTaxUsd),
    agentFeePct: number(input.agentFeePct),
    agentFeeUsd: number(input.agentFeeUsd),
    legalFeeUsd: number(input.legalFeeUsd),
    titleAdminFeeUsd: number(input.titleAdminFeeUsd),
    renovationBudgetUsd: number(input.renovationBudgetUsd),
    estimatedLoanUsd: number(input.estimatedLoanUsd),
    cashToCloseUsd: number(input.cashToCloseUsd),
    cashToClosePct: number(input.cashToClosePct)
  };
}

function normalizeMortgage(input, errors) {
  const required = ['loanAmountUsd', 'annualInterestRatePct', 'loanYears', 'principalInterestPaymentUsd', 'totalMonthlyPaymentUsd', 'totalInterestUsd'];
  requireNumbers(input, required, 'mortgage', errors);
  return {
    loanAmountUsd: number(input.loanAmountUsd),
    annualInterestRatePct: number(input.annualInterestRatePct),
    loanYears: integer(input.loanYears),
    monthlyBankFeesUsd: number(input.monthlyBankFeesUsd),
    principalInterestPaymentUsd: number(input.principalInterestPaymentUsd),
    totalMonthlyPaymentUsd: number(input.totalMonthlyPaymentUsd),
    totalInterestUsd: number(input.totalInterestUsd),
    ltvPct: optionalNumber(input.ltvPct)
  };
}

function normalizeRental(input, errors) {
  const required = ['propertyPriceUsd', 'monthlyRentUsd', 'vacancyPct', 'managementPct', 'annualGrossRentUsd', 'annualExpensesUsd', 'netOperatingIncomeUsd', 'grossYieldPct', 'netYieldPct'];
  requireNumbers(input, required, 'rental', errors);
  return {
    propertyPriceUsd: number(input.propertyPriceUsd),
    monthlyRentUsd: number(input.monthlyRentUsd),
    vacancyPct: number(input.vacancyPct),
    managementPct: number(input.managementPct),
    hoaServiceMonthlyUsd: number(input.hoaServiceMonthlyUsd),
    maintenanceMonthlyUsd: number(input.maintenanceMonthlyUsd),
    annualPropertyTaxUsd: number(input.annualPropertyTaxUsd),
    annualGrossRentUsd: number(input.annualGrossRentUsd),
    annualExpensesUsd: number(input.annualExpensesUsd),
    netOperatingIncomeUsd: number(input.netOperatingIncomeUsd),
    grossYieldPct: number(input.grossYieldPct),
    netYieldPct: number(input.netYieldPct)
  };
}

function normalizeAffordability(input, errors) {
  const required = ['monthlyHouseholdIncomeUsd', 'existingMonthlyDebtUsd', 'maxDsrPct', 'plannedDownPaymentPct', 'mortgageRatePct', 'mortgageYears', 'availableMonthlyPaymentUsd', 'maximumLoanUsd', 'affordablePurchasePriceUsd', 'estimatedDownPaymentCashUsd', 'estimatedClosingReserveUsd'];
  requireNumbers(input, required, 'affordability', errors);
  return {
    monthlyHouseholdIncomeUsd: number(input.monthlyHouseholdIncomeUsd),
    existingMonthlyDebtUsd: number(input.existingMonthlyDebtUsd),
    maxDsrPct: number(input.maxDsrPct),
    plannedDownPaymentPct: number(input.plannedDownPaymentPct),
    mortgageRatePct: number(input.mortgageRatePct),
    mortgageYears: integer(input.mortgageYears),
    availableMonthlyPaymentUsd: number(input.availableMonthlyPaymentUsd),
    maximumLoanUsd: number(input.maximumLoanUsd),
    affordablePurchasePriceUsd: number(input.affordablePurchasePriceUsd),
    estimatedDownPaymentCashUsd: number(input.estimatedDownPaymentCashUsd),
    estimatedClosingReserveUsd: number(input.estimatedClosingReserveUsd)
  };
}

async function saveScenario(db, scenario) {
  return db.withTransaction(async (tx) => {
    const inserted = await tx.query(`
      INSERT INTO scenarios (name, notes, status, active_calculator)
      VALUES ($1, $2, 'saved', $3)
      RETURNING id
    `, [scenario.name, scenario.notes, toDbCalculator(scenario.activeCalculator)]);
    const id = inserted.rows[0].id;

    await tx.query(`
      INSERT INTO property_snapshots (
        scenario_id, property_type, title_type, city, district, neighborhood, address_note,
        price_usd, exchange_rate_khr_per_usd, size_sqm, bedrooms, bathrooms
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
    `, [
      id, scenario.property.propertyType, scenario.property.titleType, scenario.property.city,
      scenario.property.district, scenario.property.neighborhood, scenario.property.addressNote,
      scenario.property.priceUsd, scenario.property.exchangeRateKhrPerUsd, scenario.property.sizeSqm,
      scenario.property.bedrooms, scenario.property.bathrooms
    ]);

    if (scenario.purchase) await insertPurchase(tx, id, scenario.purchase);
    if (scenario.mortgage) await insertMortgage(tx, id, scenario.mortgage);
    if (scenario.rental) await insertRental(tx, id, scenario.rental);
    if (scenario.affordability) await insertAffordability(tx, id, scenario.affordability);

    await tx.query('INSERT INTO scenario_events (scenario_id, event_type, payload) VALUES ($1, $2, $3)', [id, 'scenario.created', scenario]);
    return id;
  });
}

function insertPurchase(tx, id, p) {
  return tx.query(`
    INSERT INTO purchase_cost_calculations (
      scenario_id, price_usd, down_payment_pct, down_payment_usd, transfer_tax_pct, transfer_tax_usd,
      agent_fee_pct, agent_fee_usd, legal_fee_usd, title_admin_fee_usd, renovation_budget_usd,
      estimated_loan_usd, cash_to_close_usd, cash_to_close_pct
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
  `, [id, p.priceUsd, p.downPaymentPct, p.downPaymentUsd, p.transferTaxPct, p.transferTaxUsd, p.agentFeePct, p.agentFeeUsd, p.legalFeeUsd, p.titleAdminFeeUsd, p.renovationBudgetUsd, p.estimatedLoanUsd, p.cashToCloseUsd, p.cashToClosePct]);
}

function insertMortgage(tx, id, m) {
  return tx.query(`
    INSERT INTO mortgage_calculations (
      scenario_id, loan_amount_usd, annual_interest_rate_pct, loan_years, monthly_bank_fees_usd,
      principal_interest_payment_usd, total_monthly_payment_usd, total_interest_usd, ltv_pct
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
  `, [id, m.loanAmountUsd, m.annualInterestRatePct, m.loanYears, m.monthlyBankFeesUsd, m.principalInterestPaymentUsd, m.totalMonthlyPaymentUsd, m.totalInterestUsd, m.ltvPct]);
}

function insertRental(tx, id, r) {
  return tx.query(`
    INSERT INTO rental_yield_calculations (
      scenario_id, property_price_usd, monthly_rent_usd, vacancy_pct, management_pct,
      hoa_service_monthly_usd, maintenance_monthly_usd, annual_property_tax_usd,
      annual_gross_rent_usd, annual_expenses_usd, net_operating_income_usd, gross_yield_pct, net_yield_pct
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
  `, [id, r.propertyPriceUsd, r.monthlyRentUsd, r.vacancyPct, r.managementPct, r.hoaServiceMonthlyUsd, r.maintenanceMonthlyUsd, r.annualPropertyTaxUsd, r.annualGrossRentUsd, r.annualExpensesUsd, r.netOperatingIncomeUsd, r.grossYieldPct, r.netYieldPct]);
}

function insertAffordability(tx, id, a) {
  return tx.query(`
    INSERT INTO affordability_calculations (
      scenario_id, monthly_household_income_usd, existing_monthly_debt_usd, max_dsr_pct,
      planned_down_payment_pct, mortgage_rate_pct, mortgage_years, available_monthly_payment_usd,
      maximum_loan_usd, affordable_purchase_price_usd, estimated_down_payment_cash_usd, estimated_closing_reserve_usd
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
  `, [id, a.monthlyHouseholdIncomeUsd, a.existingMonthlyDebtUsd, a.maxDsrPct, a.plannedDownPaymentPct, a.mortgageRatePct, a.mortgageYears, a.availableMonthlyPaymentUsd, a.maximumLoanUsd, a.affordablePurchasePriceUsd, a.estimatedDownPaymentCashUsd, a.estimatedClosingReserveUsd]);
}

function requireNumbers(input, fields, prefix, errors) {
  for (const field of fields) {
    if (!Number.isFinite(Number(input?.[field]))) errors.push(`${prefix}.${field} must be numeric`);
  }
}

function cleanText(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed || null;
}
function number(value) { return Number(value || 0); }
function integer(value) { return Number.parseInt(value || 0, 10); }
function optionalNumber(value) { return value === undefined || value === null || value === '' ? null : Number(value); }
function optionalInteger(value) { return value === undefined || value === null || value === '' ? null : Number.parseInt(value, 10); }
function positiveNumber(value) { return Number.isFinite(Number(value)) && Number(value) > 0; }
function toDbCalculator(value) { return value === 'rental' ? 'rental_yield' : value; }
