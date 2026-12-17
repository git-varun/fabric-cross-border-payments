const express = require('express');
const path = require('path');
const { BANKS, query, invoke } = require('./fabric');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// The acting bank is picked with the ?org=org1|org2 query parameter (demo only, no real auth).
const org = (req) => req.query.org || 'org1';
const wrap = (fn) => (req, res) =>
  fn(req, res).catch((e) => res.status(400).json({ error: (e.details && e.details[0] && e.details[0].message) || e.message }));

app.get('/api/banks', (_req, res) => res.json(BANKS));
app.get('/api/accounts', wrap(async (req, res) => res.json(await query(org(req), 'ListAccounts'))));
app.get('/api/accounts/:id/history', wrap(async (req, res) => res.json(await query(org(req), 'GetAccountHistory', req.params.id))));
app.get('/api/fx/:from/:to', wrap(async (req, res) => res.json(await query(org(req), 'GetFXRate', req.params.from, req.params.to))));
app.get('/api/payments/:id', wrap(async (req, res) => res.json(await query(org(req), 'GetPayment', req.params.id))));

app.post('/api/accounts', wrap(async (req, res) => {
  const { id, owner, currency } = req.body;
  await invoke(org(req), 'CreateAccount', id, owner, currency);
  res.json({ ok: true });
}));
app.post('/api/accounts/:id/issue', wrap(async (req, res) => {
  await invoke(org(req), 'IssueFunds', req.params.id, req.body.amount);
  res.json({ ok: true });
}));
app.post('/api/fx', wrap(async (req, res) => {
  const { from, to, rate } = req.body;
  await invoke(org(req), 'SetFXRate', from, to, rate);
  res.json({ ok: true });
}));
app.post('/api/transfer', wrap(async (req, res) => {
  const { from, to, amount } = req.body;
  res.json(await invoke(org(req), 'Transfer', from, to, amount));
}));

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`UI + API on http://localhost:${port}`));
