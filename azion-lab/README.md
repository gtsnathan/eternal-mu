# Eternal MU — Azion (laboratório isolado)

Esta branch mantém uma cópia do código do jogo para avaliar a Azion no plano Hobby. Não execute `npm run deploy`, `wrangler deploy` ou migrações D1 remotas a partir dela: a configuração de origem ainda identifica o ambiente Cloudflare. Não a mescle na main.

## Recursos do ambiente
- Banco SQL novo: `eternal-mu-azion-test` (vazio; sem contas, personagens ou sessões reais).
- Função de diagnóstico: `eternal-mu-compatibility-probe`.
- Binding reservado para um teste isolado de Durable Objects: `EMU_AZION_PROBE_ROOM=durable-object:ProbeRoom`.

## Passos e critérios de aceite
1. Conectar somente este repositório à Azion após autorização do proprietário e autenticação do GitHub.
2. Compilar o frontend com `npm ci && npm run build`; arquivos estáticos ficam em `public/`. Para testes, a rota /jogar deve resolver jogar.html e /admin deve resolver admin.html. Não publicar formulários de login/registro enquanto a API não estiver pronta.
3. Aplicar as migrações 0001–0010 exclusivamente no novo SQL Database e conferir as tabelas e índices.
4. Executar os diagnósticos de Function, Web Crypto/PBKDF2-SHA256, SQL e Durable Object/WebSocket no ambiente Azion.
5. Adaptar as interfaces D1: prepare/bind/first/all/run e **batch atômico**. Não substituir batch por uma sequência de escritas independentes. Validar leituras após gravações, rollback e unicidade; evitar réplicas atrasadas para login, compras, inventário, trocas e salvamento.
6. Adaptar MapRoom para o binding Durable Objects da Azion e remover a dependência de locationHint se necessário. Confirmar que sockets abertos mantêm o objeto vivo e que o tick/salvamento não é interrompido.
7. Rodar dois clientes com contas fictícias: login, criação de personagem, movimento, combate, troca de mapas, grupo, chat, reconexão e persistência. Somente depois disponibilizar link de jogo.
8. Medir consumo e verificar se Durable Objects e WebSocket estão habilitados no Hobby. Não contratar upgrades sem aprovação.

## Referências
- https://www.azion.com/en/documentation/platform/durable-objects/quickstart/
- https://www.azion.com/en/documentation/devtools/runtime/api-reference/sql-database/
- https://www.azion.com/en/documentation/guides/application-development/functions-and-runtime/run-a-websocket-server-in-a-durable-object/

Status: branch de laboratório, **não é uma versão jogável validada na Azion**.
