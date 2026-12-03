import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage, type TotpEntry } from "./api";
import { codeDeadline } from "./totp";

/** One refresh clock for both vaults; expired codes stay expired on failure. */
export function useTotpEntries(fetchEntries: () => Promise<{ entries: TotpEntry[] }>) {
  const [rows, setRows] = useState<TotpEntry[] | null>(null);
  const [error, setError] = useState("");
  const [clockSkewSeconds, setClockSkewSeconds] = useState(0);
  const [refreshAt, setRefreshAt] = useState<number | null>(null);
  const generation = useRef(0);
  const pending = useRef(false);

  const load = useCallback(async () => {
    const current = ++generation.current;
    pending.current = true;
    const startedAt = Date.now();
    try {
      const result = await fetchEntries();
      if (current !== generation.current) return;
      const serverTime = result.entries[0]?.generatedAt;
      setClockSkewSeconds(serverTime === undefined ? 0 : Math.round((serverTime - (startedAt + Date.now()) / 2) / 1000));
      const entries = result.entries.map((entry) => ({ ...entry, validUntil: codeDeadline(entry, startedAt) }));
      setRows(entries);
      setError("");
      // Retry already-expired responses without spinning on a slow connection.
      const firstDeadline = entries.reduce((first, entry) => Math.min(first, entry.validUntil), Infinity);
      setRefreshAt(entries.length ? Math.max(Date.now() + 100, firstDeadline) : null);
    } catch (cause) {
      if (current !== generation.current) return;
      setError(errorMessage(cause));
      setRefreshAt(Date.now() + 3000);
    } finally {
      if (current === generation.current) pending.current = false;
    }
  }, [fetchEntries]);

  // Resume events and the expiry timer can fire together. Manual reloads
  // after an edit still supersede any request started before the change.
  const refreshIfVisible = useCallback(() => {
    if (!pending.current && document.visibilityState === "visible") void load();
  }, [load]);

  useEffect(() => {
    refreshIfVisible();
    window.addEventListener("focus", refreshIfVisible);
    window.addEventListener("online", refreshIfVisible);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => {
      generation.current++;
      pending.current = false;
      window.removeEventListener("focus", refreshIfVisible);
      window.removeEventListener("online", refreshIfVisible);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [refreshIfVisible]);

  useEffect(() => {
    if (refreshAt === null) return;
    const timer = window.setTimeout(refreshIfVisible, Math.max(0, refreshAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [refreshAt, refreshIfVisible]);

  const clockWarning = Math.abs(clockSkewSeconds) >= 10
    ? `服务器与此设备的系统时间相差约 ${Math.abs(clockSkewSeconds)} 秒，可能导致验证码被拒绝。请核对两端时间并开启自动校时。`
    : "";

  return { rows, error, clockWarning, setError, load };
}
