"use client";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  LayoutDashboard,
  Wallet,
  Plus,
  CalendarDays,
  Target,
  Settings,
  ChevronRight,
  Eye,
  EyeOff,
  Sun,
  Moon,
  Download,
  LogOut,
  CreditCard,
  ChartNoAxesCombined,
  RefreshCw,
  WifiOff,
  UserRound,
  Search,
  Check,
  ArrowUp,
} from "lucide-react";
import { ProfileSettings } from "./profile-settings";
import { BrandLogo } from "./brand-logo";
import { useProfile } from "./use-profile";
import { initials } from "@/modules/profile/contracts";
import { Button } from "./ui/button";
import { CommandDialog } from "./command-dialog";
import {
  emptySnapshot,
  type Snapshot,
  type Command,
} from "@/modules/finance/domain/contracts";
import { Decimal, formatBRL } from "@/modules/finance/domain/money";
import { summary, safeCell } from "@/modules/finance/domain/summary";
import { today } from "@/modules/finance/domain/dates";
import { demoSnapshot } from "@/lib/demo";
import {
  offline,
  synchronize,
  clearPrivateData,
  type Pending,
} from "@/lib/offline/store";
import { supabaseBrowser } from "@/lib/supabase/client";
type View =
  | "home"
  | "transactions"
  | "accounts"
  | "cards"
  | "planning"
  | "reports"
  | "calendar"
  | "profile";
const sections: { id: View; name: string; icon: typeof Wallet }[] = [
  { id: "home", name: "Visão geral", icon: LayoutDashboard },
  { id: "transactions", name: "Transações", icon: ArrowLeftRight },
  { id: "accounts", name: "Minhas contas", icon: Wallet },
  { id: "cards", name: "Cartões", icon: CreditCard },
  { id: "planning", name: "Planejamento", icon: Target },
  { id: "reports", name: "Relatórios", icon: ChartNoAxesCombined },
  { id: "calendar", name: "Agenda", icon: CalendarDays },
];
const mobileQuery = "(max-width: 1024px)";
function subscribeMobile(listener: () => void) {
  const media = window.matchMedia(mobileQuery);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}
function mobileSnapshot() {
  return window.matchMedia(mobileQuery).matches;
}
function desktopSnapshot() {
  return false;
}
const labels: Record<string, string> = {
  income: "Receita",
  expense: "Despesa",
  transfer: "Transferência",
  opening: "Saldo inicial",
  adjustment: "Ajuste",
  card_purchase: "Compra no cartão",
  card_payment: "Pagamento de fatura",
  reversal: "Estorno",
};
export function FinanceApp({
  mode,
  userId = "anonymous",
  email,
}: {
  mode: "live" | "demo" | "setup";
  userId?: string;
  email?: string;
}) {
  const client = useQueryClient();
  const router = useRouter();
  const mobile = useSyncExternalStore(
    subscribeMobile,
    mobileSnapshot,
    desktopSnapshot,
  );
  const [view, setView] = useState<View>("home");
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [view]);
  const [month, setMonth] = useState(today().slice(0, 7));
  const [hidden, setHidden] = useState(false);
  const profile = useProfile(userId, mode === "live");
  const dark = profile.dark;
  function toggleTheme() {
    void profile
      .patch({ theme: dark ? "light" : "dark" })
      .catch(() =>
        setMessage("Não foi possível salvar o tema. Tente novamente."),
      );
  }
  const [action, setAction] = useState<Command["action"] | null>(null);
  const [initialForm, setInitialForm] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [connected, setConnected] = useState(true);
  const [pending, setPending] = useState<Pending[]>([]);
  const [accountFilter, setAccountFilter] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [demo] = useState(demoSnapshot);
  const refresh = useCallback(async () => {
    if (mode !== "live") return;
    if (navigator.onLine) setPending(await synchronize(userId));
    else
      setPending(
        await offline.pending.where("userId").equals(userId).toArray(),
      );
    await client.invalidateQueries({ queryKey: ["finance", userId] });
  }, [mode, userId, client]);
  useEffect(() => {
    const update = () => {
      setConnected(navigator.onLine);
      if (navigator.onLine) void refresh();
    };
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    update();
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, [refresh]);
  const query = useQuery<Snapshot>({
    queryKey: ["finance", userId],
    enabled: mode === "live",
    queryFn: async () => {
      if (!navigator.onLine) {
        const cached = await offline.snapshots.get(userId);
        if (cached) return cached.data;
        throw new Error(
          "Conecte-se para carregar seus dados pela primeira vez.",
        );
      }
      const res = await fetch("/api/finance", { cache: "no-store" });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error);
      await offline.snapshots.put({
        userId,
        data: result,
        updatedAt: Date.now(),
      });
      return result;
    },
  });
  const data = mode === "demo" ? demo : (query.data ?? emptySnapshot);
  const totals = useMemo(() => summary(data, month), [data, month]);
  const currency = (value: string) => (hidden ? "••••••" : formatBRL(value));
  const notify = (text: string) => {
    if (
      text === "Tudo certo. Seus dados foram salvos." &&
      profile.query.data?.syncNotices === false
    )
      return;
    setMessage(text);
  };
  async function save(command: Command) {
    if (mode !== "live")
      throw new Error(
        "Este ambiente é demonstrativo. Configure o Supabase e entre na sua conta para salvar dados reais.",
      );
    if (!navigator.onLine) {
      if (command.action !== "transaction")
        throw new Error("Conecte-se para esta operação.");
      await offline.pending.put({
        key: command.idempotencyKey,
        userId,
        command,
        state: "pending",
        createdAt: new Date().getTime(),
      });
      setPending(
        await offline.pending.where("userId").equals(userId).toArray(),
      );
      notify(
        "Movimentação salva no dispositivo. Aguardando validação do servidor.",
      );
      return;
    }
    // Persistir a intenção antes do envio conserva a chave após perda de resposta.
    await offline.pending.put({
      key: command.idempotencyKey,
      userId,
      command,
      state: "pending",
      createdAt: new Date().getTime(),
    });
    await refresh();
    const remaining = await offline.pending.get(command.idempotencyKey);
    if (remaining) {
      setPending(
        await offline.pending.where("userId").equals(userId).toArray(),
      );
      if (remaining.state === "pending") {
        notify("Operação preservada para nova tentativa de sincronização.");
        return;
      }
      throw new Error(remaining.error ?? "Revise esta operação.");
    }
    notify("Tudo certo. Seus dados foram salvos.");
  }
  function open(next: Command["action"], initial: Record<string, string> = {}) {
    setInitialForm(initial);
    setAction(next);
  }
  async function logout() {
    if (mode !== "live") {
      router.replace("/login");
      router.refresh();
      return;
    }
    const queue = await offline.pending.where("userId").equals(userId).count();
    if (
      queue > 0 &&
      !confirm(
        `Há ${queue} operação(ões) não sincronizada(s). Sair apagará as pendências deste dispositivo. Deseja continuar?`,
      )
    )
      return;
    const { error } = await supabaseBrowser().auth.signOut();
    if (error) {
      notify("Não foi possível encerrar sua sessão. Tente novamente.");
      return;
    }
    await clearPrivateData(userId);
    client.clear();
    router.replace("/login");
    router.refresh();
  }
  function exportCSV(items: Snapshot["events"]) {
    const lines = [
      ["Descrição", "Tipo", "Valor BRL", "Categoria", "Data", "Estado"],
      ...items.map((e) => [
        e.description,
        labels[e.kind],
        e.amount,
        e.category,
        e.date,
        e.status,
      ]),
    ];
    const blob = new Blob(
      ["\uFEFF" + lines.map((row) => row.map(safeCell).join(";")).join("\r\n")],
      { type: "text/csv;charset=utf-8" },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `finora-${month}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
  const monthEvents = data.events
    .filter((e) => e.date.startsWith(month))
    .sort((a, b) => b.date.localeCompare(a.date));
  const sortedEvents = monthEvents.filter(
    (e) =>
      (!accountFilter || e.accountId === accountFilter) &&
      (filter === "all" || e.kind === filter) &&
      `${e.description} ${e.category}`
        .toLocaleLowerCase("pt-BR")
        .includes(search.toLocaleLowerCase("pt-BR")),
  );
  function resetTransactionFilters() {
    setAccountFilter(null);
    setSearch("");
    setFilter("all");
    setPage(1);
  }
  function showAllTransactions() {
    resetTransactionFilters();
    setView("transactions");
  }
  const expenses = totals.byCategory
    .slice()
    .sort((a, b) => new Decimal(b.amount).comparedTo(a.amount));
  const monthBudgets = data.budgets.filter((b) => b.month === month);
  const percentage = (value: string, total: string) =>
    new Decimal(total).gt(0)
      ? Decimal.max(0, new Decimal(value).div(total).times(100)).toNumber()
      : 0;
  const ratio = (value: string, total: string) =>
    Math.min(100, percentage(value, total));
  const upcoming = data.events
    .filter(
      (e) => (e.status === "planned" || e.status === "pending") && e.dueDate,
    )
    .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!));
  const unpaidInvoices = data.invoices
    .filter((i) => new Decimal(i.amount).gt(i.paid))
    .sort((a, b) => a.due.localeCompare(b.due));
  const dueItems = [
    ...upcoming.map((e) => ({
      id: e.id,
      name: e.description,
      date: e.dueDate!,
      amount: e.amount,
    })),
    ...unpaidInvoices.map((i) => ({
      id: i.id,
      name: `Fatura · ${data.cards.find((c) => c.id === i.cardId)?.name ?? "Cartão"}`,
      date: i.due,
      amount: new Decimal(i.amount).minus(i.paid).toFixed(2),
    })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  const monthLabel = new Intl.DateTimeFormat("pt-BR", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${month}-01T12:00:00Z`));
  const periodControl = (
    <label className="month-filter">
      <CalendarDays size={16} />
      <span>{monthLabel}</span>
      <ChevronRight size={14} className="month-chevron" />
      <input
        aria-label="Período"
        type="month"
        value={month}
        onChange={(e) => {
          if (e.target.value) {
            setMonth(e.target.value);
            setPage(1);
          }
        }}
      />
    </label>
  );
  const transactionList = (
    items: Snapshot["events"],
    {
      showActions = true,
      byDueDate = false,
      emptyText = "Nenhuma movimentação neste período.",
    } = {},
  ) => (
    <div className="transaction-list">
      {items.length === 0 ? (
        <Empty text={emptyText} />
      ) : (
        items.map((e) => (
          <div className="transaction" key={e.id}>
            <span
              className={`transaction-icon ${e.kind === "income" ? "positive" : e.kind === "transfer" ? "neutral" : "negative"}`}
            >
              {e.kind === "income" ? (
                <ArrowDownLeft size={19} />
              ) : e.kind === "transfer" ? (
                <ArrowLeftRight size={19} />
              ) : (
                <ArrowUpRight size={19} />
              )}
            </span>
            <div className="transaction-info">
              <strong>{e.description}</strong>
              <small>
                {e.category || labels[e.kind]} ·{" "}
                {(byDueDate ? (e.dueDate ?? e.date) : e.date)
                  .split("-")
                  .reverse()
                  .join("/")}
              </small>
            </div>
            <div className="transaction-value">
              <strong className={e.kind === "income" ? "green" : ""}>
                {!hidden && e.kind === "income"
                  ? "+ "
                  : !hidden &&
                      ["expense", "card_purchase", "card_payment"].includes(
                        e.kind,
                      )
                    ? "− "
                    : ""}
                {currency(e.amount)}
              </strong>
              <small>
                {e.reversedBy
                  ? "Estornado"
                  : e.status === "cancelled"
                    ? "Cancelado"
                    : e.status === "settled"
                      ? "Liquidado"
                      : e.dueDate && e.dueDate < today()
                        ? "Atrasado"
                        : e.status === "planned"
                          ? "Previsto"
                          : "Pendente"}
              </small>
            </div>
            {showActions &&
              mode === "live" &&
              (["planned", "pending"].includes(e.status) ||
                (e.status === "settled" &&
                  !e.reversedBy &&
                  e.kind !== "reversal")) && (
                <details className="transaction-operations">
                  <summary aria-label={`Ações de ${e.description}`}>
                    Ações
                  </summary>
                  <div className="transaction-actions">
                    {mode === "live" &&
                      ["planned", "pending"].includes(e.status) && (
                        <button
                          className="button ghost transaction-action"
                          aria-label={`Cancelar ${e.description}`}
                          onClick={() => {
                            if (
                              confirm(`Cancelar a previsão “${e.description}”?`)
                            )
                              void save({
                                action: "state",
                                idempotencyKey: crypto.randomUUID(),
                                eventId: e.id,
                                version: e.version,
                                status: "cancelled",
                                date: today(),
                              }).catch((error) => notify(error.message));
                          }}
                        >
                          Cancelar
                        </button>
                      )}
                    {mode === "live" &&
                      ["planned", "pending"].includes(e.status) && (
                        <button
                          className="button ghost transaction-action"
                          aria-label={`Liquidar ${e.description}`}
                          onClick={() => {
                            if (
                              confirm(
                                `Confirmar a liquidação de “${e.description}”?`,
                              )
                            )
                              void save({
                                action: "state",
                                idempotencyKey: crypto.randomUUID(),
                                eventId: e.id,
                                version: e.version,
                                status: "settled",
                                date: today(),
                              }).catch((err) => notify(err.message));
                          }}
                        >
                          <Check size={16} /> Liquidar
                        </button>
                      )}
                    {mode === "live" &&
                      e.status === "settled" &&
                      !e.reversedBy &&
                      e.kind !== "reversal" && (
                        <button
                          className="button ghost transaction-action"
                          aria-label={`Estornar ${e.description}`}
                          onClick={() => {
                            if (
                              confirm(
                                `Estornar “${e.description}”? O histórico será preservado.`,
                              )
                            )
                              void save({
                                action: "reverse",
                                idempotencyKey: crypto.randomUUID(),
                                eventId: e.id,
                                version: e.version,
                                date: today(),
                              }).catch((err) => notify(err.message));
                          }}
                        >
                          Estornar
                        </button>
                      )}
                  </div>
                </details>
              )}
          </div>
        ))
      )}
    </div>
  );
  const budgetsPanel = (limit?: number) => (
    <div className="budget-list">
      {monthBudgets.length === 0 ? (
        <Empty
          text="Defina um limite para cada categoria."
          action="Criar orçamento"
          onClick={() => open("budget", { month })}
        />
      ) : (
        monthBudgets.slice(0, limit).map((b, i) => {
          const used =
            expenses.find((e) => e.name === b.category)?.amount ?? "0.00";
          return (
            <div className="budget-item" key={b.id}>
              <div>
                <span
                  className="dot"
                  style={{
                    background: ["#07846b", "#d4aa5a", "#779ce7"][i % 3],
                  }}
                />
                {b.category}
                <small
                  className={
                    new Decimal(used).gt(b.amount)
                      ? "budget-exceeded"
                      : undefined
                  }
                >
                  {percentage(used, b.amount).toFixed(0)}%
                  {new Decimal(used).gt(b.amount) && " · Excedido"}
                </small>
              </div>
              <div className="track">
                <i
                  style={{
                    width: `${ratio(used, b.amount)}%`,
                    background: new Decimal(used).gt(b.amount)
                      ? "#c86c59"
                      : undefined,
                  }}
                />
              </div>
              <p>
                {currency(used)} <span>de {currency(b.amount)}</span>
              </p>
            </div>
          );
        })
      )}
    </div>
  );
  const renderChart = (extraClass = "") => (
    <section className={`panel chart-panel ${extraClass}`}>
      <PanelTitle
        title="Entradas e saídas"
        subtitle="Receitas e gastos do mês"
      />
      <div className="chart-legend">
        <span>
          <i />
          Receitas
        </span>
        <span>
          <i />
          Despesas
        </span>
      </div>
      <div className="chart" aria-label="Receitas e despesas ao longo do mês">
        {hidden ? (
          <Empty text="Valores ocultos. Ative a exibição para visualizar o gráfico." />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={totals.chart.map((d) => ({
                ...d,
                income: Number(d.income),
                expense: Number(d.expense),
              }))}
            >
              <defs>
                <linearGradient id="incomeFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0a9276" stopOpacity={0.17} />
                  <stop offset="100%" stopColor="#0a9276" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid
                vertical={false}
                strokeDasharray="4 5"
                stroke="var(--line)"
              />
              <XAxis
                dataKey="day"
                tickLine={false}
                axisLine={false}
                minTickGap={25}
                tick={{ fill: "var(--muted)", fontSize: 11 }}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={44}
                tick={{ fill: "var(--muted)", fontSize: 10 }}
              />
              <Tooltip formatter={(v) => formatBRL(String(v))} />
              <Area
                type="monotone"
                dataKey="income"
                name="Receitas"
                stroke="#0b9277"
                fill="url(#incomeFill)"
                strokeWidth={2}
              />
              <Area
                type="monotone"
                dataKey="expense"
                name="Despesas"
                stroke="#d0a373"
                fill="transparent"
                strokeWidth={2}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
      <details className="chart-table">
        <summary>Ver dados do gráfico em tabela</summary>
        <table>
          <thead>
            <tr>
              <th>Dia</th>
              <th>Receitas</th>
              <th>Despesas</th>
            </tr>
          </thead>
          <tbody>
            {totals.chart.map((d) => (
              <tr key={d.day}>
                <td>{d.day}</td>
                <td>{currency(d.income)}</td>
                <td>{currency(d.expense)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      <p className="chart-footnote">
        Visão de consumo · pagamentos de fatura não duplicam despesas
      </p>
    </section>
  );
  return (
    <div className={dark ? "finora dark" : "finora"} data-view={view}>
      <a href="#content" className="skip-link">
        Pular para conteúdo
      </a>
      <aside className="sidebar">
        <BrandLogo />
        <p className="nav-caption">Menu</p>
        <nav aria-label="Menu principal">
          {sections.map((s) => (
            <button
              key={s.id}
              className={view === s.id ? "selected" : ""}
              onClick={() => setView(s.id)}
              aria-current={view === s.id ? "page" : undefined}
            >
              <s.icon size={19} />
              {s.name}
              {view === s.id && <span className="nav-indicator" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <button
            onClick={() => setView("profile")}
            aria-current={view === "profile" ? "page" : undefined}
          >
            <Settings size={19} />
            Perfil
          </button>
          <button onClick={logout}>
            <LogOut size={19} />
            Sair da conta
          </button>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <BrandLogo className="mobile-logo" />
          <div className="breadcrumb">
            Meu espaço <ChevronRight size={13} />
            <b>{sections.find((s) => s.id === view)?.name ?? "Perfil"}</b>
          </div>
          <div className="top-actions">
            <span
              className={`sync-status${connected ? "" : " is-offline"}`}
              role="status"
            >
              {connected ? <Check size={13} /> : <WifiOff size={13} />}{" "}
              {connected ? "Conectado" : "Offline"}
            </span>
            <button
              className="icon-button"
              aria-label={hidden ? "Mostrar valores" : "Ocultar valores"}
              onClick={() => setHidden(!hidden)}
            >
              {hidden ? <EyeOff size={19} /> : <Eye size={19} />}
            </button>
            <button
              className="icon-button desktop-theme-toggle"
              aria-label="Alternar tema"
              onClick={toggleTheme}
            >
              {dark ? <Sun size={19} /> : <Moon size={19} />}
            </button>
            <button
              className="profile-trigger"
              aria-label="Abrir meu perfil"
              onClick={() => setView("profile")}
            >
              <span className="profile-name">
                {profile.query.data?.name || email || "Você"}
              </span>
              <span className="avatar" aria-hidden="true">
                {profile.query.data?.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={profile.query.data.avatarUrl} alt="" />
                ) : (
                  initials(profile.query.data?.name || email || "Você")
                )}
              </span>
            </button>
          </div>
        </header>
        <main id="content">
          {mode !== "live" && (
            <div className="environment-banner">
              {mode === "demo" ? (
                <>
                  <span className="environment-description">
                    <span className="dot" />
                    Demonstração · dados fictícios
                  </span>
                </>
              ) : (
                <>Configuração inicial · conecte o Supabase para começar</>
              )}
              <Link href={mode === "demo" ? "/login" : "/demo"}>
                {mode === "demo" ? "Entrar" : "Ver demonstração"}{" "}
                <ArrowUpRight size={14} />
              </Link>
            </div>
          )}
          {message && (
            <div className="toast" role="status">
              {message}
              <button aria-label="Fechar aviso" onClick={() => setMessage("")}>
                ×
              </button>
            </div>
          )}
          {query.isLoading && (
            <div className="notice" role="status">
              Carregando suas finanças…
            </div>
          )}
          {query.error && (
            <div className="error" role="alert">
              {query.error.message}{" "}
              <button onClick={() => void refresh()}>Tentar novamente</button>
            </div>
          )}
          {pending.length > 0 && (
            <section className="notice">
              <b>{pending.length} operação(ões) aguardando confirmação</b>
              <Button variant="outline" onClick={() => void refresh()}>
                <RefreshCw size={14} />
                Sincronizar
              </Button>
              {pending.map((p) => (
                <div key={p.key}>
                  <span>{p.error ?? "Aguardando conexão com o servidor."}</span>
                  {p.state !== "pending" && (
                    <button
                      onClick={() => {
                        if (
                          confirm(
                            "Descartar esta operação local? Ela não foi efetivada.",
                          )
                        )
                          void offline.pending.delete(p.key).then(refresh);
                      }}
                    >
                      Descartar pendência
                    </button>
                  )}
                </div>
              ))}
            </section>
          )}
          {view !== "profile" && (
            <section className="page-heading">
              <h1>
                {sections.find((s) => s.id === view)?.name ?? "Seu espaço"}
              </h1>
              <div className="heading-actions">
                {["transactions", "reports"].includes(view) && (
                  <div className="period-control">
                    <span className="period-caption">Período</span>
                    {periodControl}
                  </div>
                )}
                {view === "home" && (
                  <Button
                    variant="outline"
                    className="mobile-reports"
                    onClick={() => setView("reports")}
                  >
                    <ChartNoAxesCombined size={17} /> Relatórios
                  </Button>
                )}
                {["home", "transactions"].includes(view) && (
                  <Button
                    className="new-transaction-action"
                    onClick={() => open("transaction")}
                  >
                    <Plus size={18} /> Nova transação
                  </Button>
                )}
              </div>
            </section>
          )}
          {(view === "accounts" || view === "cards") && (
            <nav className="wallet-switch" aria-label="Carteira">
              <button
                aria-pressed={view === "accounts"}
                onClick={() => setView("accounts")}
              >
                <Wallet size={18} /> Minhas contas
              </button>
              <button
                aria-pressed={view === "cards"}
                onClick={() => setView("cards")}
              >
                <CreditCard size={18} /> Cartões
              </button>
            </nav>
          )}
          {mode === "setup" && (
            <section className="setup-panel">
              <div>
                <h2>Seu primeiro passo começa aqui.</h2>
                <p>
                  A interface já está disponível. Para salvar suas finanças de
                  verdade, configure as variáveis do Supabase e aplique a
                  migration do projeto.
                </p>
                <code>
                  NEXT_PUBLIC_SUPABASE_URL ·
                  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY · DATABASE_URL
                </code>
              </div>
              <Link href="/demo" className="button primary">
                Explorar demonstração <ArrowUpRight size={16} />
              </Link>
            </section>
          )}
          {mode === "live" &&
            view === "home" &&
            !query.isLoading &&
            data.accounts.length === 0 && (
              <div className="setup-panel">
                <div>
                  <h2>Vamos organizar seu ponto de partida?</h2>
                  <p>
                    Adicione uma conta e informe o saldo atual para começar.
                  </p>
                </div>
                <Button onClick={() => open("account")}>
                  Criar minha primeira conta
                </Button>
              </div>
            )}
          {view === "home" && (
            <>
              <section className="metrics">
                <article className="balance-card">
                  <div>
                    <span>Saldo atual nas contas</span>
                    <Wallet size={19} />
                  </div>
                  <strong>{currency(totals.balance)}</strong>
                  <small>
                    {data.accounts.filter((a) => !a.archived).length} contas ·
                    inclui investimentos manuais
                  </small>
                  <div className="balance-footer">
                    Não inclui limite de cartão
                  </div>
                </article>
                <div className="period-band">
                  <h2>Resumo do mês</h2>
                  {periodControl}
                </div>
                <article className="metric">
                  <span className="metric-symbol positive">
                    <ArrowDownLeft size={19} />
                  </span>
                  <p>Receitas</p>
                  <strong>{currency(totals.income)}</strong>
                  <small>Recebidas</small>
                </article>
                <article className="metric">
                  <span className="metric-symbol negative">
                    <ArrowUpRight size={19} />
                  </span>
                  <p>Despesas</p>
                  <strong>{currency(totals.expense)}</strong>
                  <small>Inclui compras no cartão</small>
                </article>
                <article className="metric result-metric">
                  <span className="metric-symbol neutral">
                    <ChartNoAxesCombined size={19} />
                  </span>
                  <p>Resultado do mês</p>
                  <strong>{currency(totals.result)}</strong>
                  <small>Receitas − despesas</small>
                </article>
              </section>
              <div className="dashboard-grid">
                {!mobile && renderChart("dashboard-chart")}
                <section className="panel recent-panel">
                  <PanelTitle
                    title="Últimas movimentações"
                    action="Ver todas"
                    onClick={showAllTransactions}
                  />
                  {transactionList(monthEvents.slice(0, 3), {
                    showActions: false,
                  })}
                </section>
                <section className="panel due-preview">
                  <PanelTitle
                    title="Vencimentos"
                    action="Ver agenda"
                    onClick={() => setView("calendar")}
                  />
                  {dueItems.length ? (
                    dueItems.slice(0, 2).map((item) => (
                      <div className="due-row" key={item.id}>
                        <div>
                          <strong>{item.name}</strong>
                          <small>
                            {item.date.split("-").reverse().join("/")}
                            {item.date < today() && " · Em atraso"}
                          </small>
                        </div>
                        <b>{currency(item.amount)}</b>
                      </div>
                    ))
                  ) : (
                    <p className="muted">Nenhum compromisso pendente.</p>
                  )}
                </section>
                <section className="panel budget-preview">
                  <PanelTitle
                    title="Orçamento do mês"
                    action="Ver todos"
                    onClick={() => setView("planning")}
                  />
                  {budgetsPanel(2)}
                </section>
                <section className="panel goals-preview">
                  <PanelTitle
                    title="Metas financeiras"
                    action="Ver metas"
                    onClick={() => setView("planning")}
                  />
                  <div className="goal-list">
                    {data.goals.length ? (
                      data.goals.slice(0, 2).map((g) => (
                        <div className="goal-mini" key={g.id}>
                          <div className="goal-symbol">
                            <Target size={19} />
                          </div>
                          <h3>{g.name}</h3>
                          <p>
                            {currency(g.saved)}{" "}
                            <span>de {currency(g.target)}</span>
                          </p>
                          <div className="track">
                            <i
                              style={{ width: `${ratio(g.saved, g.target)}%` }}
                            />
                          </div>
                          <small>
                            {ratio(g.saved, g.target).toFixed(0)}% do objetivo
                          </small>
                        </div>
                      ))
                    ) : (
                      <Empty
                        text="Nenhuma meta cadastrada."
                        action="Criar meta"
                        onClick={() => open("goal")}
                      />
                    )}
                  </div>
                </section>
              </div>
            </>
          )}
          {view === "transactions" && (
            <section className="panel">
              <div className="list-toolbar">
                {accountFilter && (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setAccountFilter(null);
                      setPage(1);
                    }}
                  >
                    Conta:{" "}
                    {data.accounts.find((a) => a.id === accountFilter)?.name ??
                      "Selecionada"}{" "}
                    · Limpar
                  </Button>
                )}
                <label className="search">
                  <Search size={16} />
                  <input
                    aria-label="Buscar transações"
                    placeholder="Buscar por descrição ou categoria"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                  />
                </label>
                <select
                  aria-label="Filtrar tipo"
                  value={filter}
                  onChange={(e) => {
                    setFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="all">Todos os tipos</option>
                  {Object.entries(labels).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
                <Button
                  variant="outline"
                  aria-label="Exportar transações filtradas em CSV"
                  onClick={() => exportCSV(sortedEvents)}
                >
                  <Download size={16} /> CSV
                </Button>
              </div>
              {transactionList(sortedEvents.slice((page - 1) * 15, page * 15), {
                emptyText:
                  search || filter !== "all" || accountFilter
                    ? "Nenhum resultado para os filtros."
                    : "Nenhuma movimentação neste período.",
              })}
              {sortedEvents.length > 15 && (
                <div className="pagination">
                  <Button
                    variant="ghost"
                    disabled={page === 1}
                    onClick={() => setPage(page - 1)}
                  >
                    Anterior
                  </Button>
                  <span>
                    Página {page} de{" "}
                    {Math.max(1, Math.ceil(sortedEvents.length / 15))}
                  </span>
                  <Button
                    variant="ghost"
                    disabled={page * 15 >= sortedEvents.length}
                    onClick={() => setPage(page + 1)}
                  >
                    Próxima
                  </Button>
                </div>
              )}
            </section>
          )}
          {view === "accounts" && (
            <>
              <SectionAction
                title="Contas cadastradas"
                action="Adicionar conta"
                onClick={() => open("account")}
              />
              <div className="cards-grid">
                {data.accounts.map((a) => (
                  <article className="panel account-card" key={a.id}>
                    <Wallet size={25} />
                    <h2>{a.name}</h2>
                    {a.archived && (
                      <p className="muted">
                        Conta arquivada · histórico preservado
                      </p>
                    )}
                    <p>Saldo atual</p>
                    <strong>{currency(a.balance)}</strong>
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setView("transactions");
                        resetTransactionFilters();
                        setAccountFilter(a.id);
                      }}
                    >
                      Consultar movimentações <ChevronRight size={15} />
                    </Button>
                    {!a.archived && (
                      <div className="account-actions">
                        <Button
                          variant="outline"
                          onClick={() =>
                            open("editAccount", {
                              accountId: a.id,
                              version: String(a.version),
                              name: a.name,
                              type: a.type,
                            })
                          }
                        >
                          Editar conta
                        </Button>
                        <Button
                          variant="ghost"
                          onClick={() => {
                            if (mode !== "live") {
                              notify("Entre na sua conta para arquivar.");
                              return;
                            }
                            if (
                              confirm(
                                `Arquivar “${a.name}”? O histórico será mantido. A conta precisa estar zerada e sem previsões pendentes.`,
                              )
                            )
                              void save({
                                action: "archive",
                                idempotencyKey: crypto.randomUUID(),
                                accountId: a.id,
                                version: a.version,
                              }).catch((error) => notify(error.message));
                          }}
                        >
                          Arquivar
                        </Button>
                      </div>
                    )}
                  </article>
                ))}
              </div>
              {!data.accounts.length && (
                <Empty text="Cadastre sua primeira conta e informe o saldo inicial." />
              )}
            </>
          )}
          {view === "cards" && (
            <>
              <SectionAction
                title="Cartões cadastrados"
                action="Adicionar cartão"
                onClick={() => open("card")}
              />
              <div className="cards-grid">
                {data.cards.map((c) => (
                  <article className="panel" key={c.id}>
                    <div className="physical-card">
                      <CreditCard size={24} />
                      <h2>{c.name}</h2>
                    </div>
                    <div className="card-detail">
                      <span>Comprometido</span>
                      <strong>{currency(c.used)}</strong>
                    </div>
                    <div className="track">
                      <i style={{ width: `${ratio(c.used, c.limit)}%` }} />
                    </div>
                    <div className="card-detail">
                      <span>Disponível</span>
                      <b>
                        {currency(
                          new Decimal(c.limit).minus(c.used).toFixed(2),
                        )}
                      </b>
                    </div>
                    <p className="muted">
                      Fecha dia {c.closingDay} · vence dia {c.dueDay}
                    </p>
                    <div className="card-actions">
                      <Button
                        onClick={() =>
                          open("transaction", {
                            kind: "card_purchase",
                            cardId: c.id,
                          })
                        }
                      >
                        Registrar compra
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() =>
                          open("transaction", {
                            kind: "card_payment",
                            cardId: c.id,
                          })
                        }
                      >
                        Pagar fatura
                      </Button>
                    </div>
                  </article>
                ))}
              </div>
              <section className="panel invoice-panel">
                <PanelTitle title="Faturas" subtitle="Saldo a pagar" />
                {data.invoices.length ? (
                  data.invoices.map((i) => (
                    <div className="transaction" key={i.id}>
                      <CreditCard size={20} />
                      <div className="transaction-info">
                        <strong>
                          {data.cards.find((c) => c.id === i.cardId)?.name}
                        </strong>
                        <small>
                          Vence {i.due.split("-").reverse().join("/")}
                        </small>
                      </div>
                      <div className="transaction-value">
                        <strong>
                          {currency(
                            new Decimal(i.amount).minus(i.paid).toFixed(2),
                          )}
                        </strong>
                        <small>{currency(i.paid)} pagos</small>
                      </div>
                    </div>
                  ))
                ) : (
                  <Empty text="Suas faturas aparecerão após a primeira compra." />
                )}
              </section>
            </>
          )}
          {view === "planning" && (
            <>
              <div className="planning-tools">
                <Button variant="outline" onClick={() => setView("calendar")}>
                  <CalendarDays size={17} /> Agenda
                </Button>
                <Button variant="outline" onClick={() => setView("reports")}>
                  <ChartNoAxesCombined size={17} /> Relatórios
                </Button>
              </div>
              <div className="planning-grid">
                <section className="panel">
                  <PanelTitle
                    title="Orçamentos por categoria"
                    action="Novo"
                    onClick={() => open("budget", { month })}
                  />
                  <div className="budget-period">
                    <span>Mês do orçamento</span>
                    {periodControl}
                  </div>
                  {budgetsPanel()}
                </section>
                <section className="panel">
                  <PanelTitle
                    title="Metas financeiras"
                    subtitle="Reservas não movimentam o saldo"
                    action="Nova meta"
                    onClick={() => open("goal")}
                  />
                  {data.goals.map((g) => (
                    <div className="goal-mini" key={g.id}>
                      <h3>{g.name}</h3>
                      <p>
                        {currency(g.saved)} <span>de {currency(g.target)}</span>
                      </p>
                      <div className="track">
                        <i style={{ width: `${ratio(g.saved, g.target)}%` }} />
                      </div>
                      <small>
                        {g.deadline
                          ? `Prazo: ${g.deadline.split("-").reverse().join("/")}`
                          : "Sem prazo definido"}
                      </small>
                    </div>
                  ))}
                  {data.goals.length > 0 ? (
                    <Button
                      variant="outline"
                      onClick={() => open("contribution")}
                    >
                      <Plus size={15} /> Contribuir ou retirar
                    </Button>
                  ) : (
                    <p className="muted">Nenhuma meta cadastrada.</p>
                  )}
                </section>
              </div>
            </>
          )}
          {view === "reports" && (
            <div className="planning-grid">
              <section className="panel">
                <PanelTitle
                  title="Gastos por categoria"
                  subtitle="Consumo realizado, incluindo compras de cartão"
                />
                {expenses.length ? (
                  <table>
                    <thead>
                      <tr>
                        <th>Categoria</th>
                        <th>Valor</th>
                      </tr>
                    </thead>
                    <tbody>
                      {expenses.map((e) => (
                        <tr key={e.name}>
                          <td>{e.name}</td>
                          <td>{currency(e.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <Empty text="Ainda não há despesas neste mês." />
                )}
                <Button
                  variant="outline"
                  onClick={() => exportCSV(monthEvents)}
                >
                  <Download size={16} />
                  Exportar CSV
                </Button>
              </section>
              <section className="panel">
                <PanelTitle
                  title="Indicadores do período"
                  subtitle="Dados reais do período selecionado"
                />
                <div className="card-detail">
                  <span>Receitas</span>
                  <b>{currency(totals.income)}</b>
                </div>
                <div className="card-detail">
                  <span>Consumo</span>
                  <b>{currency(totals.expense)}</b>
                </div>
                <div className="card-detail">
                  <span>Resultado</span>
                  <b>{currency(totals.result)}</b>
                </div>
                <div className="notice">
                  O saldo é atual. Receitas e consumo seguem o mês selecionado.
                  O limite do cartão não compõe seu dinheiro disponível.
                </div>
              </section>
              {renderChart("report-chart")}
            </div>
          )}
          {view === "calendar" && (
            <section className="panel">
              <PanelTitle
                title="Contas e compromissos"
                subtitle="Pendências por vencimento, incluindo atrasos"
                action="Agendar despesa"
                onClick={() =>
                  open("transaction", {
                    kind: "expense",
                    status: "planned",
                    dueDate: today(),
                  })
                }
              />
              {upcoming.length ? (
                transactionList(upcoming, { byDueDate: true })
              ) : (
                <Empty text="Nenhuma conta com vencimento agendado." />
              )}
              <h3 className="agenda-invoices-title">Faturas em aberto</h3>
              {unpaidInvoices.length === 0 && (
                <p className="muted">Nenhuma fatura em aberto.</p>
              )}
              {unpaidInvoices.map((i) => (
                <div className="card-detail" key={i.id}>
                  <span>
                    {i.due.split("-").reverse().join("/")} ·{" "}
                    {data.cards.find((c) => c.id === i.cardId)?.name}
                  </span>
                  <b>
                    {currency(new Decimal(i.amount).minus(i.paid).toFixed(2))}
                  </b>
                </div>
              ))}
            </section>
          )}
          {view === "profile" && mode === "live" && (
            <ProfileSettings state={profile} email={email} logout={logout} />
          )}
          {view === "profile" && mode !== "live" && (
            <section className="profile-settings">
              <header className="profile-heading">
                <h1>Meu perfil</h1>
              </header>
              <div className="panel demo-profile">
                <div className="profile-identity">
                  <span className="avatar profile-avatar">
                    <UserRound size={28} />
                  </span>
                  <div>
                    <strong>Visitante</strong>
                    <p className="muted">Entre para personalizar seu perfil.</p>
                  </div>
                </div>
                <Button asChild>
                  <Link href="/login">Acessar minha conta</Link>
                </Button>
                <Button variant="outline" onClick={toggleTheme}>
                  <Sun size={16} /> Alternar tema
                </Button>
                <details className="profile-disclosure">
                  <summary>Instalar o aplicativo</summary>
                  <p className="muted">
                    No iPhone, abra pelo Safari e use Compartilhar → Adicionar à
                    Tela de Início. No Android, use a opção de instalação do
                    navegador.
                  </p>
                </details>
              </div>
            </section>
          )}
          <footer className="page-footer">
            <span>
              finora <span>·</span> Mais clareza. Mais possibilidades.
            </span>
            <span>Feito para o seu dia a dia.</span>
          </footer>
        </main>
      </div>
      <nav className="bottom-nav" aria-label="Navegação mobile">
        <button
          className={["home", "reports"].includes(view) ? "active" : ""}
          aria-current={["home", "reports"].includes(view) ? "page" : undefined}
          onClick={() => setView("home")}
        >
          <LayoutDashboard /> Início
        </button>
        <button
          className={view === "transactions" ? "active" : ""}
          aria-current={view === "transactions" ? "page" : undefined}
          onClick={() => setView("transactions")}
        >
          <ArrowLeftRight /> Transações
        </button>
        <button
          className={["accounts", "cards"].includes(view) ? "active" : ""}
          aria-current={
            ["accounts", "cards"].includes(view) ? "page" : undefined
          }
          onClick={() => setView(view === "cards" ? "cards" : "accounts")}
        >
          <Wallet /> Carteira
        </button>
        <button
          className={["planning", "calendar"].includes(view) ? "active" : ""}
          aria-current={
            ["planning", "calendar"].includes(view) ? "page" : undefined
          }
          onClick={() => setView("planning")}
        >
          <Target /> Planejamento
        </button>
        <button
          className={view === "profile" ? "active" : ""}
          aria-current={view === "profile" ? "page" : undefined}
          onClick={() => setView("profile")}
        >
          {profile.query.data?.avatarUrl ? (
            <span className="avatar nav-avatar" aria-hidden="true">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={profile.query.data.avatarUrl} alt="" />
            </span>
          ) : (
            <UserRound />
          )}
          Perfil
        </button>
      </nav>
      {action && (
        <CommandDialog
          key={action}
          action={action}
          data={data}
          initial={initialForm}
          demonstration={mode !== "live"}
          onClose={() => setAction(null)}
          onSave={save}
        />
      )}
    </div>
  );
}
function PanelTitle({
  title,
  subtitle,
  action,
  onClick,
}: {
  title: string;
  subtitle?: string;
  action?: string;
  onClick?: () => void;
}) {
  return (
    <div className="panel-title">
      <div>
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {action && (
        <button onClick={onClick}>
          {action}
          <ChevronRight size={13} />
        </button>
      )}
    </div>
  );
}
function SectionAction({
  title,
  action,
  onClick,
}: {
  title: string;
  action: string;
  onClick: () => void;
}) {
  return (
    <div className="section-action">
      <h2>{title}</h2>
      <Button onClick={onClick}>
        <Plus size={16} />
        {action}
      </Button>
    </div>
  );
}
function Empty({
  text,
  action,
  onClick,
}: {
  text: string;
  action?: string;
  onClick?: () => void;
}) {
  return (
    <div className="empty">
      <Wallet size={24} />
      <p>{text}</p>
      {action && (
        <Button variant="ghost" onClick={onClick}>
          {action}
          <ArrowUp size={13} />
        </Button>
      )}
    </div>
  );
}
