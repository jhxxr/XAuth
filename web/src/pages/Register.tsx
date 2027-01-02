import { useEffect, useState, type FormEvent } from "react";
import { api, errorMessage, type InviteInfo } from "../api";
import { AuthPanel, AuthStatus } from "../components/AuthPanel";
import { Centered } from "../components/Shell";
import { Button, Field, Notice } from "../components/ui";
import { leave, Link, navigate, useLocation } from "../router";
import { useSession } from "../session";

export function RegisterPage() {
  const { query } = useLocation();
  const flowId = query.get("flow") ?? "";
  const initialCode = query.get("invite") ?? query.get("code") ?? "";
  const { session, setUser } = useSession();
  const [code, setCode] = useState(initialCode);
  const [invite, setInvite] = useState<InviteInfo | null>(null);
  const [checking, setChecking] = useState(initialCode !== "");
  const [attempt, setAttempt] = useState(0);
  const [codeError, setCodeError] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [issued, setIssued] = useState(false);

  useEffect(() => {
    if (session?.user && !flowId && !issued) navigate("/account", { replace: true });
  }, [session?.user, flowId, issued]);

  // Check a code as soon as one is present (from the invite link or the form).
  useEffect(() => {
    if (!code) return;
    let cancelled = false;
    setChecking(true);
    setCodeError("");
    api
      .inviteInfo(code)
      .then((r) => {
        if (!cancelled) setInvite(r.invite);
      })
      .catch((e) => {
        if (!cancelled) {
          setInvite(null);
          setCodeError(errorMessage(e));
        }
      })
      .finally(() => {
        if (!cancelled) setChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, [code, attempt]);

  if (!session) return <Centered>{null}</Centered>;
  const mode = session.registrationMode;
  const loginHref = `/login${flowId ? `?flow=${encodeURIComponent(flowId)}` : ""}`;

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const password = String(data.get("password"));
    if (password !== String(data.get("confirm"))) {
      setError("两次输入的密码不一致。");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const r = await api.register(String(data.get("email")), password, String(data.get("name")), flowId, code);
      setIssued(true);
      if (r.redirect) {
        leave(r.redirect);
        return;
      }
      setUser(r.user);
      if (r.requiresConsent && flowId) navigate(`/login?flow=${encodeURIComponent(flowId)}`, { replace: true });
      else navigate(r.flowError ? `/login?error=${encodeURIComponent(r.flowError)}${flowId ? `&flow=${encodeURIComponent(flowId)}` : ""}` : "/account", { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  const enterCode = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const value = String(new FormData(e.currentTarget).get("code") ?? "").trim();
    setCodeError("");
    setInvite(null);
    setChecking(true);
    setCode(value.toUpperCase());
    setAttempt((n) => n + 1);
  };

  const clearCode = () => {
    setCode("");
    setCodeError("");
    setInvite(null);
    setChecking(false);
  };

  // With no invite in hand, invite-only and closed sites explain themselves.
  const blocked = mode === "closed";
  const needsCode = mode === "invite" && !code;

  return (
    <Centered>
      <AuthPanel
        title="创建 XAuth 账户"
        status={issued && <AuthStatus tone="issued" label="账户已创建" />}
      >
        {blocked ? (
          <div className="space-y-4">
            <Notice tone="info">当前不开放注册。请联系管理员为你创建账户。</Notice>
            <Link href={loginHref} className="auth-link">
              返回登录
            </Link>
          </div>
        ) : needsCode ? (
          <form onSubmit={enterCode} className="space-y-4">
            <p className="text-sm leading-6 text-ink-soft">邀请码由管理员提供。</p>
            <Field label="邀请码" name="code" autoComplete="off" autoFocus required placeholder="K7QF-9M2X-PW3D" />
            <Button type="submit" className="w-full">验证邀请码</Button>
            <p className="text-center text-sm text-ink-soft">
              <Link href={loginHref} className="auth-link">
                返回登录
              </Link>
            </p>
          </form>
        ) : checking ? (
          <p className="text-sm text-ink-soft">正在确认邀请码…</p>
        ) : codeError ? (
          <div className="space-y-4">
            <Notice>{codeError}</Notice>
            <form onSubmit={enterCode} className="space-y-4">
              <Field label="邀请码" name="code" autoComplete="off" autoFocus required defaultValue={code} placeholder="K7QF-9M2X-PW3D" />
              <Button type="submit" className="w-full">重试</Button>
            </form>
            {mode === "open" && (
              <Button variant="ghost" className="w-full" onClick={clearCode}>
                不使用邀请码，直接注册
              </Button>
            )}
            <Link href={loginHref} className="auth-link">
              返回登录
            </Link>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <fieldset disabled={issued} className="min-w-0 space-y-4">
              {error && <Notice>{error}</Notice>}
              {code && session.inviteVerifyEmail && (
                <p className="text-sm text-ink-soft">注册后请查收验证邮件。</p>
              )}
              <Field
                label={invite?.email ? "邀请指定的邮箱" : "邮箱"}
                name="email"
                type="email"
                autoComplete="username"
                required
                autoFocus
                readOnly={!!invite?.email}
                defaultValue={invite?.email ?? ""}
              />
              <Field label="显示名称（选填）" name="name" autoComplete="name" maxLength={64} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="密码" name="password" type="password" autoComplete="new-password" minLength={8} required hint="至少 8 个字符。" />
                <Field label="确认密码" name="confirm" type="password" autoComplete="new-password" minLength={8} required />
              </div>
              <Button type="submit" className="w-full" busy={busy}>
                创建账户
              </Button>
            </fieldset>
            <p className="text-center text-sm text-ink-soft">
              <Link href={loginHref} className="auth-link">
                返回登录
              </Link>
            </p>
          </form>
        )}
      </AuthPanel>
    </Centered>
  );
}
