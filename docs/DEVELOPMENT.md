# Guia técnico do Finora

Para a apresentação do projeto e execução rápida, consulte o [README](../README.md). Para publicar, siga o [guia de deploy](VERCEL.md); para configuração dos avatares e perfil, consulte [PROFILE.md](PROFILE.md).

## Configurar a persistência local

Crie um projeto Supabase e copie `.env.example` para `.env.local`. No Windows/PowerShell, use `Copy-Item .env.example .env.local`.

| Variável                               | Onde obter                                     | Exposição                          |
| -------------------------------------- | ---------------------------------------------- | ---------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | Configuração do projeto Supabase               | Pública                            |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Chaves de API do projeto                       | Pública, não substitui autorização |
| `DATABASE_URL`                         | Connect / PostgreSQL, conexão direta ou pooler | Exclusivamente no servidor         |

Não use a chave `service_role` como chave pública. Não envie `.env.local` ao Git.

Aplique as migrations:

```sh
pnpm exec tsx --env-file=.env.local scripts/migrate.ts
pnpm dev
```

O executor registra migrations aplicadas em `finora_migrations` e serializa a aplicação com advisory lock. Usa SQL versionado para constraints e triggers; consultas da aplicação são parametrizadas pelo Drizzle. A migration pressupõe um banco PostgreSQL vazio para as tabelas do aplicativo. Não executar em outro sistema com tabelas homônimas. Para migrações futuras, crie novos arquivos; não edite migrations já aplicadas.

Em Supabase Authentication → URL Configuration, configure Site URL e Redirect URLs:

- `http://localhost:3000/auth/callback`
- `http://localhost:3000/auth/callback?recovery=1`
- Os equivalentes no domínio HTTPS publicado: `https://finora-three-pearl.vercel.app/auth/callback` e `https://finora-three-pearl.vercel.app/auth/callback?recovery=1`

Habilite confirmação por e-mail. Configure SMTP para entrega confiável em produção; sem essa configuração, limites e comportamento de e-mail são os do Supabase. O aplicativo não simula entrega. Use `/login` para cadastro, login e recuperação. Após confirmar o e-mail, crie a primeira conta pelo dashboard. A confirmação e o fluxo de recuperação seguem o redirecionamento PKCE oficial do Supabase; validar os templates e URLs no projeto real é um gate obrigatório.

## Stack e estrutura

Next.js App Router, React, TypeScript strict, pnpm, Tailwind CSS, base shadcn/ui (Button, Slot, CVA e aliases configurados), Lucide, Supabase SSR/Auth, PostgreSQL, Drizzle, Zod, React Hook Form, TanStack Query, Recharts, Decimal.js, Dexie e Serwist. Vitest e Playwright verificam o código. As versões exatas estão no lockfile. Sem Zustand ou Motion porque o estado e as transições atuais não exigem essas dependências.

```text
src/app/                      páginas, Route Handlers e worker
src/components/               apresentação e formulários
src/components/ui/            base de componentes reutilizáveis
src/modules/finance/domain/   dinheiro, datas, contratos, ledger, indicadores
src/modules/finance/application/  casos de uso e queries autorizadas
src/lib/db/                   conexão Drizzle/PostgreSQL
src/lib/supabase/             clientes oficiais de servidor e navegador
src/lib/offline/              IndexedDB e fila de sincronização
migrations/                   schema, constraints e triggers versionadas
scripts/migrate.ts            executor transacional
scripts/preview.mjs           captura opcional para revisão visual local
tests/                        domínio, integração PostgreSQL, offline e E2E
docs/                         arquitetura, progresso e limitações
```

O caso de uso `executeCommand` valida contratos Zod, verifica propriedade e grava tudo em transação. A API de sincronização o reutiliza. A UI usa TanStack Query para um snapshot por usuário; Server Components protegem a entrada, sem duplicar essa consulta.

## Modelo de dados

`accounts` e `cards` representam recursos do usuário. `events` descreve movimentações e estado; `postings` registra partidas do ledger. `invoices`, `invoice_items` e `invoice_payments` rastreiam faturas e alocação dos pagamentos. `budgets`, `goals` e `contributions` guardam planejamento. `operations` registra idempotência, payload e resposta. Todas as tabelas têm `user_id`; referências financeiras usam chaves compostas com proprietário.

Os identificadores de autoria sempre vêm de `auth.getUser()` no servidor. Drizzle pode usar conexão que contorna RLS: todas as queries impõem proprietário explicitamente. RLS está habilitada sem políticas públicas; o acesso direto pelo Data API fica bloqueado, enquanto o servidor é a fronteira de autorização. Não habilite acesso anônimo às tabelas para “resolver” problemas de configuração.

## Regras financeiras

- Apenas BRL. Valores são strings decimais em API e código, `NUMERIC(18,2)` no banco e Decimal.js em cálculos. Precisão 28 e arredondamento HALF_UP; entrada com mais de duas casas é rejeitada. A única conversão monetária para Number ocorre na apresentação do gráfico, nunca na gravação ou cálculo.
- Todo evento liquidado tem duas ou mais partidas e soma zero. Triggers diferidas verificam isso no commit; partidas não aceitam alteração, exclusão nem acréscimos em transações posteriores.
- Saldos derivam das partidas. Saldo inicial/ajuste não são renda; transferência não é receita/despesa; reservas para metas não são despesas nem novos ativos.
- Previsões e pendências não alteram saldos. Liquidação requer versão atual. Estorno preserva evento original e cria contrapartidas.
- Estornos afetam o consumo na data do estorno, conservando o histórico do período original.
- Cartão: compra no dia do fechamento vai à próxima fatura; dias inexistentes usam o último dia do mês. Vencimento sempre após fechamento. Todas as parcelas comprometem limite desde a compra. Centavos extras começam na primeira parcela.
- Pagamento reduz caixa e obrigação, sem repetir despesa. Pagamento parcial deixa o restante em aberto. Não há cálculo implícito de juros ou multas.
- A primeira implementação só permite estornar compras de cartão após estornar pagamentos ativos desse cartão. Isso evita criar créditos sem uma política implementada.
- Dashboard distingue saldo atual de receitas/consumo do período. Limite do cartão não compõe saldo. Não há cálculo de patrimônio líquido. Orçamento usa consumo realizado, incluindo compra de cartão integral na ocorrência; não reparte consumo pelos meses das parcelas.
- Cada operação tem chave idempotente por usuário e comparação do payload. Advisory lock por usuário serializa efeitos financeiros e a conferência de limites. Esse modelo favorece correção no volume pessoal; medir antes de escalar.
- Datas civis em `DATE`; criação de registros em `TIMESTAMPTZ`. Fuso inicial America/Sao_Paulo. Não existe seletor de fuso por usuário nesta etapa.

## Offline e instalação

Para produzir o worker e testar instalação: `pnpm build`, depois `pnpm start`. Em desenvolvimento, o worker fica desabilitado. Serwist usa a integração Webpack (`--webpack`) para evitar depender de compatibilidade com Turbopack. O worker precacheia ativos e a página offline; não faz cache de API ou HTML autenticados em runtime. Atualizações entram quando as instâncias antigas do app forem fechadas; não há botão de atualização imediata nesta etapa.

No iPhone, abra por HTTPS no Safari, escolha Compartilhar → Adicionar à Tela de Início. O teste em Chromium com viewport mobile não substitui um iPhone real. Verifique standalone, safe areas, teclado, compartilhamento e retorno do segundo plano em um aparelho real.

Com o app já aberto, dados sincronizados podem ser consultados offline. Novas movimentações são pendências no IndexedDB, sem afetar saldo oficial até a confirmação do servidor. Sincroniza ao recuperar conexão, abrir a tela ou acionar Sincronizar. Falhas 409 ficam preservadas para revisão; a UI informa a falha e oferece descartar explicitamente. Não existe editor/mesclagem de conflitos nesta etapa. Falhas de rede/servidor mantêm a mesma chave para a próxima tentativa.

Uma abertura do app do zero sem conexão exibe a página offline: não há bootstrap autenticado totalmente offline. Esse limite evita cachear HTML privado. Logout pergunta sobre pendências; após confirmação e sucesso no Supabase, apaga os dados locais daquele usuário. Cache do TanStack Query também é removido. Não há Background Sync nem push nesta etapa.

## Testes

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm exec playwright install --with-deps chromium
pnpm test:e2e
pnpm build
```

Os testes de integração inicializam PostgreSQL 17.12 real em diretório temporário e banco `finora_test`, sem usar Supabase nem sua `DATABASE_URL` de produção. O pacote embedded-postgres de desenvolvimento contém binários do PostgreSQL; sua versão npm tem sufixo beta, mas não é usado no app implantado. Precisa executar como usuário comum (não root), porta local 55439 livre e permitir execução dos binários. Os scripts de instalação autorizados estão em `pnpm-workspace.yaml`.

Se o download do navegador for bloqueado, há uma alternativa incluída para ambientes Linux compatíveis:

```sh
node --input-type=module -e "import chromium from '@sparticuz/chromium'; console.log(await chromium.executablePath())"
# Use o caminho retornado na variável abaixo (exemplo Linux):
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/tmp/chromium pnpm test:e2e
```

No Windows/PowerShell, defina a variável com `$env:PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH='caminho'` ou use a instalação padrão do Playwright. A alternativa Sparticuz é para Linux. A CI usa a instalação padrão do Chromium.

Foram executados testes do domínio/ledger, concorrência, idempotência, isolamento entre usuários, constraints, cartões, metas, fila offline, interface e bloqueio de origem. E2E com login real, e-mail real, conta real do Supabase e fluxo financeiro autenticado na UI exigem credenciais e ainda não foram verificados. Consulte `PROGRESS.md` para os resultados finais.

## Backup, retenção e recuperação

Use os backups e PITR disponibilizados pelo plano do Supabase, observando a retenção contratada. Para backup manual use `pg_dump` com uma conexão administrativa em ambiente seguro; guarde o arquivo criptografado e separado do projeto. Restaure em **um novo banco de homologação**, valide migrations, contagem de eventos, soma zero por evento e saldos antes de trocar qualquer conexão. Um JSON do dashboard não substitui backup do banco nem backup do Supabase Auth.

Eventos e idempotência são conservados sem expiração automática nesta etapa. Exclusão integral de conta, retenção configurável, comprovantes e exportação completa de todas as tabelas ainda estão pendentes. Não oferecer operação de exclusão parcial que deixe dados financeiros órfãos. Logs da aplicação não registram corpos financeiros ou tokens; o provedor de infraestrutura tem seus próprios logs e retenção. Não há declaração de conformidade legal integral.

## Serviços externos e custos

Supabase (PostgreSQL/Auth e e-mails) e Vercel são usados no deploy; limites e preços dependem dos planos. Nenhum recurso pago foi contratado. O Storage privado de avatares está implementado; o fluxo remoto precisa de validação autenticada. Resend, Trigger.dev, Sentry, Open Finance e Web Push não estão ativos; não há envio simulado nem credenciais bancárias solicitadas. A arquitetura inicial mantém essas fronteiras para implementação posterior, sem adaptadores vazios anunciados como integrações concluídas.

## Gestão de contas e valores brasileiros

Os formulários utilizam máscara de moeda BRL, aceitam colagem de valores e preservam a precisão decimal na API. O arquivamento exige saldo zero e ausência de previsões pendentes. A edição e o arquivamento validam a versão da conta e registram auditoria em `account_changes`.

Aplique as migrations versionadas através do executor e configure `supabase/avatars.sql` no Supabase para habilitar o Storage de perfil. Consulte [PROFILE.md](PROFILE.md) para as limitações operacionais.
