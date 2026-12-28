import { Decimal, money, positive, sum } from "./money";
export type EventKind =
  | "income"
  | "expense"
  | "transfer"
  | "opening"
  | "adjustment"
  | "card_purchase"
  | "card_payment"
  | "reversal";
export type Posting = {
  accountId: string | null;
  cardId: string | null;
  bucket: string;
  amount: string;
};
export function balanced(postings: Posting[]) {
  if (postings.length < 2 || sum(postings.map((p) => p.amount)) !== "0.00")
    throw new Error("Lançamento desbalanceado.");
  if (postings.some((p) => new Decimal(money(p.amount)).eq(0)))
    throw new Error("Partida zerada.");
}
export function createPostings(
  kind: EventKind,
  value: string,
  accountId?: string,
  destinationId?: string,
  cardId?: string,
): Posting[] {
  const amount =
    kind === "opening" || kind === "adjustment"
      ? money(value)
      : positive(value);
  const neg = new Decimal(amount).negated().toFixed(2);
  const account = (id: string | undefined, v: string): Posting => {
    if (!id) throw new Error("Escolha uma conta.");
    return { accountId: id, cardId: null, bucket: "asset", amount: v };
  };
  const technical = (bucket: string, v: string): Posting => ({
    accountId: null,
    cardId: null,
    bucket,
    amount: v,
  });
  const card = (v: string): Posting => {
    if (!cardId) throw new Error("Escolha um cartão.");
    return { accountId: null, cardId, bucket: "liability", amount: v };
  };
  let entries: Posting[];
  switch (kind) {
    case "income":
      entries = [account(accountId, amount), technical("income", neg)];
      break;
    case "expense":
      entries = [account(accountId, neg), technical("expense", amount)];
      break;
    case "transfer":
      if (accountId === destinationId)
        throw new Error("Escolha contas diferentes.");
      entries = [account(accountId, neg), account(destinationId, amount)];
      break;
    case "opening":
      entries = [account(accountId, amount), technical("equity", neg)];
      break;
    case "adjustment":
      entries = [account(accountId, amount), technical("adjustment", neg)];
      break;
    case "card_purchase":
      entries = [technical("expense", amount), card(neg)];
      break;
    case "card_payment":
      entries = [account(accountId, neg), card(amount)];
      break;
    default:
      throw new Error("Use o caso de uso específico para estornos.");
  }
  balanced(entries);
  return entries;
}
export function reversePostings(postings: Posting[]) {
  const result = postings.map((p) => ({
    ...p,
    amount: new Decimal(p.amount).negated().toFixed(2),
  }));
  balanced(result);
  return result;
}
