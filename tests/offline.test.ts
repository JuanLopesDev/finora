import "fake-indexeddb/auto";
import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { offline, synchronize, clearPrivateData } from "@/lib/offline/store";
const user = "user-a";
const command = {
  action: "transaction" as const,
  idempotencyKey: "11111111-1111-4111-8111-111111111111",
  kind: "expense" as const,
  description: "Offline",
  amount: "10.00",
  category: "Lazer",
  date: "2026-12-01",
  status: "settled" as const,
  installments: 1,
  notes: "",
};
beforeEach(async () => {
  await offline.pending.clear();
  await offline.snapshots.clear();
});
afterEach(() => vi.unstubAllGlobals());
it("preserva a chave ao repetir após falha de rede", async () => {
  await offline.pending.put({
    key: command.idempotencyKey,
    userId: user,
    command,
    state: "pending",
    createdAt: 1,
  });
  const fetch = vi
    .fn()
    .mockRejectedValueOnce(new TypeError("offline"))
    .mockResolvedValueOnce(new Response("{}", { status: 200 }));
  vi.stubGlobal("fetch", fetch);
  expect(await synchronize(user)).toHaveLength(1);
  expect(await synchronize(user)).toHaveLength(0);
  expect(fetch.mock.calls[0][1].body).toBe(fetch.mock.calls[1][1].body);
});
it("conflito não é descartado nem reenviado silenciosamente", async () => {
  await offline.pending.put({
    key: command.idempotencyKey,
    userId: user,
    command,
    state: "pending",
    createdAt: 1,
  });
  const fetch = vi.fn().mockResolvedValue(
    new Response(JSON.stringify({ error: "Versão divergente" }), {
      status: 409,
    }),
  );
  vi.stubGlobal("fetch", fetch);
  expect((await synchronize(user))[0].state).toBe("conflict");
  await synchronize(user);
  expect(fetch).toHaveBeenCalledTimes(1);
});
it("sincronização e limpeza são limitadas ao usuário", async () => {
  await offline.pending.put({
    key: command.idempotencyKey,
    userId: "user-b",
    command,
    state: "pending",
    createdAt: 1,
  });
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  await synchronize(user);
  expect(fetch).not.toHaveBeenCalled();
  await clearPrivateData(user);
  expect(await offline.pending.count()).toBe(1);
});
