import { useEffect, useState } from "react";
import { api, errorMessage, type App, type Endpoints } from "../api";
import { useToast } from "../components/Dialog";
import { AppShell } from "../components/Shell";
import { Icon } from "../components/Icon";
import { activateRow, Badge, Button, Copyable, EmptyState, Notice } from "../components/ui";
import { appTypes, CreateAppDialog, SecretDialog } from "./AppDialogs";
import { EditAppDialog } from "./EditApp";

function EndpointsPanel({ e }: { e: Endpoints }) {
  const rows: [string, string][] = [
    ["Issuer", e.issuer],
    ["Discovery", e.discovery],
    ["Authorization", e.authorization],
    ["Token", e.token],
    ["Userinfo", e.userinfo],
    ["JWKS", e.jwks],
    ["End session", e.endSession],
    ["Revocation", e.revocation],
  ];
  const endpoint = ([name, url]: [string, string]) => (
    <div key={name} className="space-y-1">
      <dt className="text-[0.8125rem] text-ink-soft">{name}</dt>
      <dd><Copyable value={url} label={name} wrap /></dd>
    </div>
  );
  return (
    <section className="panel p-5 sm:p-6 lg:sticky lg:top-8" aria-labelledby="endpoints">
      <h2 id="endpoints" className="text-base font-semibold">接入信息</h2>
      <p className="mt-1 text-[0.8125rem] leading-5 text-ink-soft">使用 Issuer 或 Discovery 地址接入，必须启用 PKCE（S256）。</p>
      <dl className="mt-4 space-y-3">{rows.slice(0, 2).map(endpoint)}</dl>
      <details className="mt-4 text-sm">
        <summary className="font-medium text-stamp">其他 OIDC 地址</summary>
        <dl className="mt-3 space-y-3">{rows.slice(2).map(endpoint)}</dl>
      </details>
    </section>
  );
}

export function AppsPage() {
  const toast = useToast();
  const [apps, setApps] = useState<App[] | null>(null);
  const [endpoints, setEndpoints] = useState<Endpoints | null>(null);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<App | null>(null);
  const [secret, setSecret] = useState<{ app: App; value: string } | null>(null);

  useEffect(() => {
    api
      .apps()
      .then((r) => {
        setApps(r.apps);
        setEndpoints(r.endpoints);
      })
      .catch((e) => setError(errorMessage(e)));
  }, []);

  const upsert = (a: App) => setApps((prev) => {
    const list = prev ?? [];
    return list.some((x) => x.id === a.id) ? list.map((x) => (x.id === a.id ? a : x)) : [...list, a];
  });

  return (
    <AppShell
      title="接入应用"
      actions={<Button onClick={() => setCreating(true)}><Icon name="plus" className="size-4" />添加应用</Button>}
    >
      {error && <div className="mb-4"><Notice>{error}</Notice></div>}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)] lg:items-start">
        <div className="space-y-3">
          {!apps && !error && (
            [0, 1, 2].map((i) => (
              <div key={i} aria-hidden="true" className="panel flex min-h-40 items-start p-5">
                <div className="flex-1 space-y-2.5">
                  <span className="skeleton block h-4 w-1/3" />
                  <span className="skeleton block h-8 w-full max-w-md rounded-lg" />
                  <span className="skeleton block h-3 w-2/3" />
                </div>
              </div>
            ))
          )}
          {apps?.length === 0 && (
            <EmptyState icon="apps" title="暂无接入应用" />
          )}
          {apps?.map((a) => (
            <article key={a.id} className="panel action-row grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 p-4 hover:bg-surface-hover sm:p-5"
              onClick={(event) => activateRow(event, () => setEditing(a))}>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h2 className="font-semibold break-all">{a.name}</h2>
                <span className="text-[0.8125rem] text-ink-soft">{appTypes[a.type].label}</span>
                {a.access === "all" ? <span className="text-[0.8125rem] text-ink-soft">所有用户</span> :
                  <Badge tone="stamp">{a.access === "admins" ? "仅管理员" : "指定用户"}</Badge>}
              </div>
              <Button variant="secondary" size="sm" onClick={() => setEditing(a)} aria-label={`编辑 ${a.name}`}>编辑</Button>
              <div className="col-span-2 min-w-0" data-row-control>
                <Copyable value={a.id} label={`${a.name} 的客户端 ID`} wrap />
              </div>
              <p className="col-span-2 text-[0.8125rem] break-all text-ink-soft" title={a.redirectUris.join("\n")}>
                回调地址 <code className="text-xs">{a.redirectUris[0]}</code>
                {a.redirectUris.length > 1 && ` 等 ${a.redirectUris.length} 个`}
              </p>
            </article>
          ))}
        </div>
        {endpoints && <EndpointsPanel e={endpoints} />}
      </div>

      <CreateAppDialog
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(a, s) => {
          upsert(a);
          setCreating(false);
          if (s) setSecret({ app: a, value: s });
          else toast(`已添加 ${a.name}`);
        }}
      />
      <EditAppDialog
        app={editing}
        onClose={() => setEditing(null)}
        onSaved={(a) => {
          upsert(a);
          setEditing(null);
        }}
        onDeleted={(id) => {
          setApps((prev) => (prev ?? []).filter((x) => x.id !== id));
          setEditing(null);
        }}
        onSecret={(a, s) => {
          setEditing(null);
          setSecret({ app: a, value: s });
        }}
      />
      <SecretDialog app={secret?.app ?? null} secret={secret?.value ?? ""} onClose={() => setSecret(null)} />
    </AppShell>
  );
}
