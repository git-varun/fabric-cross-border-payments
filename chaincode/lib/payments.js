'use strict';
// Pure payment logic. `ledger` is anything with getState(key) -> Buffer|string and putState(key, Buffer),
// which the Fabric stub satisfies, so the same code is unit-tested against an in-memory fake.
// Amounts are integers in minor units (cents, paise) to avoid float drift.

const accountKey = (id) => `ACCOUNT~${id}`;
const paymentKey = (id) => `PAYMENT~${id}`;
const fxKey = (from, to) => `FX~${from}~${to}`;

async function read(ledger, key) {
  const raw = await ledger.getState(key);
  if (!raw || raw.length === 0) return null;
  return JSON.parse(raw.toString());
}

async function readOrFail(ledger, key) {
  const v = await read(ledger, key);
  if (!v) throw new Error(`${key} not found`);
  return v;
}

const write = (ledger, key, value) => ledger.putState(key, Buffer.from(JSON.stringify(value)));

const toAmount = (v) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new Error('amount must be a positive integer (minor units)');
  return n;
};

const convert = (amount, rate) => Math.round(amount * rate);

async function createAccount(ledger, org, id, owner, currency) {
  if (!id || !owner || !currency) throw new Error('id, owner and currency are required');
  if (await read(ledger, accountKey(id))) throw new Error(`account ${id} already exists`);
  await write(ledger, accountKey(id), { id, owner, currency, balance: 0, org });
}

async function issueFunds(ledger, org, id, amount) {
  const value = toAmount(amount);
  const acct = await readOrFail(ledger, accountKey(id));
  if (acct.org !== org) throw new Error(`only ${acct.org} can issue funds to account ${id}`);
  acct.balance += value;
  await write(ledger, accountKey(id), acct);
}

async function setFXRate(ledger, from, to, rate) {
  const r = Number(rate);
  if (!(r > 0) || from === to) throw new Error('rate must be positive and currencies must differ');
  await write(ledger, fxKey(from, to), { from, to, rate: r });
  // Store the inverse too, so payments work in both directions.
  await write(ledger, fxKey(to, from), { from: to, to: from, rate: 1 / r });
}

async function transfer(ledger, org, txId, timestamp, fromId, toId, amount) {
  const value = toAmount(amount);
  if (fromId === toId) throw new Error('cannot transfer to the same account');
  const from = await readOrFail(ledger, accountKey(fromId));
  const to = await readOrFail(ledger, accountKey(toId));
  if (from.org !== org) throw new Error(`only ${from.org} can send from account ${fromId}`);
  if (from.balance < value) throw new Error(`insufficient funds: have ${from.balance}, need ${value}`);

  let rate = 1;
  if (from.currency !== to.currency) {
    const fx = await read(ledger, fxKey(from.currency, to.currency));
    if (!fx) throw new Error(`no FX rate ${from.currency}->${to.currency}`);
    rate = fx.rate;
  }
  const received = convert(value, rate);
  from.balance -= value;
  to.balance += received;

  const payment = {
    id: txId, from: fromId, to: toId,
    amountSent: value, currencySent: from.currency,
    amountReceived: received, currencyReceived: to.currency,
    rate, timestamp,
  };
  await write(ledger, accountKey(fromId), from);
  await write(ledger, accountKey(toId), to);
  await write(ledger, paymentKey(txId), payment);
  return payment;
}

module.exports = { accountKey, paymentKey, fxKey, read, readOrFail, convert, createAccount, issueFunds, setFXRate, transfer };
