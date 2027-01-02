import { useEffect, useState } from "react";
import { api, errorMessage, type SigningKey } from "../api";
import { useToast } from "../components/Dialog";
import { AppShell } from "../components/Shell";
import { Icon } from "../components/Icon";
import { Badge, Button, IconTile, Notice, TableSkeleton } from "../components/ui";
import { formatDate } from "../session";

export function KeysPage() {
  const toast = useToast();
  const [rows, setRows] = useState<SigningKey[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [retiring, setRetiring] = useState("");
  const active = rows?.filter((k) => !k.retiredAt).length ?? 0;

  const load = () => api.keys().then((r) => setRows(r.keys)).catch((e) => setError(errorMessage(e)));
  useEffect(() => { void load(); }, []);

  const rotate = async () => {
    setBusy(true);
    setError("");
    try { await api.rotateKey(); toast("新签名密钥已生成，之后签发的令牌会使用它"); await load(); }
    catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  };
  const retire = async (key: SigningKey) => {
    if (!window.confirm("停用后，这把密钥签发的访问令牌会立即失效。")) return;
    setRetiring(key.id);
    setError("");
    try { await api.retireKey(key.id); toast("签名密钥已停用"); await load(); } catch (e) { setError(errorMessage(e)); }
    finally { setRetiring(""); }
  };

  return (
    <AppShell
      title="签名密钥"
      description="使用 RS256 签名。至少保留一把可用密钥。"
      actions={<Button busy={busy} disabled={!!retiring} onClick={rotate}><Icon name="refresh" className="size-4" />生成新密钥</Button>}
    >
      {error && <div className="mb-4"><Notice>{error}</Notice></div>}
      {!rows && !error && <TableSkeleton rows={3} />}
      {rows && (
        <div className="panel overflow-hidden">
          <div className="divide-y divide-line/80">
            {rows.map((key) => (
              <div key={key.id} className={`flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4 ${key.retiredAt ? "bg-surface-subtle/60" : ""}`}>
                <IconTile name="key" tone={key.current ? "stamp" : "plain"} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className={`break-all font-mono text-[0.8125rem] ${key.retiredAt ? "text-ink-soft line-through decoration-line-strong" : ""}`}>{key.id}</p>
                    {key.retiredAt ? <Badge tone="void">已停用</Badge> : key.current ? <Badge tone="seal" dot>当前签名密钥</Badge> : <Badge>仍可验证旧令牌</Badge>}
                  </div>
                  <p className="mt-1 text-[0.8125rem] text-ink-soft">创建于 {formatDate(key.createdAt)}{key.retiredAt && <span className="ml-3">停用于 {formatDate(key.retiredAt)}</span>}</p>
                </div>
                {!key.retiredAt && <Button variant="danger" size="sm" busy={retiring === key.id} disabled={active < 2 || busy || !!retiring} title={active < 2 ? "至少要保留一把可用的签名密钥" : undefined} onClick={() => retire(key)}>停用</Button>}
              </div>
            ))}
          </div>
        </div>
      )}
    </AppShell>
  );
}
