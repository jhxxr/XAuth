import { useEffect, useState, type FormEvent } from "react";
import { api, errorMessage, type RegistrationMode, type RegistrationSettings, type SMTPSettings, type SystemSettings, type XMailSettings } from "../api";
import { useToast } from "../components/Dialog";
import { AppShell } from "../components/Shell";
import { Badge, Button, Check, Field, Notice, Section, Segmented } from "../components/ui";
import { useLocation } from "../router";
import { useSession } from "../session";

const modes: [RegistrationMode, string][] = [
  ["closed", "关闭注册"],
  ["invite", "仅限邀请"],
  ["open", "开放注册"],
];

export function AdminSystemPage() {
  const toast = useToast();
  const { reload } = useSession();
  const [registration, setRegistration] = useState<RegistrationSettings | null>(null);
  const [smtp, setSmtp] = useState<SMTPSettings | null>(null);
  const [xmail, setXMail] = useState<XMailSettings | null>(null);
  const [error, setError] = useState("");
  const [savingReg, setSavingReg] = useState(false);
  const [savingSMTP, setSavingSMTP] = useState(false);
  const [savingXMail, setSavingXMail] = useState(false);

  useEffect(() => {
    api
      .registrationSettings()
      .then((r) => {
        setRegistration(r.registration);
        setSmtp(r.smtp);
        setXMail(r.xmail);
      })
      .catch((e) => setError(errorMessage(e)));
  }, []);

  const section = useLocation().query.get("section");
  const ready = !!xmail;
  useEffect(() => {
    if (ready && section === "xmail") {
      const target = document.getElementById("xmail");
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "start" });
    }
  }, [ready, section]);

  const saveRegistration = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!registration) return;
    setSavingReg(true);
    setError("");
    try {
      const r = await api.updateRegistrationSettings({
        mode: registration.mode,
        inviteVerifyEmail: registration.inviteVerifyEmail,
      });
      setRegistration(r.registration);
      setSmtp(r.smtp);
      setXMail(r.xmail);
      await reload();
      toast("注册设置已保存");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSavingReg(false);
    }
  };

  return (
    <AppShell
      title="系统设置"
      description="保存后立即生效。发信和收信设置优先于环境变量。"
      width="narrow"
    >
      {error && <div className="mb-4"><Notice>{error}</Notice></div>}
      <div className="space-y-6">
        <Section
          title="注册方式"
          icon="settings"
          onSubmit={saveRegistration}
          footer={<Button type="submit" busy={savingReg} disabled={!registration}>保存注册设置</Button>}
        >
          {registration ? (
            <div className="space-y-5">
              <div>
                <Segmented
                  label="注册模式"
                  options={modes}
                  value={registration.mode}
                  onChange={(mode) => setRegistration({ ...registration, mode })}
                />
                <p className="mt-2 text-[0.8125rem] leading-5 text-ink-soft">
                  {registration.mode === "closed"
                    ? "仅管理员可创建账户。恢复邀请注册后，未过期的邀请码仍可使用。"
                    : registration.mode === "invite"
                      ? "用户需凭邀请码注册。"
                      : "所有人都可自行注册。"}
                </p>
              </div>
              <div>
                <Check
                  label="邀请注册需要邮箱验证"
                  description={
                    !registration.mailEnabled && !registration.inviteVerifyEmail
                      ? "请先配置下方的发信服务。"
                      : "关闭后，仅邀请指定的邮箱会自动标为已验证。"
                  }
                  checked={registration.inviteVerifyEmail}
                  onChange={(inviteVerifyEmail) => setRegistration({ ...registration, inviteVerifyEmail })}
                  disabled={!registration.mailEnabled && !registration.inviteVerifyEmail}
                />
              </div>
            </div>
          ) : (
            !error && <p role="status" className="text-sm text-ink-soft">正在加载设置…</p>
          )}
        </Section>

        {smtp && (
          <SMTPForm
            smtp={smtp}
            busy={savingSMTP}
            onSaved={async (r) => {
              setRegistration(r.registration);
              setSmtp(r.smtp);
              setXMail(r.xmail);
              await reload();
            }}
            onBusy={setSavingSMTP}
          />
        )}
        {xmail && (
          <div id="xmail" tabIndex={-1} className="scroll-mt-4 rounded-2xl">
            <XMailForm
              xmail={xmail}
              busy={savingXMail}
              onSaved={async (r) => {
                setRegistration(r.registration);
                setSmtp(r.smtp);
                setXMail(r.xmail);
                await reload();
              }}
              onBusy={setSavingXMail}
            />
          </div>
        )}
      </div>
    </AppShell>
  );
}

function SMTPForm({
  smtp,
  busy,
  onSaved,
  onBusy,
}: {
  smtp: SMTPSettings;
  busy: boolean;
  onSaved: (r: SystemSettings) => Promise<void>;
  onBusy: (v: boolean) => void;
}) {
  const toast = useToast();
  const [error, setError] = useState("");
  const [host, setHost] = useState(smtp.host);
  const [port, setPort] = useState(String(smtp.port || 587));
  const [user, setUser] = useState(smtp.user);
  const [password, setPassword] = useState("");
  const [clearPassword, setClearPassword] = useState(false);
  const [from, setFrom] = useState(smtp.from);
  const [tls, setTls] = useState(smtp.tls);

  useEffect(() => {
    setHost(smtp.host);
    setPort(String(smtp.port || 587));
    setUser(smtp.user);
    setFrom(smtp.from);
    setTls(smtp.tls);
    setPassword("");
    setClearPassword(false);
  }, [smtp]);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    onBusy(true);
    setError("");
    try {
      const r = await api.updateSMTP({
        host: host.trim(),
        port: Number(port),
        user: user.trim(),
        password,
        clearPassword,
        from: from.trim(),
        tls,
      });
      await onSaved(r);
      toast(r.smtp.enabled ? "发信设置已保存" : "发信已停用");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      onBusy(false);
    }
  };

  const reset = async () => {
    if (!window.confirm("放弃后台保存的发信配置，改回服务器环境变量里的值？")) return;
    onBusy(true);
    setError("");
    try {
      const r = await api.resetSMTP();
      await onSaved(r);
      toast("已改回环境变量中的发信配置");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      onBusy(false);
    }
  };

  const disable = async () => {
    if (!window.confirm("停用后，邮箱验证、找回密码和邀请邮件都不会再发送。")) return;
    onBusy(true);
    setError("");
    try {
      const r = await api.updateSMTP({
        host: "",
        port: 587,
        user: "",
        password: "",
        clearPassword: true,
        from: "",
        tls: true,
      });
      await onSaved(r);
      toast("发信已停用");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      onBusy(false);
    }
  };

  return (
    <Section
      title="发信服务（SMTP）"
      description="用于邮箱验证、找回密码和邀请邮件。密码保存后不再显示。"
      icon="mail"
      action={
        <Badge tone={smtp.enabled ? "seal" : "plain"} dot={smtp.enabled}>
          {smtp.enabled ? (smtp.source === "database" ? "已启用（后台配置）" : "已启用（环境变量）") : "未配置"}
        </Badge>
      }
      onSubmit={submit}
      footer={
        <>
          {smtp.source === "database" && (
            <Button type="button" variant="ghost" onClick={reset} disabled={busy}>
              改回环境变量
            </Button>
          )}
          {smtp.enabled && (
            <Button type="button" variant="ghost" onClick={disable} disabled={busy}>
              停用发信
            </Button>
          )}
          <Button type="submit" busy={busy}>保存发信设置</Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <Notice>{error}</Notice>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="主机" value={host} onChange={(e) => setHost(e.target.value)} autoComplete="off" placeholder="smtp.example.com" />
          <Field label="端口" type="number" min={1} max={65535} value={port} onChange={(e) => setPort(e.target.value)} required />
          <Field label="用户名" value={user} onChange={(e) => setUser(e.target.value)} autoComplete="off" placeholder="不需要认证就留空" />
          <Field
            label="密码"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            placeholder={smtp.passwordSet ? "已设置，留空则不修改" : "选填"}
          />
        </div>
        <Field label="发件地址" type="email" value={from} onChange={(e) => setFrom(e.target.value)} autoComplete="off" placeholder="no-reply@example.com" />
        <div className="space-y-3">
          <div className="rounded-xl border border-line bg-surface/75 px-3.5 py-3">
            <Check label="使用 STARTTLS" description="只在可信的内网 SMTP 上关闭。" checked={tls} onChange={setTls} />
          </div>
          {smtp.passwordSet && (
            <div className="rounded-xl border border-line bg-surface/75 px-3.5 py-3">
              <Check
                label="清除已保存的密码"
                description="请同时清空用户名。"
                checked={clearPassword}
                onChange={setClearPassword}
              />
            </div>
          )}
        </div>
      </div>
    </Section>
  );
}

function XMailForm({
  xmail,
  busy,
  onSaved,
  onBusy,
}: {
  xmail: XMailSettings;
  busy: boolean;
  onSaved: (r: SystemSettings) => Promise<void>;
  onBusy: (v: boolean) => void;
}) {
  const toast = useToast();
  const [error, setError] = useState("");
  const [baseUrl, setBaseUrl] = useState(xmail.baseUrl);
  const [apiKey, setApiKey] = useState("");
  const [clearKey, setClearKey] = useState(false);

  useEffect(() => {
    setBaseUrl(xmail.baseUrl);
    setApiKey("");
    setClearKey(false);
  }, [xmail]);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    onBusy(true);
    setError("");
    try {
      const r = await api.updateXMail({ baseUrl: baseUrl.trim(), apiKey, clearKey });
      await onSaved(r);
      toast(r.xmail.enabled ? "xmail 已保存" : "xmail 已停用");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      onBusy(false);
    }
  };

  const reset = async () => {
    if (!window.confirm("放弃后台保存的 xmail 配置，改回服务器环境变量里的值？")) return;
    onBusy(true);
    setError("");
    try {
      const r = await api.resetXMail();
      await onSaved(r);
      toast("已改回环境变量中的 xmail 配置");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      onBusy(false);
    }
  };

  const disable = async () => {
    if (!window.confirm("停用后，邮件中台和用户的收信都会关闭，直到重新填写。")) return;
    onBusy(true);
    setError("");
    try {
      const r = await api.updateXMail({ baseUrl: "", apiKey: "", clearKey: true });
      await onSaved(r);
      toast("xmail 已停用");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      onBusy(false);
    }
  };

  return (
    <Section
      title="收信服务（xmail）"
      description="API Key 保存后不再显示，也不会写入操作记录。"
      icon="inbox"
      action={
        <Badge tone={xmail.enabled ? "seal" : "plain"} dot={xmail.enabled}>
          {xmail.enabled ? (xmail.source === "database" ? "已启用（后台配置）" : "已启用（环境变量）") : "未配置"}
        </Badge>
      }
      onSubmit={submit}
      footer={
        <>
          {xmail.source === "database" && (
            <Button type="button" variant="ghost" onClick={reset} disabled={busy}>
              改回环境变量
            </Button>
          )}
          {xmail.enabled && (
            <Button type="button" variant="ghost" onClick={disable} disabled={busy}>
              停用 xmail
            </Button>
          )}
          <Button type="submit" busy={busy}>保存 xmail</Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <Notice>{error}</Notice>}
        <Field
          label="地址"
          value={baseUrl}
          onChange={(e) => setBaseUrl(e.target.value)}
          autoComplete="off"
          placeholder="https://mail.example.com"
        />
        <Field
          label="API Key"
          type="password"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          autoComplete="new-password"
          placeholder={xmail.keySet ? "已设置，留空则不修改" : "sk_live_..."}
        />
        {xmail.keySet && (
          <div className="rounded-xl border border-line bg-surface/75 px-3.5 py-3">
            <Check
              label="清除已保存的 API Key"
              description="请同时清空 xmail 地址。"
              checked={clearKey}
              onChange={setClearKey}
            />
          </div>
        )}
      </div>
    </Section>
  );
}
