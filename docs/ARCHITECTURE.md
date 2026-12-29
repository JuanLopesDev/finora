# Decisões de arquitetura — Finora

## Inspeção e plano

O workspace continha somente `grana-clara/index.html` e `style.css`, um protótipo incompleto sem JavaScript ou configuração de projeto. Preservado sem alterações. Finora inicia em diretório separado. Nenhum AGENTS.md foi encontrado antes da inicialização.

Sequência: fundação executável → domínio e banco → autenticação → contas e movimentações → dashboard → cartões → planejamento → relatórios/importação → PWA/sincronização → revisão. Consulte PROGRESS.md para a situação real.

## Monólito modular

Next.js App Router, TypeScript strict, PostgreSQL/Supabase e Drizzle. Domínio financeiro puro em `src/modules/finance/domain`, casos de uso no servidor em `application`, banco em `src/lib/db`, apresentação em componentes. Sem microsserviços ou estado global adicional. API e UI reutilizam as regras do domínio.

## Política monetária e contábil

BRL exclusivamente; strings decimais em toda fronteira, NUMERIC(18,2) no banco, Decimal.js com precisão 28 e ROUND_HALF_UP. Entradas devem ter no máximo duas casas; distribuição de centavos conserva a soma, começando pelas primeiras parcelas. Nunca converter dinheiro para Number para calcular.

Ledger com valores assinados: ativos positivos, obrigações negativas, contrapartidas técnicas. Cada evento tem soma zero. Receita debita ativo e credita renda; despesa credita ativo e debita consumo; transferência move ativos; saldo inicial usa patrimônio inicial; compra de cartão debita consumo e credita obrigação; pagamento debita obrigação e credita conta. Eventos liquidados são imutáveis; correção por reversão ligada ao original e novo evento. Previsões não afetam o ledger. Saldos são derivados, sem coluna duplicada de saldo.

Idempotência por usuário e chave, com comparação do payload. Lock transacional por usuário serializa as operações do mesmo proprietário. A autoria vem da sessão validada, jamais do corpo enviado. FK compostas impedem ligações entre proprietários. Trigger diferida verifica balanceamento no commit e triggers bloqueiam UPDATE/DELETE do ledger.

## Cartões e datas

Compra no dia do fechamento entra na fatura seguinte. Dia civil é YYYY-MM-DD e nunca convertido para UTC. Fechamento e vencimento são limitados ao último dia do mês. Vencimento ocorre após fechamento. Todas as parcelas comprometem limite desde a compra. Saldo parcial permanece como obrigação, sem juros inventados. Fechamento histórico é snapshot e não deve ser recalculado após mudanças do cartão. Relatório de consumo usa ocorrência; fluxo de caixa usa liquidação.

## Autorização

Supabase Auth oficial para identidade; getUser no servidor valida sessão. Drizzle usa conexão de servidor e pode contornar RLS: todas as consultas devem impor user_id; RLS é defesa adicional e não substitui isso. Sem chave service_role no navegador. Mudanças autenticadas por cookie exigem origem igual à origem da requisição. Storage privado só pode ser usado com verificação de propriedade.

## PWA e offline

Serwist com Webpack quando integrado; nunca cachear indiscriminadamente HTML/API autenticados. IndexedDB por usuário; servidor confirma operações, chave de idempotência e versão detectam conflitos. Pendências precisam continuar preservadas até confirmação explícita. Recursos não implementados devem aparecer como pendências, não como integrações simuladas.

## Fontes consultadas

- https://nextjs.org/docs/app/getting-started/installation
- https://supabase.com/docs/guides/auth/server-side/creating-a-client
- https://orm.drizzle.team/docs/transactions
- https://serwist.pages.dev/docs/next/getting-started

As versões exatas instaladas ficam em package.json e pnpm-lock.yaml. Não depender de documentação genérica quando os tipos instalados indicarem uma API diferente.

## Atualização: edição de contas e formato brasileiro

Contas possuem versão otimista. Edição e arquivamento usam o mesmo lock por proprietário das movimentações financeiras e validam a versão recebida. `account_changes` registra os valores anteriores. A operação só modifica identificação/tipo, nunca saldo ou ledger. Arquivamento é permitido apenas com saldo zero e sem previsões pendentes de origem ou destino.

Apenas a fronteira de apresentação aceita formato brasileiro. `parseMoneyInput` normaliza strings sem Number, rejeitando formatos ambíguos ou casas além das duas suportadas. A API conserva formato decimal canônico. Ajustes aceitam valor assinado e usam contrapartida própria, sem receita/despesa.

## Perfil e arquivos privados

Módulo de perfil independente do ledger. Nome/preferências/ponteiro do avatar em PostgreSQL via Drizzle com propriedade explícita. E-mail e senha permanecem no Supabase Auth. Storage usa JWT do próprio usuário com bucket privado e políticas de caminho por UUID, sem papel administrativo. Servidor reencoda fotos com Sharp. Arquivos têm nomes únicos para evitar cache obsoleto; consistência entre Storage e banco exige compensação e limpeza de órfãos, descrita em PROFILE.md. Pedidos de exclusão são registros auditáveis, não uma promessa de apagamento automático.
