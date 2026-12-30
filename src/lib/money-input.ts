import { formatBRL, parseMoneyInput } from "@/modules/finance/domain/money";

// Digit entry starts at the cents, without converting money to floating point.
export function maskMoneyInput(input: string): string {
  const negative = /^\s*[-−]/.test(input);
  const digits = input.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  if (!digits) return negative ? "-" : "";
  const padded = digits.padStart(3, "0");
  const integer = padded.slice(0, -2);
  if (integer.length > 15)
    throw new Error("Use até 15 dígitos antes da vírgula.");
  return `${negative ? "-" : ""}R$ ${integer.replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${padded.slice(-2)}`;
}

// Initial values and complete pastes represent reais, rather than keystrokes.
export function moneyInputValue(input: string): string {
  if (!input.trim()) return "";
  return formatBRL(parseMoneyInput(input.replaceAll("−", "-"))).replace(
    "−",
    "-",
  );
}
