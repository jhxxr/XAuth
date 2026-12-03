package store

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"slices"
	"testing"
	"time"

	"xauth/internal/totp"
)

func TestTotpVisibilityAndGrants(t *testing.T) {
	ctx := context.Background()
	s := openTest(t)
	admin := &User{Email: "admin@example.com", PasswordHash: "x", IsAdmin: true}
	alice := &User{Email: "alice@example.com", PasswordHash: "x"}
	bob := &User{Email: "bob@example.com", PasswordHash: "x"}
	for _, u := range []*User{admin, alice, bob} {
		if err := s.CreateUser(ctx, u); err != nil {
			t.Fatal(err)
		}
	}

	shared := &TotpEntry{Name: "GitHub", Issuer: "GitHub", AccountName: "ops", Digits: 6, Period: 30, Algorithm: totp.SHA1, CreatedBy: admin.ID}
	if err := s.CreateTotpEntry(ctx, shared, "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"); err != nil {
		t.Fatal(err)
	}
	personal := &TotpEntry{OwnerUserID: alice.ID, Name: "私人", Digits: 6, Period: 30, Algorithm: totp.SHA1, CreatedBy: alice.ID}
	if err := s.CreateTotpEntry(ctx, personal, "GEZDGNBVGY3TQOJQ"); err != nil {
		t.Fatal(err)
	}

	if _, err := s.TotpEntryByID(ctx, shared.ID, bob.ID, false); !errors.Is(err, ErrNotFound) {
		t.Fatalf("ungranted shared entry visible: %v", err)
	}
	if _, err := s.TotpEntryByID(ctx, personal.ID, bob.ID, true); !errors.Is(err, ErrNotFound) {
		t.Fatalf("admin could read a personal entry: %v", err)
	}
	if err := s.SetTotpGrants(ctx, personal.ID, []string{bob.ID}, admin.ID); !errors.Is(err, ErrTotpPrivate) {
		t.Fatalf("personal entry was assigned: %v", err)
	}

	if err := s.SetTotpGrants(ctx, shared.ID, []string{bob.ID, bob.ID}, admin.ID); err != nil {
		t.Fatal(err)
	}
	codes, err := s.TotpCodes(ctx, bob.ID)
	if err != nil || len(codes) != 1 || codes[0].Code == "" {
		t.Fatalf("bob codes: %+v %v", codes, err)
	}
	if err := s.SetTotpGrants(ctx, shared.ID, nil, admin.ID); err != nil {
		t.Fatal(err)
	}
	codes, err = s.TotpCodes(ctx, bob.ID)
	if err != nil || len(codes) != 0 {
		t.Fatalf("grant still visible: %+v %v", codes, err)
	}

	aliceCodes, err := s.TotpCodes(ctx, alice.ID)
	if err != nil || len(aliceCodes) != 1 || aliceCodes[0].Entry.ID != personal.ID {
		t.Fatalf("alice codes: %+v %v", aliceCodes, err)
	}

	var stored []byte
	if err := s.db.QueryRowContext(ctx, "SELECT secret_encrypted FROM totp_entries WHERE id = ?", shared.ID).Scan(&stored); err != nil {
		t.Fatal(err)
	}
	if bytes.Contains(stored, []byte("GEZD")) {
		t.Fatal("secret stored in the clear")
	}

	if _, err := s.db.ExecContext(ctx, "DELETE FROM users WHERE id = ?", alice.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := s.totpByID(ctx, personal.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("personal entry survived its owner: %v", err)
	}
	if _, err := s.totpByID(ctx, shared.ID); err != nil {
		t.Fatalf("shared entry was removed with a user: %v", err)
	}
}

func TestTotpCodeMatchesRFC(t *testing.T) {
	ctx := context.Background()
	s := openTest(t)
	s.SetClock(func() time.Time { return time.Unix(59, 500000000) })
	u := &User{Email: "ada@example.com", PasswordHash: "x"}
	if err := s.CreateUser(ctx, u); err != nil {
		t.Fatal(err)
	}
	e := &TotpEntry{OwnerUserID: u.ID, Name: "RFC", Digits: 8, Period: 30, Algorithm: totp.SHA1, CreatedBy: u.ID}
	if err := s.CreateTotpEntry(ctx, e, "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"); err != nil {
		t.Fatal(err)
	}
	codes, err := s.TotpCodes(ctx, u.ID)
	if err != nil {
		t.Fatal(err)
	}
	if codes[0].Code != "94287082" || codes[0].Remaining != 1 {
		t.Fatalf("%+v", codes[0])
	}
	if !codes[0].GeneratedAt.Equal(time.Unix(59, 500000000)) || !codes[0].ExpiresAt.Equal(time.Unix(60, 0)) {
		t.Fatalf("incorrect validity window: %+v", codes[0])
	}
	s.SetClock(func() time.Time { return time.Unix(60, 0) })
	next, err := s.TotpCodes(ctx, u.ID)
	if err != nil {
		t.Fatal(err)
	}
	if next[0].Code != "37359152" || next[0].Remaining != 30 || !next[0].ExpiresAt.Equal(time.Unix(90, 0)) {
		t.Fatalf("did not advance to the next time step: %+v", next[0])
	}
}

func TestTotpCodeListGrantsAndEmptyVault(t *testing.T) {
	s := openTest(t)
	ctx := t.Context()
	for _, list := range []func(context.Context) ([]TotpCode, error){
		s.SharedTotpCodes, func(ctx context.Context) ([]TotpCode, error) { return s.TotpCodes(ctx, "member") },
	} {
		if codes, err := list(ctx); err != nil || codes == nil || len(codes) != 0 {
			t.Fatalf("empty vault: %v, %v", codes, err)
		}
	}
	if _, found, err := s.ReadSetting(ctx, TOTPKeySetting); err != nil || found {
		t.Fatalf("empty vault created a key: %v, %v", found, err)
	}

	a, b := &User{Email: "a@example.com"}, &User{Email: "b@example.com"}
	for _, u := range []*User{a, b} {
		if err := s.CreateUser(ctx, u); err != nil {
			t.Fatal(err)
		}
	}
	for _, e := range []TotpEntry{
		{ID: "private", OwnerUserID: b.ID, Name: "A"},
		{ID: "team", Name: "B"},
		{ID: "unassigned", Name: "C"},
	} {
		e.Digits, e.Period, e.Algorithm = 6, 30, totp.SHA1
		if err := s.CreateTotpEntry(ctx, &e, "GEZDGNBVGY3TQOJQ"); err != nil {
			t.Fatal(err)
		}
	}
	ids := []string{b.ID, a.ID}
	if err := s.SetTotpGrants(ctx, "team", ids, a.ID); err != nil {
		t.Fatal(err)
	}
	slices.Sort(ids)
	shared, err := s.SharedTotpCodes(ctx)
	if err != nil || len(shared) != 2 || shared[0].Entry.ID != "team" || !slices.Equal(shared[0].Entry.UserIDs, ids) ||
		shared[1].Entry.ID != "unassigned" || shared[1].Entry.UserIDs == nil || len(shared[1].Entry.UserIDs) != 0 {
		t.Fatalf("shared entries or grants: %d entries, err %v", len(shared), err)
	}
	member, err := s.TotpCodes(ctx, b.ID)
	if err != nil || len(member) != 2 || member[0].Entry.ID != "team" || member[0].Entry.UserIDs != nil ||
		member[1].Entry.ID != "private" || !member[0].GeneratedAt.Equal(member[1].GeneratedAt) {
		t.Fatalf("member entries or grants: %d entries, err %v", len(member), err)
	}
}

func BenchmarkTotpCodeLists(b *testing.B) {
	s := openTest(b)
	ctx := b.Context()
	u := &User{Email: "member@example.com"}
	if err := s.CreateUser(ctx, u); err != nil {
		b.Fatal(err)
	}
	for i := range 100 {
		e := &TotpEntry{Name: fmt.Sprintf("App %03d", i), Digits: 6, Period: 30, Algorithm: totp.SHA1, CreatedBy: u.ID}
		if err := s.CreateTotpEntry(ctx, e, "GEZDGNBVGY3TQOJQ"); err != nil {
			b.Fatal(err)
		}
		if err := s.SetTotpGrants(ctx, e.ID, []string{u.ID}, u.ID); err != nil {
			b.Fatal(err)
		}
	}
	for _, test := range []struct {
		name string
		list func(context.Context) ([]TotpCode, error)
	}{
		{"admin", s.SharedTotpCodes},
		{"member", func(ctx context.Context) ([]TotpCode, error) { return s.TotpCodes(ctx, u.ID) }},
	} {
		b.Run(test.name, func(b *testing.B) {
			b.ReportAllocs()
			for b.Loop() {
				if codes, err := test.list(b.Context()); err != nil || len(codes) != 100 {
					b.Fatalf("got %d codes, err %v", len(codes), err)
				}
			}
		})
	}
}
