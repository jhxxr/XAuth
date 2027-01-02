import { useState, type FormEvent } from "react";
import { api, errorMessage } from "../api";
import { AuthPanel } from "../components/AuthPanel";
import { Centered } from "../components/Shell";
import { Button, Field, Notice } from "../components/ui";
import { Link } from "../router";
import { useSession } from "../session";

export function ForgotPasswordPage() {
  const { session } = useSession();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  if (!session) return <Centered>{null}</Centered>;

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api.forgotPassword(String(new FormData(e.currentTarget).get("email")));
      setDone(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Centered>
      <AuthPanel title={done ? "请查收邮件" : "找回密码"}>
        {done ? (
          <div className="space-y-4">
            <p className="text-sm leading-relaxed text-ink-soft">如果该邮箱已注册，你会收到重置链接。链接 30 分钟内有效，请同时检查垃圾邮件。</p>
            <Link href="/login" className="auth-link">返回登录</Link>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            {error && <Notice>{error}</Notice>}
            <Field label="注册邮箱" name="email" type="email" autoComplete="email" required autoFocus />
            <Button type="submit" className="w-full" busy={busy}>发送重置链接</Button>
            <p className="text-center text-sm text-ink-soft">
              <Link href="/login" className="auth-link">返回登录</Link>
            </p>
          </form>
        )}
      </AuthPanel>
    </Centered>
  );
}
