import { z } from "zod";
import { civil } from "./dates";
export const amountSchema = z
  .string()
  .regex(/^\d{1,15}(\.\d{1,2})?$/, "Use um valor decimal com até duas casas.");
const dateSchema = z.string().refine((v) => {
  try {
    civil(v);
    return true;
  } catch {
    return false;
  }
}, "Data inválida");
export const commandSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("account"),
    idempotencyKey: z.uuid(),
    name: z.string().trim().min(1).max(60),
    type: z.enum(["checking", "digital", "savings", "cash", "investment"]),
    opening: z.string().regex(/^-?\d{1,15}(\.\d{1,2})?$/),
    date: dateSchema,
  }),
  z.object({
    action: z.literal("transaction"),
    idempotencyKey: z.uuid(),
    kind: z.enum([
      "income",
      "expense",
      "transfer",
      "adjustment",
      "card_purchase",
      "card_payment",
    ]),
    description: z.string().trim().min(1).max(120),
    amount: z.string().regex(/^-?\d{1,15}(\.\d{1,2})?$/),
    accountId: z.uuid().optional(),
    destinationId: z.uuid().optional(),
    cardId: z.uuid().optional(),
    category: z.string().trim().max(60),
    date: dateSchema,
    dueDate: dateSchema.optional(),
    status: z.enum(["settled", "pending", "planned"]),
    installments: z.number().int().min(1).max(120).default(1),
    notes: z.string().max(2000).default(""),
  }),
  z.object({
    action: z.literal("state"),
    idempotencyKey: z.uuid(),
    eventId: z.uuid(),
    version: z.number().int().positive(),
    status: z.enum(["settled", "cancelled"]),
    date: dateSchema,
  }),
  z.object({
    action: z.literal("editAccount"),
    idempotencyKey: z.uuid(),
    accountId: z.uuid(),
    version: z.number().int().positive(),
    name: z.string().trim().min(1).max(60),
    type: z.enum(["checking", "digital", "savings", "cash", "investment"]),
  }),
  z.object({
    action: z.literal("archive"),
    idempotencyKey: z.uuid(),
    accountId: z.uuid(),
    version: z.number().int().positive(),
  }),
  z.object({
    action: z.literal("reverse"),
    idempotencyKey: z.uuid(),
    eventId: z.uuid(),
    version: z.number().int().positive(),
    date: dateSchema,
  }),
  z.object({
    action: z.literal("card"),
    idempotencyKey: z.uuid(),
    name: z.string().trim().min(1).max(60),
    limit: amountSchema,
    closingDay: z.number().int().min(1).max(31),
    dueDay: z.number().int().min(1).max(31),
  }),
  z.object({
    action: z.literal("budget"),
    idempotencyKey: z.uuid(),
    category: z.string().trim().min(1).max(60),
    month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
    amount: amountSchema,
  }),
  z.object({
    action: z.literal("goal"),
    idempotencyKey: z.uuid(),
    name: z.string().trim().min(1).max(60),
    target: amountSchema,
    deadline: dateSchema.optional(),
  }),
  z.object({
    action: z.literal("contribution"),
    idempotencyKey: z.uuid(),
    goalId: z.uuid(),
    amount: z.string().regex(/^-?\d{1,15}(\.\d{1,2})?$/),
    version: z.number().int().positive(),
  }),
]);
export type Command = z.infer<typeof commandSchema>;
export type Account = {
  id: string;
  name: string;
  type: string;
  balance: string;
  archived: boolean;
  version: number;
};
export type FinanceEvent = {
  id: string;
  kind: string;
  description: string;
  amount: string;
  accountId: string | null;
  cardId: string | null;
  category: string;
  date: string;
  dueDate: string | null;
  status: string;
  version: number;
  reversedBy: string | null;
  notes: string;
};
export type Card = {
  id: string;
  name: string;
  limit: string;
  closingDay: number;
  dueDay: number;
  used: string;
};
export type Invoice = {
  id: string;
  cardId: string;
  closing: string;
  due: string;
  amount: string;
  paid: string;
};
export type Budget = {
  id: string;
  category: string;
  month: string;
  amount: string;
};
export type Goal = {
  id: string;
  name: string;
  target: string;
  saved: string;
  deadline: string | null;
  version: number;
};
export type Snapshot = {
  accounts: Account[];
  events: FinanceEvent[];
  cards: Card[];
  invoices: Invoice[];
  budgets: Budget[];
  goals: Goal[];
};
export const emptySnapshot: Snapshot = {
  accounts: [],
  events: [],
  cards: [],
  invoices: [],
  budgets: [],
  goals: [],
};
export const categories = [
  "Alimentação",
  "Moradia",
  "Transporte",
  "Saúde",
  "Educação",
  "Lazer",
  "Compras",
  "Assinaturas",
  "Salário",
  "Renda extra",
];
