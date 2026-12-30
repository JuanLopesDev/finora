import { describe, expect, it } from "vitest";
import { maskMoneyInput, moneyInputValue } from "@/lib/money-input";
import { parseMoneyInput } from "@/modules/finance/domain/money";

describe("Máscara de moeda", () => {
  it.each([
    ["", ""],
    ["-", "-"],
    ["1", "R$ 0,01"],
    ["12", "R$ 0,12"],
    ["123", "R$ 1,23"],
    ["123456", "R$ 1.234,56"],
    ["R$ 0,012", "R$ 0,12"],
    ["-123456", "-R$ 1.234,56"],
    ["99999999999999999", "R$ 999.999.999.999.999,99"],
  ])("formata a digitação %s", (raw, expected) => {
    expect(maskMoneyInput(raw)).toBe(expected);
  });

  it.each(["0.00", "0.01", "1234.56", "-1234.56", "999999999999999.99"])(
    "preserva o valor %s na ida e volta entre formulário e API",
    (canonical) => {
      const display = moneyInputValue(canonical);
      expect(parseMoneyInput(display)).toBe(canonical);
      expect(maskMoneyInput(display)).toBe(display);
    },
  );

  it.each(["1.234,56", "1234.56", "R$ 1.234,56", "1234,56"])(
    "aceita colagem completa em reais: %s",
    (raw) => expect(moneyInputValue(raw)).toBe("R$ 1.234,56"),
  );
  it("não transforma mil reais colados em dez reais", () => {
    expect(moneyInputValue("1000")).toBe("R$ 1.000,00");
  });
  it("recusa excesso de dígitos e colagem inválida sem truncar valores", () => {
    expect(() => maskMoneyInput("100000000000000000")).toThrow();
    expect(() => moneyInputValue("1e3")).toThrow();
  });
});
