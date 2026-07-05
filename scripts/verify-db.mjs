import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readFileSync } from 'node:fs';

const db = new PGlite({ extensions: { pgcrypto } });
const migration = readFileSync(new URL('../db/migrations/001_init.sql', import.meta.url), 'utf8');
const seed = readFileSync(new URL('../db/seed/001_seed_cambodia_defaults.sql', import.meta.url), 'utf8');

await db.exec(migration);
await db.exec(seed);
await db.exec(seed); // prove seed is idempotent enough for repeat setup

const summary = await db.query(`
  SELECT name, city, property_type, price_usd, cash_to_close_usd, total_monthly_payment_usd, net_yield_pct, affordable_purchase_price_usd
  FROM scenario_summary
  WHERE name = 'Sample Phnom Penh borey purchase'
  LIMIT 1
`);

const scenarioCount = await db.query(`SELECT count(*)::int AS count FROM scenarios WHERE name = 'Sample Phnom Penh borey purchase'`);
const tables = await db.query(`
  SELECT tablename
  FROM pg_catalog.pg_tables
  WHERE schemaname = 'public'
  ORDER BY tablename
`);

console.log(JSON.stringify({
  table_count: tables.rows.length,
  tables: tables.rows.map(r => r.tablename),
  sample_scenario_count_after_double_seed: scenarioCount.rows[0].count,
  sample: summary.rows[0]
}, null, 2));
