import { useEffect, useState, type ReactNode } from "react";
import type { TotpEntry } from "../api";
import { Link } from "../router";
import { codeSecondsLeft, formatCode } from "../totp";
import { Countdown, IssuerIcon } from "./Authenticator";
import { useToast } from "./Dialog";
import { Icon } from "./Icon";
import { Notice } from "./ui";
import "./dashboard.css";

export function PanelTitle({ title, href, action, children }: { title: string; href: string; action?: string; children?: ReactNode }) {
  return (
    <header className="panel-title">
      <h2>{title}</h2>
      {children}
      {action && <Link href={href} className="panel-link">{action}<Icon name="chevron" className="size-3.5" /></Link>}
    </header>
  );
}

type CodesProps = {
  entries: TotpEntry[] | null;
  error: string;
  clockWarning: string;
  admin?: boolean;
};

export function CodePanel({ entries, error, clockWarning, admin = false }: CodesProps) {
  const toast = useToast();
  const [hidden, setHidden] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now);
  const active = !!entries?.length;
  const limit = admin ? 4 : 3;

  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, [active]);

  const copy = async (entry: TotpEntry) => {
    if (!entry.code || codeSecondsLeft(entry.validUntil ?? 0, Date.now()) === 0) return;
    try {
      await navigator.clipboard.writeText(entry.code);
      setCopied(entry.id);
      toast("验证码已复制");
      setTimeout(() => setCopied((id) => id === entry.id ? null : id), 1500);
    } catch {
      toast("复制失败，请手动复制验证码");
    }
  };

  return (
    <section className="panel dashboard-panel code-panel">
      <PanelTitle title={admin ? "共享验证器" : "动态验证码"} href={admin ? "/admin/totp" : "/totp"} action={active || !entries ? (admin ? "管理" : "验证器") : undefined}>
        {active && (
          <button type="button" className="toggle-codes" aria-label={hidden ? "显示验证码" : "隐藏验证码"}
            onClick={() => setHidden(!hidden)} title={hidden ? "显示验证码" : "隐藏验证码"}>
            <Icon name={hidden ? "eyeOff" : "eye"} className="size-[1.125rem]" />
          </button>
        )}
      </PanelTitle>
      {error && <Notice>验证码刷新失败，正在重试。{error}</Notice>}
      {clockWarning && <Notice>{clockWarning}</Notice>}
      {!entries && !error && <p role="status" className="text-sm text-ink-soft">正在加载验证码…</p>}
      {!error && entries?.length === 0 && (
        <div className="empty-codes">
          <p className="text-sm text-ink-soft">{admin ? "暂无共享验证器" : "暂无动态验证码"}</p>
          <Link href={admin ? "/admin/totp" : "/totp"} className="space-switch"><Icon name="plus" />添加验证器</Link>
        </div>
      )}
      {active && (
        <div className={admin ? "code-list team-codes" : "code-list"}>
          {entries?.slice(0, expanded ? undefined : limit).map((entry) => {
            const period = entry.period || 30;
            const left = Math.min(period, codeSecondsLeft(entry.validUntil ?? 0, now));
            const code = left > 0 ? entry.code : undefined;
            const name = entry.issuer && entry.name === `${entry.issuer} (${entry.accountName})` ? entry.issuer : entry.name;
            const detail = admin
              ? `已授权 ${entry.userIds?.length ?? 0} 人`
              : [entry.shared ? "共享" : "", entry.accountName || (entry.issuer !== name ? entry.issuer : "")].filter(Boolean).join(" ") || "私人";
            return (
              <button key={entry.id} type="button" className="code-row" disabled={!code} onClick={() => copy(entry)}
                title={`${name} ${detail}`}>
                <IssuerIcon issuer={entry.issuer || name} />
                <span className="min-w-0 flex-1 text-left">
                  <strong className="block truncate font-semibold">{name}</strong>
                  <span className="block truncate text-xs text-ink-soft">{detail}</span>
                </span>
                <span className="sr-only">{code ? "复制验证码" : "等待刷新"}</span>
                <span className={`code-value ${left <= 5 ? "text-void" : ""}`}>
                  {code && !hidden ? formatCode(code) : "••• •••"}
                </span>
                <Countdown left={left} period={period} />
                <Icon name={copied === entry.id ? "check" : "copy"} className="size-[1.125rem]" />
              </button>
            );
          })}
        </div>
      )}
      {entries && entries.length > limit && (
        <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}
          className="mt-3 w-full rounded-xl py-2 text-sm font-medium hover:bg-surface-hover">
          {expanded ? "收起" : `展开全部 ${entries.length} 个`}
        </button>
      )}
    </section>
  );
}
