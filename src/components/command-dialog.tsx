"use client";
import { useEffect, useId, useRef } from "react";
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
  demonstration = false,
}: {
  action: Command["action"];
  data: Snapshot;
  onClose: () => void;
  onSave: (command: Command) => Promise<void>;
  initial?: Record<string, string>;
  demonstration?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const activeAccounts = data.accounts.filter((a) => !a.archived);
  const defaultAccount =
    activeAccounts.length === 1 ? activeAccounts[0].id : "";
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
      category: action === "transaction" ? "" : "Alimentação",
      ...(action === "transaction" ? { accountId: defaultAccount } : {}),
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
  const status = watch("status");
  const isCard = kind === "card_purchase" || kind === "card_payment";
  const requiresCategory = ["income", "expense", "card_purchase"].includes(
    kind,
  );
  useEffect(() => {
    const el = dialog.current;
    const viewport = window.visualViewport;
    let frame = 0;
    const updateViewport = () => {
      el?.style.setProperty(
        "--dialog-viewport-height",
        `${viewport?.height ?? window.innerHeight}px`,
      );
      el?.style.setProperty(
        "--dialog-viewport-top",
        `${viewport?.offsetTop ?? 0}px`,
      );
    };
    const resize = () => {
      updateViewport();
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const focused = document.activeElement;
        if (focused instanceof HTMLElement && el?.contains(focused)) {
          focused.scrollIntoView({ block: "nearest", inline: "nearest" });
        }
      });
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    updateViewport();
    el?.showModal();
    viewport?.addEventListener("resize", resize);
    viewport?.addEventListener("scroll", resize);
    window.addEventListener("resize", resize);
    return () => {
      cancelAnimationFrame(frame);
      viewport?.removeEventListener("resize", resize);
      viewport?.removeEventListener("scroll", resize);
      window.removeEventListener("resize", resize);
      el?.close();
      document.body.style.overflow = previousOverflow;
    };
  }, []);
  async function save(values: Record<string, string>) {
    if (demonstration) {
      setError("root", {
        message:
          "Este ambiente é demonstrativo. Entre na sua conta para salvar dados reais.",
      });
      return;
    }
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
    if (action === "transaction") {
      if (kind === "card_purchase") delete raw.accountId;
      if (kind !== "transfer") delete raw.destinationId;
      if (!isCard) delete raw.cardId;
      if (kind !== "card_purchase") raw.installments = "1";
      if (!requiresCategory) raw.category = "";
      if (isCard) {
        raw.status = "settled";
        delete raw.dueDate;
      }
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
      <select aria-label={label} {...register(name)} required>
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
    <dialog
      ref={dialog}
      onCancel={onClose}
      className="command-dialog"
      aria-labelledby={titleId}
    >
      <div className="dialog-head">
        <div>
          <h2 id={titleId}>{titles[action]}</h2>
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
        <div className="dialog-fields">
          {action === "transaction" && (
            <>
              <label>
                Tipo
                <select aria-label="Tipo" {...register("kind")}>
                  <option value="expense">Despesa</option>
                  <option value="income">Receita</option>
                  <option value="transfer">Transferência</option>
                  <option value="card_purchase">Compra no cartão</option>
                  <option value="card_payment">Pagamento de fatura</option>
                  <option value="adjustment">Ajuste de saldo</option>
                </select>
              </label>
              <div className="amount-field">
                {input("Valor (R$)", "amount", "text", {
                  inputMode: "decimal",
                  placeholder: "R$ 0,00",
                })}
              </div>
              {input("Descrição", "description", "text", {
                maxLength: 120,
                placeholder: "Ex.: Supermercado",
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
                input("Parcelas", "installments", "number", {
                  min: 1,
                  max: 120,
                })}
              {requiresCategory && (
                <label>
                  Categoria
                  <select
                    aria-label="Categoria"
                    {...register("category")}
                    required
                  >
                    <option value="">Selecione</option>
                    {categories.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                    <option>Outros</option>
                  </select>
                </label>
              )}
              {input("Data da ocorrência", "date", "date")}
              {!isCard && (
                <label className="transaction-status">
                  Situação
                  <select aria-label="Situação" {...register("status")}>
                    <option value="settled">Liquidado</option>
                    <option value="planned">Previsto</option>
                    <option value="pending">Pendente</option>
                  </select>
                </label>
              )}
              {!isCard &&
                status !== "settled" &&
                input("Vencimento", "dueDate", "date", {
                  required: initial?.status === "planned",
                })}
              <details className="dialog-more">
                <summary>Mais detalhes</summary>
                {!isCard &&
                  status === "settled" &&
                  input("Vencimento (opcional)", "dueDate", "date", {
                    required: false,
                  })}
                {input("Observações (opcional)", "notes", "text", {
                  required: false,
                  maxLength: 2000,
                })}
              </details>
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
                  O saldo e o histórico financeiro são preservados. Para
                  corrigir o saldo, registre um ajuste.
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
              {input("Prazo (opcional)", "deadline", "date", {
                required: false,
              })}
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
        </div>
        <div className="dialog-footer">
          {errors.root && (
            <p className="error" role="alert">
              {errors.root.message}
            </p>
          )}
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Salvando…" : "Salvar"}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
