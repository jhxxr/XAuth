import { useCallback, useRef, useState, type FormEvent } from "react";
import { api, errorMessage, type TotpEntry, type TotpWrite, type User } from "../api";
import { QrImport } from "../components/QrImport";
import { Button, Field, GroupLabel, Notice, TextArea, UserChecklist } from "../components/ui";
import { parseOtpauth } from "../totp";

export type TotpDraft = TotpWrite & { userIds?: string[] };

/** The add/edit form shared by the admin vault and a user's own entries. */
export function TotpForm({
  entry,
  users,
  onSubmit,
  onCancel,
}: {
  entry?: TotpEntry;
  users?: User[];
  onSubmit: (draft: TotpDraft) => Promise<void>;
  onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [userIds, setUserIds] = useState<string[]>(entry?.userIds ?? []);
  const formRef = useRef<HTMLFormElement>(null);

  // Both manual pasting and QR import must populate the same parameters.
  const applyDecoded = useCallback((raw: string) => {
    const form = formRef.current;
    if (!form) return;
    const set = (name: string, value: string | number) => {
      const control = form.elements.namedItem(name);
      if (control instanceof HTMLInputElement || control instanceof HTMLTextAreaElement || control instanceof HTMLSelectElement) {
        control.value = String(value);
        control.dispatchEvent(new Event("input", { bubbles: true }));
        control.dispatchEvent(new Event("change", { bubbles: true }));
      }
    };
    set("input", raw);
    const parsed = parseOtpauth(raw);
    if (!parsed) {
      if (/^otpauth:\/\//i.test(raw.trim())) {
        setError("无法导入这个验证器链接。请检查密钥、算法、位数和周期；目前支持 SHA1/SHA256/SHA512、6–8 位和 1–86400 秒。");
      } else {
        setError("");
      }
      return;
    }
    setError("");
    // A scanned entry replaces the previous metadata; omitted otpauth values
    // fall back to the same defaults the server would use.
    set("name", parsed.name ?? "");
    set("issuer", parsed.issuer ?? "");
    set("accountName", parsed.accountName ?? "");
    set("digits", parsed.digits);
    set("period", parsed.period);
    set("algorithm", parsed.algorithm);
  }, []);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const input = String(data.get("input") ?? "").trim();
    if (/^otpauth:\/\//i.test(input) && !parseOtpauth(input)) {
      setError("验证器链接参数无效，无法生成正确的验证码。请检查后重试。");
      return;
    }
    const digits = Number(data.get("digits"));
    const period = Number(data.get("period"));
    setBusy(true);
    setError("");
    try {
      const text = (key: string) => String(data.get(key) ?? "").trim();
      const optional = (key: "issuer" | "accountName" | "note") => (entry || text(key) ? { [key]: text(key) } : {});
      await onSubmit({
        input: text("input"),
        name: text("name"),
        ...optional("issuer"),
        ...optional("accountName"),
        digits: Number.isFinite(digits) ? digits : undefined,
        period: Number.isFinite(period) ? period : undefined,
        algorithm: text("algorithm"),
        ...optional("note"),
        userIds,
      });
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <form ref={formRef} onSubmit={submit} className="space-y-5">
      {error && <Notice>{error}</Notice>}
      <QrImport onDecoded={applyDecoded} disabled={busy} />
      <TextArea
        label={entry ? "更换密钥" : "密钥"}
        name="input"
        required={!entry}
        spellCheck={false}
        onChange={(e) => applyDecoded(e.currentTarget.value)}
        placeholder="Base32 密钥，或 otpauth://totp/..."
        hint={entry ? "留空则保持原来的密钥。粘贴 otpauth 链接会同时更新参数。" : "支持 Base32 密钥和 otpauth://totp 链接。密钥只保存在服务器上。"}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="名称" name="name" defaultValue={entry?.name ?? ""} maxLength={128} placeholder="留空则按发行方生成" />
        <Field label="发行方" name="issuer" defaultValue={entry?.issuer ?? ""} maxLength={128} />
        <Field label="账号" name="accountName" defaultValue={entry?.accountName ?? ""} maxLength={128} />
        <Field label="备注" name="note" defaultValue={entry?.note ?? ""} maxLength={128} />
      </div>
      <fieldset className="rounded-xl border border-line bg-surface-subtle/60 p-4">
        <legend className="eyebrow -ml-1 px-1">参数</legend>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="位数" name="digits" type="number" required min={6} max={8} defaultValue={entry?.digits ?? 6} />
          <Field label="周期（秒）" name="period" type="number" required min={1} max={86400} step={1} defaultValue={entry?.period ?? 30} />
          <label className="block text-[0.8125rem] font-medium">
            算法
            <select name="algorithm" defaultValue={entry?.algorithm ?? "SHA1"} className="field mt-1.5">
              <option value="SHA1">SHA1</option>
              <option value="SHA256">SHA256</option>
              <option value="SHA512">SHA512</option>
            </select>
          </label>
        </div>
      </fieldset>
      {users && (
        <fieldset>
          <GroupLabel>分配给</GroupLabel>
          <UserChecklist users={users} selected={userIds} onChange={setUserIds} />
        </fieldset>
      )}
      <div className="-mx-6 -mb-5 flex justify-end gap-2 border-t border-line bg-surface-subtle/75 px-6 py-3.5">
        <Button variant="ghost" onClick={onCancel}>取消</Button>
        <Button type="submit" busy={busy}>{entry ? "保存" : "添加"}</Button>
      </div>
    </form>
  );
}

export async function loadUsers() {
  const r = await api.users();
  return r.users.filter((u) => !u.disabled);
}
