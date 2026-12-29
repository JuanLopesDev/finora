# Finora

PWA de finanças pessoais em português do Brasil. Este repositório entrega uma **primeira implementação executável**, com núcleo financeiro persistido em PostgreSQL e integração Supabase Auth. **Não representa todo o escopo do produto concluído nem uma versão pronta para produção.** A matriz em `docs/PROGRESS.md` informa o que funciona, o que precisa de configuração e o que ainda precisa ser implementado.

## Abrir no Codex e executar

1. Clone `https://github.com/JuanLopesDev/finora.git` e abra a pasta `finora` no Codex ou VS Code. Se estiver usando o ZIP original, abra a pasta `finora-app`.
2. Instale Node.js 24 e o pnpm 11.25.0 (`corepack enable`, depois `corepack prepare pnpm@11.25.0 --activate`).
3. Execute `pnpm install --frozen-lockfile` e `pnpm dev`.
4. Abra http://localhost:3000. Sem credenciais, aparece o estado de configuração, sem gravações simuladas.
5. Para conhecer a interface com dados fictícios, abra http://localhost:3000/demo. A demonstração é somente leitura e não interfere em contas reais.

O código anterior em `../grana-clara` foi preservado no workspace e não é necessário para executar Finora.

## Configurar a persistência real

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
- Os equivalentes no domínio HTTPS do seu deploy

Habilite confirmação por e-mail. Configure SMTP para entrega confiável em produção; sem essa configuração, limites e comportamento de e-mail são os do Supabase. O aplicativo não simula entrega. Use `/login` para cadastro, login e recuperação. Após confirmar o e-mail, crie a primeira conta pelo dashboard. A confirmação e o fluxo de recuperação seguem o redirecionamento PKCE oficial do Supabase; validar os templates e URLs no projeto real é um gate obrigatório.

## Funcionalidades implementadas

- Interface responsiva, sidebar desktop e navegação inferior mobile
- Dashboard com saldo atual, receitas, consumo, resultado, gráfico, orçamento e metas
- Filtro mensal, privacidade de valores e alternância de tema durante a sessão
- Cadastro, edição e arquivamento de contas, com versões e histórico de alterações; saldo inicial; contas digitais, corrente, poupança, dinheiro e patrimônio manual
- Receitas, despesas, transferências, ajustes positivos e negativos, previsões e pendências
- Liquidação e cancelamento de previsões pela interface
- Estorno rastreável de lançamentos efetivados
- Busca, filtro de tipo/conta, ordenação por data e paginação na interface
- Cartões, compras parceladas, limite comprometido e faturas futuras
- Pagamento total/parcial alocado às faturas mais antigas, sem nova despesa
- Orçamentos mensais por categoria e metas com contribuições/retiradas versionadas
- Agenda em lista, relatório de consumo e exportação CSV protegida contra fórmulas
- Exportação JSON do snapshot do núcleo financeiro
- Autenticação integrada, renovação de cookies no proxy e proteção da página/API
- Fila persistente de operações offline e cache privado de snapshot no IndexedDB por usuário
- Manifest, ícones, modo standalone, worker Serwist e página offline
- Testes unitários, PostgreSQL real, fila offline e interface desktop/mobile; CI configurada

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

Foram executados testes do domínio/ledger, concorrência, idempotência, isolamento entre usuários, constraints, cartões, metas, fila offline, interface e bloqueio de origem. E2E com login real, e-mail real, conta real do Supabase e fluxo financeiro autenticado na UI exigem credenciais e ainda não foram verificados. Consulte `docs/PROGRESS.md` para os resultados finais.

## Deploy na Vercel

1. O código está no repositório privado `JuanLopesDev/finora`. Use esse repositório na importação.
2. Importe o projeto na Vercel com Node.js 24 e pnpm. `vercel.json` já define instalação e build.
3. Configure as três variáveis no ambiente de destino, aplique migrations e confira Redirect URLs no Supabase.
4. Faça login com duas contas distintas; valide que dados de uma não aparecem na outra; valide os fluxos completos antes de liberar acesso.
5. Teste instalação e atualização do PWA por HTTPS em iPhone real.

O worker e os ícones fazem parte do build. Não publicar `.env.local`, banco de teste, screenshots privadas, `node_modules`, `.next` ou relatórios com dados de usuários. Não há deploy publicado nesta entrega.

## Backup, retenção e recuperação

Use os backups e PITR disponibilizados pelo plano do Supabase, observando a retenção contratada. Para backup manual use `pg_dump` com uma conexão administrativa em ambiente seguro; guarde o arquivo criptografado e separado do projeto. Restaure em **um novo banco de homologação**, valide migrations, contagem de eventos, soma zero por evento e saldos antes de trocar qualquer conexão. Um JSON do dashboard não substitui backup do banco nem backup do Supabase Auth.

Eventos e idempotência são conservados sem expiração automática nesta etapa. Exclusão integral de conta, retenção configurável, comprovantes e exportação completa de todas as tabelas ainda estão pendentes. Não oferecer operação de exclusão parcial que deixe dados financeiros órfãos. Logs da aplicação não registram corpos financeiros ou tokens; o provedor de infraestrutura tem seus próprios logs e retenção. Não há declaração de conformidade legal integral.

## Serviços externos e custos

Supabase (PostgreSQL/Auth e e-mails) e Vercel são necessários no deploy proposto; limites e preços dependem dos planos. Nenhum recurso pago foi contratado. Storage privado, Resend, Trigger.dev, Sentry, Open Finance e Web Push não estão ativos; não há envio simulado nem credenciais bancárias solicitadas. A arquitetura inicial mantém essas fronteiras para implementação posterior, sem adaptadores vazios anunciados como integrações concluídas.

## Continuidade no Codex

Leia `AGENTS.md`, `docs/ARCHITECTURE.md` e `docs/PROGRESS.md` antes de continuar. Primeiro configure e verifique o Supabase em ambiente de teste. Depois siga a matriz de recursos pendentes. Não substitua persistência real por localStorage e não marque o produto inteiro como finalizado com base no modo de demonstração.

## Atualização: gestão de contas e valores brasileiros

Os formulários aceitam `1.234,56`, `1234,56`, `1234.56` e o prefixo `R$`. A normalização acontece na interface; a API continua exigindo string decimal canônica. Formatos ambíguos como `1,234` são rejeitados. Ajustes aceitam sinal negativo, sem gerar renda ou despesa.

Em Minhas contas, use **Editar conta** para nome/tipo e **Arquivar** para remover uma conta do uso diário preservando o histórico. O servidor só arquiva contas zeradas e sem movimentações previstas/pendentes. Liquide ou cancele as previsões primeiro. Edição e arquivamento validam a versão e registram auditoria em `account_changes`; saldo e ledger não são reescritos.

Aplique a nova migration `0003_account_versions.sql` com o executor de migrations antes de executar esta versão em um banco já configurado. O procedimento é aditivo e mantém dados existentes.

## Meu perfil e personalização

Implementado em Configurações / avatar do cabeçalho / Mais: nome, foto com recorte e armazenamento privado, tema claro/escuro/sistema persistido, avisos de sincronização, troca de e-mail e senha com validações, logout e solicitação explícita de exclusão. Aplique `0004_profiles.sql` e `supabase/avatars.sql`. A exclusão registra um pedido; não elimina automaticamente os dados. Veja `docs/PROFILE.md` para autorização, instalação, testes e limitações operacionais.
