import { useState, type FormEvent } from "react";
import { api, errorMessage } from "../api";
import { AuthPanel } from "../components/AuthPanel";
import { Centered } from "../components/Shell";
import { Button, Field, Notice } from "../components/ui";
import { Link, navigate, useLocation } from "../router";
import { useSession } from "../session";

export function ResetPasswordPage() {
  const { query } = useLocation();
  const token = query.get("token") ?? "";
  const { session, setUser } = useSession();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  if (!session) return <Centered>{null}</Centered>;

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const next = String(data.get("password"));
    if (next !== String(data.get("confirm"))) {
      setError("两次输入的密码不一致。");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { user } = await api.resetPassword(token, next);
      setUser(user);
      setDone(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Centered>
      <AuthPanel title={done ? "密码已更新" : "设置新密码"}>
        {done ? (
          <div className="space-y-4">
            <p className="text-sm leading-relaxed text-ink-soft">当前设备已登录，其他设备已退出。</p>
            <Button className="w-full" onClick={() => navigate("/account", { replace: true })}>前往我的账户</Button>
          </div>
        ) : token ? (
          <form onSubmit={submit} className="space-y-4">
            {error && <Notice>{error}</Notice>}
            <Field label="新密码" name="password" type="password" autoComplete="new-password" minLength={8} required autoFocus hint="至少 8 个字符。" />
            <Field label="确认新密码" name="confirm" type="password" autoComplete="new-password" minLength={8} required />
            <Button type="submit" className="w-full" busy={busy}>设置新密码</Button>
          </form>
        ) : (
          <div className="space-y-4">
            <Notice>重置链接不完整，请从邮件中重新打开。</Notice>
            <Link href="/forgot-password" className="auth-link">重新申请重置链接</Link>
          </div>
        )}
      </AuthPanel>
    </Centered>
  );
}
