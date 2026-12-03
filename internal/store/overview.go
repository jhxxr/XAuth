package store

import (
	"context"
	"encoding/json"
)

type OverviewApp struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	Type string `json:"type"`
}

type OverviewStats struct {
	UserCount            int           `json:"userCount"`
	AdminCount           int           `json:"adminCount"`
	AppCount             int           `json:"appCount"`
	AssignedMailboxCount int           `json:"assignedMailboxCount"`
	PendingInviteCount   int           `json:"pendingInviteCount"`
	ActiveSigningKeys    int           `json:"activeSigningKeys"`
	Apps                 []OverviewApp `json:"apps"`
}

// AdminOverview reads the counters and the three displayed clients from one
// snapshot. A mailbox assigned to several users counts once per provider.
func (s *Store) AdminOverview(ctx context.Context) (OverviewStats, error) {
	var stats OverviewStats
	var apps string
	err := s.db.QueryRowContext(ctx, `
		SELECT count(*), count(*) FILTER (WHERE is_admin = 1),
			(SELECT count(*) FROM clients),
			(SELECT count(DISTINCT mailbox_address) FROM mailbox_grants) +
			(SELECT count(DISTINCT account_id) FROM outlook_grants),
			(SELECT count(*) FROM invites WHERE used_at IS NULL AND revoked_at IS NULL AND expires_at > ?),
			(SELECT count(*) FROM signing_keys WHERE retired_at IS NULL),
			(SELECT json_group_array(json_object('id', id, 'name', name, 'type', type)) FROM (
				SELECT id, name, type FROM clients ORDER BY name COLLATE NOCASE, created_at, id LIMIT 3
			))
		FROM users`, s.unix()).Scan(&stats.UserCount, &stats.AdminCount, &stats.AppCount, &stats.AssignedMailboxCount,
		&stats.PendingInviteCount, &stats.ActiveSigningKeys, &apps)
	if err != nil {
		return OverviewStats{}, err
	}
	err = json.Unmarshal([]byte(apps), &stats.Apps)
	return stats, err
}
