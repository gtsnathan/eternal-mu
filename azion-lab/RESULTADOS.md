# Resultados do laboratório Azion — 29/12/2026

Ambiente isolado Hobby: `eternal-mu-azion-lab`, URL https://eternal-mu-azion-lab.azion.run/ .

| Verificação | Resultado |
| --- | --- |
| Banco SQL `eternal-mu-azion-test` (ID 2988) | Criado |
| 10 migrações do repositório | Aplicadas no banco de teste |
| 12 tabelas, 9 índices não automáticos, 8 colunas de progressão | Confirmadas |
| Contas e personagens | 0; não houve importação de dados pessoais |
| Função HTTP publicada | PASS |
| SELECT 1 pelo runtime | PASS |
| PBKDF2 SHA-256 / 100 mil iterações | PASS |
| Presença das APIs WebSocketPair e upgradeWebSocket | PASS |
| Binding de Durable Object | FAIL (env.EMU_AZION_PROBE_ROOM = undefined) |
| Duas conexões WebSocket na mesma sala | FAIL |
| Autorização Azion GitHub App | Pendente de confirmação de acesso no GitHub |

Função de compatibilidade ID 117445: versão AFF82JFN (teste HTTP inicial), AAW9P92R (versão com tentativa de conexão). Aplicação ID 1798515704. Variável não secreta `EMU_AZION_PROBE_ROOM=durable-object:ProbeRoom` criada nos escopos da aplicação de laboratório e global. Endpoint /probe/room retornou TypeError ao tentar getByName; a configuração global foi criada depois e uma nova consulta ainda indicou roomBinding=false. Não tratar a presença da API como prova de multiplayer funcional.

Próximos passos: verificar propagação de variável e escopo suportado, testar uma nova publicação, obter conexão de duas sessões e testar consistência/transações SQL no runtime; em seguida confirmar integração GitHub e adaptar a build e o backend na branch experimental. O ambiente atual não é uma cópia jogável, não há mudança na branch main nem no banco de produção Cloudflare.
