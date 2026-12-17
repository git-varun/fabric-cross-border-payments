'use strict';
const { Contract } = require('fabric-contract-api');
const p = require('./payments');

const iso = (ts) => new Date(ts.seconds.toNumber ? ts.seconds.toNumber() * 1000 : Number(ts.seconds) * 1000).toISOString();

async function collect(iterator, mapFn) {
  const out = [];
  for (let r = await iterator.next(); !r.done; r = await iterator.next()) out.push(mapFn(r.value));
  await iterator.close();
  return out;
}

class PaymentContract extends Contract {
  constructor() {
    super('PaymentContract');
  }

  async CreateAccount(ctx, id, owner, currency) {
    await p.createAccount(ctx.stub, ctx.clientIdentity.getMSPID(), id, owner, currency);
  }

  // Demo-only mint, restricted to the bank that owns the account.
  async IssueFunds(ctx, id, amount) {
    await p.issueFunds(ctx.stub, ctx.clientIdentity.getMSPID(), id, amount);
  }

  async SetFXRate(ctx, from, to, rate) {
    await p.setFXRate(ctx.stub, from, to, rate);
  }

  async Transfer(ctx, fromId, toId, amount) {
    const payment = await p.transfer(
      ctx.stub, ctx.clientIdentity.getMSPID(), ctx.stub.getTxID(),
      iso(ctx.stub.getTxTimestamp()), fromId, toId, amount);
    return JSON.stringify(payment);
  }

  async GetAccount(ctx, id) {
    return JSON.stringify(await p.readOrFail(ctx.stub, p.accountKey(id)));
  }

  async GetPayment(ctx, id) {
    return JSON.stringify(await p.readOrFail(ctx.stub, p.paymentKey(id)));
  }

  async GetFXRate(ctx, from, to) {
    return JSON.stringify(await p.readOrFail(ctx.stub, p.fxKey(from, to)));
  }

  // Fine for a demo-sized ledger.
  async ListAccounts(ctx) {
    const it = await ctx.stub.getStateByRange('ACCOUNT~', 'ACCOUNT~\uffff');
    return JSON.stringify(await collect(it, (kv) => JSON.parse(kv.value.toString())));
  }

  // Every committed state of an account, oldest first.
  async GetAccountHistory(ctx, id) {
    const it = await ctx.stub.getHistoryForKey(p.accountKey(id));
    return JSON.stringify(await collect(it, (m) => ({
      txId: m.txId,
      timestamp: iso(m.timestamp),
      isDelete: m.isDelete,
      account: m.isDelete ? null : JSON.parse(m.value.toString()),
    })));
  }
}

module.exports = PaymentContract;
