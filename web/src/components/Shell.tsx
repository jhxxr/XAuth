import { useEffect, useState, type ReactNode } from "react";
import { api } from "../api";
import { Link, navigate, useLocation } from "../router";
import { displayName, useSession } from "../session";
import { useTheme, type ThemePreference } from "../theme";
import guardian from "../assets/guardian.svg";
import { Dialog } from "./Dialog";
import { Icon, type IconName } from "./Icon";
import { Avatar, Button } from "./ui";
import "./shell.css";

function Brand() {
  return (
    <span className="brand">
      <img src="/favicon.svg" width="38" height="38" alt="" />XAuth
    </span>
  );
}

export function Guardian() {
  return <img src={guardian} width="440" height="308" alt="" className="guardian" />;
}

const themeMeta: Record<ThemePreference, { label: string; icon: IconName }> = {
  light: { label: "浅色", icon: "sun" },
  system: { label: "自动", icon: "monitor" },
  dark: { label: "深色", icon: "moon" },
};

function ThemeSwitch({ compact = false, className = "" }: { compact?: boolean; className?: string }) {
  const { preference, setPreference, cycle } = useTheme();
  const current = themeMeta[preference];

  if (compact) {
    return (
      <button
        type="button"
        onClick={cycle}
        aria-label={`切换主题（当前：${current.label}）`}
        title={`当前主题为${current.label}`}
        className={`grid size-10 shrink-0 place-items-center rounded-full border-[1.5px] border-print bg-[#fffef9] text-print transition-colors hover:bg-white ${className}`}
      >
        <Icon name={current.icon} className="size-4" />
      </button>
    );
  }

  return (
    <div
      role="group"
      aria-label="外观主题"
      className={`grid grid-cols-3 gap-0.5 rounded-xl border border-line bg-surface-subtle p-1 ${className}`}
    >
      {(["light", "system", "dark"] as const).map((mode) => {
        const meta = themeMeta[mode];
        const active = preference === mode;
        return (
          <button
            key={mode}
            type="button"
            aria-pressed={active}
            onClick={() => setPreference(mode)}
            className="flex h-10 items-center justify-center gap-1 rounded-lg px-2 text-[0.71875rem] font-medium whitespace-nowrap text-ink-soft transition-colors hover:text-ink aria-pressed:bg-surface aria-pressed:text-ink aria-pressed:shadow-[0_0_0_1px_var(--color-line),var(--shadow-xs)]"
          >
            <Icon name={meta.icon} className="size-3.5" />
            <span>{meta.label}</span>
          </button>
        );
      })}
    </div>
  );
}

type NavItem = { href: string; label: string; icon: IconName };
type NavGroup = { label: string; items: NavItem[] };

const mailAdmin: NavItem = { href: "/admin/mail", label: "邮件中台", icon: "inbox" };

function navFor(isAdmin: boolean): NavGroup[] {
  const personal: NavGroup = {
    label: "个人",
    items: [
      { href: "/account", label: "我的账户", icon: "apps" },
      { href: "/mail", label: "我的邮箱", icon: "mail" },
      { href: "/totp", label: "验证器", icon: "timer" },
      { href: "/settings", label: "账户设置", icon: "settings" },
    ],
  };
  if (isAdmin) {
    return [
      personal,
      {
        label: "管理",
        items: [
          { href: "/admin", label: "管理面板", icon: "shield" },
          { href: "/admin/users", label: "用户目录", icon: "users" },
          { href: "/admin/invites", label: "注册与邀请", icon: "mail" },
          { href: "/admin/apps", label: "接入应用", icon: "apps" },
          mailAdmin,
          { href: "/admin/mail-console", label: "邮箱操作台", icon: "monitor" },
          { href: "/admin/totp", label: "共享验证器", icon: "timer" },
          { href: "/admin/settings", label: "系统设置", icon: "settings" },
        ],
      },
      {
        label: "安全",
        items: [
          { href: "/admin/events", label: "操作记录", icon: "history" },
          { href: "/admin/keys", label: "签名密钥", icon: "key" },
        ],
      },
    ];
  }
  return [personal];
}

function NavLinks({ items, path, onPick }: { items: NavItem[]; path: string; onPick?: () => void }) {
  return items.map(({ href, icon, label }) => (
    <Link key={href} href={href} aria-current={path === href ? "page" : undefined} onClick={onPick} className="nav-link">
      <Icon name={icon} className="size-[1.125rem]" />
      {label}
    </Link>
  ));
}

function Navigation({ wide }: { wide: boolean }) {
  const { path } = useLocation();
  const { session, setUser } = useSession();
  const [menu, setMenu] = useState<"account" | "admin" | "all" | null>(null);
  const [busy, setBusy] = useState(false);
  const close = () => setMenu(null);
  const user = session?.user;
  if (!user) return null;

  const groups = navFor(user.isAdmin);
  const admin = user.isAdmin && path.startsWith("/admin");
  const tabs = groups[admin ? 1 : 0].items.slice(0, 4);
  const signOut = async () => {
    setBusy(true);
    try {
      await api.logout();
    } finally {
      setUser(null);
      navigate("/login", { replace: true });
    }
  };

  return (
    <header className={wide ? "site-header workspace-default" : "site-header"}>
      <Link href="/account" aria-label="XAuth 账户"><Brand /></Link>
      <nav className="top-tabs" aria-label="主导航">
        <NavLinks items={tabs} path={path} />
        {admin && (
          <button
            type="button" className="nav-link" aria-expanded={menu === "admin"}
            aria-haspopup="dialog" onClick={() => setMenu("admin")}
            data-active={path !== mailAdmin.href && !tabs.some((t) => t.href === path)}
          >
            <Icon name="more" />更多
          </button>
        )}
      </nav>
      <div className="header-actions">
        {user.isAdmin && (
          <>
            <Link href={mailAdmin.href} className="space-switch mail-shortcut" aria-current={path === mailAdmin.href ? "page" : undefined}>
              <Icon name={mailAdmin.icon} />
              {mailAdmin.label}
            </Link>
            <Link href={admin ? "/account" : "/admin"} className="space-switch">
              <Icon name={admin ? "user" : "shield"} className="hidden size-4 sm:block" />
              {admin ? "我的账户" : "管理面板"}
              <Icon name="arrowUpRight" className="size-3.5" />
            </Link>
          </>
        )}
        <button
          className="profile-button" type="button" aria-label="账户菜单" aria-expanded={menu === "account"}
          aria-haspopup="dialog" onClick={() => setMenu("account")}
        >
          <Avatar text={displayName(user)} src={user.avatarUrl} />
          <Icon name="chevron" className="size-4 rotate-90" />
        </button>
        <button
          className="mobile-menu" type="button" aria-label="打开导航" aria-expanded={menu === "all"}
          aria-haspopup="dialog" onClick={() => setMenu("all")}
        >
          <Icon name="menu" className="size-6" />
        </button>
      </div>
      <Dialog open={menu !== null} onClose={close} title={menu === "account" ? "账户菜单" : menu === "admin" ? "管理与安全" : "导航"}>
        {menu !== "admin" && (
          <div className="mb-5 flex items-center gap-3">
            <Avatar text={displayName(user)} src={user.avatarUrl} size="lg" />
            <div className="min-w-0">
              <p className="truncate font-semibold">{displayName(user)}</p>
              {user.name && <p className="break-all text-sm text-ink-soft">{user.email}</p>}
            </div>
          </div>
        )}
        <nav aria-label="全部功能" className="space-y-4">
          {groups.map((g, i) => {
            if ((menu === "admin" && i === 0) || (menu === "account" && i > 0)) return null;
            return (
              <div key={g.label}>
                <p className="field-label mb-2">{g.label}</p>
                <div className="drawer-links">
                  <NavLinks items={g.items} path={path} onPick={close} />
                </div>
              </div>
            );
          })}
        </nav>
        {menu !== "admin" && (
          <div className="mt-5 grid gap-4 border-t border-line pt-4">
            <ThemeSwitch />
            <Button variant="secondary" busy={busy} onClick={signOut}><Icon name="logout" />退出登录</Button>
          </div>
        )}
      </Dialog>
    </header>
  );
}

type ShellProps = {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  width?: "default" | "narrow" | "dashboard";
  children: ReactNode;
};

export function AppShell({ title, description, actions, width = "default", children }: ShellProps) {
  useEffect(() => { document.title = `${title} · XAuth`; }, [title]);
  return (
    <>
      <Navigation wide={width === "default"} />
      <main className={`workspace workspace-${width}`}>
        {width !== "dashboard" && (
          <div className="page-heading">
            <div className="min-w-0">
              <h1>{title}</h1>
              {description && <p className="mt-1 text-sm leading-5 text-ink-soft">{description}</p>}
            </div>
            {actions && <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div>}
          </div>
        )}
        {children}
      </main>
    </>
  );
}

export function Centered({ children }: { children: ReactNode }) {
  const { session } = useSession();
  const host = session ? new URL(session.issuer).host : "";
  return (
    <main className="auth-page">
      <div className="auth-card">
        <div className="auth-art">
          <Brand />
          <ThemeSwitch compact />
          <Guardian />
        </div>
        <div className="auth-content">
          <div className="w-full min-w-0">{children}</div>
          {host && (
            <p className="auth-domain">
              <Icon name="lock" className="size-3.5" />
              <span className="break-all">{host}</span>
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
