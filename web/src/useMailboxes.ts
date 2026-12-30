import { useEffect, useState } from "react";
import { api, errorMessage } from "./api";

export type UnifiedMailbox = {
  provider: "outlook" | "xmail";
  address: string;
  assignedAt: string;
  remark?: string;
  groupName?: string;
  status?: "active" | "disabled";
};

export function useMailboxes(userId: string | undefined) {
  const [mailboxes, setMailboxes] = useState<UnifiedMailbox[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!userId) return;
    let active = true;
    const load = async () => {
      const [outlook, xmail] = await Promise.allSettled([
        api.myOutlookMailboxes(),
        api.mailStatus().then((status) => status.configured ? api.myMailboxes() : { mailboxes: [] }),
      ]);
      if (!active) return;
      const boxes: UnifiedMailbox[] = [];
      if (outlook.status === "fulfilled") {
        for (const box of outlook.value.mailboxes ?? []) boxes.push({ ...box, provider: "outlook" });
      }
      if (xmail.status === "fulfilled") {
        for (const box of xmail.value.mailboxes ?? []) boxes.push({ ...box, provider: "xmail" });
      }
      const failed = [outlook, xmail].find((r) => r.status === "rejected");
      setError(failed ? errorMessage(failed.reason) : "");
      setMailboxes(boxes);
    };
    void load();
    return () => { active = false; };
  }, [userId]);

  return { mailboxes, error };
}
