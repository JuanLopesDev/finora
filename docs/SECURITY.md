# Segurança operacional

- Sessão validada no Supabase no servidor. Sem autenticação própria ou credencial de banco no cliente.
- `user_id` é imposto em cada query. Não usar o papel de conexão do Drizzle como prova de que RLS protegerá a aplicação.
- FK compostas, triggers, locks e idempotência compõem a integridade financeira.
- POST exige Origin igual ao request URL; API exige sessão e aplica limites de corpo. Limite de 120 comandos confirmados por minuto e usuário registrado no banco. Não substitui proteção de borda contra abuso, tentativas inválidas ou ataques volumétricos.
- Erros de banco não expõem SQL. Respostas autenticadas são no-store; runtime cache do worker não guarda HTML/API privados.
- IndexedDB não é criptografado. Protege-se a separação por usuário e a limpeza no logout; proteger o aparelho e a origem HTTPS continua necessário.
- A conexão privilegiada deve ser rotacionada e mantida só no servidor; grants de produção devem ser revistos pelo administrador.
- Exclusão, retenção, Storage e exportação integral estão pendentes. Não anunciar conformidade legal ou segurança integral de produção.
- CSP com nonces, proteção de borda e monitoramento requerem revisão antes da produção. Headers de nosniff, frame denial e referrer policy já estão configurados.
