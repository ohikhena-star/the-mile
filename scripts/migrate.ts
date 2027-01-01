import { getDb } from '../server/db.js';

async function main() {
  const db = await getDb();
  console.log(`Database schema verified on ${db.kind}.`);
  process.exit(0);
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
