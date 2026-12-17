# Fabric Cross-Border Payments

A small Hyperledger Fabric demo: two banks in different countries settle a cross-border payment on a shared ledger, with the currency conversion done inside the chaincode.

```
 Browser UI  -->  Express API (fabric-gateway)  -->  Fabric test-network (2 orgs, 1 channel)
 (api/public)     (api/)                             Node.js chaincode "payments" (chaincode/)
```

- **Bank 1 (Org1)** holds USD accounts, **Bank 2 (Org2)** holds INR accounts.
- A payment debits the sender, converts at the on-ledger FX rate, credits the recipient, and writes a payment record, all in one atomic transaction.
- Only the owning bank can fund or spend from its accounts (checked via the caller's MSP ID).
- Amounts are integers in minor units (cents/paise) to avoid float rounding.

## Chaincode API

| Function | What it does |
|---|---|
| `CreateAccount(id, owner, currency)` | New account owned by the caller's bank |
| `IssueFunds(id, amount)` | Demo-only mint, owning bank only |
| `SetFXRate(from, to, rate)` | Store an FX rate on the ledger |
| `Transfer(fromId, toId, amount)` | Atomic debit, convert, credit, payment record |
| `GetAccount`, `ListAccounts`, `GetPayment`, `GetFXRate` | Reads |
| `GetAccountHistory(id)` | Every committed balance state of an account |

## Run it locally

Prerequisites: Docker, Node 18+, curl.

```bash
./scripts/start-network.sh   # downloads fabric-samples/binaries, starts network + channel
./scripts/deploy-cc.sh       # deploys the chaincode
./scripts/seed-demo.sh       # alice (USD $1000), bob (INR), rate USD->INR 83.25
cd api && npm install && npm start
```

Open http://localhost:3000.

## Demo walkthrough

1. Acting as **Bank 1**, see Alice with 1,000.00 USD and Bob with 0.00 INR.
2. Send 100 USD from `alice` to `bob`. The UI shows the quote (83.25) first.
3. Bob now has 8,325.00 INR and Alice has 900.00 USD.
4. Open the History panel for either account to see each balance state with its transaction ID.
5. Switch to **Bank 2** and try sending from `alice`: the chaincode rejects it because Bank 2 doesn't own that account.
6. Try sending more than Alice's balance: rejected for insufficient funds.

## Tests

```bash
cd chaincode && npm install && npm test
```

Unit tests cover the FX conversion, insufficient funds, wrong-bank access and missing FX rates.

## Scope

Deliberately minimal: fixed FX rates, no KYC/AML, no private data collections, no UI auth (the bank is a dropdown). It's a demo of the Fabric flow, not a payments product.
