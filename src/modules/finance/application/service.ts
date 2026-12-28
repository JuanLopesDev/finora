import { sql } from "drizzle-orm";
import { database } from "@/lib/db";
import {
  commandSchema,
  type Command,
  type Snapshot,
} from "../domain/contracts";
import {
  createPostings,
  reversePostings,
  type Posting,
  type EventKind,
} from "../domain/ledger";
import { Decimal, money, positive, installments } from "../domain/money";
import { invoiceDates, shiftMonth } from "../domain/dates";
export class ConflictError extends Error {}

export async function executeCommand(userId: string, raw: unknown) {
  const command = commandSchema.parse(raw);
  return database().transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${userId}, 0))`,
    );
    const [existing] = await tx.execute<{
      payload: Command;
      result: { id: string };
    }>(
      sql`select payload,result from operations where user_id=${userId} and key=${command.idempotencyKey}`,
    );
    if (existing) {
      if (
        JSON.stringify(
          existing.payload,
          Object.keys(existing.payload).sort(),
        ) !== JSON.stringify(command, Object.keys(command).sort())
      )
        throw new ConflictError("Esta operação já foi usada com outros dados.");
      return existing.result;
    }
    const [rate] = await tx.execute<{ n: number }>(
      sql`select count(*)::int n from operations where user_id=${userId} and created_at>now()-interval '1 minute'`,
    );
    if (rate.n >= 120)
      throw new Error(
        "Muitas operações. Aguarde um minuto antes de continuar.",
      );
    const id = crypto.randomUUID();
    let resultId = id;
    const ownedAccount = async (accountId?: string) => {
      const [row] = await tx.execute(
        sql`select id from accounts where id=${accountId ?? null} and user_id=${userId} and archived=false`,
      );
      if (!row) throw new Error("Conta não encontrada ou arquivada.");
    };
    const insertPostings = async (eventId: string, postings: Posting[]) => {
      for (const p of postings)
        await tx.execute(
          sql`insert into postings(user_id,event_id,account_id,card_id,bucket,amount) values(${userId},${eventId},${p.accountId},${p.cardId},${p.bucket},${p.amount})`,
        );
    };
    const insertEvent = async (
      eventId: string,
      c: {
        kind: string;
        description: string;
        amount: string;
        accountId?: string;
        destinationId?: string;
        cardId?: string;
        category: string;
        date: string;
        dueDate?: string;
        status: string;
        notes?: string;
      },
    ) => {
      await tx.execute(
        sql`insert into events(id,user_id,kind,description,amount,account_id,destination_id,card_id,category,occurrence,due_date,status,notes) values(${eventId},${userId},${c.kind},${c.description},${c.amount},${c.accountId ?? null},${c.destinationId ?? null},${c.cardId ?? null},${c.category},${c.date},${c.dueDate ?? null},${c.status},${c.notes ?? ""})`,
      );
    };
    switch (command.action) {
      case "account": {
        await tx.execute(
          sql`insert into accounts(id,user_id,name,type) values(${id},${userId},${command.name},${command.type})`,
        );
        const opening = money(command.opening);
        if (!new Decimal(opening).isZero()) {
          const eventId = crypto.randomUUID();
          await insertEvent(eventId, {
            kind: "opening",
            description: "Saldo inicial",
            amount: opening,
            accountId: id,
            category: "",
            date: command.date,
            status: "settled",
          });
          await insertPostings(eventId, createPostings("opening", opening, id));
        }
        break;
      }
      case "transaction": {
        const c = command;
        if (c.kind === "adjustment") {
          if (new Decimal(money(c.amount)).isZero())
            throw new Error("O ajuste não pode ser zero.");
        } else positive(c.amount);
        const isCard = c.kind === "card_purchase" || c.kind === "card_payment";
        if (!["card_purchase"].includes(c.kind))
          await ownedAccount(c.accountId);
        if (c.kind === "transfer") await ownedAccount(c.destinationId);
        const [card] = isCard
          ? await tx.execute<{
              id: string;
              credit_limit: string;
              closing_day: number;
              due_day: number;
            }>(
              sql`select * from cards where id=${c.cardId ?? null} and user_id=${userId}`,
            )
          : [];
        if (isCard && !card) throw new Error("Cartão não encontrado.");
        if (isCard && c.status !== "settled")
          throw new Error(
            "Compras e pagamentos de cartão precisam ser efetivados.",
          );
        if (c.kind !== "card_purchase" && c.installments !== 1)
          throw new Error(
            "Parcelamento está disponível para compras no cartão.",
          );
        const postings = createPostings(
          c.kind,
          c.amount,
          c.accountId,
          c.destinationId,
          c.cardId,
        );
        if (card) {
          const [balance] = await tx.execute<{ used: string }>(
            sql`select coalesce(-sum(amount),0)::text as used from postings where card_id=${card.id} and user_id=${userId}`,
          );
          if (
            c.kind === "card_purchase" &&
            new Decimal(balance.used).plus(c.amount).gt(card.credit_limit)
          )
            throw new Error("A compra excede o limite disponível.");
          if (
            c.kind === "card_payment" &&
            new Decimal(c.amount).gt(balance.used)
          )
            throw new Error("Pagamento maior que a obrigação do cartão.");
        }
        await insertEvent(id, c);
        if (c.status === "settled") await insertPostings(id, postings);
        if (c.kind === "card_purchase" && card) {
          const values = installments(c.amount, c.installments);
          const first = invoiceDates(c.date, card.closing_day, card.due_day);
          for (let i = 0; i < values.length; i++) {
            const closing = shiftMonth(first.closing, i, card.closing_day);
            const due = shiftMonth(first.due, i, card.due_day);
            const [invoice] = await tx.execute<{ id: string }>(
              sql`insert into invoices(user_id,card_id,closing,due) values(${userId},${card.id},${closing},${due}) on conflict(card_id,closing) do update set card_id=excluded.card_id returning id`,
            );
            await tx.execute(
              sql`insert into invoice_items(user_id,invoice_id,event_id,installment,amount) values(${userId},${invoice.id},${id},${i + 1},${values[i]})`,
            );
          }
        }
        if (c.kind === "card_payment" && card) {
          let remainder = new Decimal(c.amount);
          const invoices = await tx.execute<{
            id: string;
            outstanding: string;
          }>(
            sql`select i.id, (coalesce((select sum(ii.amount) from invoice_items ii join events e on e.id=ii.event_id and e.user_id=ii.user_id where ii.invoice_id=i.id and ii.user_id=${userId} and e.reversed_by is null),0)-coalesce((select sum(p.amount) from invoice_payments p join events e on e.id=p.event_id and e.user_id=p.user_id where p.invoice_id=i.id and p.user_id=${userId} and e.reversed_by is null),0))::text outstanding from invoices i where i.user_id=${userId} and i.card_id=${card.id} order by i.due,i.id`,
          );
          for (const invoice of invoices) {
            if (remainder.lte(0)) break;
            const amount = Decimal.min(
              remainder,
              Decimal.max(invoice.outstanding, 0),
            );
            if (amount.gt(0)) {
              await tx.execute(
                sql`insert into invoice_payments(user_id,invoice_id,event_id,amount) values(${userId},${invoice.id},${id},${amount.toFixed(2)})`,
              );
              remainder = remainder.minus(amount);
            }
          }
          if (!remainder.isZero())
            throw new Error("Não foi possível alocar o pagamento às faturas.");
        }
        break;
      }
      case "editAccount":
      case "archive": {
        const [account] = await tx.execute<{
          name: string;
          type: string;
          version: number;
          archived: boolean;
        }>(
          sql`select name,type,version,archived from accounts where id=${command.accountId} and user_id=${userId} for update`,
        );
        if (!account) throw new Error("Conta não encontrada.");
        if (account.archived || account.version !== command.version)
          throw new ConflictError(
            "A conta foi alterada em outro dispositivo. Atualize os dados e revise a operação.",
          );
        if (command.action === "archive") {
          const [planned] = await tx.execute<{ n: number }>(
            sql`select count(*)::int n from events where user_id=${userId} and status in ('planned','pending') and (account_id=${command.accountId} or destination_id=${command.accountId})`,
          );
          if (planned.n > 0)
            throw new Error(
              "Liquide ou cancele as previsões desta conta antes de arquivar.",
            );
          const [balance] = await tx.execute<{ balance: string }>(
            sql`select coalesce(sum(amount),0)::text balance from postings where account_id=${command.accountId} and user_id=${userId}`,
          );
          if (!new Decimal(balance.balance).isZero())
            throw new Error(
              "Zere ou transfira o saldo antes de arquivar a conta.",
            );
          await tx.execute(
            sql`update accounts set archived=true,version=version+1 where id=${command.accountId} and user_id=${userId}`,
          );
        } else {
          await tx.execute(
            sql`update accounts set name=${command.name},type=${command.type},version=version+1 where id=${command.accountId} and user_id=${userId}`,
          );
        }
        await tx.execute(
          sql`insert into account_changes(user_id,account_id,operation,previous_name,previous_type,previous_version) values(${userId},${command.accountId},${command.action === "archive" ? "archive" : "edit"},${account.name},${account.type},${account.version})`,
        );
        break;
      }
      case "state": {
        const [event] = await tx.execute<{
          kind: EventKind;
          amount: string;
          account_id: string | null;
          destination_id: string | null;
          card_id: string | null;
          version: number;
          status: string;
        }>(
          sql`select * from events where id=${command.eventId} and user_id=${userId} for update`,
        );
        if (!event) throw new Error("Movimentação não encontrada.");
        if (
          event.version !== command.version ||
          !["planned", "pending"].includes(event.status)
        )
          throw new ConflictError(
            "A movimentação já foi alterada. Atualize e revise.",
          );
        if (command.status === "settled") {
          await ownedAccount(event.account_id ?? undefined);
          if (event.destination_id) await ownedAccount(event.destination_id);
          const postings = createPostings(
            event.kind,
            event.amount,
            event.account_id ?? undefined,
            event.destination_id ?? undefined,
            event.card_id ?? undefined,
          );
          await tx.execute(
            sql`update events set status='settled',version=version+1 where id=${command.eventId} and user_id=${userId}`,
          );
          await insertPostings(command.eventId, postings);
        } else
          await tx.execute(
            sql`update events set status='cancelled',version=version+1 where id=${command.eventId} and user_id=${userId}`,
          );
        break;
      }
      case "reverse": {
        const [original] = await tx.execute<{
          version: number;
          reversed_by: string | null;
          status: string;
          description: string;
          amount: string;
          kind: EventKind;
          card_id: string | null;
        }>(
          sql`select * from events where id=${command.eventId} and user_id=${userId} for update`,
        );
        if (!original) throw new Error("Lançamento não encontrado.");
        if (
          original.version !== command.version ||
          original.reversed_by ||
          original.status !== "settled"
        )
          throw new ConflictError(
            "O lançamento foi alterado. Atualize e revise antes de continuar.",
          );
        if (original.kind === "reversal")
          throw new Error("Não é permitido estornar um estorno.");
        // Estorno de compra após pagamentos exige desfazer pagamentos antes, evitando crédito implícito.
        if (original.kind === "card_purchase") {
          const [paid] = await tx.execute<{ n: number }>(
            sql`select count(*)::int n from invoice_payments p join invoices i on i.id=p.invoice_id join events e on e.id=p.event_id where i.card_id=${original.card_id} and p.user_id=${userId} and e.reversed_by is null`,
          );
          if (paid.n > 0)
            throw new Error(
              "Estorne os pagamentos deste cartão antes de estornar a compra.",
            );
        }
        const postings = await tx.execute<Posting>(
          sql`select account_id as "accountId",card_id as "cardId",bucket,amount::text from postings where event_id=${command.eventId} and user_id=${userId}`,
        );
        await insertEvent(id, {
          kind: "reversal",
          description: `Estorno: ${original.description}`.slice(0, 120),
          amount: original.amount,
          category: "",
          date: command.date,
          status: "settled",
        });
        await tx.execute(
          sql`update events set reversal_of=${command.eventId} where id=${id} and user_id=${userId}`,
        );
        await insertPostings(id, reversePostings(postings));
        await tx.execute(
          sql`update events set reversed_by=${id},version=version+1 where id=${command.eventId} and user_id=${userId}`,
        );
        break;
      }
      case "card":
        await tx.execute(
          sql`insert into cards(id,user_id,name,credit_limit,closing_day,due_day) values(${id},${userId},${command.name},${positive(command.limit)},${command.closingDay},${command.dueDay})`,
        );
        break;
      case "budget": {
        const [budget] = await tx.execute<{ id: string }>(
          sql`insert into budgets(id,user_id,category,month,amount) values(${id},${userId},${command.category},${command.month},${positive(command.amount)}) on conflict(user_id,category,month) do update set amount=excluded.amount returning id`,
        );
        resultId = budget.id;
        break;
      }
      case "goal":
        await tx.execute(
          sql`insert into goals(id,user_id,name,target,deadline) values(${id},${userId},${command.name},${positive(command.target)},${command.deadline ?? null})`,
        );
        break;
      case "contribution": {
        const [goal] = await tx.execute<{ saved: string; version: number }>(
          sql`select saved::text,version from goals where id=${command.goalId} and user_id=${userId} for update`,
        );
        if (!goal) throw new Error("Meta não encontrada.");
        if (goal.version !== command.version)
          throw new ConflictError(
            "A meta foi alterada em outro dispositivo. Atualize os dados.",
          );
        const delta = money(command.amount);
        const saved = new Decimal(goal.saved).plus(delta);
        if (new Decimal(delta).isZero() || saved.lt(0))
          throw new Error("Contribuição inválida.");
        await tx.execute(
          sql`insert into contributions(user_id,goal_id,amount) values(${userId},${command.goalId},${delta})`,
        );
        await tx.execute(
          sql`update goals set saved=${saved.toFixed(2)},version=version+1 where id=${command.goalId} and user_id=${userId}`,
        );
        break;
      }
    }
    const result = { id: resultId };
    await tx.execute(
      sql`insert into operations(user_id,key,payload,result) values(${userId},${command.idempotencyKey},${JSON.stringify(command)}::jsonb,${JSON.stringify(result)}::jsonb)`,
    );
    return result;
  });
}
export async function getSnapshot(userId: string): Promise<Snapshot> {
  // Um snapshot consistente evita totais de consultas observando commits diferentes.
  return database().transaction(
    async (tx) => {
      const accounts = await tx.execute<Snapshot["accounts"][number]>(
        sql`select a.id,a.name,a.type,a.archived,a.version,coalesce((select sum(p.amount) from postings p where p.account_id=a.id and p.user_id=${userId}),0)::text balance from accounts a where a.user_id=${userId} order by a.name`,
      );
      const events = await tx.execute<Snapshot["events"][number]>(
        sql`select id,kind,description,amount::text,account_id as "accountId",card_id as "cardId",category,occurrence::text date,due_date::text as "dueDate",status,version,reversed_by as "reversedBy",notes from events where user_id=${userId} order by occurrence desc,created_at desc`,
      );
      const cards = await tx.execute<Snapshot["cards"][number]>(
        sql`select c.id,c.name,c.credit_limit::text as "limit",c.closing_day as "closingDay",c.due_day as "dueDay",coalesce((select -sum(p.amount) from postings p where p.card_id=c.id and p.user_id=${userId}),0)::text used from cards c where c.user_id=${userId}`,
      );
      const invoices = await tx.execute<Snapshot["invoices"][number]>(
        sql`select i.id,i.card_id as "cardId",i.closing::text,i.due::text,coalesce((select sum(ii.amount) from invoice_items ii join events e on e.id=ii.event_id and e.user_id=ii.user_id where ii.invoice_id=i.id and ii.user_id=${userId} and e.reversed_by is null),0)::text amount,coalesce((select sum(p.amount) from invoice_payments p join events e on e.id=p.event_id and e.user_id=p.user_id where p.invoice_id=i.id and p.user_id=${userId} and e.reversed_by is null),0)::text paid from invoices i where i.user_id=${userId} order by i.due`,
      );
      const budgets = await tx.execute<Snapshot["budgets"][number]>(
        sql`select id,category,month,amount::text from budgets where user_id=${userId}`,
      );
      const goals = await tx.execute<Snapshot["goals"][number]>(
        sql`select id,name,target::text,saved::text,deadline::text,version from goals where user_id=${userId}`,
      );
      return {
        accounts: accounts.map((a) => ({ ...a, balance: money(a.balance) })),
        events: events.map((e) => ({ ...e, amount: money(e.amount) })),
        cards: cards.map((c) => ({
          ...c,
          used: money(c.used),
          limit: money(c.limit),
        })),
        invoices: invoices.map((i) => ({
          ...i,
          amount: money(i.amount),
          paid: money(i.paid),
        })),
        budgets: budgets.map((b) => ({ ...b, amount: money(b.amount) })),
        goals: goals.map((g) => ({
          ...g,
          target: money(g.target),
          saved: money(g.saved),
        })),
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}
