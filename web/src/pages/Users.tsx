import { useEffect, useState } from "react";
import { api, errorMessage, type User } from "../api";
import { useToast } from "../components/Dialog";
import { AppShell } from "../components/Shell";
import { Icon } from "../components/Icon";
import { updateQuery, useLocation } from "../router";
import { activateRow, Avatar, Badge, Button, Notice, SearchField, TableSkeleton } from "../components/ui";
import { formatDate, useSession } from "../session";
import { CreateUserDialog, EditUserDialog } from "./UserDialogs";

export function UsersPage() {
  const { session } = useSession();
  const [users, setUsers] = useState<User[] | null>(null);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const query = useLocation().query.get("q") ?? "";
  const [signingOut, setSigningOut] = useState("");
  const toast = useToast();

  useEffect(() => {
    api
      .users()
      .then((r) => setUsers(r.users))
      .catch((e) => setError(errorMessage(e)));
  }, []);

  const saved = (u: User) => {
    setUsers((prev) => {
      const list = prev ?? [];
      return list.some((x) => x.id === u.id) ? list.map((x) => (x.id === u.id ? u : x)) : [u, ...list];
    });
    setCreating(false);
    setEditing(null);
  };

  const shown = users?.filter((u) => `${u.email} ${u.name}`.toLowerCase().includes(query.trim().toLowerCase())) ?? [];

  return (
    <AppShell
      title="用户目录"
      actions={<Button onClick={() => setCreating(true)}><Icon name="plus" className="size-4" />添加用户</Button>}
    >
      {error && <div className="mb-4"><Notice>{error}</Notice></div>}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <SearchField value={query} onChange={(q) => updateQuery({ q }, true)} placeholder="搜索邮箱或名称" label="搜索用户" className="min-w-0 flex-1 sm:max-w-sm" />
        {users && query && <p className="text-[0.8125rem] text-ink-soft tabular-nums">找到 {shown.length} 位</p>}
      </div>
      {!users && !error && <TableSkeleton rows={5} />}
      {users && (
        <div className="panel overflow-x-auto">
          <table className="data-table" aria-label="用户目录">
            <thead>
              <tr>
                {["用户", "身份", "状态", "最近登录", "操作"].map((h, i) => (
                  <th key={i} scope="col" className={h === "操作" ? "text-right" : undefined}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((u) => (
                <tr key={u.id} className="action-row" onClick={(e) => activateRow(e, () => setEditing(u))}>
                  <td className="row-title">
                    <div className="flex items-center gap-3">
                      <Avatar text={u.name || u.email} src={u.avatarUrl} tone={u.isAdmin ? "ink" : "plain"} />
                      <div className="min-w-0">
                        <p className="font-medium [overflow-wrap:anywhere]">{u.name || u.email}</p>
                        {u.name && <p className="text-[0.8125rem] [overflow-wrap:anywhere] text-ink-soft">{u.email}</p>}
                      </div>
                    </div>
                  </td>
                  <td className="user-role text-ink-soft">{u.isAdmin ? "管理员" : "成员"}</td>
                  <td>
                    <div className="flex flex-wrap gap-1.5">
                      {u.disabled && <Badge tone="void">已停用</Badge>}
                      {u.emailVerified ? <span className="text-[0.8125rem] text-ink-soft">邮箱已验证</span> : <Badge tone="amber">邮箱未验证</Badge>}
                    </div>
                  </td>
                  <td data-label={u.lastLoginAt ? "最近登录" : undefined} className="whitespace-nowrap text-ink-soft">{u.lastLoginAt ? formatDate(u.lastLoginAt) : <span className="text-ink-faint">从未登录</span>}</td>
                  <td className="row-actions text-right whitespace-nowrap">
                    {u.id !== session?.user?.id && (
                      <Button variant="ghost" size="sm" className="hover:!text-void" disabled={!!signingOut} busy={signingOut === u.id} onClick={async () => {
                        if (!window.confirm(`退出 ${u.email} 的所有设备并使其令牌失效？`)) return;
                        setSigningOut(u.id);
                        try { await api.forceSignOut(u.id); toast("已退出该用户的所有设备"); } catch (e) { setError(errorMessage(e)); }
                        finally { setSigningOut(""); }
                      }}>退出所有设备</Button>
                    )}
                    <Button variant="secondary" size="sm" onClick={() => setEditing(u)} aria-label={`编辑 ${u.email}`}>
                      编辑
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {shown.length === 0 && <p className="p-8 text-center text-sm text-ink-soft">没有匹配的用户。<button type="button" className="underline" onClick={() => updateQuery({ q: "" }, true)}>清空搜索</button></p>}
        </div>
      )}
      <CreateUserDialog open={creating} onClose={() => setCreating(false)} onSaved={saved} />
      <EditUserDialog user={editing} self={editing?.id === session?.user?.id} onClose={() => setEditing(null)} onSaved={saved} />
    </AppShell>
  );
}
