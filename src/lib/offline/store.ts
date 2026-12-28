import Dexie, { type Table } from "dexie";
import type { Command, Snapshot } from "@/modules/finance/domain/contracts";
export type Pending = {
  key: string;
  userId: string;
  command: Command;
  state: "pending" | "conflict" | "error";
  error?: string;
  createdAt: number;
};
class OfflineDatabase extends Dexie {
  snapshots!: Table<
    { userId: string; data: Snapshot; updatedAt: number },
    string
  >;
  pending!: Table<Pending, string>;
  constructor() {
    super("finora-private-v1");
    this.version(1).stores({
      snapshots: "userId",
      pending: "key,userId,state,createdAt",
    });
  }
}
export const offline = new OfflineDatabase();
export async function clearPrivateData(userId: string) {
  await offline.transaction(
    "rw",
    offline.snapshots,
    offline.pending,
    async () => {
      await offline.snapshots.delete(userId);
      await offline.pending.where("userId").equals(userId).delete();
    },
  );
}
export async function synchronize(userId: string) {
  const list = await offline.pending
    .where("userId")
    .equals(userId)
    .sortBy("createdAt");
  for (const item of list) {
    if (item.state !== "pending") continue;
    let response: Response;
    try {
      response = await fetch("/api/finance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item.command),
      });
    } catch {
      break;
    }
    if (response.ok) {
      await offline.pending.delete(item.key);
      continue;
    }
    if (response.status === 401 || response.status >= 500) break;
    const result = await response
      .json()
      .catch(() => ({ error: "Operação requer revisão." }));
    await offline.pending.update(item.key, {
      state: response.status === 409 ? "conflict" : "error",
      error: result.error,
    });
  }
  return offline.pending.where("userId").equals(userId).toArray();
}
