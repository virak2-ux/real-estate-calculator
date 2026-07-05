import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../server/app.mjs';

function createMockDb() {
  const calls = [];
  const db = {
    calls,
    async query(sql, params = []) {
      calls.push({ sql, params });
      if (sql.includes('SELECT now() AS now')) return { rows: [{ now: '2026-01-01T00:00:00.000Z' }] };
      if (sql.includes('FROM assumption_profiles') && sql.includes('WHERE is_default = true')) {
        return { rows: [{
          name: 'Cambodia default planning assumptions',
          exchange_rate_khr_per_usd: '4100.00',
          transfer_tax_pct: '4.0000',
          agent_fee_pct: '3.0000',
          legal_fee_usd: '800.00',
          title_admin_fee_usd: '500.00',
          default_down_payment_pct: '30.0000',
          default_interest_rate_pct: '8.5000',
          default_loan_years: 20
        }] };
      }
      if (sql.includes('FROM scenario_summary')) {
        return { rows: [{ scenario_id: 'scenario-1', name: 'Saved case', city: 'Phnom Penh', price_usd: '120000.00', cash_to_close_usd: '50700.00' }] };
      }
      if (sql.includes('INSERT INTO scenarios')) return { rows: [{ id: 'scenario-123' }] };
      return { rows: [] };
    },
    async withTransaction(fn) { return fn(this); }
  };
  return db;
}

test('GET / serves the calculator HTML app', async () => {
  const db = createMockDb();
  const res = await request(createApp({ db })).get('/').expect(200);
  assert.match(res.text, /Cambodia Real Estate Calculator/);
});

test('GET /api/health reports database connectivity', async () => {
  const db = createMockDb();
  const res = await request(createApp({ db })).get('/api/health').expect(200);
  assert.equal(res.body.ok, true);
  assert.equal(res.body.database, 'connected');
});

test('GET /api/assumptions/default returns Cambodia default assumptions', async () => {
  const db = createMockDb();
  const res = await request(createApp({ db })).get('/api/assumptions/default').expect(200);
  assert.equal(res.body.name, 'Cambodia default planning assumptions');
  assert.equal(res.body.exchange_rate_khr_per_usd, '4100.00');
  assert.equal(res.body.transfer_tax_pct, '4.0000');
});

test('GET /api/scenarios returns saved scenario summaries', async () => {
  const db = createMockDb();
  const res = await request(createApp({ db })).get('/api/scenarios').expect(200);
  assert.equal(res.body.scenarios.length, 1);
  assert.equal(res.body.scenarios[0].name, 'Saved case');
});

test('POST /api/scenarios validates and saves a complete calculator scenario', async () => {
  const db = createMockDb();
  const payload = {
    name: 'Buyer case A',
    activeCalculator: 'purchase',
    property: {
      propertyType: 'borey',
      titleType: 'hard_title',
      city: 'Phnom Penh',
      district: 'Sen Sok',
      priceUsd: 120000,
      exchangeRateKhrPerUsd: 4100
    },
    purchase: {
      priceUsd: 120000,
      downPaymentPct: 30,
      downPaymentUsd: 36000,
      transferTaxPct: 4,
      transferTaxUsd: 4800,
      agentFeePct: 3,
      agentFeeUsd: 3600,
      legalFeeUsd: 800,
      titleAdminFeeUsd: 500,
      renovationBudgetUsd: 5000,
      estimatedLoanUsd: 84000,
      cashToCloseUsd: 50700,
      cashToClosePct: 42.25
    }
  };

  const res = await request(createApp({ db })).post('/api/scenarios').send(payload).expect(201);
  assert.equal(res.body.id, 'scenario-123');
  assert.ok(db.calls.some(call => call.sql.includes('INSERT INTO scenarios')));
  assert.ok(db.calls.some(call => call.sql.includes('INSERT INTO property_snapshots')));
  assert.ok(db.calls.some(call => call.sql.includes('INSERT INTO purchase_cost_calculations')));
});

test('POST /api/scenarios rejects invalid payloads', async () => {
  const db = createMockDb();
  const res = await request(createApp({ db })).post('/api/scenarios').send({ name: '' }).expect(400);
  assert.equal(res.body.error, 'Invalid scenario payload');
});
