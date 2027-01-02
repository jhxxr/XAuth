import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { TotpEntry } from "../api";
import { Countdown, IssuerIcon } from "../components/Authenticator";
import { Icon } from "../components/Icon";
import { useToast } from "../components/Dialog";
import { codeDeadline, codeSecondsLeft, formatCode } from "../totp";

export function TotpCard({
  entry,
  onEdit,
  onDelete,
  footer,
}: {
  entry: TotpEntry;
  onEdit?: () => void;
  onDelete?: () => void;
  /** Extra line at the bottom, e.g. who the entry is assigned to. */
  footer?: ReactNode;
}) {
  const toast = useToast();
  const period = entry.period || 30;
  const deadline = useMemo(() => entry.validUntil ?? codeDeadline(entry, Date.now()), [entry]);
  const [now, setNow] = useState(Date.now);
  const left = Math.min(period, codeSecondsLeft(deadline, now));
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(timer);
  }, []);

  const copy = async () => {
    if (!entry.code || codeSecondsLeft(deadline, Date.now()) === 0) return;
    try {
      await navigator.clipboard.writeText(entry.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
      toast("无法自动复制，请手动复制验证码");
    }
  };

  const low = left <= 5;
  const meta = [entry.issuer, entry.accountName].filter((value) => value && value !== entry.name);
  return (
    <article className="panel @container flex min-w-0 flex-col">
      <div className="flex items-start gap-2.5 px-4 pt-5">
        <IssuerIcon issuer={entry.issuer || entry.name} />
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold [overflow-wrap:anywhere]">{entry.name}</h2>
          {meta.length > 0 && <p className="mt-0.5 flex flex-wrap gap-x-2 text-[0.8125rem] text-ink-soft [overflow-wrap:anywhere]">
            {meta.map((value, i) => <span key={i}>{value}</span>)}
          </p>}
        </div>
        {(onEdit || onDelete) && (
          <div className="-mt-1 -mr-2 flex shrink-0 gap-0.5">
            {onEdit && (
              <button type="button" onClick={onEdit} aria-label={`编辑 ${entry.name}`} title="编辑" className="grid size-8 place-items-center rounded-lg text-ink-soft hover:bg-ink/[0.06] hover:text-ink">
                <Icon name="edit" className="size-4" />
              </button>
            )}
            {onDelete && (
              <button type="button" onClick={onDelete} aria-label={`删除 ${entry.name}`} title="删除" className="grid size-8 place-items-center rounded-lg text-ink-soft hover:bg-void/[0.07] hover:text-void">
                <Icon name="trash" className="size-4" />
              </button>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-1.5 px-4 pt-4 pb-5">
        <button
          type="button"
          onClick={copy}
          disabled={!entry.code || left === 0}
          aria-label={left > 0 ? `复制验证码 ${entry.code ?? ""}` : "验证码已过期，等待刷新"}
          className="-ml-2 flex min-w-0 items-center gap-1.5 rounded-xl px-2 py-1 text-left transition-colors hover:bg-stamp/[0.07] disabled:cursor-default disabled:hover:bg-transparent"
        >
          <span className={`font-mono leading-none font-medium whitespace-nowrap tabular-nums transition-colors ${entry.digits > 6 ? "text-[clamp(1.05rem,6.6cqw,1.5rem)] tracking-[0.025em]" : "text-[clamp(1.25rem,7.9cqw,1.875rem)] tracking-[0.07em]"} ${low ? "text-void" : "text-ink"}`}>
            {entry.code && left > 0 ? formatCode(entry.code) : "··· ···"}
          </span>
          {entry.code && left > 0 && (
            <span className={`flex items-center gap-1 text-[0.75rem] font-medium transition-opacity ${copied ? "text-seal opacity-100" : "text-ink-soft"}`}>
              <Icon name={copied ? "check" : "copy"} className="size-3.5" />
              <span aria-live="polite" className="sr-only @[22rem]:not-sr-only @[22rem]:min-w-10">{copied ? "已复制" : "复制"}</span>
            </span>
          )}
        </button>
        <Countdown left={left} period={period} />
      </div>

      {left === 0 && <p role="status" className="px-5 pb-3 text-[0.8125rem] text-ink-soft">验证码已过期，正在刷新…</p>}

      {(entry.note || footer) && (
        <div className="mt-auto space-y-1 rounded-b-[calc(var(--panel-radius)-2px)] border-t border-line bg-surface-subtle/75 px-5 py-3 text-[0.8125rem] text-ink-soft">
          {entry.note && <p className="truncate" title={entry.note}>{entry.note}</p>}
          {footer}
        </div>
      )}
    </article>
  );
}
