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

## Segunda etapa — testes após retomada

- GitHub App instalado (somente `gtsnathan/eternal-mu`); callback Azion HTTP 400, importação automática ainda não concluída.
- Binding do ProbeRoom: PASS após propagação; contador 1 → 2.
- Duas conexões WebSocket: PASS na versão AW50CFTN após atualização; 2 abertas, 2 respostas, 0 erros, 2 upgrades aceitos.
- SQLite do Durable Object: PASS na versão AJ51UNU1; `committed=true, rolledBack=true, returning=true, numbered=true, changes=true` (URL /probe/txn). Esse teste não ocorre no SQL Database externo.
- Adaptador D1 proposto no laboratório: testes locais PASS em SQLite (10 migrações, 12 tabelas de jogo, integridade, operações first/all/run, meta.changes, rollback por restrição única, rota interna).
- O jogo completo ainda não foi publicado. O workflow gera pacote de build; não faz deploy. Não houve transferência dos dados de produção nem alterações na branch main.

## Publicação manual

Build GitHub aprovado (commit 79b3f28, run 52455979761). ZIP validado, 88 arquivos públicos (6,3 MB), backend 301 KB. Bucket `eternal-mu-azion-test-assets`: 88 objetos confirmados no Console. Função `eternal-mu-azion-game-test` compilada na Azion e bindings de jogo criados. Aplicação de teste ID 1798525723, versão A3EY9KTU, deployment em andamento no momento da anotação. Não foi alterada a produção Cloudflare.

## Validação do ambiente publicado

- Aplicação A3EY9KTU: deploy completo, ativo. Link: https://eternal-mu-azion-game-test.azion.run/ .
- Página inicial v0.67.0 aberta com aviso de ambiente experimental; arquivos e status HTTP carregaram. A API de status consultou o banco e exibiu contadores.
- Cadastro fictício: PASS; a conta persistiu após refresh (contas 0 → 1). Nenhum dado real foi importado.
- Login: INCOMPLETO. A interface retornou ao formulário e a API /api/site/characters respondeu HTTP 401 em tentativas posteriores. É necessário investigar a transmissão/recepção do cookie HttpOnly de sessão; causa ainda não comprovada. Não substituir por tokens em URL ou armazenamento inseguro. Não ativar add-ons potencialmente pagos sem autorização.
- /jogar: HTML e game.js carregaram. Ambiente de revisão remoto sem contexto WebGL, conforme erro explícito do Three.js. Não foi possível validar renderização, criação de personagem ou multiplayer do jogo completo; o teste de duas conexões do laboratório é separado.
- Persistência de jogo: foi escolhido um Durable Object central com SQLite e transações síncronas, para preservar atomicidade de operações D1. Não usar o SQL Database de teste como o banco real do jogo. A latência/limites do banco central ainda exigem teste de carga.
- Produção: Cloudflare e branch main permaneceram intocados. Sem upgrade contratado. O aplicativo GitHub da Azion permanece instalado, limitado ao repositório eternal-mu; a importação automática falhou, então o envio desta publicação foi manual.

## Correção de autenticação — 29/12/2026

- O usuário informou que não conseguia entrar após cadastrar sua conta. Contador público: 2 contas, 0 personagens; nenhuma conta foi removida ou alterada.
- Teste local com o bundle real e SQLite: registro HTTP 200, login HTTP 200, cookie em_session com formato válido, consulta autenticada HTTP 200.
- Versão de aplicação AF97EPYV: regra de request para /api/ na posição 1, Bypass Cache + Forward Cookies. Implantação A99MR5NT: sessão ainda falhou em teste público.
- Versão de função AT97RAO4, implantação ADZG6Q89 com app AF97EPYV: normalização dos separadores de Cookie; resposta com Set-Cookie explícito via append, Secure, HttpOnly e SameSite mantidos, cache-control private, no-store. Sem tokens em URL ou web storage. O diagnóstico de transporte usa cookie fictício de 120 s e só retorna booleanos; não expõe valores reais.
- Prova pública: cookie de teste no navegador=true e recebido no servidor=true; login da conta fictícia preexistente PASS, painel mostrou Olá, azion_teste, opção Sair e personagem vazio. Cookie real presente no servidor=true. Refresh da página manteve o painel autenticado. Contas preexistentes preservadas. Não foi isolado qual das duas mudanças de compatibilidade foi a causa exata da correção.
- O teste de renderização e entrada no mundo ainda depende de navegador com WebGL; não afirmar que o multiplayer do jogo inteiro foi validado. Produção Cloudflare continua intocada.
