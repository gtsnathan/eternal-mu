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

## Segunda etapa — alternativa transacional

A integração foi instalada no GitHub exclusivamente para este repositório, porém o callback do Console retornou HTTP 400 (State: Invalid data provided in the request). A importação GitHub não está disponível para API v6 segundo [a documentação](https://assets.azion.com/en/documentation/fundamentals/first-deploy/). Usar CLI ou upload manual do pacote. Nenhuma ação automática desta branch publica no Cloudflare ou na Azion.

O teste de WebSocket com duas sessões e o teste de transação SQL do Durable Object foram aprovados no laboratório. O adaptador experimental centraliza as tabelas de jogo em um Durable Object SQLite (não no SQL Database que recebeu as migrações iniciais), para preservar a semântica de `batch`. As 10 migrações são aplicadas apenas nesse objeto, com controle de migrações. Falhas de transação são propagadas ao backend. A API interna do banco nunca deve ser roteada na aplicação pública.

- Binding não secreto a configurar no futuro: `EMU_AZION_GAME_DB=durable-object:GameDatabase`.
- Binding não secreto a configurar no futuro: `EMU_AZION_MAP_ROOM=durable-object:MapRoom`.
- `azion-lab/entry.ts`: adaptador de entrada separado da configuração Cloudflare.
- `node azion-lab/adapter.test.mjs`: teste local com SQLite embutido no Node 24.
- `npm ci && npm run build` e `npx --no-install esbuild azion-lab/entry.ts --bundle --format=esm --platform=browser --target=es2022 --external:azion:* --outfile=azion-lab/dist/backend.mjs`: empacota código sem publicar. O workflow Azion é apenas de build e artefato; não usa token da Azion ou Cloudflare.
- Arquivos estáticos de `public/` deverão ser servidos por Object Storage; rotear somente `/api/*` e `/ws` à função, preservar rotas HTML e não cachear a API.

A adaptação do jogo completo **ainda não passou por teste de ponta a ponta**. Antes da publicação jogável, validar migrações no objeto de jogo, login e sessões, inventário, ticks, duas conexões reais, transição de mapas e desempenho. O SQL centralizado pode ser um gargalo; medir limites do plano Hobby e latências. O banco D1 original continua intocado.

## Publicação manual de assets

Bucket `eternal-mu-azion-test-assets`, acesso dos workloads somente leitura; os 88 objetos do build foram enviados em 29/12/2026. Os arquivos na raiz conservaram seus nomes; os arquivos de subpastas usam nomes determinísticos `asset__...`, enquanto `asset-manifest.mjs` preserva as URLs públicas. O roteador serve somente caminhos da lista permitida e adiciona aviso de ambiente experimental aos documentos HTML. O script `node azion-lab/prepare-assets.mjs` reproduz o pacote para uploads individuais; executar após build e antes de empacotar o backend. Não expor credenciais nem adicionar dados reais.
