'use strict';
const test = require('node:test');
const assert = require('node:assert');
const p = require('../lib/payments');

const fakeLedger = () => {
  const m = new Map();
  return {
    getState: async (k) => m.get(k) || Buffer.alloc(0),
    putState: async (k, v) => { m.set(k, v); },
  };
};

async function setup() {
  const l = fakeLedger();
  await p.createAccount(l, 'Org1MSP', 'alice', 'Alice', 'USD');
  await p.createAccount(l, 'Org2MSP', 'bob', 'Bob', 'INR');
  await p.issueFunds(l, 'Org1MSP', 'alice', 100000); // $1000.00
  await p.setFXRate(l, 'USD', 'INR', 83.25);
  return l;
}

test('transfer converts currency and moves balances', async () => {
  const l = await setup();
  const pay = await p.transfer(l, 'Org1MSP', 'tx1', 'now', 'alice', 'bob', 10000); // $100.00
  assert.strictEqual(pay.amountReceived, 832500); // 8325.00 INR
  assert.strictEqual((await p.readOrFail(l, p.accountKey('alice'))).balance, 90000);
  assert.strictEqual((await p.readOrFail(l, p.accountKey('bob'))).balance, 832500);
});

test('transfer rejects insufficient funds', async () => {
  const l = await setup();
  await assert.rejects(p.transfer(l, 'Org1MSP', 'tx2', 'now', 'alice', 'bob', 100001), /insufficient funds/);
});

test('only the owning bank can spend, and a missing FX rate is rejected', async () => {
  const l = await setup();
  await assert.rejects(p.transfer(l, 'Org2MSP', 'tx3', 'now', 'alice', 'bob', 100), /only Org1MSP/);
  await p.createAccount(l, 'Org2MSP', 'eve', 'Eve', 'EUR');
  await assert.rejects(p.transfer(l, 'Org1MSP', 'tx4', 'now', 'alice', 'eve', 100), /no FX rate/);
});

test('only the owning bank can issue funds', async () => {
  const l = await setup();
  await assert.rejects(p.issueFunds(l, 'Org2MSP', 'alice', 100), /only Org1MSP/);
});

test('FX rate works in both directions', async () => {
  const l = await setup();
  await p.issueFunds(l, 'Org1MSP', 'alice', 1);
  await p.issueFunds(l, 'Org2MSP', 'bob', 832500);
  const back = await p.transfer(l, 'Org2MSP', 'tx5', 'now', 'bob', 'alice', 832500);
  assert.strictEqual(back.amountReceived, 10000); // 8325.00 INR -> $100.00
});
