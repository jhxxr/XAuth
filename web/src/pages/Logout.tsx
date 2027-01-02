import { useState } from "react";
import { api, errorMessage } from "../api";
import { AuthPanel } from "../components/AuthPanel";
import { Centered } from "../components/Shell";
import { Button, Notice } from "../components/ui";
import { Link } from "../router";
import { useSession } from "../session";

/** Sign-out confirmation, also the landing page for RP-initiated logout. */
export function LogoutPage() {
  const { session, setUser } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  if (!session) return <Centered>{null}</Centered>;
  const user = session.user;
  const signedOut = done || !user;

  const signOut = async () => {
    setBusy(true);
    setError("");
    try {
      await api.logout();
      setUser(null);
      setDone(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Centered>
      <AuthPanel title={signedOut ? "已退出 XAuth" : "退出登录"}>
        {signedOut ? (
          <div className="space-y-5">
            <p className="text-sm leading-relaxed text-ink-soft">
              其他应用仍保持登录，请在各应用内单独退出。
            </p>
            <Link href="/login" className="auth-link">
              重新登录
            </Link>
          </div>
        ) : (
          <div className="space-y-5">
            {error && <Notice>{error}</Notice>}
            <p className="text-sm leading-relaxed">
              要在这台设备上退出 <span className="font-semibold break-all">{user.email}</span> 吗？
            </p>
            <p className="text-sm leading-relaxed text-ink-soft">退出后，其他应用仍保持登录。</p>
            <Button className="w-full" busy={busy} onClick={signOut}>
              退出 XAuth
            </Button>
            <Link href="/account" className="auth-link">
              取消
            </Link>
          </div>
        )}
      </AuthPanel>
    </Centered>
  );
}
