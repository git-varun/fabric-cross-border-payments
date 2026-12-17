# Fabric Cross-Border Payments

A small Hyperledger Fabric demo: two banks in different countries settle a cross-border payment on a shared ledger, with the currency conversion done inside the chaincode. Everything is JavaScript (Node.js chaincode, Express gateway API, plain browser UI).

```
 Browser UI  -->  Express API (fabric-gateway)  -->  Fabric test-network (2 orgs, 1 channel)
 (api/public)     (api/)                             Node.js chaincode "payments" (chaincode/)
```

- **Bank 1 (Org1)** holds USD accounts, **Bank 2 (Org2)** holds INR accounts.
- A payment debits the sender, converts at the on-ledger FX rate, credits the recipient and writes a payment record, all in one atomic transaction.
- Only the owning bank can fund or spend from its accounts (checked from the caller's MSP ID).
- Amounts are integers in minor units (cents/paise) to avoid float rounding.
- `SetFXRate` stores the inverse rate too, so payments work in both directions.

## Chaincode API

| Function | What it does |
|---|---|
| `CreateAccount(id, owner, currency)` | New account owned by the caller's bank |
| `IssueFunds(id, amount)` | Demo-only mint, owning bank only |
| `SetFXRate(from, to, rate)` | Store an FX rate (and its inverse) on the ledger |
| `Transfer(fromId, toId, amount)` | Atomic debit, convert, credit, payment record |
| `GetAccount`, `ListAccounts`, `GetPayment`, `GetFXRate` | Reads |
| `GetAccountHistory(id)` | Every committed balance state of an account |

## REST API (used by the UI)

All routes take `?org=org1` or `?org=org2` to choose the acting bank.

| Route | Maps to |
|---|---|
| `GET /api/accounts` | `ListAccounts` |
| `POST /api/accounts` `{id, owner, currency}` | `CreateAccount` |
| `POST /api/accounts/:id/issue` `{amount}` | `IssueFunds` (minor units) |
| `GET /api/accounts/:id/history` | `GetAccountHistory` |
| `GET /api/fx/:from/:to`, `POST /api/fx` `{from, to, rate}` | `GetFXRate`, `SetFXRate` |
| `POST /api/transfer` `{from, to, amount}` | `Transfer` (minor units) |
| `GET /api/payments/:id` | `GetPayment` |

## Run it locally

Prerequisites: Docker (running), Node 18+, curl, git.

```bash
./scripts/start-network.sh   # downloads Fabric 2.5.16 images/binaries + fabric-samples, starts network and channel
./scripts/deploy-cc.sh       # packages and deploys the chaincode to both orgs
./scripts/seed-demo.sh       # alice (USD $1000), bob (INR), rate USD->INR 83.25
cd api && npm install && npm start
```

Open http://localhost:3000. Stop everything with `./scripts/stop-network.sh`.

## Demo walkthrough

1. Acting as **Bank 1**, see Alice with 1,000.00 USD and Bob with 0.00 INR.
2. Send 100 USD from `alice` to `bob`. The UI shows the quote (83.25) before you send.
3. Bob now has 8,325.00 INR and Alice has 900.00 USD.
4. Open the History panel for either account to see each balance state with its transaction ID.
5. Switch to **Bank 2** and try sending from `alice`: the chaincode rejects it because Bank 2 doesn't own that account.
6. Try sending more than Alice's balance: rejected for insufficient funds.
7. As Bank 2, click **+ Fund** on `bob`, then send INR back to `alice` to see the inverse rate work.
8. Create an account in a new currency (for example EUR) and set a rate for it in the **FX rate** panel before sending to it.

## Tests

```bash
cd chaincode && npm install && npm test
```

Unit tests cover the FX conversion (both directions), insufficient funds, wrong-bank access, missing FX rates, and the contract class end to end against a mock Fabric stub. CI runs the same tests on every push. The live network flow is manual (the steps above).

## Troubleshooting

- **`cannot connect to the Docker daemon`**: start Docker Desktop first.
- **Port 7051 or 9051 already in use**: run `./scripts/stop-network.sh`, or stop other Fabric networks.
- **Chaincode deploy hangs on first run**: the peers are building the Node chaincode image; give it a few minutes.
- **API error `ENOENT ... fabric-samples`**: run `./scripts/start-network.sh` first, or set `FABRIC_SAMPLES` to your fabric-samples path.
- **Seed fails with a certificate error**: the network was restarted after deploy. Re-run `start-network.sh`, `deploy-cc.sh`, `seed-demo.sh` in order.
- **Environment variables**: `FABRIC_SAMPLES`, `CHANNEL` (default `mychannel`), `CHAINCODE` (default `payments`), `PORT` (default `3000`).

## Scope

Deliberately minimal: fixed FX rates set by hand, no KYC/AML, no private data collections, no UI auth (the acting bank is a dropdown). It demonstrates the Fabric flow, not a payments product.

## License

MIT
