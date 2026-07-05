import 'dotenv/config';
import { createApp } from './app.mjs';
import { createDb } from './db.mjs';

const port = Number(process.env.PORT || 3000);
const db = createDb();
const app = createApp({ db });

const server = app.listen(port, () => {
  console.log(`Cambodia real estate calculator API listening on http://localhost:${port}`);
});

function shutdown() {
  server.close(async () => {
    await db.close().catch(() => {});
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
