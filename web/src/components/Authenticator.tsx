import type { ReactNode } from "react";

// Only local artwork. Never look up an issuer on a remote icon service.
const marks: Record<string, ReactNode> = {
  github: (
    <>
      <path fill="currentColor" d="M12 .7a11.6 11.6 0 0 0-3.67 22.6c.58.1.8-.26.8-.57v-2.16c-3.25.71-3.94-1.38-3.94-1.38-.54-1.34-1.3-1.7-1.3-1.7-1.06-.72.08-.7.08-.7 1.17.08 1.79 1.2 1.79 1.2 1.04 1.78 2.73 1.27 3.4.97.1-.75.4-1.26.74-1.55-2.59-.3-5.31-1.3-5.31-5.76 0-1.28.46-2.32 1.2-3.14-.12-.3-.52-1.48.12-3.09 0 0 .98-.31 3.2 1.19 1.9-.53 3.98-.53 5.84 0 2.22-1.5 3.2-1.19 3.2-1.19.64 1.61.24 2.79.12 3.09a4.49 4.49 0 0 1 1.2 3.14c0 4.48-2.72 5.46-5.32 5.75.42.36.8 1.07.8 2.16v3.2c0 .3.2.68.79.56A11.6 11.6 0 0 0 12 .7Z"/>
    </>
  ),
  google: (
    <>
      <path fill="#4285f4" d="M23 12q0-1.3-.2-2H12v4.3h6.3q-.4 2-2.4 3.4l3.6 2.8C22 18.5 23 15.4 23 12Z"/>
      <path fill="#34a853" d="M12 23.4q4.6 0 7.6-3l-3.6-2.8a6.9 6.9 0 0 1-10.5-3.5l-3.7 2.8A11.4 11.4 0 0 0 12 23.4"/>
      <path fill="#fbbc05" d="M5.5 14.1a7 7 0 0 1 0-4.3L1.8 7a11.5 11.5 0 0 0 0 10Z"/>
      <path fill="#ea4335" d="M5.5 9.9A6.9 6.9 0 0 1 16.7 7L20 3.7A11.5 11.5 0 0 0 1.8 7Z"/>
    </>
  ),
  figma: (
    <>
      <path fill="#f24e1e" d="M12 0H8a4 4 0 0 0 0 8h4Z"/>
      <path fill="#ff7262" d="M12 0h4a4 4 0 0 1 0 8h-4Z"/>
      <path fill="#a259ff" d="M12 8H8a4 4 0 0 0 0 8h4Z"/>
      <circle fill="#1abcfe" cx="16" cy="12" r="4"/>
      <path fill="#0acf83" d="M12 16H8a4 4 0 1 0 4 4Z"/>
    </>
  ),
};

export function IssuerIcon({ issuer }: { issuer: string }) {
  const key = issuer.trim().toLowerCase();
  return (
    <span aria-hidden="true" className="issuer-icon grid size-10 shrink-0 place-items-center rounded-xl border border-print/10 bg-[#fffef9] font-bold text-print">
      {Object.hasOwn(marks, key) ? <svg width="25" height="25" viewBox="0 0 24 24">{marks[key]}</svg> : Array.from(issuer)[0]?.toUpperCase()}
    </span>
  );
}

/** Seconds left drawn as a ring that empties, turning red in the last five seconds. */
export function Countdown({ left, period }: { left: number; period: number }) {
  const low = left <= 5;
  const r = 15;
  const c = 2 * Math.PI * r;
  return (
    <span className="countdown relative grid size-11 shrink-0 place-items-center" role="img" aria-label={left > 0 ? `${left} 秒后刷新` : "验证码已过期，等待刷新"}>
      <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="18" cy="18" r={r} fill="none" className="stroke-line" strokeWidth="2.5" />
        <circle
          cx="18"
          cy="18"
          r={r}
          fill="none"
          className={`transition-[stroke-dashoffset] duration-1000 ease-linear ${low ? "stroke-void" : "stroke-ink"}`}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - left / period)}
        />
      </svg>
      <span className={`text-[0.75rem] font-semibold tabular-nums ${low ? "text-void" : "text-ink"}`}>{left}</span>
    </span>
  );
}
