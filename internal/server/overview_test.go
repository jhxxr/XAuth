package server_test

import (
	"net/http"
	"testing"

	"xauth/internal/config"
	"xauth/internal/store"
)

func TestAdminOverviewAccessAndSettings(t *testing.T) {
	e := newEnv(t, func(c *config.Config) {
		c.XMailBaseURL, c.XMailAPIKey = "https://mail.example", "fixture-key"
	})
	const path = "/api/admin/overview"
	if r := e.get(e.browser(), path); r.status != http.StatusUnauthorized {
		t.Fatalf("anonymous: %d", r.status)
	}
	e.user("member@example.com", "member-pass", false)
	e.user("admin@example.com", "admin-pass", true)
	login := func(email, password string) *http.Client {
		t.Helper()
		c := e.browser()
		if r := e.api(c, http.MethodPost, "/api/login", map[string]string{"email": email, "password": password}); r.status != http.StatusOK {
			t.Fatalf("login: %d", r.status)
		}
		return c
	}
	if r := e.get(login("member@example.com", "member-pass"), path); r.status != http.StatusForbidden {
		t.Fatalf("non-admin: %d", r.status)
	}
	if err := e.st.SetRegistration(t.Context(), store.RegistrationSettings{Mode: store.RegistrationClosed}); err != nil {
		t.Fatal(err)
	}
	r := e.get(login("admin@example.com", "admin-pass"), path)
	if r.status != http.StatusOK || r.header.Get("Cache-Control") != "no-store" {
		t.Fatalf("admin: %d, cache %q", r.status, r.header.Get("Cache-Control"))
	}
	var view struct {
		Stats            store.OverviewStats `json:"stats"`
		RegistrationMode string              `json:"registrationMode"`
		SMTPEnabled      bool                `json:"smtpEnabled"`
		XMailEnabled     bool                `json:"xmailEnabled"`
	}
	r.json(t, &view)
	if view.Stats.UserCount != 2 || view.Stats.AdminCount != 1 || view.Stats.Apps == nil ||
		view.RegistrationMode != store.RegistrationClosed || view.SMTPEnabled || !view.XMailEnabled {
		t.Fatalf("admin overview: %+v", view)
	}
}
