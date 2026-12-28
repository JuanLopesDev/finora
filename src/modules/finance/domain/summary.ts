import type { Snapshot } from "./contracts";
import { Decimal, sum } from "./money";
export function summary(data: Snapshot, month: string) {
  const events = data.events
    .filter((e) => e.date.startsWith(month) && e.status === "settled")
    .flatMap((e) => {
      if (e.kind !== "reversal") return [e];
      const original = data.events.find((o) => o.reversedBy === e.id);
      return original
        ? [
            {
              ...original,
              id: e.id,
              date: e.date,
              amount: new Decimal(original.amount).negated().toFixed(2),
            },
          ]
        : [];
    });
  const income = sum(
    events.filter((e) => e.kind === "income").map((e) => e.amount),
  );
  const expenses = events.filter(
    (e) => e.kind === "expense" || e.kind === "card_purchase",
  );
  const expense = sum(expenses.map((e) => e.amount));
  const byCategory = Object.entries(
    expenses.reduce<Record<string, string>>((map, e) => {
      const c = e.category || "Outros";
      map[c] = new Decimal(map[c] ?? 0).plus(e.amount).toFixed(2);
      return map;
    }, {}),
  ).map(([name, amount]) => ({ name, amount }));
  const days = Array.from(
    {
      length: new Date(
        Number(month.slice(0, 4)),
        Number(month.slice(5)),
        0,
      ).getDate(),
    },
    (_, i) => String(i + 1).padStart(2, "0"),
  );
  const chart = days.map((day) => ({
    day,
    income: sum(
      events
        .filter((e) => e.date.endsWith(`-${day}`) && e.kind === "income")
        .map((e) => e.amount),
    ),
    expense: sum(
      expenses.filter((e) => e.date.endsWith(`-${day}`)).map((e) => e.amount),
    ),
  }));
  return {
    income,
    expense,
    result: new Decimal(income).minus(expense).toFixed(2),
    balance: sum(
      data.accounts.filter((a) => !a.archived).map((a) => a.balance),
    ),
    byCategory,
    chart,
  };
}
export const safeCell = (value: string) =>
  `"${(/^[\s]*[=+@\-\t\r]/.test(value) ? "'" : "") + value.replaceAll('"', '""')}"`;
