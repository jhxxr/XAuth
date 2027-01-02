import { useState } from "react";
import { useMailboxes, type UnifiedMailbox } from "../useMailboxes";
import { Icon } from "../components/Icon";
import { MailViewer } from "../components/MailViewer";
import { AppShell } from "../components/Shell";
import { Badge, EmptyState, Notice } from "../components/ui";
import { useSession } from "../session";

export function UserMailPage() {
  const { session } = useSession();
  const { mailboxes, error } = useMailboxes(session?.user?.id);
  const [selected, setSelected] = useState<UnifiedMailbox | null>();
  const enabled = mailboxes?.filter((m) => m.status !== "disabled");
  const activeBox = selected === undefined && enabled?.length === 1 ? enabled[0] : selected;

  return (
    <AppShell title="我的邮箱">
      {error && (
        <div className="mb-5">
          <Notice>{error}</Notice>
        </div>
      )}

      {mailboxes === null ? (
        <div className="grid gap-4 sm:grid-cols-2" aria-busy="true">
          <span className="sr-only">正在载入邮箱...</span>
          {[0, 1].map((i) => (
            <div key={i} aria-hidden="true" className="panel flex items-center gap-4 p-5">
              <span className="size-11 shrink-0 rounded-xl bg-ink/[0.06]" />
              <span className="flex-1 space-y-2.5">
                <span className="block h-3.5 w-2/3 rounded bg-ink/[0.06]" />
                <span className="block h-3 w-1/3 rounded bg-ink/[0.06]" />
              </span>
            </div>
          ))}
        </div>
      ) : activeBox ? (
        <MailViewer
          address={activeBox.address}
          provider={activeBox.provider}
          onBack={mailboxes.length > 1 ? () => setSelected(null) : undefined}
        />
      ) : mailboxes.length === 0 ? (
        !error && (
          <EmptyState icon="inbox" title="暂无分配的邮箱" description="请联系管理员分配收信邮箱。" />
        )
      ) : (
        <section aria-label="收信邮箱">
          <div className="grid gap-4 sm:grid-cols-2">
            {mailboxes.map((m) => {
              const disabled = m.status === "disabled";
              return (
                <button
                  type="button"
                  key={`${m.provider}:${m.address}`}
                  disabled={disabled}
                  onClick={() => setSelected(m)}
                  className="panel group flex w-full items-center gap-4 p-5 text-left transition-colors enabled:hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span
                    aria-hidden="true"
                    className="grid size-11 shrink-0 place-items-center rounded-xl border border-stamp/20 bg-stamp/[0.06] text-stamp shadow-xs"
                  >
                    <Icon name="mail" className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-ink [overflow-wrap:anywhere]" title={m.address}>
                        {m.address}
                      </span>
                      {disabled && <Badge tone="void">已停用</Badge>}
                    </span>
                    <span className="mt-1 flex flex-wrap gap-x-3 text-[0.8125rem] text-ink-soft [overflow-wrap:anywhere]">
                      <span>{m.provider === "outlook" ? "Outlook" : "xmail"}</span>
                      {m.remark && <span>{m.remark}</span>}
                    </span>
                  </span>
                  {!disabled && <Icon name="chevron" className="size-4 text-ink-soft" />}
                </button>
              );
            })}
          </div>
        </section>
      )}
    </AppShell>
  );
}
