import { useEffect, useRef, useState, type DragEvent, type FormEvent } from "react";
import { ApiError, api, errorMessage, type DeviceSession, type Grant, type Passkey, type User } from "../api";
import {
  AVATAR_ACCEPT,
  MAX_SOURCE_BYTES,
  checkAvatarFile,
  formatBytes,
  prepareAvatar,
} from "../avatar";
import { useToast } from "../components/Dialog";
import { Icon } from "../components/Icon";
import { AppShell } from "../components/Shell";
import { Badge, Button, Empty, Field, ListRow, Notice, Section } from "../components/ui";
import { useLocation } from "../router";
import { displayName, formatDate, useSession } from "../session";
import { createPasskey, defaultPasskeyName, supportsPasskeys } from "../webauthn";

function AvatarEditor({ user }: { user: User }) {
  const { setUser } = useSession();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  /** Optimistic preview while the upload is in flight. */
  const [preview, setPreview] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const upload = async (file: File | undefined) => {
    if (!file || busy) return;
    setError("");
    const problem = checkAvatarFile(file);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    try {
      const image = await prepareAvatar(file);
      setPreview(image);
      const r = await api.setAvatar(image);
      setUser(r.user);
      setPreview(null);
      toast("头像已更新");
    } catch (err) {
      setPreview(null);
      setError(err instanceof ApiError ? errorMessage(err) : err instanceof Error ? err.message : "无法处理这张图片。");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  const remove = async () => {
    setBusy(true);
    setError("");
    try {
      const r = await api.removeAvatar();
      setUser(r.user);
      setPreview(null);
      toast("头像已移除");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const drop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    void upload(e.dataTransfer.files?.[0]);
  };
  const shown = preview ?? user.avatarUrl;

  return (
    <div>
      <p className="mb-2 block text-[0.8125rem] font-medium text-ink">头像</p>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(e) => {
          // Moving over a child fires dragleave on the parent too.
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
        }}
        onDrop={drop}
        className={`flex flex-wrap items-center gap-4 rounded-xl border border-dashed p-3.5 transition-colors ${
          dragging ? "border-stamp bg-stamp/[0.06]" : "border-line-strong bg-surface/75"
        }`}
      >
        <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-full border border-line bg-desk">
          {shown ? (
            <img src={shown} alt="当前头像" className="size-full object-cover" />
          ) : (
            <span className="display text-[1.125rem] text-ink-soft">{displayName(user).slice(0, 1).toUpperCase()}</span>
          )}
        </span>
        <div className="order-last min-w-0 basis-full sm:order-none sm:flex-1">
          <p className="text-[0.8125rem] leading-5 text-ink-soft">
            拖入或选择 PNG、JPEG、WebP 或 GIF，最大 {formatBytes(MAX_SOURCE_BYTES)}。图片会裁成方形。
          </p>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {shown && (
            <Button variant="ghost" size="sm" className="!text-void" busy={busy && !preview} disabled={busy} onClick={remove}>
              移除
            </Button>
          )}
          <Button variant="secondary" size="sm" busy={busy} onClick={() => input.current?.click()}>
            {busy ? "处理中" : shown ? "更换图片" : "上传图片"}
          </Button>
        </div>
        <input
          ref={input}
          type="file"
          accept={AVATAR_ACCEPT}
          className="sr-only"
          aria-label="选择头像图片"
          onChange={(e) => void upload(e.target.files?.[0])}
        />
      </div>
      {error && (
        <div className="mt-2">
          <Notice>{error}</Notice>
        </div>
      )}
    </div>
  );
}

function ProfileForm({ user }: { user: User }) {
  const { setUser } = useSession();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await api.updateAccount(String(new FormData(e.currentTarget).get("name")));
      setUser(r.user);
      toast("名称已保存");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section
      icon="user"
      title="个人资料"
      onSubmit={submit}
      footer={<Button type="submit" size="sm" busy={busy}>保存名称</Button>}
    >
      <div className="space-y-4">
        {error && <Notice>{error}</Notice>}
        <AvatarEditor user={user} />
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="break-all">{user.email}</span>
          <Badge tone={user.emailVerified ? "seal" : "amber"}>{user.emailVerified ? "邮箱已验证" : "邮箱未验证"}</Badge>
        </div>
        <p className="flex flex-wrap gap-x-4 text-[0.8125rem] text-ink-soft">
          <span>注册于 {formatDate(user.createdAt)}</span>{user.lastLoginAt && <span>最近登录 {formatDate(user.lastLoginAt)}</span>}
        </p>
        <Field label="显示名称" name="name" defaultValue={user.name} maxLength={64} autoComplete="name" placeholder={user.email} />
      </div>
    </Section>
  );
}

function VerifyEmail() {
  const { session } = useSession();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const user = session?.user;
  if (!user || user.emailVerified || !session?.mailEnabled) return null;

  const send = async () => {
    setBusy(true);
    setError("");
    try {
      await api.requestVerifyEmail();
      toast("验证邮件已发送，请检查收件箱");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section
      icon="mail"
      title="验证邮箱"
      action={
        <Button variant="secondary" size="sm" busy={busy} onClick={send}>
          发送验证邮件
        </Button>
      }
    >
      <div className="space-y-3">
        {error && <Notice>{error}</Notice>}
        <p className="text-sm text-ink-soft">验证链接将发送到注册邮箱，30 分钟内有效。</p>
      </div>
    </Section>
  );
}

function PasswordForm({ email }: { email: string }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const next = String(data.get("new"));
    if (next !== String(data.get("confirm"))) {
      setError("两次输入的新密码不一致。");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api.changePassword(String(data.get("current")), next);
      form.reset();
      toast("密码已更改，其他设备已退出登录");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section
      icon="lock"
      title="更改密码"
      description="更改后，其他设备和应用需要重新登录。"
      onSubmit={submit}
      footer={
        <Button type="submit" size="sm" busy={busy}>
          更改密码
        </Button>
      }
    >
      <div className="space-y-4">
        {error && <Notice>{error}</Notice>}
        <input type="text" hidden readOnly autoComplete="username" value={email} />
        <Field label="当前密码" name="current" type="password" autoComplete="current-password" required className="sm:max-w-[calc(50%-0.5rem)]" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="新密码" name="new" type="password" autoComplete="new-password" minLength={8} required hint="至少 8 个字符。" />
          <Field label="确认新密码" name="confirm" type="password" autoComplete="new-password" minLength={8} required />
        </div>
      </div>
    </Section>
  );
}

function Passkeys() {
  const toast = useToast();
  const [rows, setRows] = useState<Passkey[] | null>(null);
  const [hasPassword, setHasPassword] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [supported] = useState(supportsPasskeys);

  const load = () => api.passkeys()
    .then((r) => { setRows(r.passkeys); setHasPassword(r.hasPassword); })
    .catch((e) => setError(errorMessage(e)));
  useEffect(() => { if (supported) void load(); }, [supported]);

  const add = async () => {
    setBusy(true);
    setError("");
    try {
      const name = defaultPasskeyName();
      const begin = await api.beginPasskeyRegister(name);
      const credential = await createPasskey(begin.options);
      await api.finishPasskeyRegister(begin.challengeId, name, credential);
      toast("通行密钥已添加");
      await load();
    } catch (err) {
      if (err instanceof DOMException && err.name === "NotAllowedError") setError("操作已取消，或这个设备不支持通行密钥。");
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (row: Passkey) => {
    if (!window.confirm(`删除“${row.name}”？删除后这台设备将无法用它登录。`)) return;
    try {
      await api.deletePasskey(row.id);
      toast("通行密钥已删除");
      await load();
    } catch (e) { setError(errorMessage(e)); }
  };

  if (!supported) return null;
  return (
    <Section
      icon="fingerprint"
      title="通行密钥"
      description="可用指纹、面容或设备 PIN 登录。"
      action={
        <Button variant="secondary" size="sm" busy={busy} onClick={add}>
          <Icon name="plus" className="size-4" />
          添加通行密钥
        </Button>
      }
    >
      {error && <div className="mb-3"><Notice>{error}</Notice></div>}
      {!rows && !error && <div role="status" aria-label="正在加载" className="skeleton h-10" />}
      <div className="divide-y divide-line/80">
        {rows?.map((row) => (
          <ListRow
            key={row.id}
            icon="key"
            title={row.name}
            meta={<><span>添加于 {formatDate(row.createdAt)}</span>{row.lastUsedAt && <span>最近使用 {formatDate(row.lastUsedAt)}</span>}</>}
            action={<Button variant="ghost" size="sm" className="!text-void" disabled={rows.length <= 1 && !hasPassword} onClick={() => remove(row)}>删除</Button>}
          />
        ))}
      </div>
      {rows?.length === 0 && <Empty icon="fingerprint">尚未添加通行密钥。</Empty>}
      {rows?.length === 1 && !hasPassword && <p className="mt-3 text-[0.8125rem] text-ink-soft">这是你唯一的登录方式，不能删除。请先设置密码。</p>}
    </Section>
  );
}

function deviceName(userAgent: string) {
  const browser = /Edg\//.test(userAgent) ? "Edge" : /Chrome\//.test(userAgent) ? "Chrome" : /Firefox\//.test(userAgent) ? "Firefox" : /Safari\//.test(userAgent) ? "Safari" : "浏览器";
  const os = /Windows/.test(userAgent) ? "Windows" : /Mac OS/.test(userAgent) ? "macOS" : /Android/.test(userAgent) ? "Android" : /iPhone|iPad/.test(userAgent) ? "iOS" : "未知系统";
  return `${os} 上的 ${browser}`;
}

function Devices({ onCurrentEnded }: { onCurrentEnded: () => void }) {
  const toast = useToast();
  const [rows, setRows] = useState<DeviceSession[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const load = () => api.sessions().then((r) => setRows(r.sessions)).catch((e) => setError(errorMessage(e)));
  useEffect(() => { void load(); }, []);

  const remove = async (row: DeviceSession) => {
    if (!window.confirm(row.current ? "退出这台设备后需要重新登录。" : `退出 ${deviceName(row.userAgent)}？`)) return;
    try {
      await api.deleteSession(row.id);
      if (row.current) onCurrentEnded();
      else { toast("已退出该设备"); await load(); }
    } catch (e) { setError(errorMessage(e)); }
  };

  return (
    <Section
      icon="monitor"
      title="登录设备"
      action={(rows?.length ?? 0) > 1 && (
        <Button variant="secondary" size="sm" busy={busy} onClick={async () => {
          setBusy(true);
          setError("");
          try {
            const r = await api.revokeOtherSessions();
            toast(`已退出其余 ${r.revoked} 台设备`);
            await load();
          } catch (e) {
            setError(errorMessage(e));
          } finally {
            setBusy(false);
          }
        }}>退出其他设备</Button>
      )}
    >
      {error && <div className="mb-3"><Notice>{error}</Notice></div>}
      {!rows && !error && <div role="status" aria-label="正在加载" className="skeleton h-10" />}
      <div className="divide-y divide-line/80">
        {rows?.map((row) => (
          <ListRow
            key={row.id}
            icon="monitor"
            title={deviceName(row.userAgent)}
            badge={row.current && <Badge tone="seal" dot>当前设备</Badge>}
            meta={<><span className="tabular-nums">{row.ip || "未知地址"}</span><span>最近使用 {formatDate(row.lastSeen)}</span></>}
            action={<Button variant="ghost" size="sm" className="!text-void" disabled={busy} onClick={() => remove(row)}>退出</Button>}
          />
        ))}
      </div>
    </Section>
  );
}

function Grants() {
  const toast = useToast();
  const [rows, setRows] = useState<Grant[] | null>(null);
  const [error, setError] = useState("");
  const load = () => api.grants().then((r) => setRows(r.grants)).catch((e) => setError(errorMessage(e)));
  useEffect(() => { void load(); }, []);

  return (
    <Section icon="apps" title="已授权应用" description="撤销后，应用保存的登录会在下次使用时失效。">
      {error && <div className="mb-3"><Notice>{error}</Notice></div>}
      {rows?.length === 0 && <Empty icon="apps">还没有应用通过 XAuth 保持登录。</Empty>}
      {!rows && !error && <div role="status" aria-label="正在加载" className="skeleton h-10" />}
      <div className="divide-y divide-line/80">
        {rows?.map((row) => (
          <ListRow
            key={row.clientId}
            icon="apps"
            title={row.clientName}
            badge={row.refresh && <Badge tone="stamp">会保持登录</Badge>}
            meta={<>{row.hasActiveTokens ? "最近使用" : "授权于"} {formatDate(row.lastUsed)}</>}
            action={<Button variant="ghost" size="sm" className="!text-void" onClick={async () => {
              if (!window.confirm(`撤销 ${row.clientName} 的登录？`)) return;
              try { await api.revokeGrant(row.clientId); toast("已撤销授权"); await load(); } catch (e) { setError(errorMessage(e)); }
            }}>撤销</Button>}
          />
        ))}
      </div>
    </Section>
  );
}

export function SettingsPage() {
  const section = useLocation().query.get("section");
  useEffect(() => {
    if (section === "devices" || section === "passkeys") {
      const target = document.getElementById(section);
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "start" });
    }
  }, [section]);
  const { session } = useSession();
  const user = session?.user;
  if (!user) return null;
  return (
    <AppShell title="账户设置" width="narrow">
      <div className="space-y-5">
        <ProfileForm user={user} />
        <VerifyEmail />
        <PasswordForm email={user.email} />
        <div id="passkeys" tabIndex={-1} className="scroll-mt-5 rounded-2xl"><Passkeys /></div>
        <div id="devices" tabIndex={-1} className="scroll-mt-5 rounded-2xl"><Devices onCurrentEnded={() => { window.location.assign("/login"); }} /></div>
        <Grants />
      </div>
    </AppShell>
  );
}

