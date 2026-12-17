package main

import "testing"

type fakeLedger map[string][]byte

func (f fakeLedger) GetState(k string) ([]byte, error) { return f[k], nil }
func (f fakeLedger) PutState(k string, v []byte) error { f[k] = v; return nil }

func setup(t *testing.T) fakeLedger {
	t.Helper()
	l := fakeLedger{}
	must := func(err error) {
		if err != nil {
			t.Fatal(err)
		}
	}
	must(createAccount(l, "Org1MSP", "alice", "Alice", "USD"))
	must(createAccount(l, "Org2MSP", "bob", "Bob", "INR"))
	must(issueFunds(l, "Org1MSP", "alice", 100000)) // $1000.00
	must(setFXRate(l, "USD", "INR", 83.25))
	return l
}

func TestTransferConvertsCurrency(t *testing.T) {
	l := setup(t)
	p, err := transfer(l, "Org1MSP", "tx1", "now", "alice", "bob", 10000) // $100.00
	if err != nil {
		t.Fatal(err)
	}
	if p.AmountRecv != 832500 { // 8325.00 INR
		t.Fatalf("received %d, want 832500", p.AmountRecv)
	}
	var a, b Account
	get(l, accountKey("alice"), &a)
	get(l, accountKey("bob"), &b)
	if a.Balance != 90000 || b.Balance != 832500 {
		t.Fatalf("balances alice=%d bob=%d", a.Balance, b.Balance)
	}
}

func TestTransferInsufficientFunds(t *testing.T) {
	l := setup(t)
	if _, err := transfer(l, "Org1MSP", "tx2", "now", "alice", "bob", 100001); err == nil {
		t.Fatal("expected insufficient funds error")
	}
}

func TestTransferWrongOrgAndMissingRate(t *testing.T) {
	l := setup(t)
	if _, err := transfer(l, "Org2MSP", "tx3", "now", "alice", "bob", 100); err == nil {
		t.Fatal("org2 must not spend from org1 account")
	}
	createAccount(l, "Org2MSP", "eve", "Eve", "EUR")
	if _, err := transfer(l, "Org1MSP", "tx4", "now", "alice", "eve", 100); err == nil {
		t.Fatal("expected missing FX rate error")
	}
}

func TestIssueFundsOnlyByOwningOrg(t *testing.T) {
	l := setup(t)
	if err := issueFunds(l, "Org2MSP", "alice", 100); err == nil {
		t.Fatal("expected org check to fail")
	}
}
