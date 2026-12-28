import { parseMoneyInput } from "@/modules/finance/domain/money";
import { describe, it, expect } from "vitest";
import {
  money,
  installments,
  sum,
  formatBRL,
} from "@/modules/finance/domain/money";
import {
  balanced,
  createPostings,
  reversePostings,
} from "@/modules/finance/domain/ledger";
import {
  civil,
  invoiceDates,
  shiftMonth,
} from "@/modules/finance/domain/dates";
import { summary, safeCell } from "@/modules/finance/domain/summary";
import { emptySnapshot } from "@/modules/finance/domain/contracts";
describe("Precisão monetária", () => {
  it("soma centavos sem ponto flutuante", () =>
    expect(sum(["0.10", "0.20"])).toBe("0.30"));
  it("rejeita precisão silenciosamente perdida", () =>
    expect(() => money("10.001")).toThrow());
  it("distribui centavos conservando total", () => {
    expect(installments("100.00", 3)).toEqual(["33.34", "33.33", "33.33"]);
    expect(sum(installments("100.01", 12))).toBe("100.01");
  });
  it("rejeita parcelas inferiores a um centavo", () =>
    expect(() => installments("0.02", 3)).toThrow());
  it("formata valores grandes sem conversão para Number", () =>
    expect(formatBRL("999999999999999.99")).toBe("R$ 999.999.999.999.999,99"));
});
describe("Partidas e saldos", () => {
  it.each([
    "income",
    "expense",
    "transfer",
    "opening",
    "adjustment",
    "card_purchase",
    "card_payment",
  ] as const)("balanceia %s", (kind) => {
    const p = createPostings(kind, "120.00", "a", "b", "c");
    expect(sum(p.map((x) => x.amount))).toBe("0.00");
    expect(() => balanced(p)).not.toThrow();
  });
  it("transferência não cria consumo nem receita", () =>
    expect(
      createPostings("transfer", "20.00", "a", "b").map((p) => p.bucket),
    ).toEqual(["asset", "asset"]));
  it("rejeita transferência para mesma conta", () =>
    expect(() => createPostings("transfer", "20.00", "a", "a")).toThrow());
  it("estorno neutraliza as partidas originais", () => {
    const p = createPostings("expense", "15.29", "a");
    expect(sum([...p, ...reversePostings(p)].map((x) => x.amount))).toBe(
      "0.00",
    );
  });
  it("pagamento de cartão reduz obrigação sem nova despesa", () =>
    expect(
      createPostings("card_payment", "20.00", "a", undefined, "c").map(
        (p) => p.bucket,
      ),
    ).toEqual(["asset", "liability"]));
  it("saldo inicial usa patrimônio, sem renda", () =>
    expect(createPostings("opening", "500.00", "a")[1].bucket).toBe("equity"));
});
describe("Datas civis", () => {
  it("compra no fechamento vai para a próxima fatura", () =>
    expect(invoiceDates("2026-12-20", 20, 28)).toEqual({
      closing: "2027-01-20",
      due: "2027-01-28",
    }));
  it("compra anterior fica na fatura atual", () =>
    expect(invoiceDates("2026-12-19", 20, 10)).toEqual({
      closing: "2026-12-20",
      due: "2027-01-10",
    }));
  it("trata fevereiro e ano bissexto", () => {
    expect(shiftMonth("2026-01-31", 1, 31)).toBe("2026-02-28");
    expect(shiftMonth("2024-01-31", 1, 31)).toBe("2024-02-29");
  });
  it("rejeita data inexistente", () =>
    expect(() => civil("2026-02-30")).toThrow());
});
describe("Relatórios e exportação", () => {
  it("reserva para meta não muda saldo ou resultado", () => {
    const r = summary(
      {
        ...emptySnapshot,
        goals: [
          {
            id: "a",
            name: "Meta",
            target: "100.00",
            saved: "20.00",
            deadline: null,
            version: 1,
          },
        ],
      },
      "2026-12",
    );
    expect(r.balance).toBe("0.00");
    expect(r.expense).toBe("0.00");
  });
  it("protege fórmulas de planilha", () => {
    expect(safeCell("=1+1")).toBe('"\'=1+1"');
    expect(safeCell("  @SUM(A1)")).toBe('"\'  @SUM(A1)"');
  });
});
it("estorno em outro mês conserva consumo original e registra a devolução no mês correto", () => {
  const base = {
    id: "original",
    kind: "expense",
    description: "Compra",
    amount: "100.00",
    accountId: "a",
    cardId: null,
    category: "Compras",
    date: "2026-12-10",
    dueDate: null,
    status: "settled",
    version: 2,
    reversedBy: "reverse",
    notes: "",
  };
  const data = {
    ...emptySnapshot,
    events: [
      base,
      {
        ...base,
        id: "reverse",
        kind: "reversal",
        date: "2027-01-02",
        reversedBy: null,
      },
    ],
  };
  expect(summary(data, "2026-12").expense).toBe("100.00");
  expect(summary(data, "2027-01").expense).toBe("-100.00");
});

describe("Entrada monetária brasileira", () => {
  it.each([
    ["1.234,56", "1234.56"],
    ["1234,56", "1234.56"],
    ["1234.56", "1234.56"],
    ["R$ 12,30", "12.30"],
    ["-1.234,56", "-1234.56"],
    ["0,01", "0.01"],
    ["1000", "1000.00"],
  ])("normaliza %s sem perda de precisão", (input, expected) =>
    expect(parseMoneyInput(input)).toBe(expected),
  );
  it.each(["1,234", "1.23,45", "1.234.56", "1e3", "Infinity", "1,2,3"])(
    "rejeita formato ambíguo %s",
    (input) => expect(() => parseMoneyInput(input)).toThrow(),
  );
});
