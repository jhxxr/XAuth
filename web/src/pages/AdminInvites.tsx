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
    try {
      await api.revokeInvite(inv.id);
      setError("");
      toast("邀请码已撤销");
      await loadInvites();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <AppShell
      title="注册与邀请"
      description="直接生成一次性邀请码，发给对方，由对方填写自己的邮箱注册。"
      actions={
        <>
          <Button onClick={() => void createInvite()} busy={creating && !customizing} disabled={creating}>
            <Icon name="plus" className="size-4" />直接生成邀请码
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
        <div className="flex flex-wrap items-center gap-2">
          {invites && (
            <>
              <Badge tone="seal" dot>待使用 {invites.filter((i) => i.status === "pending").length}</Badge>
              <Badge>已使用 {invites.filter((i) => i.status === "used").length}</Badge>
              <Badge>共 {invites.length} 条</Badge>
            </>
          )}
        </div>
        <Link
          href="/admin/settings"
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3 text-[0.8125rem] font-semibold text-ink shadow-xs transition-colors hover:bg-surface-hover"
        >
          <Icon name="settings" className="size-3.5 text-ink-soft" />
          注册策略设置
        </Link>
      </div>
      <div className="space-y-6">
        {!invites && !error ? (
          <TableSkeleton rows={5} />
        ) : (
        <section className="panel overflow-hidden">
          <header className="flex items-start gap-3.5 px-5 pt-5 pb-4 sm:px-6 sm:pt-6">
            <div className="min-w-0 flex-1">
              <h2 className="text-[0.9375rem] leading-6 font-semibold">邀请码</h2>
              <p className="mt-0.5 text-[0.8125rem] leading-5 text-ink-soft">
                每个邀请码只能使用一次，创建后只显示一次，请及时复制或发送给对方。这里只显示最近 200 条。
              </p>
            </div>
          </header>
          <div className="overflow-x-auto border-t border-line">
            <table className="data-table min-w-[720px]">
              <thead>
                <tr>
                  {["状态", "限定邮箱", "留言", "创建", "过期", "使用者", ""].map((h, i) => (
                    <th key={i} scope="col">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {invites?.map((inv) => {
                  const badge = statusBadge[inv.status];
                  return (
                    <tr key={inv.id}>
                      <td><Badge tone={badge.tone} dot={inv.status === "pending"}>{badge.label}</Badge></td>
                      <td className="whitespace-nowrap">{inv.email || <span className="text-ink-faint">不限邮箱</span>}</td>
                      <td className="max-w-[16rem] truncate text-ink-soft" title={inv.note}>{inv.note || "—"}</td>
                      <td className="whitespace-nowrap text-ink-soft">{formatDate(inv.createdAt)}</td>
                      <td className="whitespace-nowrap text-ink-soft">{formatDate(inv.expiresAt)}</td>
                      <td className="whitespace-nowrap text-ink-soft">
                        {inv.status === "used" ? inv.usedByEmail || "已使用" : "—"}
                      </td>
                      <td className="text-right whitespace-nowrap">
                        {inv.status === "pending" && (
                          <Button variant="ghost" size="sm" onClick={() => revoke(inv)}>撤销</Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {invites && invites.length === 0 && (
              <p className="p-8 text-center text-sm text-ink-soft">还没有邀请码。点击“直接生成邀请码”即可创建。</p>
            )}
          </div>
        </section>
        )}
      </div>

      <Dialog
        open={customizing}
        onClose={() => setCustomizing(false)}
        dismissible={!creating}
        title="自定义邀请"
        description="可以调整有效期、添加留言，或限定注册邮箱。"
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
