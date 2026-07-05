# Cambodia Real Estate Calculator

A standalone browser-based real estate planning calculator localized for Cambodia.

## What it includes

- Purchase cost calculator with USD/KHR display, transfer tax, agent fee, legal/admin fees, and renovation reserve.
- Mortgage payment calculator with Cambodia-style USD loan assumptions and rate scenarios.
- Rental yield calculator with vacancy, management, HOA/service fees, maintenance, and annual property tax estimate.
- Affordability calculator based on household income, debt service ratio, rate, term, and down payment.

## Open it

On Windows from Git Bash:

```sh
start C:/Users/Admin/real-estate-calculator-cambodia/index.html
```

Or double-click `index.html` in File Explorer.

## PostgreSQL database

Database assets are in `db/`:

- `db/migrations/001_init.sql` creates the PostgreSQL schema.
- `db/seed/001_seed_cambodia_defaults.sql` inserts Cambodia default assumptions and a sample Phnom Penh borey scenario.
- `docker-compose.yml` can run PostgreSQL 16 with the migration and seed mounted at startup.
- `.env.example` contains the local database connection string.

Run a local syntax/relational verification with PGlite:

```sh
npm run db:verify
```

Run the backend + frontend against Neon/Postgres:

```sh
# Put your real Neon URL in .env as DATABASE_URL=...
npm start
```

Then open:

```text
http://localhost:3000
```

The browser app uses `/api/scenarios` to save/load scenarios through the Node backend. Do not put the Neon connection string in browser code.

Create the database with PostgreSQL installed locally:

```sh
createdb cambodia_real_estate
psql -d cambodia_real_estate -f db/migrations/001_init.sql
psql -d cambodia_real_estate -f db/seed/001_seed_cambodia_defaults.sql
```

Deploy directly to Neon using your Neon pooled or direct PostgreSQL connection string:

```sh
NEON_DATABASE_URL="postgresql://USER:PASSWORD@HOST.neon.tech/DB?sslmode=require" npm run db:deploy:neon
```

Use a protected branch/database for production. The deploy script applies `db/migrations/001_init.sql`, then `db/seed/001_seed_cambodia_defaults.sql`, and prints a summary from `scenario_summary`.

## Disclaimer

This is a planning prototype, not legal, tax, financial, or valuation advice. Cambodia real estate rules and costs vary by title type, assessed value, location, bank, buyer residency, and transaction structure.
