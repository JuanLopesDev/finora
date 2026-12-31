"use client";
import { useEffect, useRef } from "react";
import { Controller, useForm } from "react-hook-form";
import { X } from "lucide-react";
import { Button } from "./ui/button";
import {
  categories,
  commandSchema,
  type Command,
  type Snapshot,
} from "@/modules/finance/domain/contracts";
import { today } from "@/modules/finance/domain/dates";
import { parseMoneyInput } from "@/modules/finance/domain/money";
import { moneyInputValue } from "@/lib/money-input";
import { MoneyInput } from "./ui/money-input";
const moneyFields = ["amount", "opening", "limit", "target"];
export function CommandDialog({
  action,
  data,
  onClose,
  onSave,
  initial,
}: {
  action: Command["action"];
  data: Snapshot;
  onClose: () => void;
  onSave: (command: Command) => Promise<void>;
  initial?: Record<string, string>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const {
    control,
    register,
    handleSubmit,
    watch,
    formState: { isSubmitting },
    setError,
    formState: { errors },
  } = useForm<Record<string, string>>({
    defaultValues: {
      kind: "expense",
      date: today(),
      status: "settled",
      category: "Alimentação",
      opening: "R$ 0,00",
      month: today().slice(0, 7),
      installments: "1",
      closingDay: "20",
      dueDay: "28",
      ...Object.fromEntries(
        Object.entries(initial ?? {}).map(([key, value]) => [
          key,
          moneyFields.includes(key) ? moneyInputValue(value) : value,
        ]),
      ),
    },
  });
  const kind = watch("kind");
  useEffect(() => {
    const el = dialog.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    el?.showModal();
    return () => {
      el?.close();
      document.body.style.overflow = previousOverflow;
    };
  }, []);
  async function save(values: Record<string, string>) {
    const raw: Record<string, unknown> = {
      action,
      idempotencyKey: crypto.randomUUID(),
      ...values,
    };
    try {
      for (const key of moneyFields) {
        if (typeof raw[key] === "string") raw[key] = parseMoneyInput(raw[key]);
      }
    } catch (error) {
      setError("root", {
        message: error instanceof Error ? error.message : "Valor inválido.",
      });
      return;
    }
    for (const key of ["installments", "closingDay", "dueDay", "version"])
      if (key in raw) raw[key] = Number(raw[key]);
    for (const key of [
      "dueDate",
      "deadline",
      "accountId",
      "cardId",
      "destinationId",
    ])
      if (raw[key] === "") delete raw[key];
    if (action === "contribution")
      raw.version = data.goals.find((g) => g.id === values.goalId)?.version;
    const parsed = commandSchema.safeParse(raw);
    if (!parsed.success) {
      setError("root", {
        message: parsed.error.issues.map((i) => i.message).join(" • "),
      });
      return;
    }
    try {
      await onSave(parsed.data);
      onClose();
    } catch (error) {
      setError("root", {
        message:
          error instanceof Error ? error.message : "Não foi possível salvar.",
      });
    }
  }
  const input = (
    label: string,
    name: string,
    type = "text",
    props: Record<string, unknown> = {},
  ) => (
    <label>
      {label}
      {moneyFields.includes(name) ? (
        <Controller
          name={name}
          control={control}
          defaultValue=""
          render={({ field }) => <MoneyInput {...props} {...field} required />}
        />
      ) : (
        <input {...register(name)} type={type} required {...props} />
      )}
    </label>
  );
  const select = (
    label: string,
    name: string,
    options: { id: string; name: string }[],
  ) => (
    <label>
      {label}
      <select {...register(name)} required>
        <option value="">Selecione</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
    </label>
  );
  const titles: Record<Command["action"], string> = {
    transaction: "Nova movimentação",
    account: "Adicionar conta",
    card: "Adicionar cartão",
    budget: "Definir orçamento",
    goal: "Criar uma meta",
    contribution: "Movimentar reserva",
    reverse: "Estornar",
    state: "Atualizar estado",
    archive: "Arquivar conta",
    editAccount: "Editar conta",
  };
  return (
    <dialog ref={dialog} onCancel={onClose} className="command-dialog">
      <div className="dialog-head">
        <div>
          <p className="eyebrow">FINORA</p>
          <h2>{titles[action]}</h2>
        </div>
        <Button
          type="button"
          variant="ghost"
          onClick={onClose}
          aria-label="Fechar"
        >
          <X size={22} />
        </Button>
      </div>
      <form onSubmit={handleSubmit(save)}>
        {action === "transaction" && (
          <>
            <label>
              Tipo
              <select {...register("kind")}>
                <option value="expense">Despesa</option>
                <option value="income">Receita</option>
                <option value="transfer">Transferência</option>
                <option value="card_purchase">Compra no cartão</option>
                <option value="card_payment">Pagamento de fatura</option>
                <option value="adjustment">Ajuste de saldo</option>
              </select>
            </label>
            {input("Descrição", "description", "text", { maxLength: 120 })}
            {input("Valor (R$)", "amount", "text", {
              inputMode: "decimal",
              placeholder: "0,00",
            })}
            {kind === "adjustment" && (
              <p className="muted">
                Use um valor negativo para reduzir o saldo. Este ajuste não
                conta como receita ou despesa.
              </p>
            )}
            {kind !== "card_purchase" &&
              select(
                "Conta",
                "accountId",
                data.accounts.filter((a) => !a.archived),
              )}
            {kind === "transfer" &&
              select(
                "Destino",
                "destinationId",
                data.accounts.filter((a) => !a.archived),
              )}
            {(kind === "card_purchase" || kind === "card_payment") &&
              select("Cartão", "cardId", data.cards)}
            {kind === "card_purchase" &&
              input("Parcelas", "installments", "number", { min: 1, max: 120 })}
            <div className="field-row">
              {input("Data da ocorrência", "date", "date")}
              {input("Vencimento (opcional)", "dueDate", "date", {
                required: false,
              })}
            </div>
            <label>
              Categoria
              <select {...register("category")}>
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
                <option>Outros</option>
              </select>
            </label>
            <label>
              Estado
              <select {...register("status")}>
                <option value="settled">Liquidado</option>
                <option value="planned">Previsto</option>
                <option value="pending">Pendente</option>
              </select>
            </label>
            {input("Observações (opcional)", "notes", "text", {
              required: false,
              maxLength: 2000,
            })}
          </>
        )}
        {(action === "account" || action === "editAccount") && (
          <>
            {input("Nome", "name")}
            <label>
              Tipo
              <select aria-label="Tipo de conta" {...register("type")}>
                <option value="digital">Conta digital</option>
                <option value="checking">Conta corrente</option>
                <option value="savings">Poupança</option>
                <option value="cash">Dinheiro</option>
                <option value="investment">Investimento manual</option>
              </select>
            </label>
            {action === "account" && (
              <>
                {input("Saldo inicial (R$)", "opening", "text", {
                  inputMode: "decimal",
                })}
                {input("Data do saldo inicial", "date", "date")}
              </>
            )}
            {action === "editAccount" && (
              <p className="muted">
                O saldo e o histórico financeiro são preservados. Para corrigir
                o saldo, registre um ajuste.
              </p>
            )}
          </>
        )}
        {action === "card" && (
          <>
            {input("Nome", "name")}
            {input("Limite (R$)", "limit", "text", { inputMode: "decimal" })}
            <div className="field-row">
              {input("Dia de fechamento", "closingDay", "number", {
                min: 1,
                max: 31,
              })}
              {input("Dia de vencimento", "dueDay", "number", {
                min: 1,
                max: 31,
              })}
            </div>
            <p className="muted">
              Compras no dia do fechamento entram na próxima fatura.
            </p>
          </>
        )}
        {action === "budget" && (
          <>
            <label>
              Categoria
              <select {...register("category")}>
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            {input("Mês", "month", "month")}
            {input("Limite do mês (R$)", "amount", "text", {
              inputMode: "decimal",
            })}
          </>
        )}
        {action === "goal" && (
          <>
            {input("Nome do objetivo", "name")}
            {input("Valor desejado (R$)", "target", "text", {
              inputMode: "decimal",
            })}
            {input("Prazo (opcional)", "deadline", "date", { required: false })}
            <p className="muted">
              A reserva é uma marcação de propósito, sem movimentar saldo ou
              gerar despesas.
            </p>
          </>
        )}
        {action === "contribution" && (
          <>
            {select("Meta", "goalId", data.goals)}
            {input("Valor reservado ou retirado (R$)", "amount", "text", {
              inputMode: "decimal",
            })}
            <p className="muted">
              Use um valor negativo para retirar da reserva.
            </p>
          </>
        )}
        {errors.root && (
          <p className="error" role="alert">
            {errors.root.message}
          </p>
        )}
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Salvando…" : "Salvar"}
        </Button>
      </form>
    </dialog>
  );
}
