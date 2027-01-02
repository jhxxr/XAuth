import { useEffect, useState } from "react";
import { api, errorMessage, type TotpEntry, type User } from "../api";
import { Dialog, useToast } from "../components/Dialog";
import { AppShell } from "../components/Shell";
import { Icon } from "../components/Icon";
import { Avatar, Button, EmptyState, Notice } from "../components/ui";
import { TotpCard } from "./TotpCard";
import { TotpForm, type TotpDraft } from "./TotpForm";
import { useTotpEntries } from "../useTotpEntries";

export function AdminTotpPage() {
  const toast = useToast();
  const { rows, error, clockWarning, setError, load } = useTotpEntries(api.adminTotp);
  const [users, setUsers] = useState<User[] | null>(null);
  const [usersError, setUsersError] = useState("");
  const [editing, setEditing] = useState<TotpEntry | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    api.users().then((r) => setUsers(r.users.filter((u) => !u.disabled))).catch((e) => setUsersError(errorMessage(e)));
  }, []);
  const save = async (draft: TotpDraft) => {
    const body = { ...draft, userIds: draft.userIds ?? [] };
    if (editing) await api.updateAdminTotp(editing.id, body);
    else await api.createAdminTotp(body);
    toast(editing ? "验证器已保存" : "验证器已添加");
    setEditing(null);
    setCreating(false);
    await load();
  };
  const remove = async (entry: TotpEntry) => {
    if (!window.confirm(`删除“${entry.name}”后，已分配的用户也不能再生成验证码。`)) return;
    try { await api.deleteAdminTotp(entry.id); toast("验证器已删除"); await load(); } catch (e) { setError(errorMessage(e)); }
  };

  return (
    <AppShell
      title="共享验证器"
      actions={<Button disabled={!users} onClick={() => setCreating(true)}><Icon name="plus" className="size-4" />添加验证器</Button>}
    >
      {error && <div className="mb-4"><Notice>{error}</Notice></div>}
      {usersError && <div className="mb-4"><Notice>无法加载可分配用户。{usersError}</Notice></div>}
      {clockWarning && <div className="mb-4"><Notice tone="info">{clockWarning}</Notice></div>}
      {!rows && !error && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" role="status" aria-label="正在加载验证器">
          <div className="skeleton h-32" />
        </div>
      )}
      {rows?.length === 0 && !error && (
        <EmptyState
          icon="timer"
          title="还没有共享验证器"
          description="分配后，指定用户即可查看验证码。"
        />
      )}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {rows?.map((entry) => {
          const assigned = users?.filter((u) => entry.userIds?.includes(u.id)) ?? [];
          return (
            <TotpCard
              key={entry.id}
              entry={entry}
              onEdit={users ? () => setEditing(entry) : undefined}
              onDelete={() => remove(entry)}
              footer={users && (
                <div className="flex items-center gap-2">
                  {assigned.length > 0 && (
                    <span className="flex -space-x-1.5">
                      {assigned.slice(0, 4).map((u) => (
                        <span key={u.id} className="rounded-full ring-2 ring-surface-subtle">
                          <Avatar text={u.name || u.email} src={u.avatarUrl} size="sm" tone="plain" />
                        </span>
                      ))}
                    </span>
                  )}
                  <span className="min-w-0 truncate">
                    {assigned.length ? `分配给 ${assigned.map((u) => u.name || u.email).join("、")}` : "未分配"}
                  </span>
                </div>
              )}
            />
          );
        })}
      </div>
      <Dialog open={creating || editing !== null} onClose={() => { setCreating(false); setEditing(null); }} wide title={editing ? "编辑验证器" : "添加验证器"}>
        {users && (creating || editing) && <TotpForm entry={editing ?? undefined} users={users} onSubmit={save} onCancel={() => { setCreating(false); setEditing(null); }} />}
      </Dialog>
    </AppShell>
  );
}
