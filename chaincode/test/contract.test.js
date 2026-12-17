'use strict';
// Exercises the real Contract class against a mock Fabric stub (no network needed).
const test = require('node:test');
const assert = require('node:assert');
const PaymentContract = require('../lib/contract');

function mockCtx(msp, state) {
  const history = new Map();
  const stub = {
    getTxID: () => 'tx-' + state.size,
    getTxTimestamp: () => ({ seconds: { toNumber: () => 1700000000 }, nanos: 0 }),
    getState: async (k) => state.get(k) || Buffer.alloc(0),
    putState: async (k, v) => {
      state.set(k, v);
      history.set(k, [...(history.get(k) || []), v]);
    },
    getStateByRange: async (a, b) => iter([...state.entries()].filter(([k]) => k >= a && k < b).sort().map(([, v]) => ({ value: v }))),
    getHistoryForKey: async (k) => iter((history.get(k) || []).map((v, i) => ({
      txId: `h${i}`, isDelete: false, value: v, timestamp: { seconds: { toNumber: () => 1700000000 + i }, nanos: 0 } }))),
  };
  return { stub, clientIdentity: { getMSPID: () => msp } };
}
const iter = (items) => {
  let i = 0;
  return { next: async () => (i < items.length ? { done: false, value: items[i++] } : { done: true }), close: async () => {} };
};

test('contract end-to-end: create, fund, transfer, list, history', async () => {
  const state = new Map();
  const cc = new PaymentContract();
  const bank1 = mockCtx('Org1MSP', state);
  const bank2 = mockCtx('Org2MSP', state);

  await cc.CreateAccount(bank1, 'alice', 'Alice', 'USD');
  await cc.CreateAccount(bank2, 'bob', 'Bob', 'INR');
  await cc.IssueFunds(bank1, 'alice', '100000');
  await cc.SetFXRate(bank1, 'USD', 'INR', '83.25');

  const pay = JSON.parse(await cc.Transfer(bank1, 'alice', 'bob', '10000'));
  assert.strictEqual(pay.amountReceived, 832500);
  assert.strictEqual(pay.timestamp, '2023-11-14T22:13:20.000Z');

  const accounts = JSON.parse(await cc.ListAccounts(bank1));
  assert.deepStrictEqual(accounts.map((a) => [a.id, a.balance]), [['alice', 90000], ['bob', 832500]]);

  const hist = JSON.parse(await cc.GetAccountHistory(bank1, 'alice'));
  assert.deepStrictEqual(hist.map((h) => h.account.balance), [0, 100000, 90000]);

  assert.strictEqual(JSON.parse(await cc.GetPayment(bank1, pay.id)).from, 'alice');
  await assert.rejects(cc.Transfer(bank2, 'alice', 'bob', '100'), /only Org1MSP/);
});
