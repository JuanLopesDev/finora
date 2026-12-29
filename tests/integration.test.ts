import { beforeAll, afterAll, describe, it, expect } from "vitest";
import EmbeddedPostgres from "embedded-postgres";
import postgres from "postgres";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  executeCommand,
  getSnapshot,
  ConflictError,
} from "@/modules/finance/application/service";
import { closeDatabase } from "@/lib/db";

let pg: EmbeddedPostgres;
let sql: ReturnType<typeof postgres>;
let dir: string;
const user = crypto.randomUUID(),
  other = crypto.randomUUID();
const key = () => crypto.randomUUID();
const account = async (name = "Conta", opening = "1000.00", owner = user) =>
  (
    await executeCommand(owner, {
      action: "account",
      idempotencyKey: key(),
      name,
      type: "digital",
      opening,
      date: "2026-12-01",
    })
  ).id;
const transaction = (overrides: Record<string, unknown> = {}) => ({
  action: "transaction",
  idempotencyKey: key(),
  kind: "expense",
  description: "Teste",
  amount: "20.00",
  category: "Alimentação",
  date: "2026-12-10",
  status: "settled",
  ...overrides,
});
beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "finora-test-"));
  pg = new EmbeddedPostgres({
    databaseDir: path.join(dir, "pg"),
    user: "postgres",
    password: "test-only",
    port: 55439,
    persistent: false,
    postgresFlags: ["-c", "unix_socket_directories="],
    onLog: () => {},
    onError: console.error,
    initdbFlags: ["--locale=C", "--encoding=UTF8"],
  });
  await pg.initialise();
  await pg.start();
  await pg.createDatabase("finora_test");
  process.env.DATABASE_URL =
    "postgres://postgres:test-only@localhost:55439/finora_test";
  sql = postgres(process.env.DATABASE_URL, { max: 3 });
  for (const name of (await readdir("migrations"))
    .filter((n) => n.endsWith(".sql"))
    .sort())
    await sql.unsafe(await readFile(`migrations/${name}`, "utf8"));
}, 60000);
afterAll(async () => {
  await closeDatabase();
  await sql?.end();
  if (pg && process.env.DATABASE_URL) await pg.stop();
  if (dir) await rm(dir, { recursive: true, force: true });
});
describe("PostgreSQL real — finanças", () => {
  it("receita/despesa persistem e saldo é reconciliável", async () => {
    const id = await account();
    await executeCommand(user, transaction({ accountId: id }));
    await executeCommand(
      user,
      transaction({ kind: "income", accountId: id, amount: "10.10" }),
    );
    const data = await getSnapshot(user);
    expect(data.accounts.find((a) => a.id === id)?.balance).toBe("990.10");
    const totals =
      await sql`select event_id,sum(amount)::text total from postings group by event_id`;
    expect(totals.every((r) => r.total === "0.00")).toBe(true);
  });
  it("transferência atômica move saldo sem renda", async () => {
    const a = await account(),
      b = await account("Destino", "0.00");
    await executeCommand(
      user,
      transaction({
        kind: "transfer",
        accountId: a,
        destinationId: b,
        amount: "120.00",
      }),
    );
    const data = await getSnapshot(user);
    expect(data.accounts.find((x) => x.id === a)?.balance).toBe("880.00");
    expect(data.accounts.find((x) => x.id === b)?.balance).toBe("120.00");
  });
  it("idempotência sobrevive a concorrência e rejeita payload diferente", async () => {
    const a = await account(),
      cmd = transaction({ accountId: a });
    const results = await Promise.all([
      executeCommand(user, cmd),
      executeCommand(user, cmd),
      executeCommand(user, cmd),
    ]);
    expect(new Set(results.map((r) => r.id)).size).toBe(1);
    expect(
      (await getSnapshot(user)).accounts.find((x) => x.id === a)?.balance,
    ).toBe("980.00");
    await expect(
      executeCommand(user, { ...cmd, amount: "21.00" }),
    ).rejects.toBeInstanceOf(ConflictError);
  });
  it("isola usuários e bloqueia referência cruzada", async () => {
    const a = await account("Privada", "0.00", other);
    await expect(
      executeCommand(user, transaction({ accountId: a })),
    ).rejects.toThrow("Conta não encontrada");
    expect((await getSnapshot(user)).accounts.some((x) => x.id === a)).toBe(
      false,
    );
    await expect(
      sql`insert into events(user_id,kind,description,amount,account_id,occurrence,status) values(${user},'expense','Inválida',1,${a},'2026-12-01','planned')`,
    ).rejects.toThrow();
  });
  it("trigger rejeita ledger desbalanceado e edição posterior", async () => {
    const a = await account();
    const id = key();
    await expect(
      sql.begin(async (tx) => {
        await tx`insert into events(id,user_id,kind,description,amount,account_id,occurrence,status) values(${id},${user},'expense','Inválida',1,${a},'2026-12-01','settled')`;
        await tx`insert into postings(user_id,event_id,account_id,bucket,amount) values(${user},${id},${a},'asset',-1)`;
      }),
    ).rejects.toThrow();
    const event = await executeCommand(user, transaction({ accountId: a }));
    await expect(
      sql`update postings set amount=5 where event_id=${event.id}`,
    ).rejects.toThrow();
    await expect(
      sql`update events set amount=5 where id=${event.id}`,
    ).rejects.toThrow();
  });
  it("previsto não afeta saldo e estorno mantém histórico", async () => {
    const a = await account();
    await executeCommand(
      user,
      transaction({ accountId: a, status: "planned" }),
    );
    const result = await executeCommand(user, transaction({ accountId: a }));
    await executeCommand(user, {
      action: "reverse",
      idempotencyKey: key(),
      eventId: result.id,
      version: 1,
      date: "2026-12-11",
    });
    expect(
      (await getSnapshot(user)).accounts.find((x) => x.id === a)?.balance,
    ).toBe("1000.00");
    await expect(
      executeCommand(user, {
        action: "reverse",
        idempotencyKey: key(),
        eventId: result.id,
        version: 1,
        date: "2026-12-11",
      }),
    ).rejects.toBeInstanceOf(ConflictError);
  });
  it("cartão parcela centavos, compromete limite e aceita pagamento parcial", async () => {
    const a = await account();
    const card = (
      await executeCommand(user, {
        action: "card",
        idempotencyKey: key(),
        name: "Cartão",
        limit: "500.00",
        closingDay: 20,
        dueDay: 28,
      })
    ).id;
    await executeCommand(
      user,
      transaction({
        kind: "card_purchase",
        cardId: card,
        amount: "100.00",
        installments: 3,
      }),
    );
    let data = await getSnapshot(user);
    expect(data.cards.find((c) => c.id === card)?.used).toBe("100.00");
    expect(
      data.invoices.filter((i) => i.cardId === card).map((i) => i.amount),
    ).toEqual(["33.34", "33.33", "33.33"]);
    await executeCommand(
      user,
      transaction({
        kind: "card_payment",
        cardId: card,
        accountId: a,
        amount: "50.00",
      }),
    );
    data = await getSnapshot(user);
    expect(data.cards.find((c) => c.id === card)?.used).toBe("50.00");
    expect(data.accounts.find((x) => x.id === a)?.balance).toBe("950.00");
    expect(
      data.invoices.filter((i) => i.cardId === card).map((i) => i.paid),
    ).toEqual(["33.34", "16.66", "0.00"]);
  });
  it("limite é protegido contra duas compras concorrentes", async () => {
    const card = (
      await executeCommand(user, {
        action: "card",
        idempotencyKey: key(),
        name: "Limite baixo",
        limit: "100.00",
        closingDay: 20,
        dueDay: 28,
      })
    ).id;
    const results = await Promise.allSettled([
      executeCommand(
        user,
        transaction({ kind: "card_purchase", cardId: card, amount: "60.00" }),
      ),
      executeCommand(
        user,
        transaction({ kind: "card_purchase", cardId: card, amount: "60.00" }),
      ),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(
      (await getSnapshot(user)).cards.find((c) => c.id === card)?.used,
    ).toBe("60.00");
  });
  it("metas usam versão e contribuições não alteram ledger", async () => {
    const g = (
      await executeCommand(user, {
        action: "goal",
        idempotencyKey: key(),
        name: "Viagem",
        target: "200.00",
      })
    ).id;
    const [{ n: before }] = await sql`select count(*)::int n from postings`;
    await executeCommand(user, {
      action: "contribution",
      idempotencyKey: key(),
      goalId: g,
      amount: "50.00",
      version: 1,
    });
    await expect(
      executeCommand(user, {
        action: "contribution",
        idempotencyKey: key(),
        goalId: g,
        amount: "10.00",
        version: 1,
      }),
    ).rejects.toBeInstanceOf(ConflictError);
    const [{ n: after }] = await sql`select count(*)::int n from postings`;
    expect(before).toBe(after);
    expect((await getSnapshot(user)).goals.find((x) => x.id === g)?.saved).toBe(
      "50.00",
    );
  });
});
it("liquidação de transferência prevista conserva o destino e exige versão", async () => {
  const a = await account("Origem prevista"),
    b = await account("Destino previsto", "0.00");
  const e = await executeCommand(
    user,
    transaction({
      kind: "transfer",
      accountId: a,
      destinationId: b,
      status: "planned",
      amount: "123.45",
    }),
  );
  await executeCommand(user, {
    action: "state",
    idempotencyKey: key(),
    eventId: e.id,
    version: 1,
    status: "settled",
    date: "2026-12-11",
  });
  const data = await getSnapshot(user);
  expect(data.accounts.find((x) => x.id === a)?.balance).toBe("876.55");
  expect(data.accounts.find((x) => x.id === b)?.balance).toBe("123.45");
  await expect(
    executeCommand(user, {
      action: "state",
      idempotencyKey: key(),
      eventId: e.id,
      version: 1,
      status: "settled",
      date: "2026-12-11",
    }),
  ).rejects.toBeInstanceOf(ConflictError);
});
it("upsert de orçamento retorna o mesmo recurso e mantém o novo limite", async () => {
  const c = {
    action: "budget",
    idempotencyKey: key(),
    category: "Saúde",
    month: "2026-12",
    amount: "100.00",
  };
  const first = await executeCommand(user, c);
  const second = await executeCommand(user, {
    ...c,
    idempotencyKey: key(),
    amount: "200.00",
  });
  expect(first.id).toBe(second.id);
  expect(
    (await getSnapshot(user)).budgets.find((b) => b.id === first.id)?.amount,
  ).toBe("200.00");
});
it("banco rejeita evento liquidado sem partidas", async () => {
  await expect(
    sql`insert into events(user_id,kind,description,amount,occurrence,status) values(${user},'expense','Sem partidas',1,'2026-12-01','settled')`,
  ).rejects.toThrow();
});
it("edita nome e tipo sem alterar saldo, exige versão atual e isola o proprietário", async () => {
  const a = await account("Nome antigo");
  const cmd = {
    action: "editAccount",
    idempotencyKey: key(),
    accountId: a,
    version: 1,
    name: "Conta renomeada",
    type: "checking",
  };
  await executeCommand(user, cmd);
  const row = (await getSnapshot(user)).accounts.find((x) => x.id === a)!;
  expect(row.name).toBe("Conta renomeada");
  expect(row.type).toBe("checking");
  expect(row.balance).toBe("1000.00");
  expect(row.version).toBe(2);
  await expect(
    executeCommand(user, { ...cmd, idempotencyKey: key() }),
  ).rejects.toBeInstanceOf(ConflictError);
  await expect(
    executeCommand(other, { ...cmd, idempotencyKey: key(), version: 2 }),
  ).rejects.toThrow("Conta não encontrada");
  expect(
    await sql`select * from account_changes where user_id=${user} and account_id=${a}`,
  ).toHaveLength(1);
});
it("arquiva somente conta zerada e sem previsões e preserva histórico", async () => {
  const a = await account("Conta encerrada", "0.00");
  const draft = await executeCommand(
    user,
    transaction({ accountId: a, status: "planned" }),
  );
  await expect(
    executeCommand(user, {
      action: "archive",
      idempotencyKey: key(),
      accountId: a,
      version: 1,
    }),
  ).rejects.toThrow("previsões");
  await executeCommand(user, {
    action: "state",
    idempotencyKey: key(),
    eventId: draft.id,
    version: 1,
    status: "cancelled",
    date: "2026-12-10",
  });
  await executeCommand(user, {
    action: "archive",
    idempotencyKey: key(),
    accountId: a,
    version: 1,
  });
  const snapshot = await getSnapshot(user);
  expect(snapshot.accounts.find((x) => x.id === a)?.archived).toBe(true);
  expect(snapshot.events.some((e) => e.id === draft.id)).toBe(true);
  await expect(
    executeCommand(user, transaction({ accountId: a })),
  ).rejects.toThrow("arquivada");
  const nonzero = await account();
  await expect(
    executeCommand(user, {
      action: "archive",
      idempotencyKey: key(),
      accountId: nonzero,
      version: 1,
    }),
  ).rejects.toThrow("saldo");
});
it("ajuste negativo altera saldo sem virar despesa e estorno reconcilia", async () => {
  const a = await account();
  const e = await executeCommand(
    user,
    transaction({ kind: "adjustment", amount: "-10.55", accountId: a }),
  );
  expect(
    (await getSnapshot(user)).accounts.find((x) => x.id === a)?.balance,
  ).toBe("989.45");
  await executeCommand(user, {
    action: "reverse",
    idempotencyKey: key(),
    eventId: e.id,
    version: 1,
    date: "2026-12-11",
  });
  expect(
    (await getSnapshot(user)).accounts.find((x) => x.id === a)?.balance,
  ).toBe("1000.00");
  await expect(
    executeCommand(
      user,
      transaction({ kind: "expense", amount: "-10.00", accountId: a }),
    ),
  ).rejects.toThrow();
});

describe("perfis privados e preferências", () => {
  it("persiste alterações por proprietário sem aceitar user_id do cliente", async () => {
    const {
      ensureProfile,
      patchProfile,
      readProfile,
      setAvatar,
      requestDeletion,
    } = await import("@/modules/profile/service");
    await ensureProfile(user, "Juan Lopes");
    await ensureProfile(other, "Outra pessoa");
    await patchProfile(user, {
      name: "Juan Silva",
      theme: "dark",
      syncNotices: false,
    });
    expect(await readProfile(user)).toMatchObject({
      name: "Juan Silva",
      theme: "dark",
      syncNotices: false,
    });
    expect(await readProfile(other)).toMatchObject({
      name: "Outra pessoa",
      theme: "system",
      syncNotices: true,
    });
    await expect(
      patchProfile(user, { user_id: other, name: "Ataque" }),
    ).rejects.toThrow();
    await expect(setAvatar(user, other + "/avatar.webp")).rejects.toThrow();
    await setAvatar(user, user + "/avatar.webp");
    expect((await readProfile(other)).avatarPath).toBeNull();
    expect((await readProfile(user)).avatarPath).toBe(user + "/avatar.webp");
    await setAvatar(user, null);
    await expect(requestDeletion(user, "sim")).rejects.toThrow();
    await requestDeletion(user, "EXCLUIR MINHA CONTA");
    const first = (await readProfile(user)).deletionRequestedAt;
    await requestDeletion(user, "EXCLUIR MINHA CONTA");
    expect((await readProfile(user)).deletionRequestedAt).toBe(first);
    expect((await readProfile(other)).deletionRequestedAt).toBeNull();
    const rls =
      await sql`select relrowsecurity from pg_class where relname in ('profiles','account_deletion_requests','profile_security_attempts')`;
    expect(rls).toHaveLength(3);
    expect(rls.every((r) => r.relrowsecurity)).toBe(true);
  });
});

describe("políticas de fotos privadas", () => {
  it("impede leitura, upload e remoção de arquivos de outro proprietário", async () => {
    await sql.unsafe(`CREATE ROLE authenticated NOLOGIN; CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 CREATE SCHEMA storage; CREATE TABLE storage.buckets(id text PRIMARY KEY,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 CREATE TABLE storage.objects(id uuid DEFAULT gen_random_uuid(),bucket_id text,name text);
 ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
 CREATE FUNCTION storage.foldername(text) RETURNS text[] LANGUAGE sql IMMUTABLE AS $$ SELECT (string_to_array($1,'/'))[1:array_length(string_to_array($1,'/'),1)-1] $$;
 GRANT USAGE ON SCHEMA storage,auth TO authenticated; GRANT SELECT,INSERT,DELETE ON storage.objects TO authenticated;`);
    await sql.unsafe(await readFile("supabase/avatars.sql", "utf8"));
    await sql`insert into storage.objects(bucket_id,name) values ('avatars',${user + "/own.webp"}),('avatars',${other + "/private.webp"})`;
    await sql.begin(async (tx) => {
      await tx.unsafe("SET LOCAL ROLE authenticated");
      await tx`select set_config('request.jwt.claim.sub',${user},true)`;
      expect(await tx`select name from storage.objects`).toEqual([
        { name: user + "/own.webp" },
      ]);
      expect(
        await tx`delete from storage.objects where name=${other + "/private.webp"} returning name`,
      ).toHaveLength(0);
      await tx`insert into storage.objects(bucket_id,name) values ('avatars',${user + "/new.webp"})`;
    });
    await expect(
      sql.begin(async (tx) => {
        await tx.unsafe("SET LOCAL ROLE authenticated");
        await tx`select set_config('request.jwt.claim.sub',${user},true)`;
        await tx`insert into storage.objects(bucket_id,name) values ('avatars',${other + "/attack.webp"})`;
      }),
    ).rejects.toThrow();
    const [bucket] =
      await sql`select public,file_size_limit from storage.buckets where id='avatars'`;
    expect(bucket.public).toBe(false);
    expect(Number(bucket.file_size_limit)).toBe(3145728);
  });
});
