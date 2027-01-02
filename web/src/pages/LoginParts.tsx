import { useState, type FormEvent } from "react";
import { errorMessage, type Flow, type User } from "../api";
import { Icon } from "../components/Icon";
import { Avatar, Button, Field, Notice } from "../components/ui";
import { Link } from "../router";
import { displayName } from "../session";

const scopeLabels: Record<string, string> = {
  openid: "XAuth 账户的唯一标识",
  profile: "名称与用户名（邮箱）",
  email: "邮箱地址及验证状态",
  offline_access: "保持登录状态",
};

/** Show the requested scopes and destination before signing in. */
export function FlowStub({ flow }: { flow: Flow }) {
  return (
    <div className="grid min-w-0 grid-cols-1 gap-4 text-sm break-all">
      <div>
        <p className="field-label">
          请求的权限
        </p>
        <ul className="mt-2.5 space-y-1.5">
          {flow.scopes.map((s) => (
            <li key={s} className="flex items-center gap-2">
              <span aria-hidden="true" className="grid size-4 place-items-center rounded-full bg-seal/10 text-seal">
                <Icon name="check" className="size-2.5" />
              </span>
              {scopeLabels[s] ?? s}
            </li>
          ))}
        </ul>
      </div>
      <div className="border-t border-line pt-4">
        <p className="field-label">完成后前往</p>
        <p className="mt-2 font-mono text-[0.75rem] break-all">{flow.redirectTo}</p>
      </div>
    </div>
  );
}

type ContinueProps = { user: User; busy: boolean; onContinue: () => void; onSwitch: () => void };

export function ContinueCard({ user, busy, onContinue, onSwitch }: ContinueProps) {
  return (
    <div>
      <div className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3 shadow-xs">
        <Avatar text={displayName(user)} src={user.avatarUrl} size="lg" />
        <div className="min-w-0">
          <p className="break-all font-semibold">{displayName(user)}</p>
          {user.name && <p className="break-all text-sm text-ink-soft">{user.email}</p>}
        </div>
      </div>
      <Button className="mt-6 !h-auto min-h-11 w-full !whitespace-normal py-2 break-all" busy={busy} onClick={onContinue}>
        使用此账户继续
      </Button>
      <button type="button" onClick={onSwitch} className="mt-3 w-full rounded-lg py-2 text-sm font-medium text-ink-soft hover:text-ink">
        使用其他账户
      </button>
    </div>
  );
}

type ConsentProps = { user: User; flow: Flow; busy: boolean; onApprove: () => void; onSwitch: () => void };

export function ConsentCard({ user, flow, busy, onApprove, onSwitch }: ConsentProps) {
  return (
    <div>
      <div className="flex items-center gap-3 border-b border-line pb-4">
        <Avatar text={displayName(user)} src={user.avatarUrl} size="lg" />
        <div className="min-w-0">
          <p className="text-[0.8125rem] font-medium text-ink-soft">使用此账户授权</p>
          <p className="break-all font-semibold">{displayName(user)}</p>
          {user.name && <p className="break-all text-sm text-ink-soft">{user.email}</p>}
        </div>
      </div>
      <section aria-label={`授权给 ${flow.app.name} 的内容`} className="my-4">
        <FlowStub flow={flow} />
        <p className="mt-3 text-sm text-ink-soft">应用无法获取你的密码。</p>
      </section>
      <Button className="mt-5 min-h-11 w-full" busy={busy} onClick={onApprove}>
        同意并继续
      </Button>
      <button
        type="button"
        onClick={onSwitch}
        className="mt-3 min-h-11 w-full rounded-lg px-3 py-2 text-sm font-medium text-ink-soft hover:bg-ink/[0.05] hover:text-ink"
      >
        使用其他账户
      </button>
    </div>
  );
}

type FormProps = {
  hint?: string;
  submitLabel: string;
  /** SMTP must be configured; the login page hides the link otherwise. */
  showForgot?: boolean;
  onSubmit: (email: string, password: string) => Promise<void>;
};

export function LoginForm({ hint, submitLabel, showForgot, onSubmit }: FormProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      await onSubmit(String(data.get("email")), String(data.get("password")));
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      {error && <Notice>{error}</Notice>}
      <Field label="邮箱" name="email" type="email" autoComplete="username" defaultValue={hint} required autoFocus={!hint} />
      <Field
        label="密码"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        autoFocus={!!hint}
        labelAction={showForgot && <Link href="/forgot-password" className="auth-link">忘记密码？</Link>}
      />
      <Button type="submit" className="mt-2 !h-auto min-h-12 w-full !whitespace-normal py-2 break-all" busy={busy}>
        {submitLabel}
      </Button>
    </form>
  );
}
