# Meu perfil e personalização

Acesse pelo avatar no cabeçalho, Configurações na sidebar ou Mais no celular.

## Persistência e autorização

`profiles` contém nome, tema, avisos de sincronização e caminho do avatar, por `user_id`. Nome inicial vem do cadastro (metadados do Supabase Auth) e depois é mantido no PostgreSQL. O e-mail e a senha são gerenciados exclusivamente pelo Supabase Auth. Nenhum cliente envia um identificador de proprietário; o servidor usa `auth.getUser()` em cada operação. Consultas Drizzle sempre filtram esse ID. As tabelas têm RLS sem políticas Data API; não usar o papel autenticado diretamente para acessar perfis pelo banco REST.

Aplique `migrations/0004_profiles.sql` pelo executor habitual. Em Supabase, aplique também `supabase/avatars.sql` uma vez pelo SQL Editor. Esse segundo script cria o bucket privado e três políticas de proprietário para ler, inserir e remover avatares. Não usa chave administrativa e não requer serviço pago. Para instalação diferente, as políticas precisam dos schemas oficiais `storage` e `auth`; não são executadas no PostgreSQL genérico.

## Fotos

JPEG, PNG ou WebP até 3 MB, com prévia e recorte quadrado controlado por zoom/posição no navegador. O servidor valida novamente os bytes com Sharp, limita a 24 megapixels, rejeita formatos diferentes/animação, reencoda em WebP 512×512 e remove metadados. Cada arquivo tem um caminho aleatório sob o UUID do usuário. O bucket não é público; a interface recebe URLs assinadas com validade de uma hora, renovadas pela consulta de perfil a cada cinco minutos e ao voltar à janela. URLs assinadas devem ser tratadas como privadas até expirarem.

Trocar foto primeiro envia o novo arquivo e atualiza o ponteiro no banco. Se a gravação no banco falhar, tenta remover o novo arquivo. Após sucesso, tenta remover o antigo. Como Storage e PostgreSQL não compartilham transação, falhas na limpeza podem deixar órfãos: monitorar e limpar objetos sem referência após uma janela de segurança. Remoção explícita só desvincula após o Storage confirmar, com comparação de caminho para não apagar uma troca concorrente.

## Segurança de e-mail e senha

Os formulários pedem a senha atual e o servidor a verifica com um cliente Supabase isolado (sem persistência e sem substituir os cookies da sessão). Até cinco tentativas por usuário em quinze minutos, serializadas no banco. Senha nova exige pelo menos doze caracteres e confirmação igual; o Supabase aplica suas políticas adicionais. A troca de e-mail usa `updateUser` e confirmação nos e-mails exigidos pelo provedor. Mantenha Secure email change habilitado. Há envio e campo de código de reautenticação (nonce) quando exigido pelo projeto. MFA/regras adicionais podem exigir recuperação pelo fluxo oficial; o app informa falha e disponibiliza recuperação, sem contornar as proteções. Nunca registrar senhas, nonce ou corpos dessas requisições.

## Preferências e exclusão

Tema claro/escuro/sistema fica no PostgreSQL e acompanha o sistema em tempo real. O botão do cabeçalho salva a escolha explícita claro/escuro. Dados carregam novamente ao entrar, ao voltar à janela ou após a atualização periódica; o formulário não grava apenas em localStorage. Não há edição offline do perfil.

A única preferência de notificação implementada é mostrar avisos de salvamento/sincronização concluída; erros e conflitos continuam obrigatórios. Push, lembretes e e-mail financeiro ainda não estão implementados e são apresentados como indisponíveis.

Exclusão é uma **solicitação persistida**, idempotente por usuário, com confirmação textual `EXCLUIR MINHA CONTA`, data e estado. Não há exclusão automática ou prazo prometido. A conta continua utilizável até o processamento administrativo. É necessário um operador revisar `account_deletion_requests`, exportação solicitada e obrigações de retenção antes de executar exclusão com acesso administrativo. Nunca remover apenas o registro do Auth deixando ledger/fotos órfãos. A ferramenta de eliminação integral e o processo operacional ainda precisam ser definidos; não declarar dados apagados ao registrar o pedido.

Logout reaproveita o fluxo existente: avisa sobre pendências offline, encerra sessão e limpa IndexedDB/cache privado do usuário.

## Verificações

`pnpm test` inclui persistência em PostgreSQL real, isolamento entre dois usuários, pedidos idempotentes, políticas de Storage com papel autenticado, formatos de imagem e proteção de origem/visitantes. `node scripts/test-profile.mjs` monta uma página temporária para Playwright desktop/mobile com APIs interceptadas, cobrindo edição, tema, upload/recorte, remoção e solicitação. Essa fixture é apagada em `finally` e nunca entra no build de produção. Esses E2E verificam a interface, não e-mails reais nem Storage remoto. Os fluxos de confirmação de e-mail/senha e fotos no Supabase devem ser verificados com conta autenticada no ambiente publicado e em iPhone real.

Verificação desta entrega: lint, TypeScript e build passaram; 62 testes Vitest passaram, incluindo PostgreSQL real e RLS do Storage; oito cenários E2E existentes e dois cenários de perfil (desktop/mobile com APIs interceptadas) passaram. Tabelas e políticas aplicadas no projeto Supabase configurado. E-mails reais de alteração e operação completa do Storage remoto não foram exercitados com a conta pessoal do usuário.
