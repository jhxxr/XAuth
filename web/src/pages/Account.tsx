import { useEffect, useState } from "react";
import { api, errorMessage, type AssignedApp, type DeviceSession, type Grant, type User } from "../api";
import { CodePanel, PanelTitle } from "../components/Dashboard";
import { Dialog, useToast } from "../components/Dialog";
import { Icon, type IconName } from "../components/Icon";
import { MailViewer } from "../components/MailViewer";
import { AppShell, Guardian } from "../components/Shell";
import { Badge, ConfirmAction, Empty, Notice } from "../components/ui";
import { Link } from "../router";
import { formatDate, useSession } from "../session";
import { useMailboxes, type UnifiedMailbox } from "../useMailboxes";
import { supportsPasskeys } from "../webauthn";
import { useTotpEntries } from "../useTotpEntries";

type DashboardApp = AssignedApp & { assigned: boolean; grant?: Grant };

function Identity({ user, keyCount }: { user: User; keyCount: number | null }) {
  const toast = useToast();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(user.email);
      toast("邮箱地址已复制");
    } catch {
      toast("无法复制，请手动选择邮箱地址");
    }
  };
  return (
    <section className="panel identity-card">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2">
            <span className="truncate" title={user.name || "我的账户"}>{user.name || "我的账户"}</span>
            {user.emailVerified && (
              <svg role="img" aria-label="邮箱已验证" className="size-[.78em] shrink-0" viewBox="0 0 24 24">
                <path d="M9 3q3-3.9 6 0 4.5-.5 5 4 3.8 2 1.5 6 1.2 4.6-3.4 5.5-1.7 4.6-6.1 2.6-4.4 2-6.1-2.6Q1.3 17.6 2.5 13 .2 9 4 7q.5-4.5 5-4Z" fill="currentColor" />
                <path d="m7.9 12 2.7 2.7 5.5-5.5" stroke="var(--color-butter)" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.3" fill="none" />
              </svg>
            )}
          </h1>
          <div className="identity-email">
            <span className="truncate select-all" title={user.email}>{user.email}</span>
            <button type="button" onClick={copy} aria-label="复制邮箱" title="复制邮箱"><Icon name="copy" /></button>
          </div>
        </div>
        <Link href="/settings" className="identity-edit" aria-label="账户设置" title="账户设置">
          <Icon name="arrowUpRight" className="size-5" />
        </Link>
      </div>
      <div className="identity-tags">
        {user.isAdmin && <span><Icon name="shield" />管理员</span>}
        {supportsPasskeys() ? (
          <Link href="/settings?section=passkeys">
            <Icon name="key" />{keyCount === null ? "通行密钥" : keyCount ? `${keyCount} 把通行密钥` : "绑定通行密钥"}
          </Link>
        ) : (
          <Link href="/settings"><Icon name="key" />账户设置</Link>
        )}
        {!user.emailVerified && <Link href="/settings"><Icon name="alert" />邮箱未验证</Link>}
      </div>
      <Guardian />
    </section>
  );
}

function deviceInfo(ua: string) {
  const browser = /Edg/.test(ua) ? "Edge" : /Firefox/.test(ua) ? "Firefox" : /Chrome|CriOS/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "浏览器";
  if (/iPhone|iPad/.test(ua)) return { name: /iPad/.test(ua) ? "iPad" : "iPhone", browser, icon: "phone" } as const;
  if (/Android/.test(ua)) return { name: "Android", browser, icon: "phone" } as const;
  if (/Mac OS/.test(ua)) return { name: "Mac", browser, icon: "laptop" } as const;
  return { name: /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "其他设备", browser, icon: "monitor" } as const;
}

const lastSeen = new Intl.DateTimeFormat("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });

function Devices({ sessions, error, onReload }: { sessions: DeviceSession[] | null; error: string; onReload: () => void }) {
  const toast = useToast();
  const [selected, setSelected] = useState<DeviceSession | null>(null);
  const [busy, setBusy] = useState(false);
  const revoke = async (row: DeviceSession) => {
    if (row.current || busy) return;
    setBusy(true);
    try {
      await api.deleteSession(row.id);
      toast("已退出该设备");
      onReload();
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setSelected(null);
      setBusy(false);
    }
  };
  return (
    <section className="panel dashboard-panel device-panel">
      <PanelTitle title="登录设备" href="/settings?section=devices" action="管理" />
      {error ? <Notice>{error}</Notice> : !sessions ? <p role="status">正在加载设备…</p> :
        !sessions.length ? <Empty icon="monitor">暂无在线设备</Empty> :
        sessions.slice(0, 3).map((row) => {
          const { name, browser, icon } = deviceInfo(row.userAgent);
          return (
            <button type="button" key={row.id} className="dashboard-row" onClick={() => setSelected(row)}>
              <span className="row-icon"><Icon name={icon} className="size-[1.35rem]" /></span>
              <span className="min-w-0 flex-1">
                <strong className="block truncate">{name}</strong>
                <span className="block truncate text-xs text-ink-soft">{browser}{row.ip && <span className="ml-2">{row.ip}</span>}</span>
              </span>
              {row.current ? <Badge tone="seal" dot>当前设备</Badge> :
                <time className="text-xs text-ink-soft" dateTime={row.lastSeen}>{lastSeen.format(new Date(row.lastSeen))}</time>}
              <Icon name="chevron" className="size-4 text-ink-faint" />
            </button>
          );
        })}
      <Dialog dismissible={!busy} open={!!selected} onClose={() => setSelected(null)} title="设备详情">
        {selected && (
          <div className="grid gap-4 text-sm">
            <strong>{deviceInfo(selected.userAgent).name} 上的 {deviceInfo(selected.userAgent).browser}</strong>
            <details><summary>浏览器信息</summary><p className="mt-2 break-all text-ink-soft">{selected.userAgent}</p></details>
            <p>IP 地址　{selected.ip || "本地"}</p>
            <p>上次活动　{new Date(selected.lastSeen).toLocaleString("zh-CN")}</p>
            {selected.current ? <p className="text-seal">当前设备</p> :
              <ConfirmAction label="退出这台设备" warning="这台设备需要重新登录。" confirm="确认退出" busy={busy} onConfirm={() => revoke(selected)} />}
          </div>
        )}
      </Dialog>
    </section>
  );
}

function Shortcut({ title, icon, detail, onClick }: { title: string; icon: IconName; detail: string; onClick: () => void }) {
  return (
    <button type="button" className="panel shortcut" onClick={onClick}>
      <span className="shortcut-icon"><Icon name={icon} className="size-[54%]" /></span>
      <Icon name="arrowUpRight" className="mt-1 size-5" />
      <strong>{title}</strong>
      <span className="col-span-2 text-sm text-ink-soft">{detail}</span>
    </button>
  );
}

export function AccountPage() {
  const { session } = useSession();
  const user = session?.user;
  const toast = useToast();
  const [panel, setPanel] = useState<"mail" | "apps" | null>(null);
  const [box, setBox] = useState<UnifiedMailbox | null>(null);
  const [sessions, setSessions] = useState<DeviceSession[] | null>(null);
  const [deviceError, setDeviceError] = useState("");
  const [keyCount, setKeyCount] = useState<number | null>(null);
  const [apps, setApps] = useState<DashboardApp[] | null>(null);
  const [appsError, setAppsError] = useState("");
  const [revoking, setRevoking] = useState(false);
  const [revokeError, setRevokeError] = useState("");
  const { mailboxes, error: mailError } = useMailboxes(user?.id);
  const { rows, error, clockWarning } = useTotpEntries(api.myTotp);

  const loadDevices = () => {
    setDeviceError("");
    api.sessions().then((r) => setSessions(r.sessions)).catch((e) => setDeviceError(errorMessage(e)));
  };

  const loadApps = () => {
    setAppsError("");
    return Promise.all([api.assignedApps(), api.grants()])
      .then(([{ apps: assignedApps }, { grants }]) => {
        const byClient = new Map<string, DashboardApp>();
        for (const app of assignedApps) byClient.set(app.clientId, { ...app, assigned: true });
        for (const grant of grants) {
          const { clientId, clientName } = grant;
          byClient.set(clientId, { clientId, clientName, assigned: byClient.has(clientId), grant });
        }
        setApps([...byClient.values()]);
      })
      .catch((e) => setAppsError(errorMessage(e)));
  };

  useEffect(() => {
    if (!user) return;
    loadDevices();
    void loadApps();
    if (supportsPasskeys()) api.passkeys().then((r) => setKeyCount(r.passkeys.length)).catch(() => setKeyCount(null));
  }, [user?.id]);

  const revokeApp = async (grant: Grant) => {
    if (revoking) return;
    setRevokeError("");
    setRevoking(true);
    try {
      await api.revokeGrant(grant.clientId);
      setPanel(null);
      toast("已撤销应用登录授权");
      await loadApps();
    } catch (e) {
      setRevokeError(errorMessage(e));
    } finally {
      setRevoking(false);
    }
  };

  if (!user) return null;
  return (
    <AppShell title="我的账户" width="dashboard">
      {box ? (
        <MailViewer address={box.address} provider={box.provider} onBack={() => setBox(null)} />
      ) : (
        <div className="account-board">
          <Identity user={user} keyCount={keyCount} />
          <CodePanel entries={rows} error={error} clockWarning={clockWarning} />
          <div className="shortcut-grid">
            <Shortcut title="我的邮箱" icon="mail" onClick={() => setPanel("mail")}
              detail={mailError ? "查看邮箱状态" : mailboxes ? `${mailboxes.length} 个收件箱` : "加载中…"} />
            <Shortcut title="应用授权" icon="apps" onClick={() => { setRevokeError(""); setPanel("apps"); }}
              detail={appsError ? "读取失败" : apps ? `${apps.length} 个应用` : "加载中…"} />
          </div>
          <Devices sessions={sessions} error={deviceError} onReload={loadDevices} />
        </div>
      )}
      <Dialog open={panel === "mail"} onClose={() => setPanel(null)} title="我的邮箱"
        footer={<Link href="/mail" className="panel-link">进入邮箱页面<Icon name="arrowUpRight" /></Link>}>
        {mailError && <Notice>{mailError}</Notice>}
        {!mailboxes ? <p role="status">正在加载邮箱…</p> : !mailboxes.length && !mailError ?
          <Empty icon="inbox">还没有分配给你的邮箱。</Empty> : mailboxes.map((m) => (
            <button type="button" className="dashboard-row" key={`${m.provider}:${m.address}`} disabled={m.status === "disabled"}
              onClick={() => { setPanel(null); setBox(m); window.scrollTo(0, 0); }}>
              <span className="row-icon"><Icon name="mail" /></span>
              <span className="min-w-0 flex-1">
                <strong className="block break-all">{m.address}</strong>
                <span className="flex flex-wrap gap-x-3 text-xs text-ink-soft [overflow-wrap:anywhere]">
                  <span>{m.provider === "outlook" ? "Outlook" : "xmail"}</span>{m.remark && <span>{m.remark}</span>}
                </span>
              </span>
              {m.status === "disabled" ? <Badge tone="void">已停用</Badge> : <Icon name="chevron" />}
            </button>
        ))}
      </Dialog>
      <Dialog dismissible={!revoking} open={panel === "apps"} onClose={() => setPanel(null)} title="应用授权">
        {revokeError && <Notice>{revokeError}</Notice>}
        {appsError && <Notice>{appsError} <button type="button" className="underline" onClick={loadApps}>重试</button></Notice>}
        {!apps && !appsError && <p role="status">正在加载应用…</p>}
        {apps?.length === 0 && <Empty icon="apps">还没有分配的应用或登录授权。</Empty>}
        {apps?.map(({ clientId, clientName, assigned, grant }) => (
          <div key={clientId} className="dashboard-row flex-wrap">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <strong className="break-all">{clientName}</strong>
                {assigned && <Badge>管理员分配</Badge>}
                {grant?.refresh && <Badge tone="stamp">保持登录</Badge>}
              </div>
              <p className="mt-1 text-xs text-ink-soft">{grant ?
                `${grant.hasActiveTokens ? "最近使用" : "授权于"} ${formatDate(grant.lastUsed)}` : "尚未授权"}</p>
            </div>
            {grant && <ConfirmAction label="撤销" warning={assigned ? "撤销登录授权不会取消管理员分配。" : "下次登录此应用时需要重新授权。"} confirm="确认撤销" busy={revoking} onConfirm={() => revokeApp(grant)} />}
          </div>
        ))}
      </Dialog>
    </AppShell>
  );
}
