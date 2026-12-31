# Progresso e limites de entrega

## Gate atual

**Ambiente publicado:** [Finora](https://finora-three-pearl.vercel.app) e [demonstração](https://finora-three-pearl.vercel.app/demo). As tabelas e políticas de perfil foram aplicadas no Supabase configurado, conforme [PROFILE.md](PROFILE.md). A validação autenticada de e-mail, senha, Storage remoto e fluxos financeiros completos ainda está pendente. O produto segue em desenvolvimento.

## Histórico: atualização após criação do repositório

- Repositório privado `JuanLopesDev/finora` criado; CI da versão inicial aprovada no GitHub
- Edição de nome/tipo e arquivamento de contas pela interface, com versão e auditoria
- Arquivamento exige saldo zero e ausência de previsões pendentes; histórico preservado
- Cancelamento de previsões disponível na interface
- Valores brasileiros com vírgula/milhar normalizados antes da API
- Ajustes de saldo negativos implementados e testados, sem alterar receita/despesa
- Migration aditiva `0003_account_versions.sql` obrigatória para atualizar bancos existentes
- Supabase: conexão sugerida, **ainda não confirmada**; sem projeto real nem deploy configurados

Verificações desta atualização:

- Lint, checagem de tipos e build aprovados
- 55 testes de domínio/PostgreSQL/offline aprovados (37 domínio, 15 integração, 3 offline)
- Os 8 cenários desktop/mobile foram verificados: os 6 existentes passaram, e os 2 novos testes passaram após correção dos seletores de acessibilidade
- O teste financeiro autenticado na interface continua dependente da configuração real do Supabase

## Matriz por etapa

| Etapa                               | Resultado atual                                                                                                                      | Falta                                                                                                                     |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| 1. Inspeção e arquitetura           | Concluída; protótipo anterior preservado                                                                                             | —                                                                                                                         |
| 2. Fundação e banco                 | Next/React strict, Tailwind, componentes, migrations e integridade verificadas em PostgreSQL                                         | Aplicar no Supabase real                                                                                                  |
| 3. Autenticação e onboarding        | Clientes oficiais SSR, proxy, login/cadastro/recuperação, callback e proteção implementados; primeira conta pelo dashboard           | Validar e-mail/callback/recuperação e duas contas reais; edição de perfil, preferências persistidas, exclusão de conta    |
| 4. Ledger e movimentações           | Partidas, saldos, entradas/saídas, transferências, previsões, liquidação, estornos, idempotência, concorrência e isolamento testados | Edição de rascunho/estorno e substituição em fluxo único, comprovantes, tags, categoria customizada                       |
| 5. Dashboard                        | Interface funcional conectada à API; modo demo explícito separado                                                                    | Contas selecionáveis no dashboard, fluxos de caixa completos, escala/paginação de consultas no servidor                   |
| 6. Cartões                          | Limite, parcelas, faturas e alocação de pagamento total/parcial testados                                                             | Edição do ciclo, crédito a favor e estorno de compra já paga sem reverter pagamentos; alertas                             |
| 7. Planejamento                     | Orçamentos e metas/contribuições/retiradas versionadas com persistência                                                              | Comparações históricas, recorrências e assinaturas; executor persistente de agendamentos                                  |
| 8. Calendário/relatórios/importação | Agenda em lista, relatório por categoria, exportação CSV e JSON do núcleo                                                            | Calendário mensal, relatórios de caixa e evolução, importação CSV/OFX/XLSX com prévia, XLSX/PDF, insights comparativos    |
| 9. PWA/offline                      | Manifest, ícones, Serwist, offline fallback, Dexie, fila com idempotência/conflitos e limpeza por usuário                            | Teste de fluxo autenticado offline com Supabase; bootstrap offline autenticado; editor de conflitos; aviso de atualização |
| 10. Notificações/observabilidade    | Erros compreensíveis e estado de conexão/pendências                                                                                  | Central de notificações, preferências, Web Push, e-mail transacional próprio, observabilidade e adapters                  |
| 11. Revisão                         | Testes de núcleo/banco/offline e interface em Chromium desktop/mobile; build e TypeScript                                            | Revisão externa, iPhone real, acessibilidade completa, teste de carga e autenticação real                                 |

## Verificações da entrega inicial

Histórico da primeira entrega:

- `pnpm lint`: passou sem erros ou avisos
- `pnpm typecheck`: passou
- `pnpm test`: **39 testes aprovados** (24 domínio, 12 PostgreSQL real e 3 sincronização offline)
- `pnpm test:e2e`: **6 testes aprovados**, em Chromium desktop e emulação mobile
- `pnpm build`: passou, incluindo compilação do worker Serwist
- Inspeção visual de dashboard desktop e mobile realizada; sidebar e seletor de período ajustados
- Duas capturas demonstrativas incluídas no ZIP em `preview/`

O Chromium padrão não pôde ser baixado por bloqueio de rede. Os testes foram executados com Chromium 158 do pacote de desenvolvimento Sparticuz, em ambiente Linux. Não houve teste em iPhone físico nem em Safari/WebKit. Os testes E2E atuais cobrem demonstração, navegação, privacidade, modal, configuração ausente e bloqueio de API. Não cobrem cadastro real, login real ou toda a lista de aceite do prompt.

`/demo` contém dados fictícios de leitura. `/` nunca os usa como substituto do banco. A API real depende do Supabase e PostgreSQL configurados.

## Próximos passos técnicos após configurar o ambiente

1. Validar cadastro, confirmação, recuperação e persistência com dois usuários no Supabase.
2. Adicionar E2E autenticado para contas, ledger, cartão/fatura, metas e fila offline.
3. Concluir edição de recursos, categorias e comprovantes privados.
4. Recorrências persistentes e jobs idempotentes, com vencimentos civis.
5. Importação em lote com preview, deduplicação por identificadores e retomada segura.
6. Relatórios completos, calendário mensal e exportações XLSX/PDF.
7. Notificações, perfil, retenção/exclusão, revisão de segurança e validação em iPhone real.

## Perfil e personalização

Adicionados perfil por proprietário, avatar com recorte e URLs privadas, persistência do tema e avisos de sucesso, edição de e-mail/senha via Supabase e solicitação persistente de exclusão. Fotos não exigem `service_role`. Migração `0004_profiles.sql` e configuração `supabase/avatars.sql` são necessárias. Não há processamento automático da exclusão nem notificações push/e-mail financeiro. Verificações e limites: `docs/PROFILE.md`.

## Responsividade web e celular

- Grades adaptáveis de 320 a 1440 px, sem ocultar receitas, despesas ou resultado do período
- Cabeçalho compacto, navegação inferior com áreas de toque maiores e acesso a todas as áreas também no modo autenticado
- Filtro identificado como Período; ação de nova transação separada no celular
- Formulários centralizados, com rolagem interna e bloqueio da página de fundo
- Ajustes em filtros, listas, cartões, perfil, login e cadastro; safe areas e tema escuro preservados
- Regressões cobrem seis larguras, navegação, ausência de overflow, máscara, centralização e alcance do botão Salvar; login/cadastro em tela estreita e horizontal
- Verificações locais: lint, TypeScript, 82 testes Vitest, 12 E2E de interface/moeda, 2 E2E de perfil com APIs interceptadas e build aprovados
- Validação em navegador Chromium com larguras de celular; não substitui teste em Safari/iPhone físico

## Formulário de movimentações no celular

- Janela com rolagem própria, sem depender da altura de formulários flex aninhados; cabeçalho e botão Salvar permanecem acessíveis
- Altura e posição acompanham `visualViewport`, com ajuste do campo em foco quando a área disponível muda
- Regressões cobrem telas estreitas, horizontal, redução de altura, deslocamento do viewport visual, máscara de moeda, fechamento e desbloqueio da página
- CI inclui WebKit e executa a suíte principal sobre o build de produção, evitando recargas do servidor de desenvolvimento durante os testes; os cenários com APIs interceptadas continuam na fixture de perfil
- Verificações locais: lint, TypeScript, 82 testes Vitest, 41 testes de interface no build de produção, 6 testes da fixture de perfil e build aprovados
- Os testes incluem Chromium e WebKit emulados; a abertura do teclado em um iPhone físico continua pendente
