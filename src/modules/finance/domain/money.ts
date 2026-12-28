import Decimal from "decimal.js";
Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });
export { Decimal };
// A fronteira da interface aceita BRL; domínio e API continuam usando decimais canônicos.
export function parseMoneyInput(input: string): string {
  let value = input.trim().replace(/^(-?)\s*R\$\s*/i, "$1");
  if (value.includes(",")) {
    if (!/^-?(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})$/.test(value))
      throw new Error("Valor inválido. Use, por exemplo, 1.234,56 ou 1234.56.");
    value = value.replaceAll(".", "").replace(",", ".");
  }
  return money(value);
}
export function money(value: string): string {
  if (!/^-?\d{1,15}(\.\d{1,2})?$/.test(value))
    throw new Error("Valor monetário inválido. Use até duas casas decimais.");
  return new Decimal(value).toFixed(2);
}
export function positive(value: string) {
  const result = money(value);
  if (!new Decimal(result).gt(0))
    throw new Error("O valor deve ser maior que zero.");
  return result;
}
export const sum = (values: string[]) =>
  values.reduce((s, v) => s.plus(v), new Decimal(0)).toFixed(2);
export function installments(value: string, count: number): string[] {
  if (!Number.isInteger(count) || count < 1 || count > 120)
    throw new Error("Número de parcelas inválido.");
  const cents = new Decimal(positive(value)).times(100);
  const base = cents.div(count).floor();
  const remainder = cents.minus(base.times(count)).toNumber();
  if (base.lt(1))
    throw new Error("Cada parcela deve ter pelo menos um centavo.");
  return Array.from({ length: count }, (_, i) =>
    base
      .plus(i < remainder ? 1 : 0)
      .div(100)
      .toFixed(2),
  );
}
export function formatBRL(value: string) {
  const normalized = new Decimal(value).toFixed(2);
  const negative = normalized.startsWith("-");
  const [integer, fraction] = normalized.replace("-", "").split(".");
  return `${negative ? "−" : ""}R$ ${integer.replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${fraction}`;
}
