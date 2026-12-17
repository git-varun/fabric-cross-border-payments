package main

import (
	"encoding/json"
	"fmt"
	"math"

	"github.com/hyperledger/fabric-contract-api-go/v2/contractapi"
)

// Amounts are integers in minor units (cents, paise) to avoid float drift.

type Account struct {
	ID       string `json:"id"`
	Owner    string `json:"owner"`
	Currency string `json:"currency"`
	Balance  int64  `json:"balance"`
	Org      string `json:"org"` // MSP ID of the bank that owns the account
}

type Payment struct {
	ID           string  `json:"id"` // the Fabric transaction ID
	From         string  `json:"from"`
	To           string  `json:"to"`
	AmountSent   int64   `json:"amountSent"`
	CurrencySent string  `json:"currencySent"`
	AmountRecv   int64   `json:"amountReceived"`
	CurrencyRecv string  `json:"currencyReceived"`
	Rate         float64 `json:"rate"`
	Timestamp    string  `json:"timestamp"`
}

type FXRate struct {
	From string  `json:"from"`
	To   string  `json:"to"`
	Rate float64 `json:"rate"`
}

// ledger is the slice of the Fabric stub the logic needs; it lets tests use an in-memory fake.
type ledger interface {
	GetState(key string) ([]byte, error)
	PutState(key string, value []byte) error
}

type PaymentContract struct {
	contractapi.Contract
}

func accountKey(id string) string  { return "ACCOUNT~" + id }
func paymentKey(id string) string  { return "PAYMENT~" + id }
func fxKey(from, to string) string { return "FX~" + from + "~" + to }

func get(l ledger, key string, out any) error {
	b, err := l.GetState(key)
	if err != nil {
		return err
	}
	if b == nil {
		return fmt.Errorf("%s not found", key)
	}
	return json.Unmarshal(b, out)
}

func put(l ledger, key string, v any) error {
	b, err := json.Marshal(v)
	if err != nil {
		return err
	}
	return l.PutState(key, b)
}

func convert(amount int64, rate float64) int64 {
	return int64(math.Round(float64(amount) * rate))
}

func createAccount(l ledger, org, id, owner, currency string) error {
	if id == "" || owner == "" || currency == "" {
		return fmt.Errorf("id, owner and currency are required")
	}
	if b, err := l.GetState(accountKey(id)); err != nil {
		return err
	} else if b != nil {
		return fmt.Errorf("account %s already exists", id)
	}
	return put(l, accountKey(id), Account{ID: id, Owner: owner, Currency: currency, Org: org})
}

func issueFunds(l ledger, org, id string, amount int64) error {
	if amount <= 0 {
		return fmt.Errorf("amount must be positive")
	}
	var a Account
	if err := get(l, accountKey(id), &a); err != nil {
		return err
	}
	if a.Org != org {
		return fmt.Errorf("only %s can issue funds to account %s", a.Org, id)
	}
	a.Balance += amount
	return put(l, accountKey(id), a)
}

func setFXRate(l ledger, from, to string, rate float64) error {
	if rate <= 0 || from == to {
		return fmt.Errorf("rate must be positive and currencies must differ")
	}
	return put(l, fxKey(from, to), FXRate{From: from, To: to, Rate: rate})
}

func transfer(l ledger, org, txID, ts, fromID, toID string, amount int64) (*Payment, error) {
	if amount <= 0 {
		return nil, fmt.Errorf("amount must be positive")
	}
	if fromID == toID {
		return nil, fmt.Errorf("cannot transfer to the same account")
	}
	var from, to Account
	if err := get(l, accountKey(fromID), &from); err != nil {
		return nil, err
	}
	if err := get(l, accountKey(toID), &to); err != nil {
		return nil, err
	}
	if from.Org != org {
		return nil, fmt.Errorf("only %s can send from account %s", from.Org, fromID)
	}
	if from.Balance < amount {
		return nil, fmt.Errorf("insufficient funds: have %d, need %d", from.Balance, amount)
	}
	rate := 1.0
	if from.Currency != to.Currency {
		var fx FXRate
		if err := get(l, fxKey(from.Currency, to.Currency), &fx); err != nil {
			return nil, fmt.Errorf("no FX rate %s->%s", from.Currency, to.Currency)
		}
		rate = fx.Rate
	}
	received := convert(amount, rate)
	from.Balance -= amount
	to.Balance += received
	p := &Payment{ID: txID, From: fromID, To: toID, AmountSent: amount, CurrencySent: from.Currency,
		AmountRecv: received, CurrencyRecv: to.Currency, Rate: rate, Timestamp: ts}
	if err := put(l, accountKey(fromID), from); err != nil {
		return nil, err
	}
	if err := put(l, accountKey(toID), to); err != nil {
		return nil, err
	}
	return p, put(l, paymentKey(txID), p)
}

// ---- Contract methods ----

func (c *PaymentContract) CreateAccount(ctx contractapi.TransactionContextInterface, id, owner, currency string) error {
	msp, err := ctx.GetClientIdentity().GetMSPID()
	if err != nil {
		return err
	}
	return createAccount(ctx.GetStub(), msp, id, owner, currency)
}

// IssueFunds is a demo-only mint, restricted to the bank that owns the account.
func (c *PaymentContract) IssueFunds(ctx contractapi.TransactionContextInterface, id string, amount int64) error {
	msp, err := ctx.GetClientIdentity().GetMSPID()
	if err != nil {
		return err
	}
	return issueFunds(ctx.GetStub(), msp, id, amount)
}

func (c *PaymentContract) SetFXRate(ctx contractapi.TransactionContextInterface, from, to string, rate float64) error {
	return setFXRate(ctx.GetStub(), from, to, rate)
}

func (c *PaymentContract) Transfer(ctx contractapi.TransactionContextInterface, fromID, toID string, amount int64) (*Payment, error) {
	msp, err := ctx.GetClientIdentity().GetMSPID()
	if err != nil {
		return nil, err
	}
	ts, err := ctx.GetStub().GetTxTimestamp()
	if err != nil {
		return nil, err
	}
	return transfer(ctx.GetStub(), msp, ctx.GetStub().GetTxID(), ts.AsTime().UTC().Format("2006-01-02T15:04:05Z"), fromID, toID, amount)
}

func (c *PaymentContract) GetAccount(ctx contractapi.TransactionContextInterface, id string) (*Account, error) {
	var a Account
	if err := get(ctx.GetStub(), accountKey(id), &a); err != nil {
		return nil, err
	}
	return &a, nil
}

func (c *PaymentContract) GetPayment(ctx contractapi.TransactionContextInterface, id string) (*Payment, error) {
	var p Payment
	if err := get(ctx.GetStub(), paymentKey(id), &p); err != nil {
		return nil, err
	}
	return &p, nil
}

func (c *PaymentContract) GetFXRate(ctx contractapi.TransactionContextInterface, from, to string) (*FXRate, error) {
	var fx FXRate
	if err := get(ctx.GetStub(), fxKey(from, to), &fx); err != nil {
		return nil, err
	}
	return &fx, nil
}

// ListAccounts returns all accounts (fine for a demo-sized ledger).
func (c *PaymentContract) ListAccounts(ctx contractapi.TransactionContextInterface) ([]*Account, error) {
	it, err := ctx.GetStub().GetStateByRange("ACCOUNT~", "ACCOUNT~\xff")
	if err != nil {
		return nil, err
	}
	defer it.Close()
	out := []*Account{}
	for it.HasNext() {
		kv, err := it.Next()
		if err != nil {
			return nil, err
		}
		var a Account
		if err := json.Unmarshal(kv.Value, &a); err != nil {
			return nil, err
		}
		out = append(out, &a)
	}
	return out, nil
}

type HistoryEntry struct {
	TxID      string   `json:"txId"`
	Timestamp string   `json:"timestamp"`
	IsDelete  bool     `json:"isDelete"`
	Account   *Account `json:"account"`
}

// GetAccountHistory returns every committed state of an account, oldest first.
func (c *PaymentContract) GetAccountHistory(ctx contractapi.TransactionContextInterface, id string) ([]*HistoryEntry, error) {
	it, err := ctx.GetStub().GetHistoryForKey(accountKey(id))
	if err != nil {
		return nil, err
	}
	defer it.Close()
	out := []*HistoryEntry{}
	for it.HasNext() {
		m, err := it.Next()
		if err != nil {
			return nil, err
		}
		e := &HistoryEntry{TxID: m.TxId, IsDelete: m.IsDelete, Timestamp: m.Timestamp.AsTime().UTC().Format("2006-01-02T15:04:05Z")}
		if !m.IsDelete {
			var a Account
			if err := json.Unmarshal(m.Value, &a); err != nil {
				return nil, err
			}
			e.Account = &a
		}
		out = append(out, e)
	}
	return out, nil
}
