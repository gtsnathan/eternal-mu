# Eternal MU · versão 0.66

MMORPG em 3D (Three.js) com servidor autoritativo em Cloudflare Workers, Durable Objects (um por mapa) e D1.

## Publicar

```bash
npm install
npx wrangler login
npx wrangler d1 create eternal-mu
```

Copie o `database_id` exibido para `wrangler.toml`, no lugar de `COLE_AQUI_O_ID_DO_D1`. Depois:

```bash
npx wrangler d1 migrations apply eternal-mu --remote
npx wrangler deploy
```

Para publicar via GitHub, faça o passo do banco acima, envie o repositório e conecte-o em Workers & Pages. O `public/game.js` já vem compilado, então não é preciso comando de build.

## Rodar no computador

```bash
npm install
npm run dev
```

Abra `http://localhost:8787` para o site e `/jogar` para o jogo. Para testar com dois jogadores, use uma janela normal e uma anônima.

## Controles

| Ação | Computador | Celular |
|---|---|---|
| Mover | Botão esquerdo (segure para seguir o cursor) | Joystick |
| Atacar | Botão esquerdo no monstro, ou Espaço | Atacar |
| Habilidades | Botão direito usa a selecionada; 1 a 7 selecionam | Botões 1 a 7 |
| Poções | Q e E | Vida e Mana |
| Bolsa, personagem, mapa | I, C, M | Bolsa, Perfil, Mapa |
| Chat | Enter | Campo de chat |
| Grupo e troca | D com o cursor no jogador | Toque no jogador |

## Comando de teste

No chat, `/teste` dá o set mais forte da sua classe, joias e 500.000 moedas, e sobe o personagem ao nível exigido. `/teste 1` a `/teste 4` escolhem o set, do mais fraco ao mais forte. **Antes de abrir ao público, mude `testCommands` para `false` em `shared/data.ts`** e rode `npm run build`.

## Painel de administração

Fica em `/admin`. Para tornar uma conta administradora, execute no Console do D1:

```sql
UPDATE accounts SET is_admin=1 WHERE username='SEU_USUARIO';
```

O painel edita taxas de XP, moedas, drops e joias, cada monstro, as chances das joias, o comando `/teste`, jogadores e avisos.

## Onde mexer

- `shared/data.ts`: itens, monstros, drops, fórmulas de XP, atributos e dano
- `shared/world.ts`: mapas, NPCs, portais e áreas de monstros
- `server/worker.ts`: contas, sessões e personagens
- `server/room.ts`: simulação de cada mapa (movimento, combate, IA, loja, chat, salvamento)
- `client/r3d.ts`: mundo em 3D (Three.js): chão, paredes, objetos, personagens, monstros, itens, efeitos, luz e câmera
- `client/art.ts`: pixel art gerada por código (texturas do chão, ícones, retratos do HUD e cores dos monstros)
- `client/main.ts`: telas, HUD, controles, rede e a camada 2D por cima do 3D (nomes, barras, números e clima)
- `migrations/`: esquema do banco

Depois de alterar `client/` ou `shared/`, rode `npm run build`.

## Novidades da 0.65

- Lojas em grade de cartões (sets com o personagem em 3D) e armas, anéis, amuletos e baús com forma própria por nível.

## Novidades da 0.64

- Efeitos novos de habilidades por elemento, dragão e Fenrir com alma e portais no tema de cada destino.

## Novidades da 0.63

- Montarias com poder em área: Fenrir solta raios elétricos e o Dragão Ancestral solta anéis de fogo em todos os monstros em volta.

## Novidades da 0.62

- Escamas nos dragões, aranhas peludas, escaravelhos com carapaça, sapo com pele úmida e verrugas, golens com lascas de pedra.

## Novidades da 0.61

- Fenrir, lobos, cães, unicórnio e grifos com pelagem de verdade, e todos os bichos foscos, sem brilho de plástico.

## Novidades da 0.60

- Fenrir de verdade, ícones de pets e montarias feitos dos modelos 3D e elmos e peitorais de set com o desenho temático também no inventário, no baú e no chão.

## Novidades da 0.59

- A câmera acompanha o personagem até perto da borda do mapa com zoom perto (ele não some mais da tela no modo AUTO) e grifos refeitos.

## Novidades da 0.58.1

- Elmos e ombreiras com o tema de cada set, botas de verdade, asas com formato próprio por classe e dragão chinês refeito.

## Novidades da 0.58

- Equipamento visível no boneco, ícones do inventário feitos dos modelos 3D, lobos de verdade, sapo de verdade, Fenrir e dragão chinês como montaria.
- Menos drops e nomes no chão, 40% menos XP por monstro, cursores novos no PC.

## Novidades da 0.57

- Aranhas, escaravelhos e fadas refeitos; bichos mais sombrios, com olhos brilhando.
- Caveiras e ossos em destaque nos mapas de fogo e de masmorra; estátuas e nuvens novas na Celestial Ruins; peças de set mais detalhadas no chão; moitas e matinhos.

## Novidades da 0.56

- Moedas no chão em pilhas de ouro; poções, joias, baús e materiais em 3D com brilho.
- Lobos, cães, colossos, grifo, sapo, ente, dragões e diabretes refeitos, com olhos grandes no estilo da gelatina.

## Novidades da 0.55

- Itens no chão com brilho na cor da raridade, faíscas e feixe de luz nos mais raros.
- Sons gravados (gerados no ElevenLabs, em `public/sfx/`) para pegar item, XP, subir de nível, morrer e a morte de cada tipo de monstro; sem o arquivo, toca o som sintetizado.
- Pets novos (anjo e diabinho animados, Fenrir e Unicórnio com corpo de bicho), lobos e grifos refeitos, luz própria e detalhes no chão de cada região.

## Novidades da 0.54

- Asas com luz própria, iguais em todos os mapas; casas das cidades refeitas (enxaimel em Valoria, adobe com cúpula em Solmira).
- Modelos novos em qualquer qualidade gráfica; endereço do game.js com a versão para o navegador não usar cópia velha.

## Novidades da 0.53

- Ícones pintados de todas as habilidades, barra e painel de Habilidades redesenhados.
- Asas refeitas (penas em fileiras; morcego com braço, dedos e garra), bichos mais arredondados.
- Arte dos 13 mapas de nível alto e detalhes em 3D no chão (grama, flores, neve, cristais, pedrinhas, brasas).

## Novidades da 0.52

- Classes, monstros humanoides e NPCs com modelos 3D arredondados e animados (parado, andar, correr, atacar, cair).
- Demais monstros com cantos arredondados e sombreado liso; árvores lisas e chão suavizado.
- Asas com contorno curvo, penas em camadas ou ossos; itens caídos no chão em 3D.
- Créditos: modelos e animações dos pacotes **KayKit Adventurers** e **KayKit Skeletons**, de Kay Lousberg (www.kaylousberg.com), licença CC0. As licenças ficam em `public/models/`.

## Novidades da 0.51

Modelos 3D novos a partir das artes feitas no Canva: as 5 classes, 8 monstros e 9 armas seguem o visual de cada arte (funções `classLook`, `mobLook`, `artWeapon` e `staffModel` em `client/r3d.ts`). As artes em si ficam em `public/art/` (lista em `client/arts.ts`) e aparecem como retrato da classe, ícone das armas e cartão do cenário ao entrar em cada mapa.

Os sons agora ficam em `client/sfx.ts`: efeitos, passos, ambiente e música de cada mapa, todos sintetizados com Web Audio (sem arquivos de áudio).

## Novidades da 0.50

Câmera isométrica, gráficos em 4 níveis (Baixa, Média, Alta e Ultra com bloom), eventos aleatórios por mundo (Fúria Sombria, Chuva de Bênçãos, A Horda, Névoa Maldita), Ameaça progressiva (monstros mais fortes conforme morrem, com mais XP e moedas), chuva e tempestade, interface com molduras douradas e pinça para zoom no celular. Com `testCommands` ligado, `/evento furia|bencao|horda|nevoa|ameaca` força um evento para testar. No console do navegador, `EMU3D()` mostra chamadas de desenho e triângulos.

## Novidades da 0.49

O jogo passou para 3D: o mundo, os personagens, os monstros e os efeitos são desenhados com Three.js. O servidor, as contas e os itens não mudaram. A roda do mouse aproxima e afasta a câmera.

## Novidades da 0.13

Asas por classe em 3 níveis, itens excelentes e 16 armas novas.

## Situação da 0.8

Novo na 0.8: resposta imediata aos comandos (20 atualizações/s e previsão local), 4 habilidades por classe, joias e melhorias de +1 a +15 com brilho nos equipamentos.

Novo na 0.7: troca entre jogadores com confirmação dupla, 20 sets exclusivos por classe e sequência de coleta (até +50% de XP e moedas).

Novo na 0.6: 6 sets (Axolote Encantado, Urso Ancião, Coruja Lunar, Tigre Escarlate, Kraken Abissal, Demônio Soberano) e renderização bem mais leve.

Novo na 0.5: mapa Infernal Dominion (nível 20+), lava, 4 monstros, o chefe Ignarok e armas flamejantes.

Novo na 0.4: 5 sets com visual próprio (Grifo Celeste, Leão Dourado, Serpente Esmeralda, Fênix Rubra, Dragão Dessecado), bônus por peças, aura de set completo e a Armeira em Valoria.

Novo na 0.3: visual refeito (transições de terreno, ciclo de dia e noite, iluminação dinâmica, roupas por classe, interface com orbes de vida e mana, ícones de habilidade) e venda de itens listada na loja.

Novo na 0.2: Arcane Wizard, Mystic Archer, Spell Knight e Shadow Summoner, invocações, maldição, cajados e arcos, grupos de até 5 com XP configurável e chat de grupo.

Da 0.1: cadastro e login, sessões com expiração, sair de todos os dispositivos, limite de tentativas, até 5 personagens, Dark Warrior, Valoria e Frostvale, portais, multiplayer em tempo real, colisão e movimento validados no servidor, combate, 2 habilidades, poções, morte e retorno, IA de monstros, chefe com 2 fases, XP e pontos, inventário e equipamento visível, loja, drops, chat local e global, minimapa, reconexão, controles de toque.

Diferenças em relação à especificação:

- Three.js (3D) com uma camada de Canvas 2D por cima no lugar de Phaser 3, e DOM simples no lugar de React.
- Senhas com PBKDF2-SHA256 (100 mil iterações, o máximo do Workers) no lugar de Argon2id.
- Sprites em 4 direções.

Ainda faltam: verificação de e-mail e recuperação de senha (exigem serviço de e-mail), captcha, guildas, amigos, mercado, baú, quests, eventos, ranking, painel administrativo, música e app Android (Capacitor).
