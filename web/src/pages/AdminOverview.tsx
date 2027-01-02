import { useEffect, useState } from "react";
import { api, errorMessage, type AdminOverview, type AuditEvent } from "../api";
import { CodePanel, PanelTitle } from "../components/Dashboard";
import { Icon, type IconName } from "../components/Icon";
import { AppShell, Guardian } from "../components/Shell";
import { Copyable, Empty, Notice } from "../components/ui";
import { eventTypeLabels } from "../events";
import { Link } from "../router";
import { useSession } from "../session";
import { useTotpEntries } from "../useTotpEntries";

function eventIcon(type: string): IconName {
  if (/failure|denied|reuse/.test(type)) return "alert";
  if (/key|password/.test(type)) return "key";
  if (/mail|invite|outlook/.test(type)) return "mail";
  if (/app|grant/.test(type)) return "link";
  if (/user|register/.test(type)) return "user";
  if (/settings/.test(type)) return "settings";
  return "shield";
}

const shortTime = new Intl.DateTimeFormat("zh-CN", {
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

const regModeLabel: Record<string, string> = {
  closed: "关闭注册",
  invite: "仅限邀请",
  open: "开放注册",
};

export function AdminOverviewPage() {
  const { session } = useSession();
  const user = session?.user;

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [overviewError, setOverviewError] = useState("");
  const [adminEvents, setAdminEvents] = useState<AuditEvent[] | null>(null);
  const [eventsError, setEventsError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const { rows: adminTotp, error: totpError, clockWarning } = useTotpEntries(api.adminTotp);

  useEffect(() => {
    if (!user?.isAdmin) return;
    let active = true;
    setOverviewError("");
    setEventsError("");
    api.adminOverview()
      .then((data) => { if (active) setOverview(data); })
      .catch((err) => { if (active) setOverviewError(errorMessage(err)); });
    api.events("?limit=6")
      .then(({ events }) => { if (active) setAdminEvents(events); })
      .catch((err) => { if (active) setEventsError(errorMessage(err)); });
    return () => { active = false; };
  }, [user?.id, user?.isAdmin, attempt]);

  if (!session || !user) return null;

  const issuer = session.issuer;
  const stats = overview?.stats;
  const regMode = overview?.registrationMode ?? session.registrationMode;
  const pendingStatus = overviewError ? "读取失败" : "正在加载…";
  const retry = <button type="button" onClick={() => setAttempt((n) => n + 1)} className="ml-2 font-medium underline">重新加载</button>;

  const metrics = [
    { href: "/admin/users", icon: "users", label: "注册用户", count: stats?.userCount },
    { href: "/admin/apps", icon: "apps", label: "接入应用", count: stats?.appCount },
    { href: "/admin/mail", icon: "mail", label: "已分配邮箱", count: stats?.assignedMailboxCount },
    { href: "/admin/totp", icon: "timer", label: "共享验证器", count: adminTotp?.length },
  ] as const;
  const services = [
    { href: "/admin/invites", icon: "mail", label: "注册策略", value: regModeLabel[regMode],
      detail: stats ? `${stats.pendingInviteCount} 个待用邀请` : pendingStatus },
    { href: "/admin/settings", icon: "link", label: "邮件服务", value: !overview ? pendingStatus : "",
      detail: overview && <span className="flex flex-wrap gap-x-3"><span>SMTP {overview.smtpEnabled ? "已启用" : "未启用"}</span><span>xmail {overview.xmailEnabled ? "已配置" : "未配置"}</span></span> },
    { href: "/admin/keys", icon: "key", label: "签名密钥", value: "RS256",
      detail: stats ? `${stats.activeSigningKeys} 把可用密钥` : pendingStatus },
  ] as const;

  return (
    <AppShell title="管理面板" width="dashboard">
      <div className="admin-details">
        <section className="panel admin-banner">
          <h1>管理面板</h1>
          <Link href="/admin/invites"><Icon name="plus" />邀请用户</Link>
          <Guardian />
        </section>
        {overviewError && <Notice>概览加载失败。{overviewError}{retry}</Notice>}
        <div className="admin-metrics">
          {metrics.map(({ href, icon, label, count }) => (
            <Link href={href} key={href} className="panel">
              <Icon name={icon} className="size-5" />
              {label}
              <Icon name="arrowUpRight" />
              <strong>
                {count ?? "—"}
                {icon === "users" && stats && <span className="text-xs text-ink-soft">{stats.adminCount} 位管理员</span>}
              </strong>
            </Link>
          ))}
        </div>
        <div className="admin-grid">
          <section className="panel dashboard-panel">
            <PanelTitle title="最近操作" href="/admin/events" action="查看全部" />
            {eventsError ? <Notice>{eventsError}{retry}</Notice> : !adminEvents ?
              <p role="status" className="text-sm text-ink-soft">正在加载记录…</p> :
              !adminEvents.length ? <Empty icon="history">暂无操作记录。</Empty> :
              adminEvents.map((e) => (
                <div key={e.id} className="dashboard-row">
                  <span className={`row-icon ${eventIcon(e.type) === "alert" ? "text-void" : ""}`}>
                    <Icon name={eventIcon(e.type)} className="size-[1.125rem]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <strong className="block break-all">{eventTypeLabels[e.type] ?? e.type}{e.subjectName && <span className="ml-2 font-normal">{e.subjectName}</span>}</strong>
                    <span className="block break-all text-xs text-ink-soft">{e.actorEmail || "系统"}{e.ip && <span className="ml-2">{e.ip}</span>}</span>
                  </div>
                  <time dateTime={e.at} className="shrink-0 text-xs text-ink-soft">{shortTime.format(new Date(e.at))}</time>
                </div>
              ))}
          </section>
          <div className="admin-details">
            <section className="panel dashboard-panel">
              <PanelTitle title="系统状态" href="/admin/settings" action="设置" />
              {services.map(({ href, icon, label, value, detail }) => (
                <Link key={href} href={href} className="dashboard-row">
                  <Icon name={icon} className="size-[1.125rem]" />
                  <span className="min-w-0 flex-1">
                    <strong>{label}</strong>
                    <span className="block text-xs text-ink-soft">{detail}</span>
                  </span>
                  <span className="shrink-0 text-xs text-ink-soft">{value}</span>
                  <Icon name="chevron" className="size-4" />
                </Link>
              ))}
            </section>
            <section className="panel dashboard-panel">
              <PanelTitle title="OIDC 配置" href="/admin/apps" action="管理应用" />
              <p className="field-label mb-1 mt-2">Issuer</p>
              <Copyable value={issuer} label="Issuer" />
              <p className="field-label mt-3 mb-1">Discovery</p>
              <Copyable value={`${issuer.replace(/\/$/, "")}/.well-known/openid-configuration`} label="Discovery" wrap />
              {!!stats?.apps.length && (
                <details className="mt-3 text-sm">
                  <summary>接入应用预览</summary>
                  {stats.apps.map((app) => (
                    <div key={app.id} className="mt-3">
                      <p className="mb-1 break-all">{app.name}<span className="ml-2 text-ink-soft">{app.type}</span></p>
                      <Copyable label="客户端 ID" value={app.id} />
                    </div>
                  ))}
                </details>
              )}
            </section>
          </div>
        </div>
        <CodePanel entries={adminTotp} error={totpError} clockWarning={clockWarning} admin />
      </div>
    </AppShell>
  );
}
