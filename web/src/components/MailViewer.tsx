import { useEffect, useRef, useState, useId } from "react";
import { ApiError, api, errorMessage, type EmailDetail, type EmailItem, type OutlookMethod, type VerificationCodeResult } from "../api";
import { queryChoice, updateQuery, useLocation } from "../router";
import { useToast } from "./Dialog";
import { Icon } from "./Icon";
import { Avatar, Badge, Button, IconTile, Notice, Segmented } from "./ui";

const timeFmt = new Intl.DateTimeFormat("zh-CN", {
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

function formatDate(sec: number) {
  if (!sec) return "";
  return timeFmt.format(new Date(sec * 1000));
}

const methodLabels: Record<string, string> = {
  graph: "Graph API",
  imap_new: "新版 IMAP (outlook.live.com)",
  imap_old: "旧版 IMAP (office365.com)",
};

/** The star is not part of the shared icon set; drawn here in the same Lucide style. */
function StarIcon({ filled, className = "size-4" }: { filled?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth={1.75} strokeLinejoin="round" aria-hidden="true" className={`shrink-0 ${className}`}>
      <path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z" />
    </svg>
  );
}

const starOn = "text-amber";

/** A copy button for a verification code, with a visible "copied" state. */
function CopyCode({ value }: { value: string }) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
      toast("无法自动复制，请手动复制验证码");
    }
  };
  return (
    <Button variant="secondary" size="sm" onClick={copy} aria-label="复制验证码" className={`min-w-24 ${copied ? "!border-seal/30 !text-seal" : ""}`}>
      <Icon name={copied ? "check" : "copy"} className="size-3.5" />
      {copied ? "已复制" : "复制"}
      <span aria-live="polite" className="sr-only">
        {copied ? "已复制" : ""}
      </span>
    </Button>
  );
}

type MailViewerProps = {
  address: string;
  provider?: "xmail" | "outlook";
  adminMode?: boolean;
  onBack?: () => void;
  autoRefreshSeconds?: number;
  showCleanup?: boolean;
  showAddress?: boolean;
};

type MailboxSummary = {
  stats?: { total: number; unread: number };
  services?: { name: string; loginUrl: string; note: string | null }[];
};

export function MailViewer({ address, provider = "xmail", adminMode = false, onBack, autoRefreshSeconds = 0, showCleanup = true, showAddress = true }: MailViewerProps) {
  const { query } = useLocation();
  const toast = useToast();
  const isOutlook = provider === "outlook";
  const [emails, setEmails] = useState<EmailItem[] | null>(null);
  const [summary, setSummary] = useState<MailboxSummary | null>(null);
  const [code, setCode] = useState<VerificationCodeResult | null>(null);
  const [codeLoading, setCodeLoading] = useState(false);
  const [selectedEmail, setSelectedEmail] = useState<EmailDetail | null>(null);
  const [search, setSearch] = useState("");
  const filterRead = queryChoice(query, "read", ["", "true", "false"]);
  const filterStarred = query.get("starred") === "1";
  const outlookMethod: OutlookMethod = queryChoice(query, "method", ["auto", "graph", "imap_new", "imap_old"]);
  const [usedMethod, setUsedMethod] = useState<string>("");
  const [error, setError] = useState("");
  const [refreshRequired, setRefreshRequired] = useState(false);
  const [loading, setLoading] = useState(false);
  const [cleaningUp, setCleaningUp] = useState(false);
  const searchId = useId();
  const readerRef = useRef<HTMLDivElement>(null);
  const refreshingRef = useRef(false);
  const listRequest = useRef(0);
  const emailRequestRef = useRef(0);

  const loadSummary = async () => {
    if (isOutlook) return;
    try {
      if (adminMode) {
        const res = await api.adminMail<{ stats: { total: number; unread: number }; services: { name: string; loginUrl: string; note: string | null }[] }>(
          "GET",
          `/mailboxes/${encodeURIComponent(address)}`,
        );
        setSummary({ stats: res.stats, services: res.services });
      } else {
        const res = await api.myMailbox(address);
        setSummary({ stats: res.stats, services: res.services });
      }
    } catch {
      // Non-critical
    }
  };

  const loadEmails = async () => {
    const request = ++listRequest.current;
    setLoading(true);
    setError("");
    setRefreshRequired(false);
    if (isOutlook) setSelectedEmail(null);
    try {
      if (isOutlook) {
        const res = adminMode
          ? await api.adminOutlookEmails(address, outlookMethod, 25)
          : await api.myOutlookEmails(address, outlookMethod, 25);
        if (request !== listRequest.current) return;
        const list = res.items || [];
        setEmails(list);
        setUsedMethod(res.method || "");
        setCode(res.latestCode && res.latestCode.code ? res.latestCode : null);
        setSummary({
          stats: {
            total: list.length,
            unread: list.filter((x) => !x.isRead).length,
          },
        });
      } else {
        const params = new URLSearchParams({ limit: "50" });
        if (search) params.set("q", search);
        if (filterRead) params.set("is_read", filterRead);
        if (filterStarred) params.set("is_starred", "true");
        const res = adminMode
          ? await api.adminMail<{ items: EmailItem[] }>("GET", `/mailboxes/${encodeURIComponent(address)}/emails?${params}`)
          : await api.myEmails(address, `?${params}`);
        if (request === listRequest.current) setEmails(res.items || []);
      }
    } catch (err) {
      if (request !== listRequest.current) return;
      setError(errorMessage(err));
      setRefreshRequired(isOutlook && err instanceof ApiError && err.code === "outlook_stale_message");
    } finally {
      if (request === listRequest.current) setLoading(false);
    }
  };

  const loadLatestCode = async () => {
    if (isOutlook) return;
    setCodeLoading(true);
    try {
      if (adminMode) {
        const res = await api.adminMail<VerificationCodeResult>(
          "GET",
          `/mailboxes/${encodeURIComponent(address)}/verification-code?seconds=600`,
        );
        setCode(res && res.code ? res : null);
      } else {
        const res = await api.myCode(address, 600);
        setCode(res && res.code ? res : null);
      }
    } catch {
      setCode(null);
    } finally {
      setCodeLoading(false);
    }
  };

  useEffect(() => {
    emailRequestRef.current++;
    setSelectedEmail(null);
    setEmails(null);
    void loadEmails();
  }, [address, provider, filterRead, filterStarred, outlookMethod]);

  useEffect(() => {
    void loadSummary();
    void loadLatestCode();
  }, [address, provider]);

  // Read the latest filters without restarting the timer while typing.
  const refreshRef = useRef<() => Promise<unknown>>(() => Promise.resolve());
  useEffect(() => {
    refreshRef.current = () => loading || codeLoading ? Promise.resolve() : Promise.all([loadEmails(), loadLatestCode(), loadSummary()]);
  });
  useEffect(() => {
    if (autoRefreshSeconds <= 0) return;
    let disposed = false;
    const timer = window.setInterval(() => {
      if (disposed || document.visibilityState !== "visible" || refreshingRef.current) return;
      refreshingRef.current = true;
      void refreshRef.current().finally(() => { refreshingRef.current = false; });
    }, autoRefreshSeconds * 1000);
    return () => { disposed = true; window.clearInterval(timer); };
  }, [autoRefreshSeconds]);

  // On narrow layouts the reader replaces the list; bring its top into view.
  useEffect(() => {
    const el = readerRef.current;
    if (selectedEmail && el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: "start" });
  }, [selectedEmail?.id]);

  const deleteEmail = async (id: string) => {
    if (isOutlook || !adminMode) return;
    if (!window.confirm("确定删除这封邮件？")) return;
    try {
      await api.adminMail("DELETE", `/emails/${encodeURIComponent(id)}`);
      setEmails((prev) => prev?.filter((x) => x.id !== id) ?? null);
      setSelectedEmail((current) => current?.id === id ? null : current);
      void loadSummary();
      toast("邮件已删除");
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const cleanupEmails = async () => {
    if (isOutlook) return;
    const daysStr = window.prompt("清理多少天前的旧邮件（星标邮件不会被删除）：", "30");
    if (!daysStr) return;
    const days = parseInt(daysStr, 10);
    if (isNaN(days) || days < 0) return;
    setCleaningUp(true);
    try {
      const res = await api.adminMail<{ deleted: number; days: number }>("POST", "/emails/cleanup", { days });
      toast(`已清理 ${res.deleted} 封旧邮件`);
      void loadEmails();
      void loadSummary();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setCleaningUp(false);
    }
  };

  const viewEmail = async (item: EmailItem) => {
    const request = ++emailRequestRef.current;
    setError("");
    setRefreshRequired(false);
    setSelectedEmail(null);
    try {
      if (isOutlook) {
        const res = adminMode
          ? await api.adminOutlookEmail(address, item.id, outlookMethod)
          : await api.myOutlookEmail(address, item.id, outlookMethod);
        if (request !== emailRequestRef.current) return;
        setSelectedEmail(res.email);
        setEmails((prev) => prev?.map((e) => (e.id === item.id ? { ...e, isRead: true } : e)) ?? null);
      } else if (adminMode) {
        const res = await api.adminMail<{ email: EmailDetail }>("GET", `/emails/${item.id}`);
        if (request !== emailRequestRef.current) return;
        setSelectedEmail(res.email);
        if (!item.isRead) {
          await api.adminMail("POST", `/emails/${item.id}/read`);
          setEmails((prev) => prev?.map((e) => (e.id === item.id ? { ...e, isRead: true } : e)) ?? null);
        }
      } else {
        const res = await api.myEmail(item.id);
        if (request !== emailRequestRef.current) return;
        setSelectedEmail(res.email);
        if (!item.isRead) {
          await api.markEmailRead(item.id);
          setEmails((prev) => prev?.map((e) => (e.id === item.id ? { ...e, isRead: true } : e)) ?? null);
        }
      }
    } catch (err) {
      if (request !== emailRequestRef.current) return;
      setError(errorMessage(err));
      setRefreshRequired(isOutlook && err instanceof ApiError && err.code === "outlook_stale_message");
    }
  };

  const toggleStar = async (item: Pick<EmailItem, "id" | "isStarred">) => {
    if (isOutlook) return;
    try {
      const nextStar = !item.isStarred;
      if (adminMode) {
        await api.adminMail("POST", `/emails/${item.id}/star`, { isStarred: nextStar });
      } else {
        await api.toggleEmailStar(item.id, nextStar);
      }
      setEmails((prev) => prev?.flatMap((x) => {
        if (x.id !== item.id) return [x];
        return filterStarred && !nextStar ? [] : [{ ...x, isStarred: nextStar }];
      }) ?? null);
      setSelectedEmail((current) => current?.id === item.id ? { ...current, isStarred: nextStar } : current);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const visibleEmails =
    isOutlook && search.trim()
      ? emails?.filter((item) => {
          const kw = search.trim().toLowerCase();
          return (
            (item.subject || "").toLowerCase().includes(kw) ||
            item.from.toLowerCase().includes(kw) ||
            (item.fromName || "").toLowerCase().includes(kw) ||
            item.preview.toLowerCase().includes(kw)
          );
        }) ?? null
      : emails;

  // On phones the message replaces the list, including its toolbar.
  const listOnly = selectedEmail ? "hidden @3xl:block" : "";
  return (
    <div className="@container space-y-4">
      {/* Top Bar */}
      <div className={listOnly}>
        {onBack && (
          <Button variant="ghost" size="sm" onClick={onBack} className="mb-3 -ml-2.5">
            <Icon name="back" className="size-4" />
            返回列表
          </Button>
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <div className={`flex min-w-0 flex-1 items-center gap-3 ${showAddress ? "basis-64" : ""}`}>
            {showAddress && <IconTile name="inbox" tone="stamp" />}
            <div className="min-w-0">
              {showAddress && <div className="flex flex-wrap items-center gap-2">
                <p className="text-base font-semibold text-ink [overflow-wrap:anywhere]" title={address}>
                  {address}
                </p>
                {isOutlook && <span className="text-sm text-ink-soft">Outlook</span>}
                {isOutlook && usedMethod && <span className="text-[0.8125rem] text-ink-soft">{methodLabels[usedMethod] ?? usedMethod}</span>}
              </div>}
              {summary?.stats && (
                <div className="flex flex-wrap items-center gap-3 text-[0.8125rem] text-ink-soft">
                  <span>{isOutlook ? "最近" : "共"} {summary.stats.total} 封</span>
                  {summary.stats.unread > 0 && <Badge tone="stamp">{summary.stats.unread} 封未读</Badge>}
                </div>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {adminMode && !isOutlook && showCleanup && (
              <Button variant="ghost" size="sm" className="hover:text-void" onClick={() => void cleanupEmails()} busy={cleaningUp}>
                <Icon name="trash" className="size-3.5" />
                清理旧邮件
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                void loadEmails();
                void loadLatestCode();
                void loadSummary();
              }}
              busy={loading}
            >
              <Icon name="refresh" className="size-3.5" />
              刷新收件箱
            </Button>
          </div>
        </div>

        {/* Attached Services Quick Links */}
        {summary?.services && summary.services.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="field-label mr-1">快捷服务入口</span>
            {summary.services.map((sv, idx) => (
              <a
                key={idx}
                href={sv.loginUrl}
                target="_blank"
                rel="noreferrer"
                title={sv.note || sv.loginUrl}
                className="group inline-flex h-7 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-[0.8125rem] font-medium text-ink shadow-xs transition-colors hover:border-stamp/35 hover:text-stamp"
              >
                <Icon name="link" className="size-3.5 text-ink-faint transition-colors group-hover:text-stamp" />
                <span>{sv.name}</span>
                <span aria-hidden="true" className="text-[0.6875rem] text-ink-faint">
                  ↗
                </span>
              </a>
            ))}
          </div>
        )}
      </div>

      {error && (
        <div className="space-y-2">
          <Notice>{error}</Notice>
          {refreshRequired && (
            <Button variant="secondary" size="sm" busy={loading} onClick={() => void loadEmails()}>
              刷新收件箱后重新打开
            </Button>
          )}
        </div>
      )}

      {/* Latest verification code banner */}
      {code?.code && (!selectedEmail || !code.emailId || code.emailId !== selectedEmail.id) ? (
        <div className={`${listOnly} rounded-xl bg-stamp/[0.07] p-4 sm:px-5`}>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <span aria-hidden="true" className="hidden size-11 shrink-0 place-items-center rounded-xl border border-stamp/20 bg-surface text-stamp shadow-xs @md:grid">
              <Icon name="shield" className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="field-label !text-stamp">最新收到的验证码</p>
              <p className="mt-1.5 font-mono text-[clamp(1.125rem,6.5cqw,1.75rem)] leading-none font-semibold tracking-[0.1em] text-stamp tabular-nums">{code.code}</p>
              <p className="mt-2 truncate text-xs text-ink-soft">
                {code.from && <span className="mr-3">来自 {code.fromName || code.from}</span>}{formatDate(code.receivedAt || 0)}
              </p>
            </div>
            <CopyCode value={code.code} />
          </div>
        </div>
      ) : null}

      <div className="panel overflow-hidden">
        {/* Filters */}
        <div className={`${selectedEmail ? "hidden @3xl:flex" : "flex"} flex-wrap items-center gap-2 border-b border-line bg-surface-subtle/65 px-3 py-2.5 sm:px-4`}>
          <div className="relative min-w-0 flex-1 basis-56">
            <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-faint" />
            <input
              id={searchId}
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !isOutlook) void loadEmails();
              }}
              placeholder="搜索主题或发件人"
              aria-label="搜索邮件"
              className={`field !h-10 !pl-9 text-sm ${isOutlook ? "" : "!pr-16"}`}
            />
            {!isOutlook && (
              <button
                type="button"
                onClick={() => void loadEmails()}
                className="absolute top-1/2 right-1 h-7 -translate-y-1/2 rounded-md px-2.5 text-[0.8125rem] font-medium text-ink-soft transition-colors hover:bg-ink/[0.06] hover:text-ink"
              >
                搜索
              </button>
            )}
          </div>
          <div className="flex max-w-full flex-wrap items-center gap-2 [&>[role=group]]:w-auto">
            {isOutlook ? (
              <Segmented
                label="Outlook 取信方式"
                options={[
                  ["auto", "自动"],
                  ["graph", "Graph API"],
                  ["imap_new", "新版 IMAP"],
                  ["imap_old", "旧版 IMAP"],
                ]}
                value={outlookMethod}
                onChange={(value) => updateQuery({ method: value === "auto" ? "" : value }, true)}
              />
            ) : (
              <>
                <Segmented
                  label="读取状态"
                  options={[
                    ["", "全部"],
                    ["false", "未读"],
                    ["true", "已读"],
                  ]}
                  value={filterRead}
                  onChange={(read) => updateQuery({ read }, true)}
                />
                <button
                  type="button"
                  aria-pressed={filterStarred}
                  onClick={() => updateQuery({ starred: filterStarred ? "" : "1" }, true)}
                  className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-[10px] border px-3 text-[0.8125rem] font-medium transition-colors ${
                    filterStarred ? "border-amber/35 bg-amber/[0.1] text-amber" : "border-line bg-surface text-ink-soft hover:text-ink"
                  }`}
                >
                  <StarIcon filled={filterStarred} className={`size-3.5 ${filterStarred ? starOn : ""}`} />
                  仅星标
                </button>
              </>
            )}
          </div>
        </div>

        <div className="@3xl:grid @3xl:h-[640px] @3xl:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
          {/* Email List */}
          <div className={`min-h-0 @3xl:overflow-y-auto @3xl:border-r @3xl:border-line ${selectedEmail ? "hidden @3xl:block" : ""}`}>
            {visibleEmails === null && !error && (
              <ul aria-hidden="true" className="divide-y divide-line/70">
                {[0, 1, 2, 3].map((i) => (
                  <li key={i} className="flex gap-3 px-5 py-4">
                    <span className="size-7 shrink-0 rounded-full bg-ink/[0.06]" />
                    <span className="flex-1 space-y-2">
                      <span className="block h-3 w-1/3 rounded bg-ink/[0.06]" />
                      <span className="block h-3 w-3/4 rounded bg-ink/[0.06]" />
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {!loading && !error && visibleEmails?.length === 0 && (
              <div className="flex flex-col items-center px-6 py-14 text-center">
                <span aria-hidden="true" className="grid size-11 place-items-center rounded-xl border border-dashed border-line-strong text-ink-faint">
                  <Icon name="inbox" className="size-5" />
                </span>
                <p className="mt-3 text-[0.8125rem] text-ink-soft">{search || filterRead || filterStarred ? "没有匹配的邮件，请调整筛选条件。" : "暂无邮件。"}</p>
              </div>
            )}
            <ul className="divide-y divide-line/70">
              {visibleEmails?.map((item) => {
                const active = selectedEmail?.id === item.id;
                const sender = item.fromName || item.from;
                return (
                  <li
                    key={item.id}
                    data-mail-item
                    className={`group relative transition-colors ${
                      active
                        ? "bg-stamp/[0.12]"
                        : !item.isRead
                          ? "bg-surface hover:bg-surface-hover/60"
                          : "hover:bg-surface-hover/50"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => void viewEmail(item)}
                      aria-current={active ? "true" : undefined}
                      className="flex w-full items-start gap-3 py-3.5 pr-4 pl-5 text-left focus-visible:outline-offset-[-2px]"
                    >
                      {/* Unread indicator */}
                      <span
                        className={`absolute top-[1.375rem] left-2 size-1.5 rounded-full ${!item.isRead ? "bg-stamp" : "bg-transparent"}`}
                        title={!item.isRead ? "未读" : "已读"}
                      />
                      {!item.isRead && <span className="sr-only">未读</span>}
                      <Avatar text={sender} size="sm" tone={!item.isRead ? "ink" : "plain"} />

                      {/* Content */}
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline gap-2">
                          <span
                            className={`min-w-0 flex-1 truncate text-[0.8125rem] ${!item.isRead ? "font-semibold text-ink" : "font-medium text-ink-soft"}`}
                            title={item.fromName ? `${item.fromName} <${item.from}>` : item.from}
                          >
                            {sender}
                          </span>
                          <span className="shrink-0 text-[0.71875rem] text-ink-faint tabular-nums">{formatDate(item.createdAt)}</span>
                        </span>
                        <span className={`mt-0.5 block truncate text-sm ${!item.isRead ? "font-semibold text-ink" : "text-ink"}`}>{item.subject || "（无主题）"}</span>
                        <span className={`mt-1 flex min-w-0 items-center gap-2 ${adminMode && !isOutlook ? "pr-14" : !isOutlook ? "pr-7" : ""}`}>
                          {item.verificationCode && (
                            <span className="shrink-0 rounded-md border border-stamp/20 bg-stamp/[0.07] px-1.5 py-px font-mono text-[0.6875rem] font-semibold text-stamp">
                              <span className="sr-only">验证码: </span>
                              {item.verificationCode}
                            </span>
                          )}
                          <span className="truncate text-xs text-ink-faint">{item.preview}</span>
                        </span>
                      </span>
                    </button>

                    {!isOutlook && (
                      <div className="absolute right-2.5 bottom-2 flex items-center">
                        {/* Admin Delete button */}
                        {adminMode && (
                          <button
                            type="button"
                            onClick={() => void deleteEmail(item.id)}
                            className="grid size-7 place-items-center rounded-md text-ink-faint hover:bg-void/[0.06] hover:text-void"
                            title="删除邮件"
                            aria-label="删除邮件"
                          >
                            <Icon name="trash" className="size-3.5" />
                          </button>
                        )}
                        {/* Star toggle */}
                        <button
                          type="button"
                          onClick={() => void toggleStar(item)}
                          className={`grid size-7 place-items-center rounded-md transition-colors hover:bg-ink/[0.05] ${item.isStarred ? starOn : "text-ink-faint hover:text-amber"}`}
                          aria-label={item.isStarred ? "取消星标" : "标记星标"}
                          aria-pressed={item.isStarred}
                        >
                          <StarIcon filled={item.isStarred} className="size-3.5" />
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Email Reader (an inline pane; replaces the list on narrow layouts) */}
          <div ref={readerRef} className={`min-h-0 min-w-0 scroll-mt-20 @3xl:overflow-y-auto ${selectedEmail ? "" : "hidden @3xl:flex"}`}>
            {selectedEmail ? (
              <EmailReader
                key={selectedEmail.id}
                address={address}
                provider={provider}
                email={selectedEmail}
                adminMode={adminMode}
                onClose={() => { emailRequestRef.current++; setSelectedEmail(null); }}
                onDelete={!isOutlook && adminMode ? () => void deleteEmail(selectedEmail.id) : undefined}
                onToggleStar={!isOutlook ? () => void toggleStar(selectedEmail) : undefined}
              />
            ) : (
              !!visibleEmails?.length && <p className="m-auto p-6 text-sm text-ink-soft">选择邮件查看内容</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function EmailReader({
  address,
  provider,
  email,
  adminMode,
  onClose,
  onDelete,
  onToggleStar,
}: {
  address: string;
  provider: "xmail" | "outlook";
  email: EmailDetail;
  adminMode: boolean;
  onClose: () => void;
  onDelete?: () => void;
  onToggleStar?: () => void;
}) {
  const [viewHtml, setViewHtml] = useState(email.hasHtml);
  const methodParam = email.method ? `?method=${encodeURIComponent(email.method)}` : "";
  const htmlSrc =
    provider === "outlook"
      ? adminMode
        ? `/api/admin/outlook/mailboxes/${encodeURIComponent(address)}/emails/${encodeURIComponent(email.id)}/html${methodParam}`
        : `/api/outlook/mailboxes/${encodeURIComponent(address)}/emails/${encodeURIComponent(email.id)}/html${methodParam}`
      : adminMode
        ? `/api/admin/mail-html/${email.id}`
        : `/api/mail/emails/${email.id}/html`;
  const sender = email.fromName || email.from;
  const iconBtn = "grid size-8 place-items-center rounded-lg transition-colors";

  return (
    <article aria-label={email.subject || "（无主题）"} className="flex w-full flex-col">
      {/* Back to the list on narrow layouts, where the reader replaces it. */}
      <div className="border-b border-line bg-surface-subtle/65 px-2.5 py-2 @3xl:hidden">
        <Button variant="ghost" size="sm" onClick={onClose}>
          <Icon name="back" className="size-4" />
          返回收件箱
        </Button>
      </div>

      {/* Header */}
      <header className="border-b border-line px-5 pt-5 pb-4 sm:px-6">
        <div className="flex items-start gap-3">
          <h3 className="min-w-0 flex-1 text-[1.0625rem] leading-snug font-semibold tracking-tight break-words sm:text-lg">{email.subject || "（无主题）"}</h3>
          <div className="-mt-1 -mr-2 flex shrink-0 items-center gap-0.5">
            {onToggleStar && (
              <button
                type="button"
                onClick={onToggleStar}
                className={`${iconBtn} hover:bg-ink/[0.05] ${email.isStarred ? starOn : "text-ink-soft hover:text-amber"}`}
                title={email.isStarred ? "取消星标" : "标记星标"}
                aria-label={email.isStarred ? "取消星标" : "标记星标"}
                aria-pressed={email.isStarred}
              >
                <StarIcon filled={email.isStarred} />
              </button>
            )}
            {adminMode && onDelete && (
              <button type="button" onClick={onDelete} className={`${iconBtn} text-ink-soft hover:bg-void/[0.06] hover:text-void`} title="永久删除此邮件" aria-label="删除邮件">
                <Icon name="trash" className="size-4" />
              </button>
            )}
            <button type="button" onClick={onClose} className={`${iconBtn} hidden text-ink-soft hover:bg-ink/[0.06] hover:text-ink @3xl:grid`} title="关闭" aria-label="关闭">
              <Icon name="x" className="size-4" />
            </button>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Avatar text={sender} />
          <dl className="min-w-0 flex-1 basis-44 text-[0.8125rem] leading-5">
            <div className="flex min-w-0 items-baseline">
              <dt className="sr-only">发件人：</dt>
              <dd className="min-w-0 [overflow-wrap:anywhere]">
                <span className="font-semibold text-ink">{sender}</span>
                {email.fromName && <span className="block text-xs text-ink-soft">&lt;{email.from}&gt;</span>}
              </dd>
            </div>
            <div className="flex min-w-0 items-baseline gap-1 text-ink-soft">
              <dt className="shrink-0">收件人：</dt>
              <dd className="min-w-0 text-xs [overflow-wrap:anywhere]">{email.to || email.mailbox}</dd>
            </div>
          </dl>
          <p className="ml-auto shrink-0 self-start text-xs text-ink-faint tabular-nums">
            <span className="sr-only">时间：</span>
            {formatDate(email.createdAt)}
          </p>
        </div>
      </header>

      {/* Verification code highlight banner if detected */}
      {email.verificationCode && (
        <div className="mx-5 mt-5 flex flex-wrap items-center gap-x-4 gap-y-2.5 rounded-xl border border-stamp/25 bg-stamp/[0.05] px-4 py-3 sm:mx-6">
          <div className="min-w-0 flex-1">
            <p className="field-label !text-stamp">提取到验证码</p>
            <p className="mt-1.5 font-mono text-[clamp(1rem,5cqw,1.5rem)] leading-none font-semibold tracking-[0.08em] text-stamp tabular-nums">{email.verificationCode}</p>
          </div>
          <CopyCode value={email.verificationCode} />
        </div>
      )}

      {/* Body View Mode Selector */}
      {email.hasHtml && (
        <div className="px-5 pt-5 sm:px-6">
          <Segmented
            label="正文显示方式"
            options={[
              ["html", "富文本"],
              ["text", "纯文本"],
            ]}
            value={viewHtml ? "html" : "text"}
            onChange={(v) => setViewHtml(v === "html")}
          />
        </div>
      )}

      {/* Body Content */}
      <div className="flex-1 px-5 py-5 sm:px-6">
        {viewHtml && email.hasHtml ? (
          <iframe
            src={htmlSrc}
            title="邮件富文本预览"
            className="h-[460px] w-full rounded-xl border border-line bg-white shadow-xs"
            sandbox="allow-popups allow-popups-to-escape-sandbox"
          />
        ) : (
          <div className="text-sm leading-7 break-words whitespace-pre-wrap text-ink selection:bg-stamp/20">{email.text || email.preview || "（正文为空）"}</div>
        )}
      </div>
    </article>
  );
}
