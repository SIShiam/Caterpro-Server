import { db, client } from './db.js';

try {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) throw new Error('Provide the email for an account that has already registered.');

  const result = await db.collection('user').updateOne(
    { email },
    { $set: { role: 'admin', active: true } },
  );

  if (!result.matchedCount) {
    throw new Error('No account found for that email. Register the account first, then run this command again.');
  }

  console.log('Administrator access enabled. Sign in at /admin/login with that account email and password.');
} finally {
  await client.close();
}
