# Publicar o Finora na Vercel

**Ambiente publicado:** [finora-three-pearl.vercel.app](https://finora-three-pearl.vercel.app) · [Demonstração](https://finora-three-pearl.vercel.app/demo)

Os passos abaixo descrevem como configurar um novo ambiente ou manter o existente.

## O que você precisa
- Conta GitHub com acesso a JuanLopesDev/finora
- Conta Vercel no plano Hobby para uso pessoal e não comercial
- Projeto Supabase para PostgreSQL e autenticação
- Node.js 24 e pnpm 11.25.0 se for aplicar migrations pelo computador

A Vercel hospeda o Next.js e suas APIs. O Supabase mantém banco e login. O plano Hobby é gratuito, tem cotas e pode suspender recursos quando os limites forem atingidos; não atende uso comercial. O banco tem plano e limites separados. Nenhum plano pago é necessário para preparar este projeto, e nenhum foi contratado.

## 1. Configurar o Supabase
Crie um projeto e guarde a senha do banco em local seguro. Copie a URL do projeto e sua chave publishable em Settings/API. Em Connect, obtenha a string PostgreSQL do pooler. Substitua a senha indicada pela senha real, codificando caracteres especiais na URL. Não envie essa string em mensagens nem ao GitHub.

## 2. Variáveis
| Nome | Finalidade | Onde configurar |
|---|---|---|
| NEXT_PUBLIC_SUPABASE_URL | URL do projeto | Vercel Production |
| NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | Chave pública de autenticação | Vercel Production |
| DATABASE_URL | Conexão PostgreSQL privada | Vercel Production, marcada sensível |

Não use service_role no navegador. Para Preview, prefira outro projeto/banco Supabase, isolado dos dados reais. Variáveis NEXT_PUBLIC são incorporadas ao build: após alterá-las, faça novo deploy.

## 3. Aplicar o banco
No computador, clone o repositório e execute:

    pnpm install --frozen-lockfile

Copie .env.example para .env.local e preencha as três variáveis. No PowerShell:

    Copy-Item .env.example .env.local

Valide o formato, sem imprimir segredos:

    node --env-file=.env.local scripts/check-env.mjs

Aplique as migrations:

    pnpm exec tsx --env-file=.env.local scripts/migrate.ts

O executor aplica as migrations versionadas em ordem e registra as aplicadas. Nunca substitua um banco existente de outro sistema. O build da Vercel não aplica migrations automaticamente.

## 4. Publicar
1. Entre em https://vercel.com/new com sua conta.
2. Importe JuanLopesDev/finora e autorize acesso ao repositório, se solicitado.
3. Framework: Next.js. Root Directory: raiz do repositório (./).
4. Node.js: 24.x. Install: pnpm install --frozen-lockfile. Build: pnpm build. Output Directory: padrão do Next.js; não use out.
5. Adicione as três variáveis de Production antes do deploy.
6. Publique e copie a URL HTTPS efetivamente retornada. O domínio atual está indicado no início deste guia.

É possível publicar sem variáveis para visualizar /demo, que é uma demonstração de leitura com dados fictícios. Isso não habilita banco, login ou gravações reais. Para demonstrar no celular, abra https://finora-three-pearl.vercel.app/demo.

## 5. Autenticação
No Supabase Authentication/URL Configuration, configure Site URL para o domínio HTTPS publicado e registre os redirects exatos:

- https://SEU-DOMINIO/auth/callback
- https://SEU-DOMINIO/auth/callback?recovery=1

Confirme também os templates de e-mail e o fluxo PKCE. Habilite confirmação de e-mail e valide recuperação de senha. SMTP e seus limites precisam ser configurados para a entrega confiável; o aplicativo não simula envio de e-mail.

## 6. Validar antes do uso real
Cadastre duas contas diferentes; confirme e-mails e confira isolamento de dados. Crie conta financeira, receita, despesa, transferência, compra parcelada, pagamento parcial de fatura e meta. Teste logout com pendências e recuperação de conexão. No iPhone, abra no Safari, use Compartilhar/Adicionar à Tela de Início e teste standalone, teclado e retorno do segundo plano. Um build aprovado não confirma esses fluxos externos.

## Erros comuns
- Tela pedindo configuração: faltam variáveis ou novo deploy após adicioná-las.
- Tabela inexistente: migrations não foram aplicadas no banco apontado por DATABASE_URL.
- Falha PostgreSQL: revisar usuário, senha codificada, endereço e porta do pooler, sem expor a URL nos logs.
- Link de e-mail inválido: revisar Site URL, Redirect URLs, template e expiração.
- Recursos suspensos: consultar Usage e limites do plano. Não ativar upgrade pago automaticamente.

## Situação e continuidade
O repositório contém a base executável e funcionalidades financeiras; ainda há escopo pendente em docs/PROGRESS.md, incluindo importações, recorrências, notificações e validação real de autenticação. Conectar as contas permite realizar a configuração externa; não compartilhe senhas em chat.

Fontes oficiais verificadas:
- https://vercel.com/docs/plans/hobby
- https://vercel.com/docs/frameworks/full-stack/nextjs
- https://vercel.com/docs/environment-variables/managing-environment-variables
