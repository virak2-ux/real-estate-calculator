import pg from 'pg';
import { readFileSync } from 'node:fs';

const { Client } = pg;
const connectionString = process.env.NEON_DATABASE_URL || process.env.DATABASE_URL;

if (!connectionString) {
  console.error('Missing NEON_DATABASE_URL or DATABASE_URL.');
  console.error('Example: NEON_DATABASE_URL="postgresql://...neon.tech/...?...sslmode=require" npm run db:deploy:neon');
  process.exit(1);
}

const migration = readFileSync(new URL('../db/migrations/001_init.sql', import.meta.url), 'utf8');
const seed = readFileSync(new URL('../db/seed/001_seed_cambodia_defaults.sql', import.meta.url), 'utf8');

const client = new Client({
  connectionString,
  ssl: connectionString.includes('sslmode=disable') ? false : { rejectUnauthorized: false }
});

try {
  await client.connect();
  await client.query(migration);
  await client.query(seed);
  const { rows } = await client.query(`
    SELECT
      count(*)::int AS table_count,
      (SELECT count(*)::int FROM scenarios WHERE name = 'Sample Phnom Penh borey purchase') AS sample_scenario_count
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name IN (
        'app_users', 'assumption_profiles', 'exchange_rates', 'scenarios', 'property_snapshots',
        'purchase_cost_calculations', 'mortgage_calculations', 'rental_yield_calculations',
        'affordability_calculations', 'scenario_events'
      )
  `);
  const summary = await client.query(`
    SELECT name, city, property_type, price_usd, cash_to_close_usd, total_monthly_payment_usd, net_yield_pct, affordable_purchase_price_usd
    FROM scenario_summary
    WHERE name = 'Sample Phnom Penh borey purchase'
    LIMIT 1
  `);
  console.log(JSON.stringify({
    deployed: true,
    table_count: rows[0].table_count,
    sample_scenario_count: rows[0].sample_scenario_count,
    sample: summary.rows[0] || null
  }, null, 2));
} finally {
  await client.end().catch(() => {});
}
