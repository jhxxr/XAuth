import { useEffect, useState } from "react";
import {
  api,
  errorMessage,
  type AssignedApp,
  type DeviceSession,
  type Grant,
  type MyMailbox,
  type Passkey,
  type TotpEntry,
  type User,
} from "../api";
import { useToast } from "../components/Dialog";
import { GuillocheBand, Rosette, seedFrom } from "../components/Guilloche";
import { Icon, type IconName } from "../components/Icon";
import { MailViewer } from "../components/MailViewer";
import { Stamp } from "../components/Pass";
import { AppShell } from "../components/Shell";
import { Badge, Button, Empty, Notice } from "../components/ui";
import { Link } from "../router";
import { displayName, formatDate, useSession } from "../session";
import { codeSecondsLeft, formatCode } from "../totp";
import { useTotpEntries } from "../useTotpEntries";

function deviceName(userAgent: string) {
  const browser = /Edg\//.test(userAgent)
    ? "Edge"
    : /Chrome\//.test(userAgent)
      ? "Chrome"
      : /Firefox\//.test(userAgent)
        ? "Firefox"
        : /Safari\//.test(userAgent)
          ? "Safari"
          : "浏览器";
  const os = /Windows/.test(userAgent)
    ? "Windows"
    : /Mac OS/.test(userAgent)
      ? "macOS"
      : /Android/.test(userAgent)
        ? "Android"
        : /iPhone|iPad/.test(userAgent)
          ? "iOS"
          : "未知系统";
  return `${browser} · ${os}`;
}

/** Wide 58-character MRZ lines tailored for the horizontal diplomatic pass. */
function wideMrz(name: string, id: string, role: string): [string, string] {
  const clean = (s: string) =>
    s
      .normalize("NFKD")
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "<")
      .replace(/^<+|<+$/g, "");
  const pad = (s: string) => (s + "<".repeat(58)).slice(0, 58);
  const digits = id.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const value = (ch: string) => (/\d/.test(ch) ? Number(ch) : ch.charCodeAt(0) - 55);
  const check = [...digits.slice(0, 16)].reduce((sum, ch, i) => sum + value(ch) * [7, 3, 1][i % 3], 0) % 10;
  return [
    pad(`P<XAU${role}<<${clean(name) || "HOLDER"}<<<<<<<<<<<<<<<<<<<<`),
    pad(`${digits.slice(0, 16)}${check}<<OIDC<1<0<<PKCE<S256<<SOVEREIGN<PASS`),
  ];
}

type DashboardApp = AssignedApp & { assigned: boolean; grant?: Grant };

/**
 * Tier 1: Sovereign Identity Pass with external applications on the right stub.
 */
function SovereignDossierHero({
  user,
  issuer,
  sessions,
  passkeys,
  apps,
  appsError,
  onReloadApps,
}: {
  user: User;
  issuer: string;
  sessions: DeviceSession[] | null;
  passkeys: Passkey[] | null;
  apps: DashboardApp[] | null;
  appsError: string;
  onReloadApps: () => void;
}) {
  const toast = useToast();
  const s = seedFrom(user.id);
  const name = displayName(user);
  const mark = name.slice(0, 1).toUpperCase();
  const mrzLines = wideMrz(user.email.split("@")[0], user.id, user.isAdmin ? "ADM" : "USR");
  const currentDevice = sessions?.find((d) => d.current) ?? sessions?.[0];
  const passkeyCount = passkeys?.length ?? 0;
  const serial = `XAU-${user.id.slice(0, 4).toUpperCase()}-${user.id.slice(-4).toUpperCase()}`;

  const revokeApp = async (row: Grant) => {
    if (!window.confirm(`撤销应用「${row.clientName}」的登录授权？这不会影响管理员分配。`)) return;
    try {
      await api.revokeGrant(row.clientId);
      toast("已撤销应用登录授权");
      onReloadApps();
    } catch (e) {
      toast(errorMessage(e));
    }
  };

  return (
    <article className="pass relative overflow-hidden">
      <div className="grid lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* Left: Main Diplomatic Pass */}
        <div className="flex min-w-0 flex-col justify-between">
          <header className="pass-header relative overflow-hidden px-6 pt-6 pb-5 sm:px-8">
            <GuillocheBand seed={s} className="pointer-events-none absolute inset-x-0 top-0 h-full w-full" />

            <div className="relative flex items-center justify-between gap-4">
              <div className="flex min-w-0 items-center gap-4 sm:gap-5">
                {user.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt=""
                    className="size-16 shrink-0 rounded-full border border-line object-cover ring-4 ring-paper/80 sm:size-[4.5rem]"
                  />
                ) : (
                  <Rosette seed={s} mark={mark} className="size-16 sm:size-[4.5rem]" />
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="eyebrow !text-stamp">IDENTITY CREDENTIAL · 身份通行证</span>
                    <span className="rounded border border-line-strong/80 bg-surface/80 px-1.5 py-0.5 font-mono text-[0.65rem] font-semibold tracking-wider text-ink-soft">
                      {serial}
                    </span>
                  </div>
                  <h2 className="display mt-1.5 truncate text-[1.5rem] leading-tight sm:text-[1.875rem]" title={name}>
                    {name}
                  </h2>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {user.emailVerified ? <Badge tone="seal" dot>邮箱已核验</Badge> : <Badge tone="void" dot>邮箱未验证</Badge>}
                    {user.isAdmin ? <Badge tone="ink">系统管理员 · ADMIN</Badge> : <Badge>正式成员 · MEMBER</Badge>}
                    {passkeyCount > 0 && <Badge tone="stamp">{passkeyCount} 把通行密钥</Badge>}
                  </div>
                </div>
              </div>

              <div className="hidden shrink-0 sm:block">
                <Stamp
                  tone={user.emailVerified ? "issued" : "void"}
                  label={user.emailVerified ? "已签发" : "待验证"}
                  detail={new URL(issuer).host.toUpperCase()}
                />
              </div>
            </div>
          </header>

          {/* 2x2 Cryptographic Data Matrix */}
          <dl className="grid border-t border-line bg-surface/65 sm:grid-cols-2">
            <div className="border-b border-line/80 px-6 py-4 sm:border-r sm:px-8">
              <dt className="eyebrow flex items-center justify-between">
                <span>01 / 电子邮箱</span>
                <Icon name="mail" className="size-3.5 text-ink-faint" />
              </dt>
              <dd className="mt-2 truncate font-mono text-[0.84375rem] font-semibold text-ink" title={user.email}>
                {user.email}
              </dd>
              <dd className="mt-1 text-xs text-ink-soft">
                {user.emailVerified ? "可用于找回密码与安全通知" : "请前往设置完成邮件验证"}
              </dd>
            </div>

            <div className="border-b border-line/80 px-6 py-4 sm:px-8">
              <dt className="eyebrow flex items-center justify-between">
                <span>02 / 认证凭证</span>
                <Icon name="fingerprint" className="size-3.5 text-ink-faint" />
              </dt>
              <dd className="mt-2 text-[0.90625rem] font-semibold text-ink">
                {passkeyCount > 0 ? `密码 + ${passkeyCount} 个通行密钥` : "仅密码认证"}
              </dd>
              <dd className="mt-1 text-xs text-ink-soft">
                <Link href="/settings" className="inline-flex items-center gap-1 font-medium text-stamp hover:underline">
                  {passkeyCount > 0 ? "管理密钥与密码" : "立即绑定通行密钥"}
                  <Icon name="chevron" className="size-3" />
                </Link>
              </dd>
            </div>

            <div className="border-b border-line/80 px-6 py-4 sm:border-r sm:border-b-0 sm:px-8">
              <dt className="eyebrow flex items-center justify-between">
                <span>03 / 当前终端</span>
                <span className="relative flex size-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-seal opacity-75" />
                  <span className="relative inline-flex size-2 rounded-full bg-seal" />
                </span>
              </dt>
              <dd className="mt-2 truncate text-[0.90625rem] font-semibold text-ink">
                {currentDevice ? deviceName(currentDevice.userAgent) : "当前浏览器会话"}
              </dd>
              <dd className="mt-1 truncate font-mono text-xs text-ink-soft">
                IP: {currentDevice?.ip || "本地环回"} · 共 {sessions?.length ?? 1} 台在线
              </dd>
            </div>

            <div className="px-6 py-4 sm:px-8">
              <dt className="eyebrow flex items-center justify-between">
                <span>04 / 签发与活跃</span>
                <Icon name="clock" className="size-3.5 text-ink-faint" />
              </dt>
              <dd className="mt-2 font-mono text-[0.875rem] font-semibold text-ink tabular-nums">
                {user.lastLoginAt ? formatDate(user.lastLoginAt) : formatDate(user.createdAt)}
              </dd>
              <dd className="mt-1 text-xs text-ink-soft tabular-nums">
                首次签发于 {formatDate(user.createdAt)}
              </dd>
            </div>
          </dl>

          {/* Bottom Machine Readable Zone */}
          <div
            aria-hidden="true"
            className="pass-mrz flex items-center justify-between gap-4 overflow-hidden border-t border-dashed border-line-strong px-6 py-2.5 font-mono text-[0.625rem] leading-[1.65] tracking-[0.12em] text-ink-soft/80 [font-stretch:75%] sm:px-8"
          >
            <div className="truncate whitespace-pre">
              {mrzLines[0]}
              {"\n"}
              {mrzLines[1]}
            </div>
            <div className="hidden shrink-0 text-right tracking-[0.15em] text-ink-faint md:block">
              <div>PKCE · S256</div>
              <div>JWKS · RS256</div>
            </div>
          </div>
        </div>

        {/* Right: Authorized External Apps Panel */}
        <div className="pass-stub relative flex flex-col justify-between border-t-[1.5px] border-dashed border-line-strong p-6 lg:border-t-0 lg:border-l-[1.5px]">
          {/* Top & Bottom Semicircular Punch Notches on Desktop */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-2.5 -left-2.5 hidden size-5 rounded-full border border-line bg-desk lg:block"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-2.5 -left-2.5 hidden size-5 rounded-full border border-line bg-desk lg:block"
          />

          <div className="flex flex-1 flex-col">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Icon name="apps" className="size-4 text-stamp" />
                <h3 className="text-sm font-semibold text-ink">外部应用</h3>
              </div>
              {apps && !appsError && <Badge tone="plain">{apps.length} 个</Badge>}
            </div>
            <p className="mt-1 text-xs text-ink-soft">管理员分配的应用和你的 OIDC 登录授权</p>

            <div className="mt-3.5 flex flex-1 flex-col justify-center">
              {appsError ? (
                <div className="text-center text-xs text-void" role="alert">
                  外部应用加载失败：{appsError}
                  <Button variant="ghost" size="sm" onClick={onReloadApps}>重试</Button>
                </div>
              ) : !apps ? (
                <p className="text-center text-xs text-ink-soft" role="status">正在加载外部应用…</p>
              ) : apps.length === 0 ? (
                <div className="rounded-xl border border-dashed border-line-strong bg-surface/60 px-3.5 py-5 text-center text-xs leading-5 text-ink-soft">
                  <Icon name="apps" className="mx-auto mb-1.5 size-4 text-ink-faint" />
                  当前没有分配的应用或登录授权。
                </div>
              ) : (
                <div className="max-h-52 divide-y divide-line/80 overflow-y-auto rounded-xl border border-line bg-surface/80 px-3">
                  {apps.map(({ clientId, clientName, assigned, grant }) => (
                    <div key={clientId} className="flex items-center justify-between gap-2 py-2.5">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-xs font-semibold text-ink" title={clientName}>{clientName}</span>
                          {assigned && <Badge tone="plain">管理员分配</Badge>}
                          {grant?.refresh && <Badge tone="stamp">保持登录</Badge>}
                        </div>
                        <p className="mt-0.5 text-[0.6875rem] text-ink-soft">
                          {grant ? `${grant.hasActiveTokens ? "最近使用" : "授权于"} ${formatDate(grant.lastUsed)}` : "尚未授予登录授权"}
                        </p>
                      </div>
                      {grant && (
                        <Button variant="ghost" size="sm" className="!h-7 shrink-0 !px-2 text-xs hover:text-void" onClick={() => revokeApp(grant)}>
                          撤销
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="mt-5 border-t border-dashed border-line-strong pt-4">
            <Link
              href="/settings"
              className="group flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-[0.8125rem] font-semibold text-primary-ink shadow-[inset_0_1px_0_rgb(255_255_255/0.16),0_1px_2px_rgb(10_14_30/0.25)] transition-all hover:bg-primary-hover active:translate-y-px"
            >
              <Icon name="settings" className="size-4 transition-transform duration-300 group-hover:rotate-45" />
              账户与安全设置
              <Icon name="chevron" className="size-3.5 opacity-75 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}

/**
 * Tier 2: 4-Column Numbered Tactile Command Deck
 */
export function CommandTile({
  index,
  href,
  icon,
  title,
  metric,
  metricLabel,
  description,
}: {
  index: string;
  href: string;
  icon: IconName;
  title: string;
  metric: string | number;
  metricLabel: string;
  description: string;
}) {
  return (
    <Link
      href={href}
      className="panel group relative flex flex-col justify-between overflow-hidden bg-paper p-5 transition-[border-color,box-shadow,transform] duration-150 hover:-translate-y-0.5 hover:border-stamp/45 hover:shadow-[var(--shadow-card-hover)]"
    >
      <div className="flex items-start justify-between gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-line bg-surface-subtle text-ink shadow-xs transition-colors duration-150 group-hover:border-stamp/25 group-hover:bg-stamp/[0.1] group-hover:text-stamp">
          <Icon name={icon} className="size-5" />
        </span>
        <span className="font-mono text-[0.6875rem] font-semibold tracking-widest text-ink-faint transition-colors group-hover:text-stamp/80">
          #{index}
        </span>
      </div>

      <div className="mt-4 flex items-baseline gap-2">
        <span className="display text-2xl leading-none text-ink tabular-nums transition-colors group-hover:text-stamp">
          {metric}
        </span>
        <span className="truncate text-xs font-medium text-ink-soft">{metricLabel}</span>
      </div>

      <div className="mt-3 border-t border-line/70 pt-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[0.9375rem] font-semibold text-ink transition-colors group-hover:text-stamp">{title}</span>
          <Icon
            name="chevron"
            className="size-4 shrink-0 text-ink-faint transition-all duration-150 group-hover:translate-x-0.5 group-hover:text-stamp"
          />
        </div>
        <p className="mt-1 line-clamp-2 text-xs leading-5 text-ink-soft">{description}</p>
      </div>
    </Link>
  );
}

/**
 * Live TOTP Vault Widget with ticking countdown progress bar and one-click copy.
 */
function LiveTotpVault({ entries, error }: { entries: TotpEntry[] | null; error: string }) {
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

  const visible = expanded ? entries : entries?.slice(0, 6);

  const copy = async (entry: TotpEntry) => {
    if (!entry.code || codeSecondsLeft(entry.validUntil ?? 0, Date.now()) === 0) return;
    try {
      await navigator.clipboard.writeText(entry.code);
      setCopiedId(entry.id);
      toast(`已复制「${entry.name}」验证码：${entry.code}`);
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
            <h2 className="text-[0.9375rem] font-semibold">实时动态密码保险箱 (TOTP)</h2>
            <p className="text-xs text-ink-soft">点击卡片即可一键复制动态验证码</p>
          </div>
        </div>
        <Link
          href="/totp"
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink shadow-xs transition-colors hover:border-stamp/40 hover:text-stamp"
        >
          全部验证器
          <Icon name="chevron" className="size-3.5" />
        </Link>
      </header>

      <div className="p-5 sm:p-6">
        {error && <div className="mb-3"><Notice>验证码刷新失败，正在重试。{error}</Notice></div>}
        {entries === null ? (
          !error && <p role="status" className="text-sm text-ink-soft">正在加载验证码…</p>
        ) : entries.length === 0 ? (
          <Empty icon="timer">
            尚未配置动态验证器。前往 <Link href="/totp" className="font-medium text-stamp underline underline-offset-2">验证器页面</Link> 添加私人或团队共享密钥。
          </Empty>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visible?.map((e) => {
              const isCopied = copiedId === e.id;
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
                    <Badge tone={e.shared ? "stamp" : "plain"}>{e.shared ? "共享" : "私人"}</Badge>
                  </div>
                  <div className="mt-2.5 flex w-full items-baseline justify-between gap-2">
                    <span className={`font-mono text-xl font-bold tracking-[0.14em] tabular-nums transition-colors ${low ? "text-void" : "text-ink group-hover:text-stamp"}`}>
                      {code ? formatCode(code) : "••• •••"}
                    </span>
                    <span className={`font-mono text-[0.6875rem] tabular-nums ${isCopied ? "text-seal" : low ? "text-void" : "text-ink-faint group-hover:text-stamp"}`}>
                      {!code ? "刷新中" : isCopied ? "✓ 已复制" : `${left}s`}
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
      {entries && entries.length > 6 && (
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

type DashboardMailbox = {
  provider: "outlook" | "xmail";
  address: string;
  assignedAt: string;
  remark?: string;
  status?: "active" | "disabled";
};

/**
 * Dedicated Mailbox & Verification Code Radar
 */
function MailboxRadar({
  mailboxes,
  error,
  activeBox,
  onSelectBox,
}: {
  mailboxes: DashboardMailbox[] | null;
  error: string;
  activeBox: { address: string; provider: "outlook" | "xmail" } | null;
  onSelectBox: (box: { address: string; provider: "outlook" | "xmail" } | null) => void;
}) {
  return (
    <section className="panel overflow-hidden">
      <header className="flex items-center justify-between gap-3 border-b border-line bg-surface-subtle/65 px-5 py-4 sm:px-6">
        <div className="flex items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-[10px] border border-stamp/20 bg-stamp/[0.07] text-stamp">
            <Icon name="inbox" className="size-[1.0625rem]" />
          </span>
          <div>
            <h2 className="text-[0.9375rem] font-semibold">专用收信箱与验证码雷达</h2>
            <p className="text-xs text-ink-soft">点击邮箱即可在页内直接展开收件箱并提取最新验证码</p>
          </div>
        </div>
        <Link
          href="/mail"
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink shadow-xs transition-colors hover:border-stamp/40 hover:text-stamp"
        >
          独立收件箱
          <Icon name="chevron" className="size-3.5" />
        </Link>
      </header>

      <div className="p-5 sm:p-6">
        {error && <p className="mb-3 text-sm text-void">{error}</p>}
        {activeBox ? (
          <MailViewer address={activeBox.address} provider={activeBox.provider} onBack={() => onSelectBox(null)} />
        ) : !mailboxes || mailboxes.length === 0 ? (
          <Empty icon="inbox">当前暂无分配给你的专用收信邮箱。</Empty>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {mailboxes.map((m) => {
              const disabled = m.status === "disabled";
              return (
                <button
                  type="button"
                  key={`${m.provider}:${m.address}`}
                  disabled={disabled}
                  onClick={() => onSelectBox({ address: m.address, provider: m.provider })}
                  className="group flex w-full items-center gap-3.5 rounded-xl border border-line bg-surface p-3.5 text-left shadow-xs transition-all hover:border-stamp/45 hover:shadow-[0_0_0_3px_var(--color-ring-stamp)] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-stamp/20 bg-stamp/[0.07] text-stamp">
                    <Icon name="mail" className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate font-mono text-[0.8125rem] font-semibold text-ink transition-colors group-hover:text-stamp">
                        {m.address}
                      </span>
                      {m.provider === "outlook" && <Badge tone="stamp">Outlook</Badge>}
                      {disabled && <Badge tone="void">已停用</Badge>}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-ink-soft">
                      {m.remark ? `${m.remark} · ` : ""}分配于 {formatDate(m.assignedAt)}
                    </span>
                  </span>
                  <Icon name="chevron" className="size-4 shrink-0 text-ink-faint transition-transform group-hover:translate-x-0.5 group-hover:text-stamp" />
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

/**
 * Interactive Active Terminals Manager
 */
function SecurityTerminals({
  sessions,
  onReload,
}: {
  sessions: DeviceSession[] | null;
  onReload: () => void;
}) {
  const toast = useToast();

  const revokeDevice = async (row: DeviceSession) => {
    if (!window.confirm(`退出设备「${deviceName(row.userAgent)}」？`)) return;
    try {
      await api.deleteSession(row.id);
      toast("已退出该设备");
      onReload();
    } catch (e) {
      toast(errorMessage(e));
    }
  };

  return (
    <section className="panel flex h-full flex-col overflow-hidden">
      <header className="flex items-center justify-between gap-3 border-b border-line bg-surface-subtle/65 px-5 py-4 sm:px-6">
        <div className="flex items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-[10px] border border-line bg-surface text-ink-soft shadow-xs">
            <Icon name="monitor" className="size-[1.0625rem]" />
          </span>
          <div>
            <h2 className="text-[0.9375rem] font-semibold">在线登录终端</h2>
            <p className="text-xs text-ink-soft">实时监控并管理你的活动会话</p>
          </div>
        </div>
        <Link href="/settings" className="shrink-0 text-xs font-medium text-stamp hover:underline">
          设置 →
        </Link>
      </header>

      <div className="flex-1 divide-y divide-line/80 px-5 py-2 sm:px-6">
        {!sessions || sessions.length === 0 ? (
          <div className="py-4">
            <Empty icon="monitor">暂无在线会话记录。</Empty>
          </div>
        ) : (
          sessions.slice(0, 4).map((row) => (
            <div key={row.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-medium text-ink">{deviceName(row.userAgent)}</span>
                  {row.current && <Badge tone="seal" dot>本机</Badge>}
                </div>
                <p className="mt-0.5 font-mono text-xs text-ink-soft tabular-nums">
                  {row.ip || "本地"} · {formatDate(row.lastSeen)}
                </p>
              </div>
              {!row.current && (
                <Button variant="ghost" size="sm" className="hover:text-void" onClick={() => revokeDevice(row)}>
                  下线
                </Button>
              )}
            </div>
          ))
        )}
      </div>
    </section>
  );
}

export function AccountPage() {
  const { session } = useSession();
  const user = session?.user;

  const [sessions, setSessions] = useState<DeviceSession[] | null>(null);
  const [passkeys, setPasskeys] = useState<Passkey[] | null>(null);
  const [apps, setApps] = useState<DashboardApp[] | null>(null);
  const [appsError, setAppsError] = useState("");
  const { rows: totp, error: totpError } = useTotpEntries(api.myTotp);

  // User mail state
  const [mailboxes, setMailboxes] = useState<DashboardMailbox[] | null>(null);
  const [mailError, setMailError] = useState("");
  const [activeBox, setActiveBox] = useState<{ address: string; provider: "outlook" | "xmail" } | null>(null);

  const loadApps = () => {
    setAppsError("");
    Promise.all([api.assignedApps(), api.grants()])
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

  const loadPersonal = () => {
    api.sessions().then((r) => setSessions(r.sessions)).catch(() => {});
    api.passkeys().then((r) => setPasskeys(r.passkeys)).catch(() => {});
  };

  useEffect(() => {
    if (!user) return;
    loadPersonal();
    loadApps();

    Promise.all([
      api.myOutlookMailboxes().catch(() => ({ mailboxes: [] })),
      api.mailStatus().catch(() => ({ configured: false })),
    ])
      .then(async ([outlookRes, st]) => {
        const list: DashboardMailbox[] = (outlookRes.mailboxes || []).map((m) => ({
          provider: "outlook" as const,
          address: m.address,
          assignedAt: m.assignedAt,
          remark: m.remark,
          status: m.status,
        }));
        if (st.configured) {
          const xmRes = await api.myMailboxes().catch(() => ({ mailboxes: [] as MyMailbox[] }));
          for (const m of xmRes.mailboxes || []) {
            list.push({
              provider: "xmail" as const,
              address: m.address,
              assignedAt: m.assignedAt,
            });
          }
        }
        setMailboxes(list);
      })
      .catch((e) => setMailError(errorMessage(e)));
  }, [user?.id]);

  if (!user) return null;

  const tiles = [
    {
      index: "01",
      href: "/settings",
      icon: "user" as IconName,
      title: "个人资料与授权",
      metric: apps && !appsError ? apps.length : "—",
      metricLabel: "个外部应用",
      description: "修改对外显示名称与管理 OIDC 应用授权",
    },
    {
      index: "02",
      href: "/settings",
      icon: "lock" as IconName,
      title: "登录与安全",
      metric: (passkeys?.length ?? 0) + 1,
      metricLabel: `种凭证 · ${sessions?.length ?? 1} 台在线`,
      description: "管理登录密码、生物识别通行密钥与会话",
    },
    {
      index: "03",
      href: "/mail",
      icon: "inbox" as IconName,
      title: "我的专用邮箱",
      metric: mailboxes ? mailboxes.length : "—",
      metricLabel: "个分配收件箱",
      description: "实时接收邮件并自动提取一次性登录验证码",
    },
    {
      index: "04",
      href: "/totp",
      icon: "timer" as IconName,
      title: "双因素验证器",
      metric: totp ? totp.length : "—",
      metricLabel: "枚动态验证码",
      description: "查看管理员分配的共享令牌或管理私人密钥",
    },
  ];

  return (
    <AppShell
      title={`你好，${displayName(user)}`}
      description="你的主权身份通行证、外部应用与实时认证控制台。"
    >
      <div className="space-y-6">
        {/* Tier 1: Perforated Diplomatic Pass + Authorized External Apps */}
        <SovereignDossierHero
          user={user}
          issuer={session.issuer}
          sessions={sessions}
          passkeys={passkeys}
          apps={apps}
          appsError={appsError}
          onReloadApps={loadApps}
        />

        {/* Tier 2: 4-Column Numbered Tactile Command Deck */}
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {tiles.map((t) => (
            <CommandTile key={t.index} {...t} />
          ))}
        </div>

        {/* Tier 3: Balanced Bento Workspace (expands mail reader to full width when open) */}
        <div className="grid gap-6 lg:grid-cols-12">
          <div className={activeBox ? "lg:col-span-12" : "lg:col-span-7"}>
            <MailboxRadar
              mailboxes={mailboxes}
              error={mailError}
              activeBox={activeBox}
              onSelectBox={setActiveBox}
            />
          </div>
          {!activeBox && (
            <div className="lg:col-span-5">
              <SecurityTerminals sessions={sessions} onReload={loadPersonal} />
            </div>
          )}
          <div className="lg:col-span-12">
            <LiveTotpVault entries={totp} error={totpError} />
          </div>
          {activeBox && (
            <div className="lg:col-span-12">
              <SecurityTerminals sessions={sessions} onReload={loadPersonal} />
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
