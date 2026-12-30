import { useEffect, type ReactNode } from "react";
import { Icon } from "./Icon";

type AuthPanelProps = {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  status?: ReactNode;
};

export function AuthPanel({ title, subtitle, children, footer, status }: AuthPanelProps) {
  useEffect(() => { document.title = `${title} · XAuth`; }, [title]);
  return (
    <article>
      <header className="mb-6">
        <h1>{title}</h1>
        {subtitle && <p className="mt-2 text-[0.9375rem] text-ink-soft">{subtitle}</p>}
        {status}
      </header>
      {children}
      {footer && <div className="mt-5 border-t border-line pt-5">{footer}</div>}
    </article>
  );
}

export function AuthStatus({ tone, label }: { tone: "issued" | "void"; label: string }) {
  return (
    <p role="status" className={`mt-3 flex items-center gap-2 text-sm font-semibold ${tone === "issued" ? "text-seal" : "text-ink-soft"}`}>
      <Icon name={tone === "issued" ? "check" : "info"} />{label}
    </p>
  );
}
