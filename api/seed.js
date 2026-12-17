// Seeds: alice (USD, Bank 1) with $1,000, bob (INR, Bank 2), and a USD->INR rate.
const { query, invoke } = require('./fabric');

(async () => {
  const exists = async (org, id) => { try { await query(org, 'GetAccount', id); return true; } catch { return false; } };
  if (!(await exists('org1', 'alice'))) {
    await invoke('org1', 'CreateAccount', 'alice', 'Alice (US)', 'USD');
    await invoke('org1', 'IssueFunds', 'alice', 100000); // $1,000.00 in cents
  }
  if (!(await exists('org2', 'bob'))) await invoke('org2', 'CreateAccount', 'bob', 'Bob (India)', 'INR');
  await invoke('org1', 'SetFXRate', 'USD', 'INR', 83.25); // also stores INR->USD
  console.log('Seeded alice (USD, $1000), bob (INR), rate USD->INR 83.25');
  process.exit(0);
})().catch((e) => { console.error(e.details || e); process.exit(1); });
