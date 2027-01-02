import { useEffect, useState, type FormEvent } from "react";
import { api, errorMessage, type CreateInviteInput, type Invite } from "../api";
import { Dialog, useToast } from "../components/Dialog";
import { AppShell } from "../components/Shell";
import { Icon } from "../components/Icon";
import { Badge, Button, Check, Copyable, Field, GroupLabel, Notice, TableSkeleton } from "../components/ui";
import { Link } from "../router";
import { formatDate } from "../session";

const statusBadge: Record<Invite["status"], { tone: "seal" | "plain" | "void"; label: string }> = {
  pending: { tone: "seal", label: "待使用" },
  used: { tone: "plain", label: "已使用" },
  expired: { tone: "void", label: "已过期" },
  revoked: { tone: "void", label: "已撤销" },
};

type Created = Awaited<ReturnType<typeof api.createInvite>> & { sendFailed: boolean };

export function AdminInvitesPage() {
  const toast = useToast();
  const [mailEnabled, setMailEnabled] = useState(false);
  const [invites, setInvites] = useState<Invite[] | null>(null);
  const [error, setError] = useState("");
  const [customizing, setCustomizing] = useState(false);
  const [customError, setCustomError] = useState("");
  const [revoking, setRevoking] = useState("");
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<Created | null>(null);
  const [defaults, setDefaults] = useState({ expiresInDays: 7, maxExpiresInDays: 90 });

  const loadInvites = () =>
    api
      .invites()
      .then((r) => setInvites(r.invites))
      .catch((e) => setError(errorMessage(e)));

  useEffect(() => {
    api
      .registrationSettings()
      .then((r) => {
        setMailEnabled(r.registration.mailEnabled);
        setDefaults(r.inviteDefaults);
      })
      .catch((e) => setError(errorMessage(e)));
    void loadInvites();
  }, []);

  const createInvite = async (input: CreateInviteInput = {}) => {
    if (creating) return;
    const showError = customizing ? setCustomError : setError;
    showError("");
    setCreating(true);
    try {
      const result = await api.createInvite(input);
      setCustomizing(false);
      setCreated({ ...result, sendFailed: !!input.sendEmail && !result.emailed });
      void loadInvites();
    } catch (err) {
      showError(errorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const revoke = async (inv: Invite) => {
    if (!window.confirm("撤销后这个邀请码将无法再使用。")) return;
    setRevoking(inv.id);
    try {
      await api.revokeInvite(inv.id);
      setError("");
      toast("邀请码已撤销");
      await loadInvites();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setRevoking("");
    }
  };

  return (
    <AppShell
      title="注册与邀请"
      actions={
        <>
          <Button onClick={() => void createInvite()} busy={creating && !customizing} disabled={creating}>
            <Icon name="plus" className="size-4" />生成邀请码
          </Button>
          <Button
            variant="secondary"
            disabled={creating}
            onClick={() => {
              setCustomError("");
              setCustomizing(true);
            }}
          >
            自定义邀请
          </Button>
        </>
      }
    >
      {error && <div className="mb-4"><Notice>{error}</Notice></div>}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-soft">
          邀请码仅显示一次，每个码限用一次。{invites && invites.length >= 200 && "仅显示最近 200 条。"}
        </p>
        <Link href="/admin/settings" className="auth-link">注册设置</Link>
      </div>
      {!invites && !error && <TableSkeleton rows={5} />}
      {invites && (
        <div className="panel overflow-x-auto">
          {invites.length === 0 ? <p className="p-6 text-sm text-ink-soft">暂无邀请记录。</p> : (
            <table className="data-table" aria-label="邀请记录">
              <thead>
                <tr>
                  {["状态", "限定邮箱", "留言", "创建", "过期", "使用者", "操作"].map((h) => (
                    <th key={h} scope="col" className={h === "操作" ? "text-right" : undefined}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {invites.map((inv) => {
                  const badge = statusBadge[inv.status];
                  return (
                    <tr key={inv.id}>
                      <td><Badge tone={badge.tone}>{badge.label}</Badge></td>
                      <td className="[overflow-wrap:anywhere]">{inv.email || "不限邮箱"}</td>
                      <td data-label="留言" className={inv.note ? "text-ink-soft [overflow-wrap:anywhere]" : "optional-empty"}>{inv.note || "—"}</td>
                      <td data-label="创建" className="whitespace-nowrap text-ink-soft">{formatDate(inv.createdAt)}</td>
                      <td data-label="过期" className="whitespace-nowrap text-ink-soft">{formatDate(inv.expiresAt)}</td>
                      <td data-label="使用者" className={inv.usedByEmail ? "[overflow-wrap:anywhere]" : "optional-empty"}>{inv.usedByEmail || "—"}</td>
                      <td className="row-actions text-right">
                        {inv.status === "pending" && (
                          <Button variant="danger" size="sm" busy={revoking === inv.id} disabled={!!revoking} onClick={() => revoke(inv)}>撤销</Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      <Dialog
        open={customizing}
        onClose={() => setCustomizing(false)}
        dismissible={!creating}
        title="自定义邀请"
        footer={
          <>
            <Button variant="ghost" disabled={creating} onClick={() => setCustomizing(false)}>取消</Button>
            <Button type="submit" form="create-invite" busy={creating}>生成邀请码</Button>
          </>
        }
      >
        <CreateInviteForm
          mailEnabled={mailEnabled}
          defaultDays={defaults.expiresInDays}
          maxDays={defaults.maxExpiresInDays}
          error={customError}
          onCreate={createInvite}
        />
      </Dialog>

      <Dialog
        open={!!created}
        onClose={() => setCreated(null)}
        title="邀请码已生成"
        description="关闭后不会再次显示邀请码。"
        footer={<Button onClick={() => setCreated(null)}>我已保存</Button>}
      >
        {created && (
          <div className="space-y-4">
            {created.emailed && <Notice tone="info">邀请邮件已发送至 {created.invite.email}。</Notice>}
            {created.sendFailed && <Notice>邀请邮件没有发出。请把下面的邀请码或链接手动发给对方。</Notice>}
            <div>
              <GroupLabel as="p">邀请码</GroupLabel>
              <Copyable value={created.code} label="邀请码" />
            </div>
            <div>
              <GroupLabel as="p">注册链接</GroupLabel>
              <Copyable value={created.link} label="注册链接" wrap />
            </div>
            <p className="text-[0.8125rem] leading-5 text-ink-soft">
              {created.invite.email ? `仅限 ${created.invite.email} 注册。` : "把邀请码或链接发给对方，对方可以用自己的邮箱注册。"}
              有效期至 {new Date(created.invite.expiresAt).toLocaleString("zh-CN", { dateStyle: "short", timeStyle: "short" })}。
            </p>
          </div>
        )}
      </Dialog>
    </AppShell>
  );
}

function CreateInviteForm({
  mailEnabled,
  defaultDays,
  maxDays,
  error,
  onCreate,
}: {
  mailEnabled: boolean;
  defaultDays: number;
  maxDays: number;
  error: string;
  onCreate: (input: CreateInviteInput) => void;
}) {
  const [email, setEmail] = useState("");
  const [sendEmail, setSendEmail] = useState(true);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const to = String(d.get("email") ?? "").trim();
    onCreate({
      email: to,
      note: String(d.get("note") ?? "").trim(),
      expiresInDays: Number(d.get("expiresInDays")),
      sendEmail: mailEnabled && !!to && sendEmail,
    });
  };

  return (
    <form id="create-invite" onSubmit={submit} className="space-y-4">
      {error && <Notice>{error}</Notice>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="有效期（天）" name="expiresInDays" type="number" min={1} max={maxDays} defaultValue={defaultDays} required autoFocus />
        <Field
          label="限定邮箱（选填）"
          name="email"
          type="email"
          autoComplete="off"
          placeholder="不限邮箱"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      <Field label="留言" name="note" maxLength={200} autoComplete="off" hint="选填。会写入邀请邮件，方便对方确认来源。" />
      {email.trim() && (
        <div className="rounded-xl border border-line bg-surface/75 px-3.5 py-3">
          <Check
            label="发送邀请邮件"
            description={mailEnabled ? "把邀请码和注册链接发送到限定邮箱。" : "当前未配置 SMTP，请复制邀请码或链接发给对方。"}
            checked={mailEnabled && sendEmail}
            onChange={setSendEmail}
            disabled={!mailEnabled}
          />
        </div>
      )}
    </form>
  );
}
