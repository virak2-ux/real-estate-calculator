import pg from 'pg';

const { Pool } = pg;

export function createDb(connectionString = process.env.DATABASE_URL || process.env.NEON_DATABASE_URL) {
  if (!connectionString) {
    throw new Error('Missing DATABASE_URL or NEON_DATABASE_URL');
  }

  const pool = new Pool({
    connectionString,
    ssl: connectionString.includes('sslmode=disable') ? false : { rejectUnauthorized: false }
  });

  return {
    query(text, params) {
      return pool.query(text, params);
    },
    async withTransaction(fn) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await fn(client);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    },
    close() {
      return pool.end();
    }
  };
}
