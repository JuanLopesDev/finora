# Finora

**Seu dinheiro, com clareza.**

Aplicativo web de finanças pessoais (PWA), desenvolvido para organizar contas, acompanhar gastos e planejar objetivos financeiros em uma interface responsiva, em português do Brasil.

## Acesso online

- **[Acessar o Finora](https://finora-three-pearl.vercel.app)** — versão hospedada na Vercel
- [Experimentar a demonstração](https://finora-three-pearl.vercel.app/demo) — dados fictícios, sem necessidade de cadastro

Disponível no computador e no celular. Para instalar como aplicativo no iPhone, abra pelo Safari e escolha **Compartilhar → Adicionar à Tela de Início**. Em navegadores Android compatíveis, use a opção de instalação do menu.

## Funcionalidades

- Dashboard com saldo, receitas, despesas e resultado por período
- Contas, movimentações, transferências e ajustes de saldo
- Cartões de crédito, compras parceladas e controle de faturas
- Orçamentos mensais, metas financeiras e calendário de compromissos
- Relatórios, filtros e exportação de dados
- Perfil personalizável com foto, tema claro e escuro
- Máscara monetária no padrão brasileiro (R$ 1.234,56)
- Suporte ao uso offline com sincronização de operações pendentes

## Tecnologias

| Área | Tecnologias |
| --- | --- |
| Interface | Next.js, React, TypeScript, Tailwind CSS |
| Banco e autenticação | Supabase, PostgreSQL, Drizzle ORM |
| PWA e sincronização | Serwist, Dexie, IndexedDB |
| Testes | Vitest, Playwright |
| Hospedagem | Vercel |

## Executar localmente

Requisitos: Node.js 24 e pnpm 11.25.0.

```bash
git clone https://github.com/JuanLopesDev/finora.git
cd finora
pnpm install --frozen-lockfile
pnpm dev
```

Acesse [localhost:3000](http://localhost:3000) ou [a demonstração local](http://localhost:3000/demo). Para autenticação e persistência, configure `.env.local` a partir de `.env.example` e siga o [guia técnico](docs/DEVELOPMENT.md).

## Documentação

- [Guia técnico e execução](docs/DEVELOPMENT.md)
- [Arquitetura](docs/ARCHITECTURE.md)
- [Deploy na Vercel e Supabase](docs/VERCEL.md)
- [Perfil e personalização](docs/PROFILE.md)
- [Segurança](docs/SECURITY.md)
- [Progresso e funcionalidades pendentes](docs/PROGRESS.md)

Projeto em desenvolvimento. Consulte o progresso para conhecer as limitações e validações pendentes.
