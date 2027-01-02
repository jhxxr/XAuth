import { useEffect, useState } from "react";
import { api, errorMessage, type AuditEvent } from "../api";
import { AppShell } from "../components/Shell";
import { updateQuery, useLocation } from "../router";
import { Button, Notice, Segmented, TableSkeleton } from "../components/ui";
import { eventTypeLabels } from "../events";

const groups = [
  ["", "全部"],
  ["signin", "登录"],
  ["apps", "应用"],
  ["mail", "邮件"],
  ["admin", "管理"],
  ["security", "安全"],
] as const;

const when = new Intl.DateTimeFormat("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });

export function EventsPage() {
  const { query } = useLocation();
  const group = groups.find(([value]) => value === query.get("group"))?.[0] ?? "";
  return (
    <AppShell title="操作记录">
      <div className="mb-4">
        <Segmented label="筛选记录" options={groups.map(([v, l]) => [v, l])} value={group}
          onChange={(value) => updateQuery({ group: value, pages: "" })} />
      </div>
      <EventList key={group} group={group} />
    </AppShell>
  );
}

const pageSize = 50;

function EventList({ group }: { group: string }) {
  const requested = Number(useLocation().query.get("pages"));
  const pages = Number.isSafeInteger(requested) && requested > 0 ? requested : 1;
  const [rows, setRows] = useState<AuditEvent[]>([]);
  const [finished, setFinished] = useState(false);
  const [error, setError] = useState("");
  const loading = !finished && rows.length < pages * pageSize && !error;
  const visible = rows.slice(0, pages * pageSize);

  useEffect(() => {
    if (!loading) return;
    let active = true;
    const before = rows.at(-1)?.id;
    // Look ahead one row to avoid offering an empty page at exact multiples of 50.
    const params = new URLSearchParams({ group, limit: String(pageSize + 1) });
    if (before) params.set("before", String(before));
    api.events(`?${params}`).then(({ events }) => {
      if (!active) return;
      setFinished(events.length <= pageSize);
      setRows([...rows, ...events.slice(0, pageSize)]);
    }).catch((e) => { if (active) setError(errorMessage(e)); });
    return () => { active = false; };
  }, [loading, rows, group]);

  return (
    <>
      {error && <div className="mb-4"><Notice>{error} <button type="button" className="underline" onClick={() => setError("")}>重试</button></Notice></div>}
      {loading && !rows.length && <TableSkeleton rows={6} />}
      {finished && !rows.length && <p className="panel p-6 text-sm text-ink-soft">该分类暂无记录。</p>}
      {!!rows.length && (
        <div className="panel overflow-hidden">
          <table className="data-table event-table" aria-label="操作记录">
            <thead><tr>{["时间", "操作", "操作人", "对象", "IP 地址"].map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
            <tbody>
              {visible.map((e) => (
                <tr key={e.id}>
                  <td className="whitespace-nowrap text-[0.8125rem] text-ink-soft">{when.format(new Date(e.at))}</td>
                  <td className="font-medium">
                    <span className={/failure|denied|reuse/.test(e.type) ? "text-void" : undefined}>
                      {eventTypeLabels[e.type] ?? e.type}
                    </span>
                  </td>
                  <td data-label="操作人" className="[overflow-wrap:anywhere]">{e.actorEmail || "—"}</td>
                  <td data-label="对象" className={e.subjectName ? "[overflow-wrap:anywhere]" : "optional-empty"}>{e.subjectName || "—"}</td>
                  <td data-label="IP" className={e.ip ? "font-mono text-xs text-ink-soft [overflow-wrap:anywhere]" : "optional-empty"}>{e.ip || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!!rows.length && (!finished || rows.length > visible.length) && !error && (
        <div className="mt-5 flex justify-center">
          <Button variant="secondary" busy={loading} onClick={() => updateQuery({ pages: String(pages + 1) })}>
            加载更早的记录
          </Button>
        </div>
      )}
    </>
  );
}
