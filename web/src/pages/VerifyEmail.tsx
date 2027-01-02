import { useEffect, useRef, useState } from "react";
import { api, errorMessage } from "../api";
import { AuthPanel } from "../components/AuthPanel";
import { Centered } from "../components/Shell";
import { Button, Notice } from "../components/ui";
import { Link, navigate, useLocation } from "../router";
import { useSession } from "../session";

export function VerifyEmailPage() {
  const { query } = useLocation();
  const token = query.get("token") ?? "";
  const { session, setUser } = useSession();
  const [state, setState] = useState<"working" | "ok" | "failed">("working");
  const [error, setError] = useState("");

  // A verification link is single-use. Reuse the request if StrictMode replays the effect.
  const verification = useRef<{ token: string; request: ReturnType<typeof api.verifyEmail> } | null>(null);
  useEffect(() => {
    if (!token) return;
    let live = true;
    if (verification.current?.token !== token) {
      verification.current = { token, request: api.verifyEmail(token) };
    }
    verification.current.request
      .then(async () => {
        if (!live) return;
        setState("ok");
        const fresh = await api.session().catch(() => null);
        if (live && fresh) setUser(fresh.user);
      })
      .catch((err) => {
        if (!live) return;
        setError(errorMessage(err));
        setState("failed");
      });
    return () => { live = false; };
  }, [token, setUser]);

  if (!session) return <Centered>{null}</Centered>;
  return (
    <Centered>
      <AuthPanel title={state === "ok" ? "邮箱已验证" : "验证邮箱"}>
        {!token ? (
          <div className="space-y-4">
            <Notice>验证链接不完整，请从邮件中重新打开。</Notice>
            <Link href={session.user ? "/settings" : "/login"} className="auth-link">{session.user ? "前往账户设置" : "返回登录"}</Link>
          </div>
        ) : state === "working" ? (
          <p className="text-sm text-ink-soft">正在验证邮箱…</p>
        ) : state === "ok" ? (
          <div className="space-y-4">
            <Button className="w-full" onClick={() => navigate(session.user ? "/account" : "/login", { replace: true })}>{session.user ? "前往我的账户" : "返回登录"}</Button>
          </div>
        ) : (
          <div className="space-y-4">
            <Notice>{error}</Notice>
            <Link href={session.user ? "/settings" : "/login"} className="auth-link">{session.user ? "前往账户设置" : "返回登录"}</Link>
          </div>
        )}
      </AuthPanel>
    </Centered>
  );
}
