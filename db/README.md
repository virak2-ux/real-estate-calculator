# PostgreSQL database for Cambodia Real Estate Calculator

This folder contains a production-ready PostgreSQL schema for storing calculator scenarios, assumptions, inputs, and computed results.

## Files

- `migrations/001_init.sql` — core schema, tables, indexes, triggers, and views.
- `seed/001_seed_cambodia_defaults.sql` — Cambodia default assumptions and sample scenario.
- `schema.sql` — convenience file containing migration + seed comments for quick review.

## Create the database

If PostgreSQL is installed locally:

```sh
createdb cambodia_real_estate
psql -d cambodia_real_estate -f db/migrations/001_init.sql
psql -d cambodia_real_estate -f db/seed/001_seed_cambodia_defaults.sql
```

If using Docker, install Docker Desktop first, then from the project root:

```sh
docker compose up -d postgres
psql "postgres://calculator:calculator_dev_password@localhost:5432/cambodia_real_estate" -f db/migrations/001_init.sql
psql "postgres://calculator:calculator_dev_password@localhost:5432/cambodia_real_estate" -f db/seed/001_seed_cambodia_defaults.sql
```

## Main model

A saved calculator case is a `scenario`. Each scenario can store:

- `property_snapshot` — property type, location, title type, price, exchange rate.
- `purchase_cost_calculations` — down payment, transfer tax, agent fee, legal/admin, furnishing reserve, cash to close.
- `mortgage_calculations` — loan amount, interest rate, term, monthly payment, total interest.
- `rental_yield_calculations` — rent, vacancy, management, service charges, net yield.
- `affordability_calculations` — income, debts, DSR, affordable price.

The app can either compute in JavaScript and save the result rows, or send inputs to a backend API that computes and stores the rows transactionally.
