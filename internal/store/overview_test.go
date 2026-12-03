package store

import (
	"reflect"
	"testing"
	"time"
)

func TestAdminOverviewCountsAndPreview(t *testing.T) {
	s := openTest(t)
	ctx := t.Context()
	s.SetClock(func() time.Time { return time.Unix(100, 0) })
	got, err := s.AdminOverview(ctx)
	if err != nil || !reflect.DeepEqual(got, OverviewStats{Apps: []OverviewApp{}}) {
		t.Fatalf("empty overview: %+v, %v", got, err)
	}

	// Two assignees on the same mailbox still count as one. Both providers
	// have an assigned mailbox, plus there is an unassigned Outlook account.
	_, err = s.db.ExecContext(ctx, `
		INSERT INTO users (id, email, password_hash, is_admin, disabled, created_at, updated_at)
			VALUES ('a','a@example.com','',1,0,1,1), ('b','b@example.com','',1,1,1,1), ('c','c@example.com','',0,0,1,1);
		INSERT INTO clients (id, name, type, created_at, updated_at)
			VALUES ('z','Zulu','web',1,1), ('b','beta','spa',1,1), ('a2','ALPHA','web',2,2), ('a1','alpha','native',1,1);
		INSERT INTO mailbox_grants VALUES ('shared@example.com','a','a',1), ('shared@example.com','c','a',1);
		INSERT INTO outlook_accounts (id, email, password_encrypted, client_id, refresh_token_encrypted, created_at, updated_at)
			VALUES ('assigned','shared@example.com',x'01','client',x'01',1,1), ('other','other@example.com',x'01','client',x'01',1,1);
		INSERT INTO outlook_grants VALUES ('assigned','a','a',1), ('assigned','c','a',1);
		INSERT INTO signing_keys VALUES ('active','RS256','test',1,NULL), ('retired','RS256','test',1,99);
		WITH RECURSIVE n(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM n WHERE i<205)
		INSERT INTO invites (id, code_hash, created_at, expires_at) SELECT 'i'||i, 'hash'||i, 1, 101 FROM n;
		INSERT INTO invites (id, code_hash, created_at, expires_at, used_at, revoked_at) VALUES
			('boundary','expired',1,100,NULL,NULL), ('used','used',1,101,99,NULL), ('revoked','revoked',1,101,NULL,99);
	`)
	if err != nil {
		t.Fatal(err)
	}
	want := OverviewStats{
		UserCount: 3, AdminCount: 2, AppCount: 4, AssignedMailboxCount: 2, PendingInviteCount: 205, ActiveSigningKeys: 1,
		Apps: []OverviewApp{{"a1", "alpha", "native"}, {"a2", "ALPHA", "web"}, {"b", "beta", "spa"}},
	}
	got, err = s.AdminOverview(ctx)
	if err != nil || !reflect.DeepEqual(got, want) {
		t.Fatalf("overview: %+v, %v; want %+v", got, err, want)
	}
}
