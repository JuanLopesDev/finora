"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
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
  Ellipsis,
  Search,
  Check,
  ArrowUp,
  ShieldCheck,
} from "lucide-react";
import { ProfileSettings } from "./profile-settings";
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
  | "more";
const sections: { id: View; name: string; icon: typeof Wallet }[] = [
  { id: "home", name: "Visão geral", icon: LayoutDashboard },
  { id: "transactions", name: "Transações", icon: ArrowLeftRight },
  { id: "accounts", name: "Minhas contas", icon: Wallet },
  { id: "cards", name: "Cartões", icon: CreditCard },
  { id: "planning", name: "Planejamento", icon: Target },
  { id: "reports", name: "Relatórios", icon: ChartNoAxesCombined },
  { id: "calendar", name: "Calendário", icon: CalendarDays },
];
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
    if (mode !== "live") {
      notify(
        "A demonstração usa dados fictícios. Entre em uma conta configurada para salvar.",
      );
    }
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
  function exportCSV() {
    const lines = [
      ["Descrição", "Tipo", "Valor BRL", "Categoria", "Data", "Estado"],
      ...data.events
        .filter((e) => e.date.startsWith(month))
        .map((e) => [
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
  const sortedEvents = data.events
    .filter(
      (e) =>
        e.date.startsWith(month) &&
        (!accountFilter || e.accountId === accountFilter) &&
        (filter === "all" || e.kind === filter) &&
        `${e.description} ${e.category}`
          .toLocaleLowerCase()
          .includes(search.toLocaleLowerCase()),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  const expenses = totals.byCategory
    .slice()
    .sort((a, b) => new Decimal(b.amount).comparedTo(a.amount));
  const monthBudgets = data.budgets.filter((b) => b.month === month);
  const ratio = (value: string, total: string) =>
    Decimal.min(
      100,
      Decimal.max(0, new Decimal(value).div(total).times(100)),
    ).toNumber();
  const upcoming = data.events
    .filter(
      (e) => (e.status === "planned" || e.status === "pending") && e.dueDate,
    )
    .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!));
  const transactionList = (items: Snapshot["events"]) => (
    <div className="transaction-list">
      {items.length === 0 ? (
        <Empty
          text="Nenhuma movimentação neste período."
          action="Adicionar movimentação"
          onClick={() => open("transaction")}
        />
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
                {e.date.split("-").reverse().join("/")}
              </small>
            </div>
            <div className="transaction-value">
              <strong className={e.kind === "income" ? "green" : ""}>
                {e.kind === "income" ? "+ " : ""}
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
            {mode === "live" && ["planned", "pending"].includes(e.status) && (
              <button
                className="icon-button"
                aria-label={`Cancelar ${e.description}`}
                onClick={() => {
                  if (confirm(`Cancelar a previsão “${e.description}”?`))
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
                ×
              </button>
            )}
            {mode === "live" && ["planned", "pending"].includes(e.status) && (
              <button
                className="icon-button"
                aria-label={`Liquidar ${e.description}`}
                onClick={() => {
                  if (confirm(`Confirmar a liquidação de “${e.description}”?`))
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
                <Check size={16} />
              </button>
            )}
            {mode === "live" &&
              e.status === "settled" &&
              !e.reversedBy &&
              e.kind !== "reversal" && (
                <button
                  className="icon-button"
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
                  ↶
                </button>
              )}
          </div>
        ))
      )}
    </div>
  );
  const budgetsPanel = (
    <div className="budget-list">
      {monthBudgets.length === 0 ? (
        <Empty
          text="Defina um limite para cada categoria."
          action="Criar orçamento"
          onClick={() => open("budget")}
        />
      ) : (
        monthBudgets.map((b, i) => {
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
                <small>{ratio(used, b.amount).toFixed(0)}%</small>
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
  return (
    <div className={dark ? "finora dark" : "finora"}>
      <a href="#content" className="skip-link">
        Pular para conteúdo
      </a>
      <aside className="sidebar">
        <Link href="/" className="logo">
          f<span>inora</span>
          <i>●</i>
        </Link>
        <p className="nav-caption">SEU DIA A DIA</p>
        <nav aria-label="Menu principal">
          {sections.map((s) => (
            <button
              key={s.id}
              className={view === s.id ? "selected" : ""}
              onClick={() => setView(s.id)}
            >
              <s.icon size={19} />
              {s.name}
              {view === s.id && <span className="nav-indicator" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="privacy-note">
            <ShieldCheck size={22} />
            <p>
              Clareza para hoje.
              <br />
              <strong>Tranquilidade para amanhã.</strong>
            </p>
          </div>
          <button onClick={() => setView("more")}>
            <Settings size={19} />
            Configurações
          </button>
          <button onClick={logout}>
            <LogOut size={19} />
            Sair da conta
          </button>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <Link
            href="/"
            className="logo mobile-logo"
            aria-label="Finora, início"
          >
            f<span>inora</span>
            <i>●</i>
          </Link>
          <div className="breadcrumb">
            Meu espaço <ChevronRight size={13} />
            <b>
              {sections.find((s) => s.id === view)?.name ?? "Configurações"}
            </b>
          </div>
          <div className="top-actions">
            <span className="sync-status">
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
              className="icon-button"
              aria-label="Alternar tema"
              onClick={toggleTheme}
            >
              {dark ? <Sun size={19} /> : <Moon size={19} />}
            </button>
            <button
              className="profile-trigger"
              aria-label="Abrir meu perfil"
              onClick={() => setView("more")}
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
                    Demonstração · dados fictícios para conhecer a interface
                  </span>
                </>
              ) : (
                <>Configuração inicial · conecte o Supabase para começar</>
              )}
              <Link href={mode === "demo" ? "/login" : "/demo"}>
                {mode === "demo" ? "Acessar minha conta" : "Ver demonstração"}{" "}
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
          {view !== "more" && (
            <section className="page-heading">
              <div>
                <p className="eyebrow">SUAS FINANÇAS, NO SEU RITMO</p>
                <h1>
                  {view === "home"
                    ? "Um olhar para suas finanças."
                    : (sections.find((s) => s.id === view)?.name ??
                      "Seu espaço")}
                </h1>
                <p>
                  {view === "home"
                    ? "Cada escolha de hoje aproxima você dos seus planos."
                    : "Organize os detalhes. Enxergue o que importa."}
                </p>
              </div>
              <div className="heading-actions">
                <div className="period-control">
                  <span className="period-caption">Período</span>
                  <label className="month-filter">
                    <span>
                      {new Intl.DateTimeFormat("pt-BR", {
                        month: "long",
                        year: "numeric",
                        timeZone: "UTC",
                      }).format(new Date(`${month}-01T12:00:00Z`))}
                    </span>
                    <CalendarDays size={15} />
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
                </div>
                <Button onClick={() => open("transaction")}>
                  <Plus size={17} />
                  Nova transação
                </Button>
              </div>
            </section>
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
            view !== "more" &&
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
                    <span>Saldo nas suas contas</span>
                    <Wallet size={19} />
                  </div>
                  <strong>{currency(totals.balance)}</strong>
                  <small>
                    {data.accounts.filter((a) => !a.archived).length} contas ·
                    inclui investimentos manuais
                  </small>
                  <div className="balance-footer">
                    Seu saldo atual, sem limite de cartão
                    <ArrowUpRight size={16} />
                  </div>
                </article>
                <article className="metric">
                  <span className="metric-symbol positive">
                    <ArrowDownLeft size={19} />
                  </span>
                  <p>Receitas do período</p>
                  <strong>{currency(totals.income)}</strong>
                  <small>
                    <span className="green">●</span> Valores liquidados
                  </small>
                </article>
                <article className="metric">
                  <span className="metric-symbol negative">
                    <ArrowUpRight size={19} />
                  </span>
                  <p>Despesas do período</p>
                  <strong>{currency(totals.expense)}</strong>
                  <small>Inclui consumo no cartão</small>
                </article>
                <article className="metric">
                  <span className="metric-symbol neutral">
                    <ChartNoAxesCombined size={19} />
                  </span>
                  <p>Resultado do período</p>
                  <strong>{currency(totals.result)}</strong>
                  <small>Receitas menos consumo</small>
                </article>
              </section>
              <div className="dashboard-grid">
                <section className="panel chart-panel">
                  <PanelTitle
                    title="Entradas e saídas"
                    subtitle="Consumo por data de ocorrência"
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
                  <div
                    className="chart"
                    aria-label="Receitas e despesas ao longo do mês"
                  >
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
                            <linearGradient
                              id="incomeFill"
                              x1="0"
                              y1="0"
                              x2="0"
                              y2="1"
                            >
                              <stop
                                offset="0%"
                                stopColor="#0a9276"
                                stopOpacity={0.17}
                              />
                              <stop
                                offset="100%"
                                stopColor="#0a9276"
                                stopOpacity={0}
                              />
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
                            tick={{ fill: "#8b9792", fontSize: 11 }}
                          />
                          <YAxis
                            tickLine={false}
                            axisLine={false}
                            width={44}
                            tick={{ fill: "#8b9792", fontSize: 10 }}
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
                    Visão de consumo · pagamentos de fatura não duplicam
                    despesas
                  </p>
                </section>
                <section className="panel">
                  <PanelTitle
                    title="Seu orçamento"
                    subtitle="Despesas realizadas no mês"
                    action="Planejar"
                    onClick={() => setView("planning")}
                  />
                  {budgetsPanel}
                </section>
                <section className="panel recent-panel">
                  <PanelTitle
                    title="Últimas movimentações"
                    subtitle="Acompanhe o que entrou e saiu"
                    action="Ver todas"
                    onClick={() => setView("transactions")}
                  />
                  {transactionList(sortedEvents.slice(0, 5))}
                </section>
                <section className="panel">
                  <PanelTitle
                    title="Planos que ganham forma"
                    subtitle="Cada contribuição conta"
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
                        text="Dê um nome ao seu próximo objetivo."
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
                    onClick={() => setAccountFilter(null)}
                  >
                    Limpar conta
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
                <Button variant="outline" onClick={exportCSV}>
                  <Download size={16} />
                  CSV
                </Button>
              </div>
              {transactionList(sortedEvents.slice((page - 1) * 15, page * 15))}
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
            </section>
          )}
          {view === "accounts" && (
            <>
              <SectionAction
                title="Contas que compõem seu saldo"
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
                        setSearch("");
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
                <Empty
                  text="Cadastre sua primeira conta e informe o saldo inicial."
                  action="Criar conta"
                  onClick={() => open("account")}
                />
              )}
            </>
          )}
          {view === "cards" && (
            <>
              <SectionAction
                title="Seus cartões"
                action="Adicionar cartão"
                onClick={() => open("card")}
              />
              <div className="cards-grid">
                {data.cards.map((c) => (
                  <article className="panel" key={c.id}>
                    <div className="physical-card">
                      <CreditCard size={24} />
                      <h2>{c.name}</h2>
                      <span>•••• •••• ••••</span>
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
                    <Button
                      variant="outline"
                      onClick={() => open("transaction")}
                    >
                      Registrar compra ou pagamento
                    </Button>
                  </article>
                ))}
              </div>
              <section className="panel invoice-panel">
                <PanelTitle
                  title="Faturas"
                  subtitle="Pagamentos parciais mantêm a obrigação restante"
                />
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
            <div className="planning-grid">
              <section className="panel">
                <PanelTitle
                  title="Orçamentos por categoria"
                  subtitle="Considera consumo realizado no mês selecionado"
                  action="Novo"
                  onClick={() => open("budget")}
                />
                {budgetsPanel}
              </section>
              <section className="panel">
                <PanelTitle
                  title="Metas financeiras"
                  subtitle="Reservas não geram despesas"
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
                        : "No seu tempo"}
                    </small>
                  </div>
                ))}
                <Button variant="outline" onClick={() => open("contribution")}>
                  <Plus size={15} />
                  Contribuir ou retirar
                </Button>
              </section>
            </div>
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
                <Button variant="outline" onClick={exportCSV}>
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
            </div>
          )}
          {view === "calendar" && (
            <section className="panel">
              <PanelTitle
                title="Próximos compromissos"
                subtitle="Contas previstas e pendentes por vencimento"
              />
              {upcoming.length ? (
                transactionList(upcoming)
              ) : (
                <Empty
                  text="Nenhuma conta com vencimento agendado."
                  action="Agendar despesa"
                  onClick={() => open("transaction")}
                />
              )}
              <h3>Faturas a vencer</h3>
              {data.invoices
                .filter((i) => new Decimal(i.amount).gt(i.paid))
                .map((i) => (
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
          {view === "more" && (
            <section className="panel more-navigation">
              <PanelTitle title="Navegar" subtitle="Todas as áreas do Finora" />
              <nav className="settings-menu" aria-label="Todas as áreas">
                {sections.map((s) => (
                  <Button
                    variant="ghost"
                    key={s.id}
                    onClick={() => setView(s.id)}
                  >
                    <s.icon size={18} />
                    {s.name}
                    <ChevronRight size={15} />
                  </Button>
                ))}
              </nav>
            </section>
          )}
          {view === "more" && mode === "live" && (
            <ProfileSettings state={profile} email={email} logout={logout} />
          )}
          {view === "more" && mode !== "live" && (
            <div className="planning-grid">
              <section className="panel">
                <PanelTitle
                  title="Seu perfil"
                  subtitle={email ?? "Ambiente sem conta conectada"}
                />
                <div className="settings-menu">
                  <Button variant="outline" onClick={toggleTheme}>
                    <Sun size={16} />
                    Alternar tema
                  </Button>
                  <Button variant="outline" onClick={() => setHidden(!hidden)}>
                    <EyeOff size={16} />
                    Ocultar valores
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => router.push("/login?mode=update")}
                  >
                    Alterar senha
                  </Button>

                  <Button variant="outline" onClick={logout}>
                    <LogOut size={16} />
                    Sair
                  </Button>
                </div>
                <h3>Instalar no iPhone</h3>
                <p className="muted">
                  Abra o app no Safari, toque em Compartilhar e escolha
                  “Adicionar à Tela de Início”. A instalação exige acesso por
                  HTTPS.
                </p>
                <h3>Sincronização</h3>
                <p className="muted">
                  Operações offline são pendências até serem validadas pelo
                  servidor. Conflitos são preservados para revisão.
                </p>
              </section>
            </div>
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
          className={view === "home" ? "active" : ""}
          onClick={() => setView("home")}
        >
          <LayoutDashboard />
          Início
        </button>
        <button
          className={view === "transactions" ? "active" : ""}
          onClick={() => setView("transactions")}
        >
          <ArrowLeftRight />
          Transações
        </button>
        <button className="add-mobile" onClick={() => open("transaction")}>
          <span>
            <Plus />
          </span>
          Adicionar
        </button>
        <button
          className={view === "planning" ? "active" : ""}
          onClick={() => setView("planning")}
        >
          <Target />
          Planejamento
        </button>
        <button
          className={view === "more" ? "active" : ""}
          onClick={() => setView("more")}
        >
          <Ellipsis />
          Mais
        </button>
      </nav>
      {action && (
        <CommandDialog
          key={action}
          action={action}
          data={data}
          initial={initialForm}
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
  subtitle: string;
  action?: string;
  onClick?: () => void;
}) {
  return (
    <div className="panel-title">
      <div>
        <h2>{title}</h2>
        <p>{subtitle}</p>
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
