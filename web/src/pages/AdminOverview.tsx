import { useEffect, useState } from "react";
import { api, errorMessage, type AdminOverview, type AuditEvent, type TotpEntry } from "../api";
import { useToast } from "../components/Dialog";
import { Icon, type IconName } from "../components/Icon";
import { AppShell } from "../components/Shell";
import { Badge, Copyable, Empty, Notice } from "../components/ui";
import { Link } from "../router";
import { useSession } from "../session";
import { codeSecondsLeft, formatCode } from "../totp";
import { useTotpEntries } from "../useTotpEntries";
import { CommandTile } from "./Account";

function eventDotTone(type: string) {
  if (/failure|denied|reuse/.test(type)) return "bg-void ring-4 ring-void/15";
  if (/delete|retire|signout|revoke|unassign|remove/.test(type)) return "bg-amber ring-4 ring-amber/15";
  if (type.startsWith("admin.") || type.startsWith("totp.") || type.startsWith("mail.") || type.startsWith("outlook.")) return "bg-stamp ring-4 ring-stamp/15";
  if (/success|signin|register|verify/.test(type)) return "bg-seal ring-4 ring-seal/15";
  return "bg-ink-faint ring-4 ring-ink/10";
}

export const eventTypeLabels: Record<string, string> = {
  "login.success": "登录成功",
  "login.failure": "登录失败",
  "user.register": "注册账户",
  logout: "退出登录",
  "password.change": "更改密码",
  "password.reset_request": "请求重置密码",
  "password.reset": "重置密码",
  "email.verify": "验证邮箱",
  "passkey.add": "添加通行密钥",
  "passkey.remove": "移除通行密钥",
  "session.revoke": "退出设备",
  "app.signin": "登录应用",
  "app.denied": "拒绝访问应用",
  "grant.revoke": "撤销应用授权",
  "token.reuse": "检测到令牌重放",
  "admin.user_create": "添加用户",
  "admin.user_update": "修改用户",
  "admin.user_signout": "强制用户退出",
  "admin.invite_create": "生成邀请码",
  "admin.invite_revoke": "撤销邀请码",
  "admin.settings_update": "修改系统设置",
  "admin.app_create": "添加应用",
  "admin.app_update": "修改应用",
  "admin.app_delete": "删除应用",
  "admin.app_secret": "重新生成应用密钥",
  "admin.key_rotate": "生成签名密钥",
  "admin.key_retire": "停用签名密钥",
  "mail.assign": "分配邮箱",
  "mail.unassign": "取消邮箱分配",
  "mail.admin_view": "管理员查看邮箱",
  "outlook.import": "批量导入 Outlook 邮箱",
  "outlook.update": "修改 Outlook 邮箱",
  "outlook.delete": "删除 Outlook 邮箱",
  "outlook.export": "导出 Outlook 邮箱",
  "totp.create": "添加验证器",
  "totp.update": "修改验证器",
  "totp.delete": "删除验证器",
  "totp.assign": "分配验证器",
  "avatar.set": "更新头像",
  "avatar.remove": "移除头像",
};

const shortTime = new Intl.DateTimeFormat("zh-CN", {
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

function SharedTotpOverview({ entries, error }: { entries: TotpEntry[] | null; error: string }) {
  const toast = useToast();
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [now, setNow] = useState(Date.now);
  const hasEntries = !!entries?.length;
  useEffect(() => {
    if (!hasEntries) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [hasEntries]);
  const visible = expanded ? entries : entries?.slice(0, 4);

  const copy = async (entry: TotpEntry) => {
    if (!entry.code || codeSecondsLeft(entry.validUntil ?? 0, Date.now()) === 0) return;
    try {
      await navigator.clipboard.writeText(entry.code);
      setCopiedId(entry.id);
      toast(`已复制「${entry.name}」验证码`);
      setTimeout(() => setCopiedId((prev) => (prev === entry.id ? null : prev)), 1500);
    } catch {
      toast("复制失败，请手动复制验证码");
    }
  };

  return (
    <section className="panel flex flex-col justify-between overflow-hidden">
      <header className="flex items-center justify-between gap-3 border-b border-line bg-surface-subtle/65 px-5 py-4 sm:px-6">
        <div className="flex items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-[10px] border border-stamp/20 bg-stamp/[0.07] text-stamp">
            <Icon name="timer" className="size-[1.0625rem]" />
          </span>
          <div>
            <h2 className="text-[0.9375rem] font-semibold">共享验证器速览 (Shared TOTP)</h2>
            <p className="text-xs text-ink-soft">全站共享双因素令牌实时动态码，点击卡片即可一键复制</p>
          </div>
        </div>
        <Link
          href="/admin/totp"
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink shadow-xs transition-colors hover:border-stamp/40 hover:text-stamp"
        >
          管理共享验证器
          <Icon name="chevron" className="size-3.5" />
        </Link>
      </header>

      <div className="p-5 sm:p-6">
        {error && <Notice>验证码刷新失败，正在重试。{error}</Notice>}
        {entries === null ? (
          !error && <p role="status" className="text-sm text-ink-soft">正在加载验证码…</p>
        ) : entries.length === 0 ? (
          <Empty icon="timer">
            尚未创建团队共享验证器。前往{" "}
            <Link href="/admin/totp" className="font-medium text-stamp underline">
              共享验证器
            </Link>{" "}
            添加并分配给成员。
          </Empty>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {visible?.map((e) => {
              const isCopied = copiedId === e.id;
              const userCount = e.userIds?.length ?? 0;
              const period = e.period || 30;
              const left = Math.min(period, codeSecondsLeft(e.validUntil ?? 0, now));
              const low = left > 0 && left <= 5;
              const code = left > 0 ? e.code : undefined;
              const pct = Math.max(0, Math.min(100, (left / period) * 100));
              return (
                <button
                  key={e.id}
                  type="button"
                  disabled={!code}
                  onClick={() => copy(e)}
                  className={`group relative flex flex-col justify-between overflow-hidden rounded-xl border p-3.5 pb-4 text-left transition-all ${
                    isCopied
                      ? "border-seal bg-seal/[0.06] shadow-[0_0_0_3px_var(--color-ring-seal)]"
                      : "border-line bg-surface shadow-xs hover:border-stamp/45 hover:shadow-[0_0_0_3px_var(--color-ring-stamp)]"
                  } disabled:cursor-default disabled:opacity-75`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="truncate text-xs font-semibold text-ink">{e.name}</span>
                    <Badge tone={userCount > 0 ? "stamp" : "plain"}>
                      {userCount > 0 ? `已授权 ${userCount} 人` : "未分配"}
                    </Badge>
                  </div>
                  <div className="mt-2.5 flex w-full items-baseline justify-between gap-2">
                    <span className={`font-mono text-xl font-bold tracking-[0.14em] tabular-nums transition-colors ${low ? "text-void" : "text-ink group-hover:text-stamp"}`}>
                      {code ? formatCode(code) : "••• •••"}
                    </span>
                    <span className={`font-mono text-[0.6875rem] tabular-nums ${isCopied ? "text-seal" : low ? "text-void" : "text-ink-faint group-hover:text-stamp"}`}>
                      {!code ? "等待刷新" : isCopied ? "✓ 已复制" : `${left}s`}
                    </span>
                  </div>
                  <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[3px] bg-line/60">
                    <span
                      className={`block h-full transition-[width] duration-1000 ease-linear ${low ? "bg-void" : isCopied ? "bg-seal" : "bg-stamp"}`}
                      style={{ width: `${pct}%` }}
                    />
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
      {entries && entries.length > 4 && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="flex w-full items-center justify-center gap-1.5 border-t border-line bg-surface-subtle/60 px-5 py-3 text-xs font-medium text-ink-soft transition-colors hover:bg-surface-hover/60 hover:text-stamp"
        >
          <Icon name="chevron" className={`size-3.5 transition-transform ${expanded ? "-rotate-90" : "rotate-90"}`} />
          {expanded ? "收起" : `展开全部 ${entries.length} 个`}
        </button>
      )}
    </section>
  );
}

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
  const { rows: adminTotp, error: totpError } = useTotpEntries(api.adminTotp);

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

  const tiles = [
    {
      index: "01",
      href: "/admin/users",
      icon: "users" as IconName,
      title: "用户目录",
      metric: stats?.userCount ?? "—",
      metricLabel: stats ? `位注册成员 (${stats.adminCount} 管理员)` : "位注册成员",
      description: "管理账户状态、角色权限与安全重置",
    },
    {
      index: "02",
      href: "/admin/apps",
      icon: "apps" as IconName,
      title: "接入应用",
      metric: stats?.appCount ?? "—",
      metricLabel: "个 OIDC 客户端",
      description: "配置应用回调地址、访问策略与密钥",
    },
    {
      index: "03",
      href: "/admin/mail",
      icon: "inbox" as IconName,
      title: "邮件中台",
      metric: stats?.assignedMailboxCount ?? "—",
      metricLabel: "个已分配邮箱",
      description: "统一分配收信邮箱与验证码路由规则",
    },
    {
      index: "04",
      href: "/admin/totp",
      icon: "timer" as IconName,
      title: "共享验证器",
      metric: adminTotp ? adminTotp.length : "—",
      metricLabel: "枚团队动态令牌",
      description: "集中托管并向团队成员授权双因素验证码",
    },
  ];

  return (
    <AppShell
      title="管理面板"
      description="全站用户目录、OIDC 接入应用、邮件中台、共享验证器与安全审计总览。"
    >
      <div className="space-y-6">
        {overviewError && <Notice>概览统计加载失败。{overviewError}{retry}</Notice>}
        {/* Tier 1: 4-Column Admin Command Deck */}
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {tiles.map((t) => (
            <CommandTile key={t.index} {...t} />
          ))}
        </div>

        {/* Tier 2: Admin Bento Workspace */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left 7 Cols: Shared TOTP Vault + Live Audit Telemetry */}
          <div className="space-y-6 lg:col-span-7">
            <SharedTotpOverview entries={adminTotp} error={totpError} />

            <section className="panel overflow-hidden">
              <header className="flex items-center justify-between gap-3 border-b border-line bg-surface-subtle/65 px-5 py-4 sm:px-6">
                <div className="flex items-center gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-[10px] border border-line bg-surface text-ink-soft shadow-xs">
                    <Icon name="history" className="size-[1.0625rem]" />
                  </span>
                  <div>
                    <h2 className="text-[0.9375rem] font-semibold">实时安全审计遥测 (Audit Stream)</h2>
                    <p className="text-xs text-ink-soft">全站最新登录、令牌签发与管理操作轨迹</p>
                  </div>
                </div>
                <Link
                  href="/admin/events"
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink shadow-xs transition-colors hover:border-stamp/40 hover:text-stamp"
                >
                  完整审计日志
                  <Icon name="chevron" className="size-3.5" />
                </Link>
              </header>

              <div className="p-5 sm:p-6">
                {eventsError ? (
                  <Notice>审计记录加载失败。{eventsError}{retry}</Notice>
                ) : adminEvents === null ? (
                  <p role="status" className="text-sm text-ink-soft">正在加载审计记录…</p>
                ) : adminEvents.length === 0 ? (
                  <Empty icon="history">暂无审计事件记录。</Empty>
                ) : (
                  <div className="relative space-y-3.5 before:absolute before:top-2 before:bottom-2 before:left-[7px] before:w-px before:bg-line">
                    {adminEvents.slice(0, 6).map((e) => (
                      <div key={e.id} className="relative flex items-start justify-between gap-4 pl-6">
                        <span
                          aria-hidden="true"
                          className={`absolute top-1.5 left-1 size-2 rounded-full ${eventDotTone(e.type)}`}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-medium text-ink">
                              {eventTypeLabels[e.type] ?? e.type}
                            </span>
                            {e.subjectName && (
                              <span className="truncate rounded border border-line bg-surface-subtle px-1.5 py-0.5 font-mono text-[0.6875rem] text-ink-soft">
                                {e.subjectName}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 truncate text-xs text-ink-soft">
                            操作人：{e.actorEmail || "系统"} {e.ip ? `· IP ${e.ip}` : ""}
                          </p>
                        </div>
                        <span className="shrink-0 font-mono text-xs text-ink-faint tabular-nums">
                          {shortTime.format(new Date(e.at))}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Right 5 Cols: OIDC Discovery Quick-Copy & System Status */}
          <div className="space-y-6 lg:col-span-5">
            <section className="panel overflow-hidden">
              <header className="flex items-center justify-between gap-3 border-b border-line bg-surface-subtle/65 px-5 py-4 sm:px-6">
                <div className="flex items-center gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-[10px] border border-stamp/20 bg-stamp/[0.07] text-stamp">
                    <Icon name="globe" className="size-[1.0625rem]" />
                  </span>
                  <div>
                    <h2 className="text-[0.9375rem] font-semibold">OIDC 认证中心端点</h2>
                    <p className="text-xs text-ink-soft">快速复制 Issuer 与已注册客户端</p>
                  </div>
                </div>
                <Link
                  href="/admin/apps"
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink shadow-xs transition-colors hover:border-stamp/40 hover:text-stamp"
                >
                  管理应用
                  <Icon name="chevron" className="size-3.5" />
                </Link>
              </header>

              <div className="space-y-4 p-5 sm:p-6">
                <div>
                  <p className="eyebrow mb-1.5">OIDC ISSUER 地址</p>
                  <Copyable value={issuer} label="Issuer" />
                </div>
                <div>
                  <p className="eyebrow mb-1.5">OIDC DISCOVERY 配置发现</p>
                  <Copyable value={`${issuer.replace(/\/$/, "")}/.well-known/openid-configuration`} label="Discovery" />
                </div>

                {stats && stats.apps.length > 0 && (
                  <div className="border-t border-line pt-3.5">
                    <p className="eyebrow mb-2.5">已接入客户端 ({stats.appCount})</p>
                    <div className="space-y-2">
                      {stats.apps.map((app) => (
                        <div
                          key={app.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface-subtle/60 px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-ink">{app.name}</p>
                            <p className="truncate font-mono text-[0.6875rem] text-ink-soft">{app.id}</p>
                          </div>
                          <Badge tone="plain">{app.type.toUpperCase()}</Badge>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </section>

            <section className="panel overflow-hidden">
              <header className="flex items-center justify-between gap-3 border-b border-line bg-surface-subtle/65 px-5 py-4 sm:px-6">
                <div className="flex items-center gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-[10px] border border-line bg-surface text-ink-soft shadow-xs">
                    <Icon name="settings" className="size-[1.0625rem]" />
                  </span>
                  <div>
                    <h2 className="text-[0.9375rem] font-semibold">系统与安全状态</h2>
                    <p className="text-xs text-ink-soft">注册策略、邮件服务与签名密钥速览</p>
                  </div>
                </div>
                <Link href="/admin/settings" className="text-xs font-medium text-stamp hover:underline">
                  系统设置 →
                </Link>
              </header>

              <div className="divide-y divide-line/80 px-5 py-2 sm:px-6">
                <Link
                  href="/admin/invites"
                  className="group flex items-center justify-between gap-3 py-3 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink group-hover:text-stamp">注册与邀请码</p>
                    <p className="mt-0.5 text-xs text-ink-soft">
                      当前为「{regModeLabel[regMode] ?? regMode}」· 待使用邀请码 {stats?.pendingInviteCount ?? "—"} 个
                    </p>
                  </div>
                  <Badge tone={regMode === "open" ? "seal" : regMode === "invite" ? "stamp" : "plain"}>
                    {regModeLabel[regMode] ?? regMode}
                  </Badge>
                </Link>

                <Link
                  href="/admin/settings"
                  className="group flex items-center justify-between gap-3 py-3 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink group-hover:text-stamp">SMTP 发信与 xmail 连接</p>
                    <p className="mt-0.5 text-xs text-ink-soft">
                      {overview
                        ? `SMTP ${overview.smtpEnabled ? "已启用" : "未配置"} · xmail ${overview.xmailEnabled ? "已配置" : "未配置"}`
                        : pendingStatus}
                    </p>
                  </div>
                  <Badge tone={overview?.smtpEnabled || overview?.xmailEnabled ? "seal" : "plain"}>
                    {!overview ? "—" : overview.smtpEnabled && overview.xmailEnabled
                      ? "全部就绪"
                      : overview.smtpEnabled || overview.xmailEnabled
                        ? "部分启用"
                        : "待配置"}
                  </Badge>
                </Link>

                <Link
                  href="/admin/keys"
                  className="group flex items-center justify-between gap-3 py-3 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink group-hover:text-stamp">JWKS 签名密钥</p>
                    <p className="mt-0.5 text-xs text-ink-soft">
                      RS256 非对称签名 · {stats ? `${stats.activeSigningKeys} 把可用密钥` : pendingStatus}
                    </p>
                  </div>
                  <Badge tone="seal" dot>
                    RS256
                  </Badge>
                </Link>
              </div>
            </section>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
