import { ACHIEVEMENTS, ACH_CATS, type AchState } from '../shared/achievements';
import { arenaAt, nextArena } from '../shared/events';
import { ARENAS, arenaFor } from '../shared/world';
import { isStack, MOUNT_POWER, jewelChance, skillReach, selfArea, ARENA_TICKET_PRICE, PET_RECIPES, petText, GUILD_LVL, GUILD_GOLD, GUILD_MAX, GUILD_COLORS, GUILD_RANKS, GUILD_XP, GUILD_XP_MAX, fmtRes, MR_RESETS, MR_GOLD, MR_POINTS, WTYPE_NAME, MASTER_NODES, MASTER_NODE_MAX, JEWEL_PACKS, WING_RECIPES, EXC_TEXT, glowTier, JEWELS, canWield, CLASSES, classOf, CONFIG, fullSetOf, setCounts, SETS, SET_PIECES, HAIR_COLORS, HAIR_STYLES, ItemInst, ITEMS, itemStat, MOBS, RARITY, sellPrice, SHOPS, SLOTS, SLOT_NAMES } from '../shared/data';
import { VERSION } from '../shared/version';
import * as R3 from './r3d';
import { SnapshotClock } from './net-smooth';
import { sfx, step as stepSound, setScene, setAudio } from './sfx';
import { skillIconEl } from './skillart';
import { mapArt, classArt, onArts } from './arts';
import { quests } from '../shared/quests';
import { travelList, trapUp, findPath, getMap, GameMap, Npc, step, T } from '../shared/world';
import { hd3Of, goldSprites, pressSprite, chestSprite, WING_ROOT, wingSprites, gfx, hdCtx, hdOf, noHd, tintFrame, archSprite, crystalSprite, cv, Cv, edge, FRAME_H, FRAME_W, glowSprite, heroSprites, icon, skillIcon, tilePrio, Look, lookFromGear, mobSize, mobSprites, objSprite, tile , petSprites } from './art';

const $ = <E extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as E;
const root = $('#root');
const esc = (s: unknown) => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
async function api(path: string, body?: unknown) {
  const r = await fetch('/api/' + path, body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error ?? 'Falha de rede.'), { status: r.status }); return j;
}
const portrait = (c: { hair_color: number; hair_style: number; class: string }) => { const s = cv(FRAME_W * 2, FRAME_H * 2), ca = classArt(classOf(c.class).key); if (ca) { const x = s.getContext('2d')!, k = Math.min(s.width / ca.width, s.height / ca.height), w = ca.width * k, h = ca.height * k; x.imageSmoothingQuality = 'high'; x.drawImage(ca, (s.width - w) / 2, s.height - h, w, h); s.style.imageRendering = 'auto'; return s; } s.getContext('2d')!.drawImage(hdOf(heroSprites(lookFromGear(c.class, HAIR_COLORS[c.hair_color], c.hair_style, { weapon: classOf(c.class).weapon }))[0][0]), 0, 0); s.style.width = '40px'; s.style.height = '56px'; return s; };

// ---------- telas de conta ----------
function showAuth(register = false, msg = '') {
  root.innerHTML = `<div class="screen"><form class="card"><h1>ETERNAL MU</h1><div class="sub">${register ? 'Crie sua conta' : 'Um reino, centenas de heróis'}</div>
  <label>Usuário</label><input type="text" name="username" autocomplete="username" required>
  ${register ? '<label>E-mail</label><input type="email" name="email" autocomplete="email" required>' : ''}
  <label>Senha</label><input type="password" name="password" autocomplete="${register ? 'new-password' : 'current-password'}" required>
  ${register ? '<label>Confirmar senha</label><input type="password" name="confirm" autocomplete="new-password" required><label class="check"><input type="checkbox" name="terms"> Li e aceito os termos de uso</label>' : ''}
  <div class="err">${esc(msg)}</div><button class="main" style="width:100%">${register ? 'Cadastrar' : 'Entrar'}</button>
  <div style="text-align:center;margin-top:10px"><button type="button" class="link">${register ? 'Já tenho conta' : 'Criar conta'}</button> <a href="/guia" style="color:var(--gold);margin-left:12px">Guia do jogador</a></div></form></div>`;
  $('.link').onclick = () => showAuth(!register);
  const f = root.querySelector('form')!;
  f.onsubmit = async e => {
    e.preventDefault(); const d = new FormData(f), v: any = Object.fromEntries(d); if (register) v.terms = d.get('terms') === 'on';
    try { await api(register ? 'register' : 'login', v); showChars(); } catch (x: any) { $('.err').textContent = x.message; }
  };
}
async function showChars(msg = '') {
  let me: any; try { me = await api('me'); } catch (e: any) { return e.status === 401 ? showAuth(false, msg) : showAuth(false, 'Sem conexão com o servidor.'); }
  root.innerHTML = `<div class="screen"><div class="card wide"><h1>ETERNAL MU</h1><div class="sub">Conta: ${esc(me.username)}</div><div class="err">${esc(msg)}</div><div class="chars"></div>
  <div class="row">${me.characters.length < 5 ? '<button class="main" id="new">Novo personagem</button>' : ''}<button id="site">Site</button><button id="guia">Guia</button><button id="out">Sair</button><button id="outall">Sair de todos os dispositivos</button>${me.admin ? '<button id="adm">Painel Admin</button>' : ''}</div></div></div>`;
  const list = $('.chars');
  if (!me.characters.length) list.innerHTML = '<div style="color:var(--dim);text-align:center;padding:16px">Crie seu primeiro herói.</div>';
  for (const c of me.characters) {
    const row = document.createElement('div'); row.className = 'char';
    row.innerHTML = `<button class="open"><span class="pv"></span><span><b>${esc(c.name)}</b><small>${esc(c.class)} · Nível ${c.level} · ${esc(getMap(c.map).name)}</small></span></button><button class="edit">Editar</button><button class="del">Excluir</button>`;
    row.querySelector('.pv')!.appendChild(portrait(c));
    (row.querySelector('.open') as HTMLElement).onclick = () => startGame(c.id);
    (row.querySelector('.edit') as HTMLElement).onclick = () => showCreate(c);
    (row.querySelector('.del') as HTMLElement).onclick = async () => { if (confirm(`Excluir ${c.name} para sempre?`)) { await api(`characters/${c.id}/delete`, {}); showChars(); } };
    list.appendChild(row);
  }
  const adm = root.querySelector('#adm') as HTMLElement | null; if (adm) adm.onclick = () => { location.href = '/admin'; };
  const nw = root.querySelector('#new') as HTMLElement | null; if (nw) nw.onclick = () => showCreate();
  $('#guia').onclick = () => { location.href = '/guia'; };
  $('#site').onclick = () => { location.href = '/'; };
  $('#out').onclick = async () => { await api('logout', {}); showAuth(); };
  $('#outall').onclick = async () => { await api('logout-all', {}); showAuth(); };
}
function showCreate(ed?: any) {
  let hc = ed?.hair_color ?? 0, hs = ed?.hair_style ?? 0, ck = ed ? classOf(ed.class).key : 'dark_warrior';
  root.innerHTML = `<div class="screen"><form class="card"><h1 style="font-size:24px">${ed ? esc(ed.name) : 'NOVO HERÓI'}</h1><div class="sub" id="cdesc"></div>${ed ? '' : '<div class="row" id="sk"></div><label>Nome</label><input type="text" name="name" maxlength="14" required autocomplete="off">'}
  <label>Cor do cabelo</label><div class="swatches" id="sc"></div><label>Estilo</label><div class="row" id="ss"></div><div class="preview"></div>
  <div class="err"></div><div class="row"><button type="button" id="back">Voltar</button><button class="main">${ed ? 'Salvar' : 'Criar'}</button></div></form></div>`;
  const pv = () => { $('#cdesc').textContent = CLASSES[ck].desc; root.querySelectorAll<HTMLElement>('.clsb').forEach(b => b.classList.toggle('on', b.dataset.c === ck)); const c = portrait({ hair_color: hc, hair_style: hs, class: CLASSES[ck].name }); c.style.width = '120px'; c.style.height = '168px'; $('.preview').replaceChildren(c); root.querySelectorAll('.sw').forEach((b, i) => b.classList.toggle('on', i === hc)); root.querySelectorAll('.opt').forEach((b, i) => b.classList.toggle('on', i === hs)); };
  if (!ed) Object.values(CLASSES).forEach(c => { const b = document.createElement('button'); b.type = 'button'; b.className = 'opt0 clsb'; b.dataset.c = c.key; b.textContent = c.name; b.style.fontSize = '11px'; b.onclick = () => { ck = c.key; pv(); }; $('#sk').appendChild(b); });
  HAIR_COLORS.forEach((col, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'sw'; b.style.background = col; b.setAttribute('aria-label', `Cor ${i + 1}`); b.onclick = () => { hc = i; pv(); }; $('#sc').appendChild(b); });
  HAIR_STYLES.forEach((n, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'opt'; b.textContent = n; b.onclick = () => { hs = i; pv(); }; $('#ss').appendChild(b); });
  pv(); $('#back').onclick = () => showChars();
  const f = root.querySelector('form')!;
  f.onsubmit = async e => { e.preventDefault(); try { if (ed) { await api(`characters/${ed.id}/edit`, { hairColor: hc, hairStyle: hs }); return showChars('Personagem atualizado.'); } await api('characters', { name: new FormData(f).get('name'), cls: ck, hairColor: hc, hairStyle: hs }); showChars(); } catch (x: any) { $('.err').textContent = x.message; } };
}

// ---------- jogo ----------
interface Ent { id: number; k: string; info: any; snaps: { t: number; x: number; y: number; seq?: number }[]; x: number; y: number; hp: number; dir: number; moving: boolean; anim: number; atkUntil: number; look?: Cv[][]; flash?: number; stepN?: number; px?: number; py?: number; pt?: number; pf?: number }
interface Me { quest?: { id: string; have: number } | null; hp: number; mp: number; maxHp: number; maxMp: number; xp: number; xpNext: number; level: number; points: number; str: number; agi: number; vit: number; ene: number; atk: number; def: number; gold: number; dead: boolean; loot: number; lootMs: number; resets: number; mr: number; ml: number; mxp: number; mxpNext: number; mpts: number; mtree: Record<string, number> }
const canvas = $<HTMLCanvasElement>('#game'), g = canvas.getContext('2d')!; hdCtx(g);
(window as any).EMU3D = () => R3.stats();
if (matchMedia('(pointer:coarse)').matches) R3.setZoom(1.15); // no celular a câmera começa um pouco mais longe
if (!R3.initGL(canvas)) setTimeout(() => alert('Seu navegador não conseguiu iniciar o modo 3D (WebGL). Atualize o navegador ou ative a aceleração de hardware.'), 300);
let ws: WebSocket | null = null, charId = 0, running = false, you = 0, myName = '', map: GameMap | null = null, me: Me | null = null, items: ItemInst[] = [];
let ents = new Map<number, Ent>(), target = 0, auto = false, autoLoot = false, lootMode = 0, retries = 0, rtt = 0, manualClose = false, shop: Npc | null = null, pendingNpc: Npc | null = null, marker: { x: number; y: number; t: number } | null = null;
let pred: { x: number; y: number; path: { x: number; y: number }[] | null; stop: number; tx: number; ty: number; hold: number } | null = null;
type GuildInfo = { id: number; name: string; tag: string; color: number; leader: number; notice: string; me: number; m: { id: number; name: string; rank: number; lv: number; cls: string; res: number; mr: number }[] };
let guild: GuildInfo | null = null;
let achS: AchState | null = null, achV: Record<string, number> = {}, achOff = false, achN = 0, dailyN = 0, daily: any = null;
const achBadge = () => { const n = achN + dailyN, b = $('#achb'); b.dataset.n = n ? String(n) : ''; b.classList.toggle('glow', n > 0); $('#more').classList.toggle('dot', n > 0); };
let myCls = CLASSES.dark_warrior, party: { m: { id: number; name: string }[]; leader: number; mode: number; me: number } | null = null, menuFor: Ent | null = null, bolts: { x: number; y: number; tx: number; ty: number; t: number; c: string; el?: El; pw?: number }[] = [];
let myLook: { hc: number; hs: number } = { hc: 0, hs: 0 }, Z = 2, camX = 0, camY = 0, pingTimer = 0, lastFrame = 0, reconnectTimer = 0;
const cds: Record<number, { until: number; ms: number }> = {};
interface Part { x: number; y: number; vx: number; vy: number; life: number; max: number; c: string; s: number; g?: number; z?: number; vz?: number; c2?: string; sg?: number; by?: number }
interface Txt { x: number; y: number; s: string; c: string; t: number; big: boolean }
let prints: { x: number; y: number; t: number }[] = [], menuOn = true, menuX = 8;
let parts: Part[] = [], texts: Txt[] = [], rings: { x: number; y: number; r: number; t: number; max: number; c: string; tele?: boolean }[] = [], slashes: { x: number; y: number; a: number; t: number }[] = [];
// Eventos do mundo (servidor) e clima dinâmico
let evK: string | null = null, evEnd = 0, threat = 0, flashAt = -1e9, rainA = 0, evShown = '';
const RAINY = new Set(['valoria', 'eldergrove', 'pantano', 'sombria', 'necropole', 'rubra']);
const rainDrops = Array.from({ length: 170 }, () => ({ x: Math.random(), y: Math.random(), s: .7 + Math.random() * .6 }));
const EV_INFO: Record<string, [string, string, string]> = { furia: ['🌩', 'Fúria Sombria', 'Monstros +30% · XP ×2'], bencao: ['✨', 'Chuva de Bênçãos', 'Moedas ×2 · mais itens'], horda: ['⚔', 'A Horda', 'Monstros extras · +50% XP'], nevoa: ['🌫', 'Névoa Maldita', 'Visão curta · +50% XP'] };
/** Chuva: tempestade na Fúria Sombria; nos mundos verdes chove de vez em quando (mesma janela de 5 min para todos). */
function rainTarget(id: string) { if (evK === 'furia') return 1; if (!RAINY.has(id)) return 0; const sl = Math.floor(Date.now() / 300000), h = (Math.imul(sl, 2654435761) ^ Math.imul(id.length + id.charCodeAt(0), 40503)) >>> 0; return h % 5 === 0 ? .65 : 0; }
const snow: { x: number; y: number; s: number; d: number }[] = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random(), s: .03 + Math.random() * .05, d: Math.random() * 6 }));
const touch = matchMedia('(pointer:coarse)').matches; if (touch) document.body.classList.add('touch');

let soundOn = (() => { try { return localStorage.getItem('emu_sound') !== '0'; } catch { return true; } })();
setAudio(soundOn);
function soundUi() { const b = $('#snd'); if (!b) return; b.classList.toggle('off', !soundOn); b.title = soundOn ? 'Som ligado (tecla N para desligar)' : 'Som desligado (tecla N para ligar)'; b.firstChild!.textContent = soundOn ? '🔊' : '🔇'; }
function setSound(on: boolean) { soundOn = on; try { localStorage.setItem('emu_sound', on ? '1' : '0'); } catch { /* */ } soundUi(); setAudio(on); if (on) sfx('ui'); }

function send(m: unknown) { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); }
function startGame(id: number) { charId = id; root.innerHTML = ''; menuOn = false; $('#hud').style.display = 'block'; document.body.classList.add('ingame'); running = true; manualClose = false; retries = 0; connect(true); if (!lastFrame) requestAnimationFrame(frame); }
$('#vtag').textContent = `Eternal MU v${VERSION}`; document.querySelectorAll('.ver').forEach(e => { e.textContent = `v${VERSION}`; });
function over(s: string) { const o = $('#over'); o.textContent = s; o.style.display = s ? 'flex' : 'none'; }
function connect(first = false) { if (!gfxInit) { gfxInit = true; applyGfx(); }
  clearTimeout(reconnectTimer); over(retries ? 'Reconectando…' : 'Entrando no mundo…');
  ws?.close(); const sock = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?char=${charId}&v=2${first === true ? '&login=1' : ''}`); ws = sock; let portal = false;
  sock.onmessage = e => { const m = JSON.parse(e.data); if (m.t === 'portal') portal = true; else handle(m); };
  sock.onclose = async e => {
    if (ws !== sock || manualClose) return;
    if (e.code === 4000) return leave(e.reason === 'banned' ? 'Sua conta foi suspensa.' : e.reason === 'deleted' ? 'Este personagem foi excluído.' : 'Este personagem entrou em outro dispositivo.');
    if (portal) { over('Atravessando o portal…'); connect(); return; }
    setConn(false); retries++;
    if (retries > 12) return leave('Conexão perdida.');
    try { await api('me'); } catch (x: any) { if (x.status === 401) return leave('Sessão expirada.'); }
    if (ws !== sock || manualClose) return;
    over('Reconectando…'); reconnectTimer = setTimeout(() => connect(), Math.min(5000, 400 * retries)) as unknown as number;
  };
}
function leave(msg = '') { R3.clearEnts(); document.body.classList.remove('ingame'); manualClose = true; running = false; clearInterval(pingTimer); ws?.close(); ws = null; $('#hud').style.display = 'none'; over(''); closeWins(); canvas.getContext('2d')!.clearRect(0, 0, canvas.width, canvas.height); lastFrame = 0; menuOn = true; requestAnimationFrame(menuFrame); ents.clear(); party = null; renderParty(); trade = null; renderTrade(); $('#invite').style.display = 'none'; $('#pmenu').style.display = 'none'; auto = false; $('#auto').style.borderColor = ''; showChars(msg); }
const snapshotClock = new SnapshotClock(); let fpsMeasured = 0, fpsFrames = 0, fpsSince = 0;
function setConn(ok: boolean) { const c = $('#conn'), net = snapshotClock.metrics(); c.textContent = ok ? `● ${rtt} ms${fpsMeasured ? ` · ${fpsMeasured} FPS` : ''}` : '● off'; c.title = ok ? `Ping: ${rtt} ms · Jitter: ${net.jitter} ms · Intervalo do servidor: ${net.cadence} ms · Buffer: ${net.buffer} ms` : 'Sem conexão'; c.style.color = !ok ? '#ff6b6b' : rtt < 120 ? '#79e08a' : rtt < 250 ? '#f0cf65' : '#ff9b5e'; }
function handle(m: any) {
  switch (m.t) {
    case 'w': {
      snapshotClock.reset(); fpsFrames = 0; fpsSince = 0;
      for (const k of Object.keys(m.jc ?? {})) JEWELS[k].chance = m.jc[k]; send({ t: 'lo', on: autoLoot, mode: lootMode }); $('#arenabar').style.display = 'none'; you = m.you; myName = m.name; myCls = classOf(m.cls); loadSlots(); drawSkillBar(); myLook = { hc: m.hairColor, hs: m.hairStyle }; ents = new Map(); target = 0; pendingNpc = null; closeWin('shop'); parts = []; texts = []; rings = [];
      if (map?.id !== m.map) { map = getMap(m.map); bakeMini(); log(`— ${map.name} —`, 'sys'); }
      camX = m.x; camY = m.y; retries = 0; over(''); clearInterval(pingTimer); pingTimer = setInterval(() => send({ t: 'ping', c: performance.now() }), 3000) as unknown as number; send({ t: 'ping', c: performance.now() });
      lastInput = ''; syncInput(); break;
    }
    case 'xpg': { const a = ents.get(you); if (a) texts.push({ x: a.x, y: a.y - 1, s: `+${m.v.toLocaleString('pt-BR')} XP`, c: '#9dffb0', t: 0, big: false }); sfx('xp'); break; }
    case 'ann': { const t = `${m.name} (${m.cls}) entrou no jogo`; log(t, 'sys'); const el = $('#toast'); el.textContent = t; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); sfx('ui'); break; }
    case 'jc': for (const k of Object.keys(m.jc)) JEWELS[k].chance = m.jc[k]; break;
    case 'news': { log(`Aviso: ${m.m}`, 'sys'); const el = $('#toast'); el.textContent = m.m; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); sfx('notify'); break; }
    case 'pong': rtt = Math.round(performance.now() - m.c); setConn(true); break;
    case 'me': { const lv = me?.level; me = m; updateHud(); updateQuest(); if (lv !== undefined && lv !== m.level) { sfx('levelup'); } if (shop?.shop === 'missoes') renderShop(); break; }
    case 'inv': chest = m.chest ?? []; items = m.items; updateHud(); renderInv(); drawPortrait(); if (shop) renderShop(); break;
    case 's': snapshot(m); break;
    case 'sys': log(m.m, 'sys'); if (String(m.m).startsWith('☠') || String(m.m).startsWith('🏅 Conquista') || String(m.m).startsWith('📅 Missão do dia concluída')) { const el = $('#toast'); el.textContent = String(m.m).split('! ')[0] + (String(m.m).includes('! ') ? '!' : ''); el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); sfx('defeat'); } break;
    case 'ev': evK = m.k ?? null; evEnd = performance.now() + (m.left ?? 0); threat = m.thr ?? 0; evShown = ''; break;
    case 'wbr': { const el = $('#wbrank'); if (!m.top?.length) { el.innerHTML = ''; el.style.display = 'none'; break; } el.style.display = 'block'; el.innerHTML = `<b>Dano no Chefe Mundial</b>${m.top.map((r: [string, number], i: number) => `<div><span>${i + 1}. ${esc(r[0])}</span><span>${r[1]}%</span></div>`).join('')}${m.me && m.me[0] > 5 ? `<div class=me><span>${m.me[0]}. Você</span><span>${m.me[1]}%</span></div>` : ''}`; break; }
    case 'c': if (m.from === '⚑') { note(`[Guilda] ${m.m}`); break; } log(`${chatTab === 'all' ? ({ g: '[Global] ', p: '[Grupo] ', u: '[Guilda] ' } as Record<string, string>)[m.ch] ?? '' : ''}<b>${esc(m.from)}:</b> ${esc(m.m)}`, m.ch === 'g' ? 'g' : m.ch === 'p' ? 'pt' : m.ch === 'u' ? 'gu' : '', true, ['g', 'p', 'u'].includes(m.ch) ? m.ch : 'l'); break;
    case 'cd': cds[m.n] = { until: performance.now() + m.ms, ms: m.ms }; break;
    case 'kick': log(m.m, 'sys'); break;
    case 'party': party = m.m ? m : null; renderParty(); break;
    case 'guild': guild = m.g ? { ...m.g, me: m.me } : null; renderGuild(); if (shop?.shop === 'guild') renderShop(); break;
    case 'ach': achOff = !!m.off; if (!m.off) { achS = m.s; achV = m.v; } renderAch(); break;
    case 'achn': achN = m.n; achBadge(); break;
    case 'dn': dailyN = m.n; achBadge(); break;
    case 'daily': daily = m.off ? null : m; renderAch(); break;
    case 'arena': { const el = $('#arenabar'); el.style.display = 'block'; const mm = (ms: number) => { const t = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
      el.innerHTML = `<b>⚔ ${esc(map?.name ?? 'Arena')}</b><div class="arl">${m.phase === 'wait' ? `Começa em ${mm(m.left)} · prepare-se!` : m.phase === 'run' ? `Onda ${m.wave}/${m.waves} · ${mm(m.left)}` : `Encerrada · saindo em ${mm(m.left)}`}</div>${(m.top as [string, number][]).map((r, i) => `<div class="arr"><span>${i + 1}. ${esc(r[0])}</span><span>${r[1]}</span></div>`).join('')}${m.me && m.me[0] > 5 ? `<div class="arr me"><span>${m.me[0]}. Você</span><span>${m.me[1]}</span></div>` : ''}${!m.me && m.phase === 'run' ? '<div class="arl">Derrote monstros para pontuar!</div>' : ''}`; break; }
    case 'ginv': inviteKind = 'g'; $('#invt').textContent = `${m.from} convidou você para a guilda «${m.tag}» ${m.name}.`; $('#invite').style.display = 'block'; sfx('notify'); break;
    case 'pinv': inviteKind = 'p'; $('#invt').textContent = `${m.from} convidou você para um grupo.`; $('#invite').style.display = 'block'; sfx('notify'); break;
    case 'dinv': inviteKind = 'd'; $('#invt').textContent = `${m.from} desafiou você para um duelo (2 minutos, ninguém morre).`; $('#invite').style.display = 'block'; sfx('duel'); break;
    case 'duel': duelWith = m.with; duelUntil = m.with ? performance.now() + m.until : 0; duelName = m.name ?? ''; if (!m.with && ents.get(target)?.k === 'p') target = 0; $('#duelbar').style.display = m.with ? 'block' : 'none'; break;
    case 'tinv': inviteKind = 't'; $('#invt').textContent = `${m.from} quer negociar com você.`; $('#invite').style.display = 'block'; sfx('notify'); break;
    case 'tr': trade = m.m; if (m.msg) log(m.msg, 'sys'); renderTrade(); break;
  }
}
/** Avisos do jogo (itens, níveis, erros): aparecem numa faixa separada e somem sozinhos; a caixa de chat fica só com o que as pessoas escrevem. */
function note(s: string) {
  const box = $('#notes'), d = document.createElement('div'); d.textContent = s; box.appendChild(d);
  while (box.children.length > 4) box.firstChild!.remove();
  setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 600); }, 5500 + Math.min(4000, s.length * 25));
}
function log(s: string, cls = '', html = false, ch = 'l') { if (cls === 'sys') return note(s); const l = $('#log'), d = document.createElement('div'); d.className = cls; d.dataset.ch = ch; if (chatTab !== 'all' && chatTab !== ch) { document.querySelector(`#chattabs [data-t="${ch}"]`)?.classList.add('unread'); document.querySelector('#chattabs [data-t="all"]')?.classList.remove('unread'); } if (html) d.innerHTML = s; else d.textContent = s; const atEnd = l.scrollHeight - l.scrollTop - l.clientHeight < 40; l.appendChild(d); while (l.children.length > 60) l.firstChild!.remove(); if (atEnd) l.scrollTop = l.scrollHeight; else document.getElementById('chatdown')?.classList.add('new'); }
function snapshot(m: any) {
  const stamp = snapshotClock.receive(performance.now(), m.st, m.seq, !!m.e.length), t = stamp.t, seen = new Set<number>();
  for (const n of m.n ?? []) {
    const old = ents.get(n.id);
    if (old) { old.info = n; old.look = undefined; } else ents.set(n.id, { id: n.id, k: n.k, info: n, snaps: [], x: 0, y: 0, hp: 100, dir: 0, moving: false, anim: 0, atkUntil: 0 });
  }
  for (const [id, x, y, hp] of m.e) {
    seen.add(id); const e = ents.get(id); if (!e) continue;
    if (!e.snaps.length || Math.hypot(e.x - x, e.y - y) > 6) { e.x = x; e.y = y; e.snaps = []; if (id === you) pred = null; }
    else if (m.d) { const last = e.snaps[e.snaps.length - 1], skip = stamp.seq !== undefined && last.seq !== undefined ? stamp.seq - last.seq > 3 : true; if (skip && t - last.t > 180) e.snaps.push({ t: t - 50, x: last.x, y: last.y }); } // só insere pausa em entidade realmente ociosa, não em um pacote atrasado
    e.snaps.push({ t, x, y, seq: stamp.seq }); if (e.snaps.length > 20) e.snaps.shift(); e.hp = hp;
  }
  if (m.d) { for (const id of m.r ?? []) { ents.delete(id); if (id === target) target = 0; } } // modo econômico: só remove quem o servidor avisou
  else for (const id of ents.keys()) if (!seen.has(id)) { ents.delete(id); if (id === target) target = 0; }
  for (const f of m.fx ?? []) effect(f);
}
function burst(x: number, y: number, n: number, c: string, sp = 3) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = sp * (.3 + Math.random()); parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1, life: 0, max: .35 + Math.random() * .35, c, s: 2 + (Math.random() * 3 | 0), g: 5 }); } }

// ---------- 0.64: efeitos por elemento (fogo, gelo, água, raio, veneno, sombra, sangue, luz, terra, vento, arcano, físico) ----------
type El = 'fire' | 'ice' | 'water' | 'bolt' | 'poison' | 'shadow' | 'blood' | 'holy' | 'earth' | 'wind' | 'arcane' | 'phys';
const PAL: Record<El, [string, string, string]> = { fire: ['#fff1b0', '#ffa030', '#ff2a08'], ice: ['#ffffff', '#bff4ff', '#4ab8ff'], water: ['#e8f8ff', '#7fd4ff', '#1a7cff'], bolt: ['#ffffff', '#fff6a0', '#7fd0ff'],
  poison: ['#eaffb0', '#9dff6b', '#1e7a14'], shadow: ['#ecd4ff', '#a060ff', '#2a0858'], blood: ['#ffd8d8', '#ff3c5a', '#5a0010'], holy: ['#ffffff', '#ffe08a', '#ffa020'],
  earth: ['#f0dcb0', '#b08858', '#4a3420'], wind: ['#ffffff', '#d8f4ff', '#7ab8d8'], arcane: ['#ffffff', '#d58cff', '#5a2aff'], phys: ['#ffffff', '#ffe3a0', '#ff8a3a'] };
let lights: { x: number; y: number; c: string; r: number; t: number; max: number; i: number }[] = [];
const fxQ = () => [.4, .7, 1][R3.fxQual()] ?? 1, rnd = (a: number, b: number) => a + Math.random() * (b - a);
function flash(x: number, y: number, c: string, r = 5, i = 5, max = .35) { lights.push({ x, y, c, r, t: 0, max, i }); if (lights.length > 6) lights.shift(); }
/** Partícula num ponto do chão (gx, gz) a uma altura h. vy negativo sobe, vz anda em profundidade, g puxa para baixo. */
function fxp(gx: number, gz: number, h: number, o: Partial<Part>) { parts.push({ x: gx, y: gz + .3 - h, by: gz + .3, vx: 0, vy: 0, life: 0, max: .5, c: '#ffffff', s: 3, ...o }); }
function hueEl(c?: string): El {
  if (!c || c[0] !== '#') return 'arcane'; const n = parseInt(c.length === 4 ? c.slice(1).split('').map(x => x + x).join('') : c.slice(1, 7), 16), r = (n >> 16) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (d < .12) return mx > .8 ? 'holy' : 'shadow';
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360;
  return h < 30 || h > 345 ? (h > 340 || h < 8 ? 'blood' : 'fire') : h < 44 ? 'holy' : h < 66 ? 'bolt' : h < 160 ? 'poison' : h < 200 ? 'ice' : h < 225 ? 'water' : h < 300 ? (mx < .5 ? 'shadow' : 'arcane') : 'blood';
}
const elOf = (f: any): El => (f.el as El) || hueEl(f.b);
/** Raio ramificado entre dois pontos (chão + altura). */
function lightning(ax: number, az: number, ah: number, bx: number, bz: number, bh: number, c: string, branch = true, wid = 1) {
  const n = Math.max(6, Math.round(Math.hypot(bx - ax, bz - az, bh - ah) * 5)); let ox = 0, oz = 0, oh = 0; const pts: number[][] = [];
  for (let j = 0; j <= n; j++) { const u = j / n, k = j === n ? 0 : 1; ox = (ox * .45 + rnd(-.28, .28)) * k; oz = (oz * .45 + rnd(-.2, .2)) * k; oh = (oh * .45 + rnd(-.22, .22)) * k;
    const x = ax + (bx - ax) * u + ox, z = az + (bz - az) * u + oz, h = Math.max(.05, ah + (bh - ah) * u + oh); pts.push([x, z, h]);
    fxp(x, z, h, { max: .22, c: '#ffffff', s: 4 * wid }); if (j % 2 === 0) fxp(x, z, h, { max: .3, c, c2: PAL.bolt[2], s: 9 * wid }); }
  if (branch) for (let b = 0; b < 2; b++) { const [x, z, h] = pts[1 + Math.floor(Math.random() * (n - 2))]; lightning(x, z, h, x + rnd(-1, 1), z + rnd(-.8, .8), Math.max(.05, h - rnd(.4, 1.2)), c, false, .6); }
}
/** Impacto de um elemento num ponto do chão, com raio r e força pw. */
function impact(el: El, x: number, y: number, r = 1.2, pw = 1) {
  const [c0, c1, c2] = PAL[el], q = fxQ() * pw, N = (k: number) => Math.max(2, Math.round(k * q)), rad = (v: number) => { const a = Math.random() * 6.283, m = rnd(.4, 1) * v; return [Math.cos(a) * m, Math.sin(a) * m]; };
  const disk = (f: number) => { const a = Math.random() * 6.283, m = Math.sqrt(Math.random()) * r * f; return [x + Math.cos(a) * m, y + Math.sin(a) * m * .8]; };
  rings.push({ x, y, r, t: 0, max: .4, c: c1 });
  switch (el) {
    case 'fire': flash(x, y, c1, r * 3 + 2, 6 * pw); for (let i = 0; i < N(26); i++) { const [px, pz] = disk(.7); fxp(px, pz, .1, { vx: rnd(-.4, .4), vz: rnd(-.3, .3), vy: -rnd(1.2, 3.2), max: rnd(.45, .8), c: c0, c2, s: rnd(6, 10), sg: .2 }); }
      for (let i = 0; i < N(16); i++) { const [vx, vz] = rad(2.6); fxp(x, y, .3, { vx, vz, vy: -rnd(2, 4.5), g: 3, max: rnd(.8, 1.3), c: '#ffd27a', c2: '#ff4010', s: rnd(2, 3) }); } break;
    case 'ice': flash(x, y, c1, r * 3 + 2, 4 * pw); for (let i = 0; i < N(20); i++) { const [vx, vz] = rad(3.6); fxp(x, y, .4, { vx, vz, vy: -rnd(1.5, 3.2), g: 7, max: rnd(.5, .8), c: c0, c2, s: rnd(3, 4.5) }); }
      for (let i = 0; i < N(6); i++) { const [px, pz] = disk(.8), hh = rnd(.4, .9); for (let k = 0; k < 5; k++) fxp(px, pz, hh * k / 4, { max: .75, c: c0, c2, s: 6 - k }); }
      for (let i = 0; i < N(10); i++) { const [px, pz] = disk(.9); fxp(px, pz, .2, { vx: rnd(-.3, .3), vz: rnd(-.3, .3), vy: -.2, max: 1.1, c: '#3a6a80', c2: '#081820', s: rnd(14, 20), sg: 1.6 }); } break;
    case 'water': flash(x, y, c1, r * 2 + 2, 3 * pw); for (let i = 0; i < N(26); i++) { const [vx, vz] = rad(2.8); fxp(x, y, .1, { vx, vz, vy: -rnd(2.5, 4.2), g: 9, max: rnd(.6, .9), c: c0, c2, s: rnd(3, 4.5) }); }
      for (let i = 0; i < N(10); i++) fxp(x + rnd(-.2, .2), y, .1, { vx: rnd(-.5, .5), vz: rnd(-.4, .4), vy: -rnd(3.5, 5.5), g: 9, max: .9, c: c1, c2, s: 5 }); rings.push({ x, y, r: r * .6, t: 0, max: .55, c: c0 }); break;
    case 'bolt': flash(x, y, '#e8f6ff', r * 3 + 3, 9 * pw, .22); for (let k = 0; k < (q > .6 ? 2 : 1); k++) lightning(x + rnd(-.6, .6), y + rnd(-.4, .4), 6, x + rnd(-.2, .2), y, .05, c1);
      for (let i = 0; i < N(18); i++) { const [vx, vz] = rad(4.2); fxp(x, y, .2, { vx, vz, vy: -rnd(1, 3), g: 6, max: rnd(.3, .5), c: '#ffffff', c2: c1, s: 2.5 }); } break;
    case 'poison': for (let i = 0; i < N(18); i++) { const [px, pz] = disk(.7); fxp(px, pz, .05, { vx: rnd(-.2, .2), vz: rnd(-.2, .2), vy: -rnd(.5, 1.3), max: rnd(1, 1.5), c: c0, c2, s: rnd(4, 7), sg: 1.4 }); }
      for (let i = 0; i < N(8); i++) { const [px, pz] = disk(.9); fxp(px, pz, .15, { vy: -.15, max: 1.2, c: '#1a4a10', c2: '#041002', s: rnd(16, 22), sg: 1.8 }); } break;
    case 'shadow': case 'blood': for (let i = 0; i < N(22); i++) { const a = Math.random() * 6.283, R = r * rnd(.7, 1.1), px = x + Math.cos(a) * R, pz = y + Math.sin(a) * R * .8;
        fxp(px, pz, rnd(.1, .5), { vx: -Math.cos(a) * R * 1.6 - Math.sin(a) * 1.2, vz: -Math.sin(a) * R * 1.3 + Math.cos(a) * 1, vy: -rnd(.3, 1), max: .6, c: c0, c2, s: rnd(4, 6), sg: .3 }); }
      for (let i = 0; i < N(10); i++) fxp(x + rnd(-.3, .3), y, .2, { vy: -rnd(1, 2.4), max: .8, c: c1, c2, s: rnd(5, 8), sg: .4 });
      if (el === 'blood') for (let i = 0; i < N(12); i++) { const [vx, vz] = rad(2.2); fxp(x, y, .4, { vx, vz, vy: -rnd(1.5, 3), g: 9, max: .7, c: c1, c2, s: 3 }); } break;
    case 'holy': flash(x, y, '#fff0c0', r * 3 + 2, 6 * pw); for (let i = 0; i < N(30); i++) fxp(x + rnd(-.45, .45), y + rnd(-.3, .3), rnd(0, .4), { vy: -rnd(4, 7.5), max: rnd(.5, .8), c: c0, c2, s: rnd(3, 5), sg: .4 });
      for (let i = 0; i < N(16); i++) { const [px, pz] = disk(1); fxp(px, pz, rnd(.2, 1.4), { vy: -.5, max: rnd(.7, 1.1), c: c0, c2: c1, s: 2 }); } break;
    case 'earth': for (let i = 0; i < N(14); i++) { const [vx, vz] = rad(3); fxp(x, y, .1, { vx, vz, vy: -rnd(3, 5.5), g: 11, max: rnd(.7, 1), c: c0, c2, s: rnd(5, 8) }); }
      for (let i = 0; i < N(12); i++) { const [px, pz] = disk(1); fxp(px, pz, .1, { vx: (px - x) * .8, vz: (pz - y) * .8, vy: -.25, max: 1.1, c: '#5a4430', c2: '#120a04', s: rnd(12, 18), sg: 1.8 }); } shakeUntil = performance.now() + 250; shakeAmp = Math.max(shakeAmp, 2.5); break;
    case 'wind': for (let i = 0; i < N(26); i++) { const a = Math.random() * 6.283, R = r * rnd(.3, 1); fxp(x + Math.cos(a) * R, y + Math.sin(a) * R * .8, rnd(.05, .6), { vx: -Math.sin(a) * 4, vz: Math.cos(a) * 3, vy: -rnd(.6, 2), max: .55, c: c0, c2, s: rnd(2, 3.5) }); } break;
    case 'arcane': flash(x, y, c1, r * 2 + 2, 4 * pw); for (let i = 0; i < N(20); i++) { const a = Math.random() * 6.283, R = r; fxp(x + Math.cos(a) * R, y + Math.sin(a) * R * .8, .2, { vx: -Math.cos(a) * R * 2, vz: -Math.sin(a) * R * 1.6, vy: -rnd(.8, 2), max: .5, c: c0, c2, s: rnd(3, 5) }); }
      for (let i = 0; i < N(10); i++) { const [vx, vz] = rad(1.5); fxp(x, y, rnd(.3, 1), { vx, vz, vy: -.4, max: .8, c: c1, c2, s: 2.5 }); } break;
    default: for (let i = 0; i < N(16); i++) { const [vx, vz] = rad(4); fxp(x, y, .5, { vx, vz, vy: -rnd(1, 3), g: 8, max: rnd(.25, .45), c: c0, c2: c1, s: rnd(2, 3) }); }
  }
}
/** Rastro de um projétil do elemento, num ponto (chamado a cada quadro). */
function trail(el: El, x: number, y: number, h = .8) {
  const [c0, c1, c2] = PAL[el], q = fxQ(); if (Math.random() > q + .2) return;
  switch (el) {
    case 'fire': fxp(x, y, h, { vx: rnd(-.3, .3), vy: -rnd(.6, 1.4), max: .4, c: c0, c2, s: rnd(5, 8), sg: .2 }); fxp(x, y, h, { vx: rnd(-1, 1), vz: rnd(-1, 1), vy: -rnd(.5, 1.5), g: 2, max: .7, c: '#ffd27a', c2: '#ff4010', s: 2 }); break;
    case 'ice': case 'water': fxp(x, y, h, { vx: rnd(-.4, .4), vy: rnd(-.2, .4), g: 3, max: .45, c: c0, c2, s: rnd(3, 4) }); break;
    case 'bolt': fxp(x + rnd(-.15, .15), y, h + rnd(-.15, .15), { max: .12, c: '#ffffff', s: 4 }); fxp(x, y, h, { vx: rnd(-2, 2), vz: rnd(-1.5, 1.5), vy: rnd(-1, 1), max: .2, c: c1, s: 2 }); break;
    case 'poison': fxp(x, y, h, { vy: .6, g: 4, max: .5, c: c1, c2, s: 3 }); break;
    case 'shadow': case 'blood': case 'arcane': fxp(x, y, h, { vx: rnd(-.5, .5), vz: rnd(-.5, .5), vy: -rnd(.2, .8), max: .45, c: c1, c2, s: rnd(4, 6), sg: .3 }); break;
    case 'holy': fxp(x, y, h, { vy: -.6, max: .5, c: c0, c2: c1, s: 3 }); break;
    default: fxp(x, y, h, { vx: rnd(-.7, .7), vy: rnd(-.7, .7), max: .28, c: c0, c2: c1, s: 3 });
  }
}function faceTo(e: Ent, tx: number, ty: number) { const dx = tx - e.x, dy = ty - e.y; e.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 2 : 3) : dy > 0 ? 0 : 1; }
/** Tipo de voz de cada monstro, para o som de morte e o rosnado. */
let growlAt = 0;
function voiceOf(mob?: string): string | undefined {
  if (!mob) return undefined;
  if (/slime|toad|bog/.test(mob)) return 'slime';
  if (/spider|aracnia|scarab|khepri/.test(mob)) return 'insect';
  if (/skeleton|bone|crypt|wraith|death|mummy|morthul|vorgath|necro/.test(mob)) return 'undead';
  if (/imp|demon|chaos|pyros|ember|ignarok|kaorth|sanguis|nihilus|xalathar|magma|lava|flame|vulkan/.test(mob)) return 'demon';
  if (/wolf|hound|beast|griffin|wyrm|dragon|serpent|treant|golem|starbeast|comet/.test(mob)) return 'beast';
  return 'humanoid';
}
function effect(f: any) {
  const e = ents.get(f.id), now = performance.now();
  switch (f.k) {
    case 'hit': if (e) e.flash = now + 90; if (f.id === you && f.v > 0) { shakeUntil = now + 160; shakeAmp = Math.min(7, 2.5 + f.v / Math.max(1, me?.maxHp ?? 1) * 40); } else if (f.c && f.id === target) { shakeUntil = Math.max(shakeUntil, now + 110); shakeAmp = Math.max(shakeAmp * (now < shakeUntil ? 1 : 0), 2); } texts.push({ x: f.x, y: f.y, s: String(f.v), c: f.p ? '#ff7070' : f.c ? '#ffd24a' : '#fff', t: 0, big: !!f.c }); burst(f.x, f.y - .4, f.c ? 12 : 6, f.p ? '#e0425a' : '#bdf0ff'); if (f.id === target || f.p) sfx('hit', { crit: !!f.c, you: !!f.p }); break;
    case 'miss': texts.push({ x: f.x, y: f.y, s: 'Esquiva', c: '#b9e6ff', t: 0, big: false }); break;
    case 'swing': if (e) { faceTo(e, f.tx, f.ty); e.atkUntil = now + 220; if (f.b) bolts.push({ x: e.x, y: e.y, tx: f.tx, ty: f.ty, t: 0, c: f.b, el: hueEl(f.b), pw: .25 }); else slashes.push({ x: e.x, y: e.y, a: Math.atan2(f.ty - e.y, f.tx - e.x), t: 0 }); } break;
    case 'bolt': { if (e) { faceTo(e, f.tx, f.ty); e.atkUntil = now + 240; } const el = elOf(f); if (el === 'bolt') { lightning(f.x, f.y, 1, f.tx, f.ty, .9, PAL.bolt[1]); impact('bolt', f.tx, f.ty, .7, .5); sfx('zap'); } else { bolts.push({ x: f.x, y: f.y, tx: f.tx, ty: f.ty, t: 0, c: f.b, el }); sfx('bolt'); } break; }
    case 'boom': impact(elOf(f), f.x, f.y, f.r, 1); break;
    case 'curse': impact(f.el ?? 'shadow', f.x, f.y, 1.2, .8); sfx('curse'); break;
    case 'summon': rings.push({ x: f.x, y: f.y, r: 1.6, t: 0, max: .45, c: '#c9a4ff' }); burst(f.x, f.y, 22, '#c9a4ff', 4); sfx('summon'); break;
    case 'bite': if (e) { faceTo(e, f.tx, f.ty); e.atkUntil = now + 220; const v = voiceOf(e.info?.mob); if ((v === 'beast' || v === 'demon') && now > growlAt && Math.hypot(e.x - (ents.get(you)?.x ?? 0), e.y - (ents.get(you)?.y ?? 0)) < 7) { growlAt = now + 4000 + Math.random() * 3000; sfx('growl'); } } break;
    case 'meteor': { if (e) e.atkUntil = now + 300; sfx('meteor'); const N = 10; for (let k = 0; k <= N; k++) setTimeout(() => { if (!running) return; const u = k / N, x = f.x + 2.2 * (1 - u), y = f.y - 7 * (1 - u); for (let i = 0; i < 4; i++) parts.push({ x: x + (Math.random() - .5) * .5, y: y + (Math.random() - .5) * .5, vx: (Math.random() - .5) * .6, vy: -.4, life: 0, max: .45, c: i ? f.b : '#fff6d0', s: i ? 4 : 6 }); if (k === N) { rings.push({ x: f.x, y: f.y, r: f.r, t: 0, max: .45, c: f.b }, { x: f.x, y: f.y, r: f.r * .6, t: 0, max: .3, c: '#ffffff' }); impact(elOf(f), f.x, f.y, f.r, 1.3); if (Math.hypot(f.x - (ents.get(you)?.x ?? 0), f.y - (ents.get(you)?.y ?? 0)) < 12) { shakeUntil = now + 700; shakeAmp = 4; } } }, k * 50); break; }
    case 'pnova': { if (e) e.atkUntil = now + f.d; sfx('charge', { d: f.d }); const N = Math.round(f.d / 40); for (let k = 0; k < N; k++) setTimeout(() => { if (!running) return; const c = ents.get(f.id) ?? f, u = k / N; for (let i = 0; i < 4; i++) { const an = Math.random() * 6.283, R = f.r * (1 - u) + .4; parts.push({ x: c.x + Math.cos(an) * R, y: c.y + Math.sin(an) * R * .7 - .4, vx: -Math.cos(an) * R * 2, vy: -Math.sin(an) * R * 1.4, life: 0, max: .35, c: i % 2 ? f.b : '#ffffff', s: 3 }); } }, k * 40); setTimeout(() => { if (running) sfx('boom'); }, f.d); break; }
    case 'twister': { if (e) { faceTo(e, f.tx, f.ty); e.atkUntil = now + 300; } sfx('twister', { d: f.d }); const N = Math.round(f.d / 35); for (let k = 0; k <= N; k++) setTimeout(() => { if (!running) return; const u = k / N, x = f.x + (f.tx - f.x) * u, y = f.y + (f.ty - f.y) * u; for (let i = 0; i < 6; i++) { const h = Math.random() * 1.8, an = k * .9 + i * 1.05, R = .25 + h * .45; parts.push({ x: x + Math.cos(an) * R, y: y - h + Math.sin(an) * R * .3, vx: -Math.sin(an) * 2.4, vy: -.8, life: 0, max: .32, c: i % 3 ? f.b : '#ffffff', s: i % 3 ? 3 : 4 }); } }, k * 35); break; }
    case 'tele': { for (const [x, y] of [[f.fx, f.fy], [f.x, f.y]]) { rings.push({ x, y, r: 1.2, t: 0, max: .35, c: f.b }); burst(x, y - .5, 22, f.b, 4); } const me2 = ents.get(f.id); if (me2) { me2.x = f.x; me2.y = f.y; me2.snaps = []; if (f.id === you) pred = null; } sfx('teleport'); break; }
    case 'spin': { if (e) e.atkUntil = now + 300; const el = elOf(f), C = PAL[el]; rings.push({ x: f.x, y: f.y, r: f.r, t: 0, max: .35, c: C[1] }); for (let i = 0, n = Math.round(30 * fxQ()); i < n; i++) { const a = i / n * 6.283, R = f.r * rnd(.6, 1); fxp(f.x + Math.cos(a) * R, f.y + Math.sin(a) * R * .8, rnd(.3, 1), { vx: -Math.sin(a) * 5, vz: Math.cos(a) * 4, vy: -rnd(.3, 1.2), max: .4, c: C[0], c2: C[2], s: rnd(3, 5), sg: .4 }); } if (el !== 'phys' && el !== 'wind') impact(el, f.x, f.y, f.r, .6); sfx('spin'); break; }
    case 'dash': for (let i = 0; i < 14; i++) { const u = i / 14; parts.push({ x: f.fx + (f.x - f.fx) * u, y: f.fy + (f.y - f.fy) * u, vx: 0, vy: 0, life: 0, max: .4, c: '#ffcf6a', s: 5 }); } sfx('dash'); break;
    case 'die': burst(f.x, f.y - .3, 26, '#d8f4ff', 5); sfx('mobdie', { kind: voiceOf(e?.info?.mob), you: e ? Math.hypot(e.x - (ents.get(you)?.x ?? 0), e.y - (ents.get(you)?.y ?? 0)) < 8 : false }); break;
    case 'lvl': for (let i = 0; i < 70; i++) { const an = Math.random() * 6.283, r0 = Math.random() * .7; parts.push({ x: f.x + Math.cos(an) * r0, y: f.y + Math.sin(an) * r0 * .5, vx: Math.cos(an) * .6, vy: -3 - Math.random() * 4, life: 0, max: 1.1, c: i % 3 ? '#ffe08a' : '#ffffff', s: i % 4 ? 3 : 5 }); } rings.push({ x: f.x, y: f.y, r: 2.6, t: 0, max: .9, c: '#ffd76a' }, { x: f.x, y: f.y, r: 1.6, t: 0, max: .6, c: '#fff2b0' }); if (f.id === you) texts.push({ x: f.x, y: f.y - 1.6, s: 'LEVEL UP!', c: '#ffd76a', t: 0, big: true }); break;
    case 'spirits': { if (e) e.atkUntil = now + 300; rings.push({ x: f.x, y: f.y, r: f.r, t: 0, max: f.d / 1000, c: f.b }); sfx('spirits', { d: 700 });
      const N = Math.round(f.d / 45); for (let k = 0; k < N; k++) setTimeout(() => { if (!running) return; const c = ents.get(f.id) ?? f, u = k / N;
        for (let i = 0; i < 5; i++) { const an = u * 14 + i * 1.2566, R = f.r * (.3 + .7 * Math.abs(Math.sin(u * 6.28 + i))); parts.push({ x: c.x + Math.cos(an) * R, y: c.y + Math.sin(an) * R * .75, vx: -Math.sin(an) * 2.5, vy: Math.cos(an) * 1.8 - .8, life: 0, max: .4, c: i % 2 ? f.b : '#eefaff', s: i % 2 ? 4 : 3 }); } }, k * 45); break; }
    case 'cone': { if (e) { faceTo(e, f.x + Math.cos(f.a), f.y + Math.sin(f.a)); e.atkUntil = now + 300; } for (const o of [-.45, 0, .45]) slashes.push({ x: f.x, y: f.y, a: f.a + o, t: 0 });
      { const el = elOf(f), C = PAL[el], n = Math.round(34 * fxQ()); for (let i = 0; i <= n; i++) { const an = f.a - f.w + i / n * f.w * 2, R = f.r * rnd(.35, 1), sp = el === 'fire' ? 2 : 4;
        fxp(f.x + Math.cos(an) * R * .4, f.y + Math.sin(an) * R * .4, rnd(.4, 1), { vx: Math.cos(an) * sp * R, vz: Math.sin(an) * sp * R * .8, vy: el === 'fire' ? -rnd(1, 2.2) : rnd(-.6, .6), max: rnd(.3, .5), c: C[0], c2: C[2], s: el === 'fire' ? rnd(5, 8) : rnd(2.5, 4), sg: el === 'fire' ? .3 : 1 }); }
        if (el !== 'phys') { flash(f.x + Math.cos(f.a) * f.r * .6, f.y + Math.sin(f.a) * f.r * .6, C[1], f.r * 2 + 2, 4); for (let k = 1; k <= 2; k++) impact(el, f.x + Math.cos(f.a) * f.r * .45 * k, f.y + Math.sin(f.a) * f.r * .45 * k, .7, .35); } }
      sfx('slash'); break; }
    case 'wave': { if (e) { faceTo(e, f.tx, f.ty); e.atkUntil = now + 260; } sfx('wave'); const el = elOf(f), C = PAL[el];
      for (let k = 0; k <= 12; k++) setTimeout(() => { if (!running) return; const u = k / 12, x = f.x + (f.tx - f.x) * u, y = f.y + (f.ty - f.y) * u;
        if (el === 'bolt' && k % 4 === 0 && k) lightning(f.x + (f.tx - f.x) * (k - 4) / 12, f.y + (f.ty - f.y) * (k - 4) / 12, .9, x, y, .9, C[1], false);
        for (let i = 0; i < 3; i++) trail(el, x + rnd(-.25, .25), y + rnd(-.2, .2), rnd(.5, 1.1)); fxp(x, y, .8, { max: .3, c: C[0], c2: C[1], s: 9, sg: .3 });
        if (k === 12) impact(el, x, y, 1, .6); }, k * 22); break; }
    case 'chain': { if (e && f.pts.length > 1) { faceTo(e, f.pts[1][0], f.pts[1][1]); e.atkUntil = now + 260; } sfx('zap'); const el = elOf(f);
      for (let i = 0; i + 1 < f.pts.length; i++) setTimeout(() => { if (!running) return; const [ax, ay] = f.pts[i], [bx, by] = f.pts[i + 1];
        if (el === 'bolt') { lightning(ax, ay, .9, bx, by, .8, f.b); impact('bolt', bx, by, .6, .35); }
        else { const n = Math.max(4, Math.round(Math.hypot(bx - ax, by - ay) * 6)); for (let j = 0; j <= n; j++) { const u = j / n; fxp(ax + (bx - ax) * u, ay + (by - ay) * u, .8, { max: .55, c: j % 2 ? f.b : PAL[el][2], c2: PAL[el][2], s: j % 2 ? 5 : 3 }); } impact(el, bx, by, .7, .45); } }, i * 90); break; }
    case 'mzap': { // 0.63/0.64: Fúria do Trovão da Fenrir: raios ramificados até cada monstro em volta
      if (e) e.atkUntil = now + 300; const c = ents.get(f.id) ?? f; rings.push({ x: c.x, y: c.y, r: f.r, t: 0, max: .35, c: f.b }, { x: c.x, y: c.y, r: 1.2, t: 0, max: .25, c: '#ffffff' }); flash(c.x, c.y, '#d8f0ff', 8, 10, .3);
      for (let i = 0, n = Math.round(24 * fxQ()); i < n; i++) { const a = Math.random() * 6.283; fxp(c.x, c.y, 1, { vx: Math.cos(a) * rnd(2, 5), vz: Math.sin(a) * rnd(1.5, 4), vy: -rnd(-1, 2), g: 4, max: .4, c: '#ffffff', c2: f.b, s: 2.5 }); }
      sfx('zap'); setTimeout(() => { if (running) sfx('zap'); }, 120);
      for (const [tx, ty] of f.ts as number[][]) { lightning(c.x, c.y, 1.2, tx, ty, .7, f.b); impact('bolt', tx, ty, .6, .3); }
      break; }
    case 'mfire': { // 0.63/0.64: Redemoinho de Fogo do dragão: anel de chamas que se abre em volta
      if (e) e.atkUntil = now + 300; sfx(f.n ? 'boom' : 'roar'); rings.push({ x: f.x, y: f.y, r: f.r, t: 0, max: .5, c: f.b }); flash(f.x, f.y, '#ff8a3a', f.r * 3, 8, .5);
      for (let k = 0; k <= 10; k++) setTimeout(() => { if (!running) return; const c = ents.get(f.id) ?? f, R = .5 + (f.r - .5) * k / 10, n = Math.round(18 * fxQ());
        for (let i = 0; i < n; i++) { const an = i / n * 6.283 + k * .35 + (f.n ? .2 : 0); fxp(c.x + Math.cos(an) * R, c.y + Math.sin(an) * R * .8, .1, { vx: -Math.sin(an) * 1.6, vz: Math.cos(an) * 1.2, vy: -rnd(1.4, 3), max: rnd(.4, .6), c: PAL.fire[0], c2: PAL.fire[2], s: rnd(6, 9), sg: .25 }); } }, k * 35);
      setTimeout(() => { if (running) impact('fire', f.x, f.y, f.r * .5, .6); }, 360);
      break; }
    case 'buff': { const el = elOf(f), C = PAL[el]; rings.push({ x: f.x, y: f.y, r: 1.8, t: 0, max: .5, c: f.b }); for (let i = 0, n = Math.round(34 * fxQ()); i < n; i++) { const a = Math.random() * 6.283, R = rnd(.3, .9); fxp(f.x + Math.cos(a) * R, f.y + Math.sin(a) * R * .7, rnd(0, .3), { vx: -Math.sin(a) * .8, vz: Math.cos(a) * .6, vy: -rnd(2, 4), max: rnd(.6, 1), c: C[0], c2: f.b, s: rnd(2.5, 4) }); } flash(f.x, f.y, f.b, 4, 3); sfx('buff'); break; }
    case 'up': if (f.ok) { for (let i = 0; i < 40; i++) parts.push({ x: f.x + (Math.random() - .5), y: f.y, vx: 0, vy: -3 - Math.random() * 3, life: 0, max: .8, c: '#ffe08a', s: 3 }); sfx('success'); } else { burst(f.x, f.y - .4, 20, '#8a7a9a', 3); sfx('fail'); } break;
    case 'loot': { texts.push({ x: f.x, y: f.y - .4, s: `Coleta ×${f.n}`, c: '#ffe08a', t: 0, big: false }); burst(f.x, f.y - .3, 8, '#ffe08a', 2); sfx('pickup', { n: f.n }); break; }
    case 'heal': for (let i = 0, n = Math.round(20 * fxQ()); i < n; i++) fxp(f.x + rnd(-.5, .5), f.y + rnd(-.3, .3), rnd(0, .6), { vy: -rnd(1.2, 2.4), max: rnd(.7, 1.1), c: '#ffffff', c2: '#7dffa1', s: rnd(2.5, 4) }); rings.push({ x: f.x, y: f.y, r: 1, t: 0, max: .5, c: '#7dffa1' }); sfx('heal'); break;
    case 'nova': rings.push({ x: f.x, y: f.y, r: f.r, t: 0, max: f.d / 1000, c: f.b ?? '#7fe3ff', tele: true }); sfx('charge', { d: f.d }); setTimeout(() => { if (running) { rings.push({ x: f.x, y: f.y, r: f.r, t: 0, max: .4, c: f.b ?? '#d9f7ff' }); impact(elOf(f), f.x, f.y, f.r, 1.4); sfx('boom'); } }, f.d); break;
  }
}
function updateHud() {
  if (!me) return; const pct = (a: number, b: number) => `${Math.max(0, Math.min(100, a / Math.max(1, b) * 100))}%`;
  { const c = $('#lootc'); if (me.loot) { c.style.display = 'block'; c.textContent = `Coleta ×${me.loot} · +${me.loot * 5}% XP e moedas`; lootHidden = false; } else if (!lootHidden) { c.style.display = 'none'; lootHidden = true; } }
  if (slotsAuto) { const d = defaultSlots(); if (d.join() !== slotMap.join()) slotMap = d; } drawSkillBar(); if ($('#w-skills')?.style.display === 'block') renderSkills();
  $<HTMLElement>('#orbh i').style.height = pct(me.hp, me.maxHp); $<HTMLElement>('#orbm i').style.height = pct(me.mp, me.maxMp); $('#orbh em').textContent = String(me.hp); $('#orbm em').textContent = String(me.mp);
  $('#nm').innerHTML = `${esc(myName)} <span>Nv ${me.level}</span>`; $('#hpb').style.width = pct(me.hp, me.maxHp); $('#mpb').style.width = pct(me.mp, me.maxMp); $('#hpt').textContent = `${me.hp}/${me.maxHp}`; $('#mpt').textContent = `${me.mp}/${me.maxMp}`; $('#xp i').style.width = pct(me.xp, me.xpNext); $('#xpt').textContent = me.level >= CONFIG.maxLevel && me.resets > 0 ? `Master Level ${me.ml} · ${(me.mxp / me.mxpNext * 100).toFixed(2).replace('.', ',')}%` : `XP ${(me.xp / Math.max(1, me.xpNext) * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}% · ${me.xp.toLocaleString('pt-BR')} / ${me.xpNext.toLocaleString('pt-BR')}`;
  document.querySelectorAll<HTMLElement>('[data-pot]').forEach(b => { const f = b.dataset.pot === 'pot_hp' ? 'heal' : 'mana'; b.querySelector('s')!.textContent = String(items.filter(i => !i.equip && (ITEMS[i.key][f] ?? 0) > 0).reduce((a, i) => a + i.qty, 0)); });
  $('#invinfo').dataset.gold = String(me.gold); if (!$('#invinfo').dataset.hover) $('#invinfo').textContent = `Moedas: ${(me.gold).toLocaleString('pt-BR')}`;
  if ($('#w-char').style.display === 'block') renderChar();
  if ($('#w-shop').style.display === 'block') renderShop();
}
function drawPortrait() { const c = $<HTMLCanvasElement>('#portrait'), x = c.getContext('2d')!; x.clearRect(0, 0, 80, 96); const ca = classArt(myCls.key); if (ca) { const k = 80 / ca.width * 1.25, w = ca.width * k, h = ca.height * k; x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(ca, (80 - w) / 2, 2, w, h); return; } x.imageSmoothingEnabled = false; x.drawImage(hdOf(heroSprites(myGear())[0][0]), 0, 16, 80, 96, 0, 0, 80, 96); }
function myGear(): Look { const by = (s: string) => items.find(i => i.equip === s)?.key ?? null; return lookFromGear(myCls.name, HAIR_COLORS[myLook.hc], myLook.hs, { helm: by('helm'), armor: by('armor'), pants: by('pants'), boots: by('boots'), weapon: by('weapon') }); }

// ---------- janelas ----------
const openW = (w: string) => { if (window.innerWidth < 720) closeWins(); $('#w-' + w).style.display = 'block'; if (w === 'inv') renderInv(); if (w === 'char') renderChar(); if (w === 'map') renderBig(); if (w === 'rank') renderRank(); if (w === 'guild') renderGuild(); if (w === 'skills') renderSkills(); if (w === 'ach') { send({ t: 'achq' }); send({ t: 'dq' }); renderAch(); } };
function closeWin(w: string) { $('#w-' + w).style.display = 'none'; if (w === 'shop') shop = null; }
function closeWins() { ['inv', 'char', 'map', 'shop', 'rank', 'guild', 'ach', 'skills'].forEach(closeWin); }
async function renderRank() { const ob = $('#onlb'); ob.replaceChildren(); api('online').then(({ online }) => { if (!online.length) { const tr = document.createElement('tr'), td = document.createElement('td'); td.colSpan = 4; td.textContent = 'Ninguém online.'; tr.appendChild(td); ob.appendChild(tr); } for (const p of online) { const tr = document.createElement('tr'); for (const v of [p.name, p.cls, `${p.resets || p.mr ? `${fmtRes(p.resets, p.mr)} · ` : ''}${p.level}`, p.map]) { const td = document.createElement('td'); td.textContent = String(v); tr.appendChild(td); } ob.appendChild(tr); } }).catch(() => { /* sem conexão */ });
  const b = $('#rankb'); b.replaceChildren(); try { const { ranking } = await api('ranking'); ranking.forEach((r: any, n: number) => { const tr = document.createElement('tr'); for (const v of [n + 1, r.name, r.class, fmtRes(r.resets, r.mr), r.ml, r.level]) { const td = document.createElement('td'); td.textContent = String(v); tr.appendChild(td); } b.appendChild(tr); }); } catch { /* sem conexão */ } }
const toggle = (w: string) => $('#w-' + w).style.display === 'block' ? closeWin(w) : openW(w);
document.querySelectorAll<HTMLElement>('[data-w]').forEach(b => b.onclick = () => toggle(b.dataset.w!));
document.querySelectorAll<HTMLElement>('[data-close]').forEach(b => b.onclick = () => closeWin(b.closest('.win')!.id.slice(2)));
/** Compara um item com o que está equipado no mesmo lugar. Sem retorno: a classe não usa o item. */
function cmpItem(i: Pick<ItemInst, 'key' | 'rarity'> & { plus?: number; opts?: string[] }) {
  const d = ITEMS[i.key]; if (!(SLOTS as string[]).includes(d.kind) || !canWield(myCls, d)) return null;
  const inst = { id: '', qty: 1, slot: 0, equip: null, plus: 0, ...i } as ItemInst, cur = items.find(x => x.equip === d.kind);
  const score = (x: ItemInst) => itemStat(x, 'dmg') * 3 + itemStat(x, 'def') * 2 + itemStat(x, 'hp') * .5 + (x.opts?.length ?? 0) * 12 + (ITEMS[x.key].wtier ?? 0) * 300;
  const s = cur ? score(inst) - score(cur) : 1, parts: string[] = [];
  for (const [f, n] of [['dmg', 'Dano'], ['def', 'Defesa'], ['hp', 'Vida']] as const) { const v = itemStat(inst, f) - (cur ? itemStat(cur, f) : 0); if (v) parts.push(`${n} ${v > 0 ? '+' : ''}${v}`); }
  return { arrow: s > 0 ? '▲' : s < 0 ? '▼' : '=', color: s > 0 ? '#6fe38a' : s < 0 ? '#ff7a7a' : '#c9c3d6', text: cur ? (parts.length ? `Comparado ao equipado: ${parts.join(', ')}` : 'Igual ao equipado') : 'Espaço vazio: melhora seu personagem', needLevel: me ? me.level < d.lvl : false };
}
function itemText(i: ItemInst) { const d = ITEMS[i.key], parts = [`${d.name}${i.plus ? ` +${i.plus}` : ''}${i.rarity ? ` (${RARITY[i.rarity].name})` : ''}`]; if (d.kind === 'pack') parts.push('Desmonte na Prensa de Joias para usar'); if (d.pet) parts.push(`Pet · ${petText(d.pet)} · recolhe itens num raio maior`); { const mp = MOUNT_POWER[i.key]; if (mp) parts.push(`Poder: ${mp.name}: ${mp.desc}. A cada ${mp.cd / 1000} s em combate, ${Math.round(mp.mult * mp.pulses * 100)}% do seu ataque${mp.pulses > 1 ? ` em ${mp.pulses} anéis` : ''} até ${mp.r} passos`); } if (d.kind === 'box') parts.push('Clique para abrir: moedas e prêmios aleatórios'); if (d.kind === 'potion') parts.push(d.heal ? `Recupera ${d.heal} de vida` : `Recupera ${d.mana} de mana`); if (d.kind === 'ring' || d.kind === 'amulet') parts.push([d.dmg ? `Ataque +${itemStat(i, 'dmg')}` : `Defesa +${itemStat(i, 'def')}`, `Vida +${itemStat(i, 'hp')}`, `Nível ${d.lvl}`].join(' · ')); if (JEWELS[i.key]) parts.push(`Melhora itens de +${JEWELS[i.key].min} a +${JEWELS[i.key].max - 1} · ${JEWELS[i.key].steps ? `${Math.round(jewelChance(i.key, JEWELS[i.key].min, JEWELS[i.key].chance) * 100)}% a ${Math.round(jewelChance(i.key, JEWELS[i.key].max - 1, JEWELS[i.key].chance) * 100)}% (cai a cada nível)` : `${Math.round(JEWELS[i.key].chance * 100)}%`}${JEWELS[i.key].safe ? ` · falha não tira nível até +${JEWELS[i.key].safe}` : ''}`); const a = itemStat(i, 'dmg'), b = itemStat(i, 'def'), c = itemStat(i, 'hp'); if (a) parts.push(`Dano +${a}`); if (b) parts.push(`Defesa +${b}`); if (c) parts.push(`Vida +${c}`); if (d.heal) parts.push(`Cura ${d.heal}`); if (d.mana) parts.push(`Mana ${d.mana}`); if (d.lvl > 1) parts.push(`Nível ${d.lvl}`); if (!canWield(myCls, d)) parts.push(d.set || d.cls ? `Exclusivo: ${CLASSES[d.cls ?? SETS[d.set!].cls!].name}` : 'Outra classe'); if (d.set) { parts.push(`Set ${SETS[d.set].name} · ${CLASSES[SETS[d.set].cls!]?.name ?? ''}`); if (SETS[d.set].ward) parts.push('Proteção Suprema: cada peça anula 25% do golpe dos monstros do nível 400 (as 4 peças anulam tudo)'); } if (!i.equip) { const cm = cmpItem(i); if (cm) parts.push(cm.text + (cm.needLevel ? ` (requer nível ${d.lvl})` : '')); } if (d.kind === 'wings') { const tw = d.wtier!; parts.push(`+${[12, 22, 35][tw]}% ataque, -${[10, 20, 30][tw]}% dano recebido`); } for (const o of i.opts ?? []) parts.push(EXC_TEXT[o]); return parts.join(' · '); }
function makeCell(i: ItemInst | undefined, click: () => void, label = '') {
  const c = document.createElement('button'); c.className = 'cell'; c.type = 'button';
  if (i) { c.style.borderColor = i.rarity ? RARITY[i.rarity].color : ''; const ic = cv(56, 56); ic.getContext('2d')!.drawImage(hdOf(icon(i.key)), 0, 0); c.appendChild(ic); if (i.qty > 1) { const s = document.createElement('s'); s.textContent = String(i.qty); c.appendChild(s); } if (i.plus) { const u = document.createElement('u'); u.textContent = `+${i.plus}`; u.style.color = glowTier(i.plus) ?? '#fff'; c.appendChild(u); } if (!i.equip) { const cm = cmpItem(i); if (cm) { const a = document.createElement('em'); a.textContent = cm.arrow; a.style.color = cm.needLevel && cm.arrow === '▲' ? '#f0cf65' : cm.color; c.appendChild(a); } } c.title = itemText(i); c.onclick = click; const info = $('#invinfo'); if (!touch) { c.onpointerenter = () => { info.dataset.hover = '1'; info.textContent = itemText(i); }; c.onpointerleave = () => { delete info.dataset.hover; info.textContent = `Moedas: ${(me?.gold ?? 0).toLocaleString('pt-BR')}`; }; } }
  else { c.textContent = label; c.onclick = click; } // espaço vazio também recebe toque (destino ao mover item)
  return c;
}
R3.onIconsReady(() => { if ($('#w-inv').style.display === 'block') renderInv(); if (shop) { shopKey = ''; renderShop(); } });
function renderInv() {
  const gear = $('#gear'), grid = $('#grid'); gear.replaceChildren(); grid.replaceChildren();
  if (selItem && !items.some(x => x.id === selItem)) selItem = null; for (const id of [...trashSel]) if (!items.some(x => x.id === id && !x.equip)) trashSel.delete(id);
  for (const s of SLOTS) { const i = items.find(x => x.equip === s); const gc = makeCell(i, () => { if (jewelSlot >= 0 && i) { send({ t: 'up', j: jewelSlot, item: i.id }); jewelSlot = -1; renderInv(); return; } if (trashMode || !i) return; if (touch && selItem !== i.id) { selItem = i.id; renderInv(); return; } selItem = null; send({ t: 'ue', eq: s }); }, SLOT_NAMES[s]); if (i && i.id === selItem) gc.classList.add('isel'); gear.appendChild(gc); }
  for (let n = 0; n < CONFIG.invSize; n++) { const i = items.find(x => !x.equip && x.slot === n); const cel = makeCell(i, () => { if (dragDone) return; if (moveFrom >= 0) { if (moveFrom !== n) send({ t: 'mi', from: moveFrom, to: n }); moveFrom = -1; selItem = null; renderInv(); return; } if (!i) return; if (trashMode) { if (trashSel.has(i.id)) trashSel.delete(i.id); else trashSel.add(i.id); renderInv(); return; } if (jewelSlot < 0 && touch && selItem !== i.id) { selItem = i.id; renderInv(); return; } selItem = null; if (JEWELS[i.key]) { jewelSlot = jewelSlot === n ? -1 : n; renderInv(); return; } if (jewelSlot >= 0) { send({ t: 'up', j: jewelSlot, item: i.id }); jewelSlot = -1; renderInv(); return; } if (ITEMS[i.key].kind === 'potion' || ITEMS[i.key].kind === 'box') send({ t: 'u', slot: n }); else if (ITEMS[i.key].kind !== 'material') send({ t: 'e', slot: n }); }); if (i) cel.addEventListener('pointerdown', e => dragToSell(e, i, cel)); cel.dataset.slot = String(n); if (moveFrom === n) cel.classList.add('msel'); if (n === jewelSlot) cel.classList.add('jsel'); if (i && i.id === selItem) cel.classList.add('isel'); if (i && trashSel.has(i.id)) cel.classList.add('tsel'); grid.appendChild(cel); }
  renderItemPanel();
  if (jewelSlot >= 0 && !$('#invinfo').dataset.hover) $('#invinfo').textContent = 'Joia selecionada: clique no item que quer melhorar.';
  grid.classList.toggle('trash', trashMode); $('#trash').classList.toggle('on', trashMode); if (trashMode && !$('#invinfo').dataset.hover) $('#invinfo').textContent = 'Modo descarte: toque nos itens para marcar (pode marcar vários) e depois em Apagar marcados. Toque de novo para desmarcar.';
}
/** Itens que pedem confirmação antes de descartar. */
let selItem: string | null = null, moveFrom = -1; const trashSel = new Set<string>();
/** Painel do item tocado (celular/tablet) e barra do descarte em grupo. */
function renderItemPanel() {
  let pn = document.getElementById('itemd'); if (!pn) { pn = document.createElement('div'); pn.id = 'itemd'; $('#grid').after(pn); }
  pn.replaceChildren(); pn.className = '';
  const btn = (t: string, f: () => void, cls = '') => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; if (cls) b.className = cls; b.onclick = e => { e.stopPropagation(); f(); }; return b; };
  if (trashMode) {
    const sel = items.filter(i => trashSel.has(i.id) && !i.equip), row = document.createElement('div'); row.className = 'trow'; pn.className = 'trashbar';
    const t = document.createElement('span'); t.textContent = sel.length ? `${sel.length} marcado(s)` : 'Nenhum item marcado'; row.append(t);
    row.append(btn('Marcar comuns', () => { for (const i of items.filter(junk)) trashSel.add(i.id); renderInv(); }), btn('Limpar', () => { trashSel.clear(); renderInv(); }),
      btn(`🗑 Apagar marcados${sel.length ? ` (${sel.length})` : ''}`, () => { if (!sel.length) return; const v = sel.filter(valuable); if (!confirm(`Apagar ${sel.length} item(ns)? Não dá para desfazer.${v.length ? `\n\nAtenção, ${v.length} deles parecem valiosos: ${v.map(i => itemText(i).split(' · ')[0]).join(', ')}` : ''}`)) return; send({ t: 'xa', slots: sel.map(i => i.slot) }); trashSel.clear(); }, 'danger'));
    pn.append(row); return;
  }
  if (moveFrom >= 0) { const row = document.createElement('div'); row.className = 'trow'; pn.className = 'itemd'; const t = document.createElement('span'); t.textContent = '↔ Toque no espaço para onde quer levar o item (se tiver outro item lá, eles trocam de lugar).'; row.append(t, btn('Cancelar', () => { moveFrom = -1; renderInv(); })); pn.append(row); return; }
  const i = selItem ? items.find(x => x.id === selItem) : undefined; if (!i) return; const d = ITEMS[i.key];
  pn.className = 'itemd'; const parts = itemText(i).split(' · '), h = document.createElement('b'); h.textContent = parts[0]; h.style.color = i.rarity ? RARITY[i.rarity].color : d.set ? '#ffd76a' : '#f4efe2'; pn.append(h);
  const body = document.createElement('div'); body.className = 'idesc'; for (const l of parts.slice(1)) { const r = document.createElement('div'); r.textContent = l; body.append(r); }
  const cm = !i.equip ? cmpItem(i) : null; if (cm) { const r = document.createElement('div'); r.textContent = `${cm.arrow} ${cm.text}`; r.style.color = cm.color; body.append(r); if (cm.needLevel) { const q = document.createElement('div'); q.textContent = `Requer nível ${d.lvl}`; q.style.color = '#ff9b8e'; body.append(q); } }
  pn.append(body); const row = document.createElement('div'); row.className = 'trow';
  if (i.equip) row.append(btn('Desequipar', () => { selItem = null; send({ t: 'ue', eq: i.equip }); }));
  else if (JEWELS[i.key]) row.append(btn('Usar joia: escolher item', () => { selItem = null; jewelSlot = i.slot; renderInv(); }));
  else if (d.kind === 'potion' || d.kind === 'box') row.append(btn(d.kind === 'box' ? 'Abrir' : 'Usar', () => send({ t: 'u', slot: i.slot })));
  else if (d.kind !== 'material' && d.kind !== 'pack') row.append(btn('Equipar', () => { selItem = null; send({ t: 'e', slot: i.slot }); }));
  if (!i.equip) row.append(btn('↔ Mover', () => { moveFrom = i.slot; selItem = null; renderInv(); }));
  if (!i.equip) row.append(btn('🗑 Descartar', () => { if (!valuable(i) || confirm(`Descartar ${parts[0]}? Não dá para desfazer.`)) { selItem = null; send({ t: 'x', slot: i.slot }); } }, 'danger'));
  row.append(btn('Fechar', () => { selItem = null; renderInv(); })); pn.append(row);
}
const valuable = (i: ItemInst) => { const d = ITEMS[i.key]; return i.rarity > 0 || (i.plus ?? 0) > 0 || !!d.set || !!i.opts?.length || ['jewel', 'pack', 'box', 'wings', 'pet', 'ring', 'amulet'].includes(d.kind) || d.price >= 50000 || i.qty > 1; };
/** Equipamento comum sem valor: sem raridade, sem +, fora de set e sem opções. */
const junk = (i: ItemInst) => { const d = ITEMS[i.key]; return !i.equip && ['weapon', 'helm', 'armor', 'pants', 'boots'].includes(d.kind) && !i.rarity && !(i.plus ?? 0) && !d.set && !i.opts?.length; };
function renderChar() {
  if (!me) return; const P = $('#charp'), m = me, st = (k: 'str' | 'agi' | 'vit' | 'ene', n: string) => `<div class="stat"><span>${n}</span><span>${m[k]}${m.points ? `<button data-s="${k}">+1</button>` : ''}</span></div>`;
  P.innerHTML = `<div class="stat"><b>${esc(myName)}</b><span>${myCls.name} · Nível ${m.level}</span></div><div class="stat"><span>Experiência</span><span>${m.xp} / ${m.xpNext}</span></div><div class="stat" style="color:var(--gold)"><span>Pontos livres</span><span>${m.points}</span></div>${st('str', 'Força')}${st('agi', 'Agilidade')}${st('vit', 'Vitalidade')}${st('ene', 'Energia')}<div class="stat"><span>Ataque</span><span>${m.atk}</span></div><div class="stat"><span>Defesa</span><span>${m.def}</span></div>${m.mr ? `<div class="stat" style="color:var(--gold)"><span>Master Resets</span><span>${m.mr}</span></div>` : ''}<div class="stat" style="color:var(--gold)"><span>Resets</span><span>${m.resets}</span></div><div class="stat" style="color:var(--gold)"><span>Master Level (pontos: ${m.mpts})</span><span>${m.ml}</span></div>${Object.entries(MASTER_NODES).map(([k, n]) => `<div class="stat"><span>${n}</span><span>${m.mtree[k] ?? 0}/${MASTER_NODE_MAX}${m.mpts && (m.mtree[k] ?? 0) < MASTER_NODE_MAX ? `<button data-mt="${k}">+1</button>` : ''}</span></div>`).join('')}${Object.entries(setCounts(items)).map(([k, n]) => `<div class="stat" style="color:${SETS[k].trim}"><span>${esc(SETS[k].name)} (${n}/4)</span><span>${setBonus(k, n)}</span></div>`).join('')}`;
  P.querySelectorAll<HTMLElement>('[data-s]').forEach(b => b.onclick = () => send({ t: 'st', s: b.dataset.s, n: 1 }));
  P.querySelectorAll<HTMLElement>('[data-mt]').forEach(b => b.onclick = () => send({ t: 'mt', k: b.dataset.mt }));
}
const setBonus = (k: string, n: number) => { const b = SETS[k].bonus, o: string[] = []; if (n >= 2) o.push(`+${b.def} def`); if (n >= 3) o.push(`+${b.hp} vida`); if (n >= 4) o.push(`+${Math.round(b.atk * 100)}% atq`); return o.join(' · ') || 'sem bônus'; };
/** Lojas onde dá para vender (as que mostram "Vender da bolsa"). */
const canSellHere = () => !!shop && !['reset', 'chest', 'press', 'wings', 'missoes', 'guild', 'arena'].includes(shop.shop!) && $('#w-shop').style.display === 'block';
/** Vende a pilha inteira, com confirmação. */
function sellAll(i: ItemInst) {
  if (!canSellHere()) return log('Abra uma loja (fale com um vendedor) para vender.', 'sys');
  const total = sellPrice(i) * i.qty, name = `${i.qty > 1 ? `${i.qty}x ` : ''}${ITEMS[i.key].name}${i.rarity ? ` (${RARITY[i.rarity].name})` : ''}`;
  if (confirm(`Vender ${name} por ${total.toLocaleString('pt-BR')} moedas?`)) send({ t: 'se', npc: shop!.id, slot: i.slot, all: true });
}
/** Arrastar um item da bolsa até a janela da loja vende a pilha inteira (com confirmação). Funciona com mouse e com o dedo. */
let dragDone = false;
function dragToSell(e: PointerEvent, i: ItemInst, cel: HTMLElement) {
  if (e.button > 0 || trashMode || jewelSlot >= 0) return; const sell = canSellHere();
  const sx = e.clientX, sy = e.clientY; let ghost: HTMLElement | null = null; dragDone = false;
  const move = (ev: PointerEvent) => {
    if (!ghost && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 10) { ghost = cel.cloneNode(true) as HTMLElement; ghost.style.cssText = 'position:fixed;z-index:999;pointer-events:none;opacity:.85;width:48px;height:48px;transform:translate(-50%,-50%)'; document.body.appendChild(ghost); if (sell) $('#w-shop').classList.add('dropok'); }
    if (ghost) { ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px'; ev.preventDefault(); }
  };
  const up = (ev: PointerEvent) => {
    removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); $('#w-shop').classList.remove('dropok');
    if (!ghost) return; ghost.remove(); dragDone = true; setTimeout(() => { dragDone = false; }, 50);
    if (ev.type !== 'pointerup') return; const at = document.elementFromPoint(ev.clientX, ev.clientY);
    if (sell && at?.closest('#w-shop')) { sellAll(i); return; }
    const to = at?.closest<HTMLElement>('#grid .cell')?.dataset.slot; if (to != null && !i.equip && Number(to) !== i.slot) send({ t: 'mi', from: i.slot, to: Number(to) });
  };
  addEventListener('pointermove', move, { passive: false }); addEventListener('pointerup', up); addEventListener('pointercancel', up);
}
/** Rastreador da missão no canto da tela. */
function updateQuest() {
  const el = $('#qtrack'), q = me?.quest ? quests()[me.quest.id] : null; if (!q) { el.style.display = 'none'; return; }
  const have = Math.min(me!.quest!.have, q.need), done = have >= q.need; el.style.display = 'block'; el.classList.toggle('done', done);
  el.textContent = done ? `✔ ${q.name}: volte à Capitã Lyra` : `📜 ${q.name}: ${have}/${q.need}`;
}
/** Barra grande de vida do chefe mais próximo (estilo MU). */
let bossShown = 0;
function updateBoss(a: Ent) {
  let best: Ent | null = null, bd = 16; for (const e of ents.values()) if (e.k === 'm' && e.info?.mob && MOBS[e.info.mob]?.boss) { const d = Math.hypot(e.x - a.x, e.y - a.y); if (d < bd) { bd = d; best = e; } }
  const bar = $('#bossbar'); if (!best) { if (bossShown) { bar.style.display = 'none'; document.body.classList.remove('boss'); bossShown = 0; } return; }
  if (bossShown !== best.id) { bossShown = best.id; bar.style.display = 'block'; document.body.classList.add('boss'); bar.querySelector('b')!.textContent = `${best.info.wb ? '☠ ' : ''}${MOBS[best.info.mob].name}${best.info.wb ? ' Desperto' : ''} · Nv ${MOBS[best.info.mob].level}`; sfx('roar'); }
  bar.querySelector<HTMLElement>('i')!.style.width = `${best.hp ?? 100}%`;
}
function renderShop() {
  if (!shop || !me) return; const sk = `${you}|${shop.id}|${me.level}|${me.gold}|${JSON.stringify(items)}|${JSON.stringify(chest)}`; if (sk === shopKey) return; shopKey = sk; $('#shopt').textContent = shop.name; const L = $('#shopl'), npc = shop; L.replaceChildren(); $('#w-shop').classList.remove('wide');
  if (npc.shop === 'reset') {
    const info = document.createElement('div'); info.className = 'info'; info.textContent = `O Reset volta o personagem ao nível 1 e zera os atributos, mas concede pontos extras permanentes a cada Reset. Itens, moedas e Master Level continuam. Depois do primeiro Reset, ao chegar no nível máximo a XP passa a subir o Master Level.`; const st = document.createElement('div'); st.className = 'stat'; st.innerHTML = `<span>Resets: ${me.resets}${me.mr ? ` · Master Resets: ${me.mr}` : ''}</span><span>Nível atual: ${me.level}</span>`; const b = document.createElement('button'); b.className = 'main'; b.style.width = '100%'; b.textContent = 'Fazer Reset'; b.onclick = () => { if (confirm('Fazer Reset agora? Seu personagem volta ao nível 1.')) send({ t: 'rs' }); };
    const mi = document.createElement('div'); mi.className = 'info'; mi.style.marginTop = '14px'; const mcost = MR_GOLD * ((me.mr ?? 0) + 1); mi.innerHTML = `<b style="color:var(--gold)">Master Reset</b><br>Com <b>${MR_RESETS} Resets</b> e no nível de Reset, você zera os Resets, volta ao nível 1 e ganha <b>${MR_POINTS.toLocaleString('pt-BR')} pontos permanentes</b> por Master Reset (somados em todos os Resets seguintes). Master Level, itens e moedas restantes continuam. Custo: ${mcost.toLocaleString('pt-BR')} moedas.`; const mb = document.createElement('button'); mb.className = 'main'; mb.style.width = '100%'; mb.textContent = me.resets >= MR_RESETS ? `Fazer Master Reset ${(me.mr ?? 0) + 1}` : `Master Reset (faltam ${MR_RESETS - me.resets} Resets)`; mb.disabled = me.resets < MR_RESETS; mb.onclick = () => { if (confirm('Fazer Master Reset agora? Seus Resets voltam a 0 e o personagem volta ao nível 1.')) send({ t: 'mrs' }); }; L.append(info, st, b, mi, mb); return;
  }
  if (npc.shop === 'missoes') { // Capitã Lyra: missão atual + lista das que combinam com o nível
    const Q = quests(), cur = me.quest ? Q[me.quest.id] : null, row = (html: string) => { const d = document.createElement('div'); d.className = 'info'; d.innerHTML = html; return d; };
    const rw = (q: typeof Q[string]) => `${q.xp.toLocaleString('pt-BR')} XP · ${q.gold.toLocaleString('pt-BR')} moedas · ${q.items.map(([k, n]) => `${n > 1 ? n + 'x ' : ''}${ITEMS[k].name}`).join(', ')}`;
    if (cur) {
      const have = Math.min(me.quest!.have, cur.need), done = have >= cur.need;
      L.append(row(`<b style="color:var(--gold)">Missão atual</b><br>${esc(cur.name)} · ${esc(cur.map)}<div style="height:8px;background:#1a1426;border-radius:4px;margin:6px 0;overflow:hidden"><div style="height:100%;width:${have / cur.need * 100}%;background:${done ? '#7dffb0' : 'var(--gold)'}"></div></div>${have}/${cur.need} · Recompensa: ${rw(cur)}`));
      const b = document.createElement('button'); b.className = 'main'; b.style.width = '100%'; b.textContent = done ? 'Entregar missão' : `Faltam ${cur.need - have}`; b.disabled = !done; b.onclick = () => send({ t: 'qd', npc: npc.id });
      const x = document.createElement('button'); x.style.cssText = 'width:100%;margin-top:6px'; x.textContent = 'Abandonar missão'; x.onclick = () => { if (confirm('Abandonar a missão atual? O progresso será perdido.')) send({ t: 'qx' }); };
      L.append(b, x); return;
    }
    L.append(row('Aceite <b>uma missão por vez</b>. Os abates do seu grupo por perto também contam. Volte aqui para receber a recompensa. As missões podem ser repetidas.'));
    const lv = me.level + (me.resets || me.mr ? 400 : 0), list = Object.values(Q).filter(q => q.lvl <= lv).sort((a, b) => b.lvl - a.lvl).slice(0, 14);
    for (const q of list) { const r = document.createElement('div'); r.className = 'shopitem'; const t = document.createElement('div'); t.innerHTML = `<b>${esc(q.name)}</b>${q.boss ? ' <span style="color:#ff9d3c">★ Chefe</span>' : ''}<br><small>${esc(q.map)} · nível ${q.lvl}+ · ${rw(q)}</small>`; t.style.flex = '1'; const b = document.createElement('button'); b.textContent = 'Aceitar'; b.onclick = () => send({ t: 'qa', npc: npc.id, id: q.id }); r.append(t, b); L.append(r); }
    return;
  }
  if (npc.shop === 'press') { // 0.65: Prensa de Joias em cartões: juntar 10 joias num pacote, ou desmontar um pacote
    $('#w-shop').classList.add('wide'); const count = (k: string) => items.filter(i => i.key === k && !i.equip).reduce((a, i) => a + i.qty, 0), g = document.createElement('div'); g.className = 'sgrid';
    const pc = (k: string, sub: string, label: string, ok: boolean, why: string, act: () => void) => { const c = document.createElement('div'); c.className = 'scard' + (ok ? '' : ' locked'); c.style.setProperty('--rc', ITEMS[k].blade ?? '#8fd0ff'); const ic = cv(84, 84); ic.getContext('2d')!.drawImage(hd3Of(icon(k)), 0, 0); ic.className = 'sic';
      const nm = document.createElement('b'); nm.className = 'snm'; nm.textContent = ITEMS[k].name; const st = document.createElement('div'); st.className = 'sst'; st.textContent = sub; const w = document.createElement('div'); w.className = 'swhy'; w.textContent = ok ? '' : why;
      const row = document.createElement('div'); row.className = 'sbtn'; const bt = document.createElement('button'); bt.className = 'main'; bt.textContent = label; bt.disabled = !ok; bt.onclick = act; row.append(bt); c.append(ic, nm, st, w, row); return c; };
    for (const k of Object.keys(JEWEL_PACKS)) { const pk = JEWEL_PACKS[k], n = count(k); g.append(pc(k, `Você tem ${n}/10 · vira ${ITEMS[pk].name}`, 'Juntar 10', n >= 10, `Faltam ${10 - n}`, () => send({ t: 'pj', key: k })));
      for (const it of items.filter(i => i.key === pk && !i.equip)) g.append(pc(pk, 'Volta a ser 10 joias', 'Desmontar', true, '', () => send({ t: 'uj', slot: it.slot }))); }
    L.append(g); return;
  }
  if (npc.shop === 'chest') {
    const section = (title: string, cap: string, list: ItemInst[], act: (i: ItemInst) => void, base: number) => { const h = document.createElement('h4'); h.className = 'shoph'; h.textContent = `${title} (${list.length}/${CONFIG.invSize}) ${cap}`; const gr = document.createElement('div'); gr.className = 'grid'; for (let n = 0; n < CONFIG.invSize; n++) { const it = list.find(x => x.slot === base + n); gr.appendChild(makeCell(it, () => { if (it) act(it); })); } L.append(h, gr); };
    section('Baú', '· clique para retirar', chest, i => send({ t: 'wd', slot: i.slot }), 1000); section('Bolsa', '· clique para guardar', items.filter(i => !i.equip), i => send({ t: 'dep', slot: i.slot }), 0); return;
  }
  if (npc.shop === 'arena') {
    const now = Date.now(), a = arenaAt(now), nx = nextArena(now), t = arenaFor(me?.level ?? 0), tickets = items.filter(i => i.key === 'arena_ticket').reduce((n, i) => n + i.qty, 0), hm = (ms: number) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const info = document.createElement('div'); info.className = 'info';
    info.innerHTML = `<b style="display:block;font-size:15px;margin-bottom:4px;color:#ff8a6a">⚔ Arena dos Demônios</b><small>Toda hora: entrada do minuto 25 ao 30, batalha de 10 minutos em 4 ondas. Cada monstro vale pontos; o Campeão da última onda vale 60. Prêmios pelo ranking: XP, moedas, baús e joias.</small>
      <div class="arinfo"><span>Status</span><b>${a.open ? `🟢 Entrada aberta · começa às ${hm(a.start)}` : a.running ? `🔴 Em andamento até ${hm(a.end)}` : `Próxima entrada às ${hm(nx.start - 5 * 60000)} (início ${hm(nx.start)})`}</b>
      <span>Sua arena</span><b>${t ? `${t.name} (nível ${t.min}${t.max < 9999 ? '–' + t.max : '+'})` : 'A partir do nível 15'}</b><span>Seus convites</span><b>${tickets}</b></div>`;
    const row = document.createElement('div'); row.className = 'row'; row.style.flexWrap = 'wrap';
    for (const q of [1, 5]) { const b = document.createElement('button'); b.textContent = `Comprar ${q} convite${q > 1 ? 's' : ''} (${(ARENA_TICKET_PRICE * q).toLocaleString('pt-BR')})`; b.disabled = !me || me.gold < ARENA_TICKET_PRICE * q; b.onclick = () => send({ t: 'arb', n: q }); row.appendChild(b); }
    const go = document.createElement('button'); go.className = 'main'; go.textContent = a.open ? 'Entrar na Arena' : 'Entrada fechada agora'; go.disabled = !a.open || !t || !tickets; go.onclick = () => { send({ t: 'are' }); closeWin('shop'); }; go.style.width = '100%';
    L.append(info, row, go); return;
  }
  if (npc.shop === 'guild') {
    const info = document.createElement('div'); info.className = 'info';
    if (guild) { info.innerHTML = `Você é ${esc(GUILD_RANKS[guild.m.find(x => x.id === guild!.me)?.rank ?? 0])} da guilda <b style="color:${GUILD_COLORS[guild.color]}">«${esc(guild.tag)}» ${esc(guild.name)}</b>.`; const b = document.createElement('button'); b.className = 'main'; b.textContent = 'Abrir a guilda'; b.onclick = () => { closeWin('shop'); openW('guild'); }; L.append(info, b); return; }
    const ok = !!me && (me.level >= GUILD_LVL || me.resets > 0 || me.mr > 0);
    info.innerHTML = `<b style="display:block;font-size:15px;margin-bottom:3px">Fundar uma guilda</b><small>Custa ${GUILD_GOLD.toLocaleString('pt-BR')} moedas · nível ${GUILD_LVL} ou ter reset · até ${GUILD_MAX} membros.<br>Membros caçando no mesmo mapa ganham +${GUILD_XP * 100}% de XP por colega (até +${GUILD_XP * GUILD_XP_MAX * 100}%).</small>`;
    const f = document.createElement('form'); f.className = 'gform'; f.innerHTML = `<input name="n" maxlength="16" placeholder="Nome (3 a 16)" autocomplete="off"><input name="t" maxlength="4" placeholder="Sigla" autocomplete="off" style="text-transform:uppercase"><div class="gcols">${GUILD_COLORS.map((c, i) => `<label><input type="radio" name="c" value="${i}"${i ? '' : ' checked'}><i style="background:${c}"></i></label>`).join('')}</div><button class="main"${ok ? '' : ' disabled'}>${ok ? 'Fundar guilda' : `Requer nível ${GUILD_LVL}`}</button>`;
    f.onsubmit = e => { e.preventDefault(); const d = new FormData(f); send({ t: 'gc', name: d.get('n'), tag: d.get('t'), color: +(d.get('c') ?? 0) }); };
    L.append(info, f); return;
  }
  if (npc.shop === 'wings') { // 0.65: asas e pets em cartões de criação, com os materiais e o que falta
    $('#w-shop').classList.add('wide'); const count = (k: string) => items.filter(i => i.key === k && !i.equip).reduce((a, i) => a + i.qty, 0), m0 = me;
    const craft = (key: string, gold: number, need: [string, number][], extra: string, act: () => void) => { const d = ITEMS[key], c = document.createElement('div'); c.className = 'scard'; c.style.setProperty('--rc', d.blade ?? '#5b4e7c');
      const ic = cv(84, 84); ic.getContext('2d')!.drawImage(hd3Of(icon(key)), 0, 0); ic.className = 'sic'; const nm = document.createElement('b'); nm.className = 'snm'; nm.textContent = d.name; nm.style.color = d.blade ?? '#f4efe2';
      const st = document.createElement('div'); st.className = 'sst'; st.innerHTML = `Nível ${d.lvl}${extra ? `<br>${esc(extra)}` : ''}`; const mt = document.createElement('div'); mt.className = 'smats';
      for (const [k, q] of need) { const h = count(k), r = document.createElement('div'); r.className = h >= q ? 'ok' : ''; const mi = cv(28, 28); mi.getContext('2d')!.drawImage(icon(k), 0, 0); r.append(mi, document.createTextNode(`${ITEMS[k].name} ${Math.min(h, q)}/${q}`)); mt.append(r); }
      const pr = document.createElement('div'); pr.className = 'spr'; pr.innerHTML = `<i class="coin"></i>${gold.toLocaleString('pt-BR')}`; const lockLv = m0.level < d.lvl, poor = m0.gold < gold, miss = need.some(([k, q]) => count(k) < q); if (lockLv || poor || miss) c.classList.add('locked');
      const why = document.createElement('div'); why.className = 'swhy'; why.textContent = lockLv ? `Precisa do nível ${d.lvl}` : miss ? 'Faltam materiais' : poor ? `Faltam ${(gold - m0.gold).toLocaleString('pt-BR')} moedas` : '';
      const row = document.createElement('div'); row.className = 'sbtn'; const bt = document.createElement('button'); bt.className = 'main'; bt.textContent = 'Criar'; bt.disabled = lockLv || poor || miss; bt.onclick = act; row.append(bt); c.append(ic, nm, st, mt, pr, why, row); return c; };
    const h1 = document.createElement('h4'); h1.className = 'shoph'; h1.textContent = 'Asas · cada nível pede a asa anterior'; const g1 = document.createElement('div'); g1.className = 'sgrid';
    WING_RECIPES.forEach((rc, t) => { const key = `wing_${myCls.key}_${t}`, need: [string, number][] = [...(t > 0 ? [[`wing_${myCls.key}_${t - 1}`, 1] as [string, number]] : []), ...rc.mats]; g1.append(craft(key, rc.gold, need, '', () => send({ t: 'cw', tier: t }))); });
    const h2 = document.createElement('h4'); h2.className = 'shoph'; h2.textContent = 'Pets · seguem você, dão bônus e recolhem itens por perto'; const g2 = document.createElement('div'); g2.className = 'sgrid';
    for (const [key, rc] of Object.entries(PET_RECIPES)) g2.append(craft(key, rc.gold, rc.mats, petText(ITEMS[key].pet!) + (MOUNT_POWER[key] ? ` · Poder: ${MOUNT_POWER[key].name}` : ''), () => send({ t: 'cp', key })));
    const h = document.createElement('div'); h.className = 'info'; h.style.marginTop = '10px'; h.textContent = 'Pluma Gélida: Hrímara e Colossos de Granizo. Coração de Magma: Infernal Dominion. Escama Ancestral: Ignarok e mundos altos. Pena do Caos: monstros dos 8 mundos novos (chefes sempre soltam). Cristal do Vazio: mundos a partir do nível 210 (Necrópole em diante) e seus chefes.';
    L.append(h1, g1, h2, g2, h); return;
  }
  // ---------- 0.65: lojas em grade de cartões ----------
  $('#w-shop').classList.add('wide'); const shopMe = me;
  const fmt = (n: number) => n.toLocaleString('pt-BR'), el = (tag: string, cls = '', html = '') => { const x = document.createElement(tag); if (cls) x.className = cls; if (html) x.innerHTML = html; return x; };
  const bigIcon = (k: string) => { const c = cv(84, 84); c.getContext('2d')!.drawImage(hd3Of(icon(k)), 0, 0); c.className = 'sic'; return c; };
  const freeSlots = CONFIG.invSize - items.filter(i => !i.equip).length, owned = (k: string) => items.some(i => i.key === k) || chest.some(i => i.key === k);
  const stats = (k: string) => { const d = ITEMS[k], inst = { key: k, rarity: 0, plus: 0, opts: [], id: '', qty: 1, slot: 0, equip: null } as unknown as ItemInst, out: string[] = [];
    if (d.lvl) out.push(`Nível ${d.lvl}`); const dm = itemStat(inst, 'dmg'), df = itemStat(inst, 'def'), hp = itemStat(inst, 'hp'); if (dm) out.push(`Dano +${dm}`); if (df) out.push(`Defesa +${df}`); if (hp) out.push(`Vida +${hp}`);
    if (d.kind === 'potion') out.push(d.heal ? `Recupera ${fmt(d.heal)} de vida` : `Recupera ${fmt(d.mana ?? 0)} de mana`);
    if (!dm && !df && !hp && d.kind !== 'potion') { const t = itemText(inst).split(' · ').slice(1, 2)[0]; if (t) out.push(t); } return out; };
  const card = (k: string, buy: (q: number) => void, priceMul = 1) => { const me = shopMe;
    const d = ITEMS[k], price = d.price * priceMul, lockLv = d.kind === 'weapon' && me.level < d.lvl, warnLv = !lockLv && !!d.lvl && me.level < d.lvl && (SLOTS as string[]).includes(d.kind), poor = me.gold < price;
    const c = el('div', 'scard' + (lockLv || poor ? ' locked' : '')); c.style.setProperty('--rc', d.set ? SETS[d.set].trim : d.blade ?? '#5b4e7c'); c.title = itemText({ key: k, rarity: 0, plus: 0, opts: [], id: '', qty: 1, slot: 0, equip: null } as unknown as ItemInst);
    c.append(bigIcon(k), el('b', 'snm', esc(d.name)), el('div', 'sst', stats(k).map(esc).join('<br>')));
    const cm = cmpItem({ key: k, rarity: 0 }); if (cm) { const x = el('div', 'scmp', `${cm.arrow} ${esc(cm.text.replace('Comparado ao equipado: ', ''))}`); x.style.color = cm.color; c.append(x); }
    c.append(el('div', 'spr', `<i class="coin"></i>${fmt(price)}`));
    if (lockLv) c.append(el('div', 'swhy', `Precisa do nível ${d.lvl}`)); else if (poor) c.append(el('div', 'swhy', `Faltam ${fmt(price - me.gold)} moedas`)); else if (warnLv) c.append(el('div', 'swhy warn', `Usa a partir do nível ${d.lvl}`));
    const row = el('div', 'sbtn');
    if (d.kind === 'potion' || isStack(d)) for (const q of [1, 10, 100]) { const bb = el('button', q === 1 ? 'main' : '', q === 1 ? 'Comprar' : `×${q}`) as HTMLButtonElement; bb.title = `${q} por ${fmt(price * q)} moedas`; bb.disabled = me.gold < price * q; bb.onclick = () => buy(q); row.append(bb); }
    else { const bb = el('button', 'main', 'Comprar') as HTMLButtonElement; bb.disabled = lockLv || poor || freeSlots < 1; if (freeSlots < 1) bb.title = 'Bolsa cheia'; bb.onclick = () => buy(1); row.append(bb); }
    c.append(row); return c; };
  const list = SHOPS[npc.shop!].filter(x => (!ITEMS[x].set && ITEMS[x].kind !== 'wings' && ITEMS[x].kind !== 'weapon') || canWield(myCls, ITEMS[x]));
  const KIND: Record<string, string> = { potion: 'Poções', jewel: 'Joias', box: 'Caixas', material: 'Materiais', ring: 'Acessórios', amulet: 'Acessórios', pack: 'Pacotes', wings: 'Asas', pet: 'Pets', helm: 'Peças', armor: 'Peças', pants: 'Peças', boots: 'Peças' };
  const catOf = (k: string) => { const d = ITEMS[k]; return d.set ? 'Sets' : d.kind === 'weapon' ? WTYPE_NAME[d.wtype!] : KIND[d.kind] ?? 'Outros'; };
  const cats = [...new Set(list.map(catOf)), 'Vender']; let tab = shopTab[npc.id]; if (!tab || !cats.includes(tab)) tab = shopTab[npc.id] = cats[0];
  if (cats.length > 1) { const bar = el('div', 'stabs'); for (const c of cats) { const bt = el('button', c === tab ? 'on' : '', esc(c)); bt.onclick = () => { shopTab[npc.id] = c; shopKey = ''; renderShop(); }; bar.append(bt); } L.append(bar); }
  L.append(el('div', 'sgold', `Suas moedas: <i class="coin"></i><b>${fmt(me.gold)}</b> · bolsa: ${freeSlots} espaços livres`));
  if (tab === 'Sets') { // cartão de cada set: retrato 3D vestindo o set, bônus legíveis e as 4 peças
    const setKeys = [...new Set(list.filter(k => ITEMS[k].set).map(k => ITEMS[k].set!))];
    for (const sk of setKeys) { const S = SETS[sk], pieces = SET_PIECES.map(p => `${S.key}_${p}`).filter(k => ITEMS[k] && list.includes(k)), have = SET_PIECES.filter(p => items.some(i => i.key === `${S.key}_${p}` && i.equip)).length;
      const box = el('div', 'sset'); box.style.setProperty('--rc', S.trim); const left = el('div', 'sportrait');
      const look = lookFromGear(myCls.name, HAIR_COLORS[myLook.hc], myLook.hs, { ...Object.fromEntries(SET_PIECES.map(p => [p, `${S.key}_${p}`])), weapon: myCls.weapon }), pr = R3.portrait(`set:${S.key}:${myCls.key}:${myLook.hc}:${myLook.hs}`, look);
      if (pr) { const c = cv(192, 192); c.getContext('2d')!.drawImage(pr, 0, 0); left.append(c); } else { const c = cv(FRAME_W * 2, FRAME_H * 2); c.getContext('2d')!.drawImage(hdOf(heroSprites(look)[0][0]), 0, 0); c.classList.add('px'); left.append(c); }
      const right = el('div', 'sinfo'); right.append(el('b', 'snm', `Set ${esc(S.name)}`), el('div', 'sst', `${esc(CLASSES[S.cls!]?.name ?? '')} · Nível ${S.lvl}${me.level < S.lvl ? ` <span class="warn">(você tem ${me.level})</span>` : ''}`));
      const bon = el('div', 'sbonus'); for (const [n, t] of [[2, `+${S.bonus.def} defesa`], [3, `+${S.bonus.hp} vida`], [4, `+${Math.round(S.bonus.atk * 100)}% ataque`]] as [number, string][]) bon.append(el('div', have >= n ? 'on' : '', `<i>${n} peças</i> ${t}`)); if (S.ward) bon.append(el('div', '', '<i>cada peça</i> -25% do golpe dos monstros do nível 400')); right.append(bon);
      const pg = el('div', 'sgrid small'); for (const k of pieces) pg.append(card(k, q => send({ t: 'b', npc: npc.id, key: k, qty: q }))); right.append(pg);
      const miss = pieces.filter(k => !owned(k)), total = miss.reduce((a2, k) => a2 + ITEMS[k].price, 0), all = el('button', 'main sall', miss.length ? `Comprar o set inteiro · <i class="coin"></i>${fmt(total)}${miss.length < pieces.length ? ` (faltam ${miss.length} peças)` : ''}` : 'Você já tem todas as peças') as HTMLButtonElement;
      all.disabled = !miss.length || me.gold < total || freeSlots < miss.length; if (freeSlots < miss.length) all.title = 'Bolsa sem espaço para todas as peças'; all.onclick = () => { for (const k of miss) send({ t: 'b', npc: npc.id, key: k, qty: 1 }); };
      right.append(all); box.append(left, right); L.append(box); }
  } else if (tab === 'Vender') {
    const bag = items.filter(i => !i.equip).sort((x, y) => x.slot - y.slot); if (!bag.length) L.append(el('div', 'info', 'Sua bolsa está vazia.'));
    const g = el('div', 'sgrid'); for (const i of bag) { const c = el('div', 'scard'); c.dataset.sell = i.key; c.style.setProperty('--rc', RARITY[i.rarity].color); c.title = itemText(i); const nm = el('b', 'snm', `${esc(ITEMS[i.key].name)}${i.plus ? ` +${i.plus}` : ''}${i.qty > 1 ? ` ×${i.qty}` : ''}`); nm.style.color = RARITY[i.rarity].color;
      c.append(bigIcon(i.key), nm, el('div', 'spr', `<i class="coin"></i>${fmt(sellPrice(i))}`)); const row = el('div', 'sbtn'), bb = el('button', 'main', 'Vender'); bb.onclick = () => { if (i.rarity && !confirm(`Vender ${ITEMS[i.key].name} (${RARITY[i.rarity].name})?`)) return; send({ t: 'se', npc: npc.id, slot: i.slot }); }; row.append(bb);
      if (i.qty > 1) { const ba = el('button', '', 'Vender tudo'); ba.onclick = () => sellAll(i); row.append(ba); } c.append(row); g.append(c); } L.append(g);
  } else { const g = el('div', 'sgrid'); for (const k of list.filter(x => catOf(x) === tab)) g.append(card(k, q => send({ t: 'b', npc: npc.id, key: k, qty: q }))); L.append(g); }
}
let miniBase: Cv | null = null;
const TILE_COL = ['#4c8a3f', '#a29a8b', '#2f74b5', '#e4edf6', '#a6d6ee', '#94734b', '#e8601c', '#3b3236', '#2a4a30', '#45404f', '#e6e2ee', '#7fa3dc', '#14121c', '#d9bc7a'];
function bakeMini() { if (!map) return; miniBase = cv(map.w, map.h); const x = miniBase.getContext('2d')!; for (let j = 0; j < map.h; j++) for (let i = 0; i < map.w; i++) { const sol = map.solid[j * map.w + i], t = map.tiles[j * map.w + i]; x.fillStyle = sol && t !== T.WATER && t !== T.LAVA && t !== T.CLOUD && t !== T.DWALL ? (map.safe ? '#3a5b34' : '#274c48') : TILE_COL[t]; x.fillRect(i, j, 1, 1); } }
function paintMap(c: HTMLCanvasElement, sx: number, sy: number, wv: number, hv: number) {
  if (!map || !miniBase) return; const x = c.getContext('2d')!, k = c.width / wv; x.imageSmoothingEnabled = false; x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.drawImage(miniBase, sx, sy, wv, hv, 0, 0, c.width, c.height);
  const dot = (px: number, py: number, col: string, s = 3) => { x.fillStyle = col; x.fillRect((px - sx) * k - s / 2, (py - sy) * k - s / 2, s, s); };
  for (const p of map.portals) dot(p.x, p.y, '#c78bff', 5); for (const n of map.npcs) dot(n.x, n.y, '#ffe08a');
  for (const e of ents.values()) if (e.k !== 'd') dot(e.x, e.y, e.id === you ? '#fff' : e.k === 'p' ? '#6fdc7e' : '#ff5a5a');
}
function renderMini() { const e = ents.get(you); if (!e || !map) return; const w = Math.min(map.w, 42), h = w * 112 / 146, sx = Math.max(0, Math.min(map.w - w, e.x - w / 2)), sy = Math.max(0, Math.min(map.h - h, e.y - h / 2)); paintMap($<HTMLCanvasElement>('#minimap'), sx, sy, w, h); $('#where').textContent = `${map.name} ${e.x | 0},${e.y | 0}`; }
function renderBig() { if (!map) return; const c = $<HTMLCanvasElement>('#bigmap'); c.width = map.w * 4; c.height = map.h * 4; $('#mapt').firstChild!.textContent = `${map.name} `; paintMap(c, 0, 0, map.w, map.h); const L = $('#moves'); L.replaceChildren(); for (const d of travelList()) { const b = document.createElement('button'), here = d.to === map.id, low = (me?.level ?? 1) < d.lvl || (me?.mr ?? 0) < d.mr; b.textContent = here ? `${d.name} · você está aqui` : d.mr ? `👑 ${d.name} · Nv ${d.lvl} · ${d.mr} Master Resets` : d.lvl >= 400 ? `👑 ${d.name} · Nv ${d.lvl} · muito difícil` : d.lvl ? `${d.name} · Nv ${d.lvl}` : d.name; b.disabled = here || low; if (!b.disabled) b.onclick = () => { send({ t: 'mv', to: d.to }); closeWins(); }; L.append(b); } }

// ---------- entrada ----------
let joy = { x: 0, y: 0 }, lastInput = '';
/** Joystick → 16 direções a toda velocidade (igual no servidor e na previsão local), no máximo ~12 envios por segundo; o "parar" sai na hora. */
let joyQ = { x: 0, y: 0 }, inputTimer = 0, lastInputAt = 0;
function quantJoy() { const l = Math.hypot(joy.x, joy.y); if (l < .18) return { x: 0, y: 0 }; const cy = Math.cos(R3.YAW), sy = Math.sin(R3.YAW), jx = joy.x * cy + joy.y * sy, jy = -joy.x * sy + joy.y * cy; // a câmera é isométrica: 'cima' na tela é a diagonal do mapa
  const a = Math.round(Math.atan2(jy, jx) / (Math.PI / 8)) * (Math.PI / 8); return { x: Math.round(Math.cos(a) * 1000) / 1000, y: Math.round(Math.sin(a) * 1000) / 1000 }; }
function syncInput() { const q = quantJoy(), s = `${q.x},${q.y}`; if (s === lastInput) return; const now = performance.now(), stop = !q.x && !q.y;
  if (!stop && now - lastInputAt < 80) { if (!inputTimer) inputTimer = window.setTimeout(() => { inputTimer = 0; syncInput(); }, 80 - (now - lastInputAt)); return; }
  if (inputTimer) { clearTimeout(inputTimer); inputTimer = 0; } lastInput = s; lastInputAt = now; joyQ = q; send({ t: 'i', x: q.x, y: q.y });
  if (!stop) { target = 0; pendingNpc = null; marker = null; const a = ents.get(you); if (a && !pred) pred = { x: a.x, y: a.y, path: null, stop: 0, tx: 0, ty: 0, hold: 0 }; } }
function nearestMob(r: number) { const a = ents.get(you); if (!a) return null; let b: Ent | null = null, bd = r; for (const e of ents.values()) if (e.k === 'm') { const d = Math.hypot(e.x - a.x, e.y - a.y); if (d < bd) { bd = d; b = e; } } return b; }
function startPred(x: number, y: number, stop = 0) { const a = ents.get(you); if (!a || !map || me?.dead) return; const path = findPath(map, a.x, a.y, x, y); if (path) pred = { x: a.x, y: a.y, path, stop, tx: x, ty: y, hold: performance.now() + 700 }; }
function attack(e: Ent) { target = e.id; send({ t: 'a', id: e.id }); const a = ents.get(you); if (!a) return; if (Math.hypot(a.x - e.x, a.y - e.y) <= myCls.range) { faceTo(a, e.x, e.y); a.atkUntil = performance.now() + 180; pred = null; } else startPred(e.x, e.y, myCls.range - .05); }
/** Barra de habilidades: os 7 espaços guardam o número da habilidade (livro de habilidades, tecla H). */
let slotMap: number[] = [0, 1, 2, 3, 4, 5, 6, 7], slotsAuto = true; // automático até o jogador montar a barra no livro
const slotKey = () => `em_sk_${myCls.key}_${charId}`;
function defaultSlots(): number[] { // utilitárias desbloqueadas primeiro (até 2) e depois os ataques mais fortes
  const lv = me?.level ?? 1, ok = myCls.skills.filter(s => lv >= (s.lvl ?? 1)), util = ok.filter(s => ['buff', 'heal', 'summon', 'teleport'].includes(s.kind)).slice(-2), atk = ok.filter(s => !util.includes(s)).sort((a, b) => b.mult - a.mult);
  const pick = [...atk.slice(0, 7 - util.length), ...util]; for (const s of myCls.skills) if (pick.length < 7 && !pick.includes(s)) pick.push(s);
  return [0, ...pick.slice(0, 7).map(s => s.n)];
}
function loadSlots() { try { const v = JSON.parse(localStorage.getItem(slotKey()) ?? 'null'); if (Array.isArray(v) && v.length === 8 && v.slice(1).every((n: number) => myCls.skills.some(s => s.n === n))) { slotMap = v; slotsAuto = false; return; } } catch { /* */ } slotsAuto = true; slotMap = defaultSlots(); }
function saveSlots() { slotsAuto = false; try { localStorage.setItem(slotKey(), JSON.stringify(slotMap)); } catch { /* */ } }
function drawSkillBar() {
  for (let slot = 1; slot <= 7; slot++) { const s = myCls.skills.find(x => x.n === slotMap[slot]); const btn = $(`[data-sk="${slot}"]`); if (!btn) continue; const b = btn.querySelector('b')!; if (!s) { b.replaceChildren(); continue; }
    b.replaceChildren(skillIconEl(s.kind, s.color ?? (s.kind === 'summon' ? '#a58cff' : '#ffd76a'))); btn.title = `${s.name}${s.lvl ? ` (nível ${s.lvl})` : ''} · ${s.mana} mana`; btn.classList.toggle('lock', (me?.level ?? 1) < (s.lvl ?? 1)); }
}
try { if (localStorage.getItem('em_debug') === '1') (window as any).__npc = (id: string) => { pendingNpc = map?.npcs.find(n => n.id === id) ?? null; }; } catch { /* */ } // só para testes automáticos de tela
let holdAtk = false, holdSkill = false, skillAt = 0, queued: { n: number; until: number } | null = null, warnAt = 0;
function warn(s: string) { const a = ents.get(you), n = performance.now(); if (a && n > warnAt) { warnAt = n + 900; texts.push({ x: a.x, y: a.y - 1.1, s, c: '#ffb0a0', t: 0, big: false }); } }
function skill(n: number, quiet = false) {
  const sk = myCls.skills.find(s => s.n === n), now = performance.now(), a = ents.get(you); if (!sk || !a || !me) return;
  if (me.level < (sk.lvl ?? 1)) { if (!quiet) warn(`Nível ${sk.lvl}`); return; }
  if ((cds[n]?.until ?? 0) > now) return;
  if (me.mp < sk.mana) { warn('Sem mana'); return; }
  if (sk.kind === 'teleport') { // destino: o cursor (computador) ou à frente / perto do alvo (celular)
    let x: number, y: number; const tt = ents.get(target);
    if (!touch) ({ x, y } = toWorld(curX, curY)); else if (tt && tt.k === 'm') { x = tt.x; y = tt.y; } else { const d = [[0, 1], [0, -1], [1, 0], [-1, 0]][a.dir] ?? [0, 1]; x = a.x + d[0] * (sk.range ?? 7); y = a.y + d[1] * (sk.range ?? 7); }
    send({ t: 'k', n, id: 0, x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 }); return;
  }
  if (selfArea(sk) && !(duelWith && target === duelWith)) { // golpes em volta do personagem: se o monstro está longe, anda até ele e solta o golpe ao chegar
    const r = (sk.radius ?? 2.5) - .4, near = [...ents.values()].some(e => e.k === 'm' && e.hp > 0 && Math.hypot(e.x - a.x, e.y - a.y) <= r);
    if (!near) { let tt = ents.get(target); if (!tt || tt.k !== 'm') tt = nearestMob(10) ?? undefined; if (!tt) { if (!quiet) warn('Sem alvo'); return; } queued = { n, until: now + 4000 }; attack(tt); return; }
    send({ t: 'k', n, id: 0 }); return;
  }
  const needs = !['summon', 'buff', 'heal'].includes(sk.kind); let t = ents.get(target);
  if (needs && duelWith && target === duelWith && t) { if (Math.hypot(t.x - a.x, t.y - a.y) > Math.max(sk.range ?? 0, sk.radius ?? 0, 2.5)) { attack(t); return; } send({ t: 'k', n, id: t.id }); return; }
  if (needs && (!t || t.k !== 'm')) { const nm = nearestMob(Math.max(skillReach(sk), 8)); if (!nm) { if (!quiet) warn('Sem alvo'); return; } attack(nm); t = nm; }
  if (needs && t && Math.hypot(t.x - a.x, t.y - a.y) > skillReach(sk) - .2) { queued = { n, until: now + 4000 }; attack(t); return; }
  send({ t: 'k', n, id: t?.id ?? 0 });
}
/** Usa a poção mais adequada: a menor que cubra o que falta; se nenhuma cobrir, a maior que tiver. */
function potion(k: string) {
  const f = k === 'pot_hp' ? 'heal' : 'mana', miss = me ? (f === 'heal' ? me.maxHp - me.hp : me.maxMp - me.mp) : 0;
  const list = items.filter(x => !x.equip && (ITEMS[x.key][f] ?? 0) > 0).sort((a, b) => ITEMS[a.key][f]! - ITEMS[b.key][f]!);
  const i = list.find(x => ITEMS[x.key][f]! >= miss * .8) ?? list[list.length - 1]; if (i) send({ t: 'u', slot: i.slot });
}
const tgtTyping = () => document.activeElement === $('#chati');
addEventListener('keydown', e => {
  if (!running || (e.target as HTMLElement).tagName === 'INPUT' && e.key !== 'Enter' && e.key !== 'Escape') return;
  const k = e.key.toLowerCase();
  if (e.key === 'Enter') { const i = $<HTMLInputElement>('#chati'); if (!tgtTyping()) { e.preventDefault(); i.focus(); } return; }
  if (e.key === 'Escape') { $('#chati').blur(); closeWins(); return; }
  if (e.repeat) return;
  if (k >= '1' && k <= '7' && k.length === 1) selectSkill(+k); else if (k === 'd') keyPlayerMenu(); else if (k === 'q') potion('pot_hp'); else if (k === 'e') potion('pot_mp'); else if (k === 'i') toggle('inv'); else if (k === 'c') toggle('char'); else if (k === 'm') toggle('map'); else if (k === 'k') toggle('ach'); else if (k === 'h') toggle('skills'); else if (k === 'n') { setSound(!soundOn); log(soundOn ? 'Som ligado.' : 'Som desligado.', 'sys'); } else if (k === ' ') { const m = nearestMob(10); if (m) attack(m); }
});
addEventListener('blur', () => { holding = false; joy = { x: 0, y: 0 }; if (running) syncInput(); });
let chan: 'l' | 'g' | 'p' | 'u' = 'l', chatTab = 'all';
const CHAN_NAME: Record<string, string> = { l: 'Local', g: 'Global', p: 'Grupo', u: 'Guilda' };
function setChatTab(t: string) { if (!['all', 'l', 'g', 'p', 'u'].includes(t)) t = 'all'; chatTab = t; const l = $('#log'); l.className = t === 'all' ? '' : `f-${t}`;
  for (const b of document.querySelectorAll<HTMLElement>('#chattabs button')) { b.classList.toggle('on', b.dataset.t === t); if (b.dataset.t === t) b.classList.remove('unread'); }
  if (t !== 'all') { chan = t as typeof chan; $('#chan').textContent = CHAN_NAME[t]; } try { localStorage.setItem('em_chattab', t); } catch { /* */ } l.scrollTop = l.scrollHeight; }
$('#chan').onclick = () => { chan = chan === 'l' ? 'g' : chan === 'g' ? 'p' : chan === 'p' ? 'u' : 'l'; $('#chan').textContent = ({ l: 'Local', g: 'Global', p: 'Grupo', u: 'Guilda' } as Record<string, string>)[chan]; };
$('#inva').onclick = () => { send({ t: inviteKind === 'd' ? 'dua' : inviteKind === 't' ? 'ta' : inviteKind === 'g' ? 'ga' : 'pa' }); $('#invite').style.display = 'none'; };
$('#invd').onclick = () => { send({ t: inviteKind === 'd' ? 'dud' : inviteKind === 't' ? 'td' : inviteKind === 'g' ? 'gx' : 'pd' }); $('#invite').style.display = 'none'; };
$('#pminv').onclick = () => { if (menuFor) send({ t: 'pi', id: menuFor.id }); $('#pmenu').style.display = 'none'; };
$('#pmguild').onclick = () => { if (menuFor) send({ t: 'gi', id: menuFor.id }); $('#pmenu').style.display = 'none'; };
$('#pmduel').onclick = () => { if (menuFor) send({ t: 'dui', id: menuFor.id }); $('#pmenu').style.display = 'none'; };
$('#pmtrade').onclick = () => { if (menuFor) send({ t: 'ti', id: menuFor.id }); $('#pmenu').style.display = 'none'; };
$('#tcancel').onclick = () => send({ t: 'td' });
$('#tok').onclick = () => send({ t: 'tk' });
$<HTMLInputElement>('#tgold').onchange = () => pushOffer();
function pushOffer(ids?: string[]) { if (!trade) return; const v = Math.max(0, Math.floor(+$<HTMLInputElement>('#tgold').value || 0)); send({ t: 'to', ids: ids ?? trade.mine.items.map((i: ItemInst) => i.id), gold: Math.min(v, me?.gold ?? 0) }); }
function renderTrade() {
  const W_ = $('#w-trade'); if (!trade) { W_.style.display = 'none'; return; } W_.style.display = 'block';
  const row = (host: HTMLElement, list: ItemInst[]) => { host.replaceChildren(); for (let n = 0; n < 12; n++) host.appendChild(makeCell(list[n], () => { })); };
  $('#tname').textContent = trade.name; row($('#tmine'), trade.mine.items); row($('#ttheirs'), trade.theirs.items);
  const g = $<HTMLInputElement>('#tgold'); if (document.activeElement !== g) g.value = String(trade.mine.gold); $('#ttg').textContent = `Moedas oferecidas: ${trade.theirs.gold.toLocaleString('pt-BR')}`;
  const st = ['Escolhendo', 'Oferta travada', 'Confirmou'], mine = trade.mine.st, th = trade.theirs.st; $('#tstm').textContent = st[mine]; $('#tstt').textContent = st[th];
  const b = $<HTMLButtonElement>('#tok'); b.textContent = mine === 0 ? 'Travar oferta' : mine === 1 && th >= 1 ? 'Confirmar troca' : 'Aguardando'; b.disabled = !(mine === 0 || (mine === 1 && th >= 1));
  const bag = $('#tbag'); bag.replaceChildren(); const sel = trade.mine.items.map((i: ItemInst) => i.id);
  for (const i of items.filter(x => !x.equip).sort((a, b2) => a.slot - b2.slot)) { if (sel.includes(i.id)) continue; bag.appendChild(makeCell(i, () => pushOffer([...sel, i.id]))); }
  const hostM = $('#tmine'); trade.mine.items.forEach((i: ItemInst, n: number) => { (hostM.children[n] as HTMLElement).onclick = () => pushOffer(sel.filter((x: string) => x !== i.id)); });
}
let pickSlotFor = 0;
function renderSkills() {
  const W = $('#skillp'); if (!W || !me) return; W.replaceChildren();
  const tip = document.createElement('div'); tip.className = 'info'; tip.innerHTML = pickSlotFor ? `<b>Escolha o espaço (1 a 7)</b> para <b>${esc(myCls.skills.find(s => s.n === pickSlotFor)!.name)}</b>.` : `<small>Toque em <b>Usar</b> numa habilidade e depois no número do espaço da barra. No computador, teclas 1 a 7 escolhem a habilidade e o botão direito do mouse usa.</small>`; W.appendChild(tip);
  const bar = document.createElement('div'); bar.className = 'skbar';
  for (let slot = 1; slot <= 7; slot++) { const s = myCls.skills.find(x => x.n === slotMap[slot]), b = document.createElement('button'); b.className = 'skslot' + (pickSlotFor ? ' pick' : ''); b.innerHTML = `<u>${slot}</u>`; if (s) b.appendChild(skillIconEl(s.kind, s.color ?? (s.kind === 'summon' ? '#a58cff' : '#ffd76a'))); b.title = s?.name ?? '';
    b.onclick = () => { if (!pickSlotFor) return; const old = slotMap.indexOf(pickSlotFor); if (old > 0) slotMap[old] = slotMap[slot]; slotMap[slot] = pickSlotFor; pickSlotFor = 0; saveSlots(); drawSkillBar(); renderSkills(); }; bar.appendChild(b); }
  W.appendChild(bar);
  const kindTxt: Record<string, string> = { spin: 'Área ao redor', dash: 'Avanço', splash: 'Explosão no alvo', multi: 'Vários alvos', summon: 'Invocação', curse: 'Maldição', buff: 'Bônus', heal: 'Cura', drain: 'Roubo de vida', spirits: 'Área contínua', cone: 'Leque à frente', chain: 'Corrente', wave: 'Linha reta', meteor: 'Cai do céu', nova: 'Explosão carregada', twister: 'Tornado em linha', teleport: 'Movimento' };
  for (const s of myCls.skills) {
    const lock = me.level < (s.lvl ?? 1), at = slotMap.indexOf(s.n), row = document.createElement('div'); row.className = 'skrow' + (lock ? ' lock' : '') + (pickSlotFor === s.n ? ' sel' : '');
    row.appendChild(skillIconEl(s.kind, s.color ?? (s.kind === 'summon' ? '#a58cff' : '#ffd76a')));
    const tx = document.createElement('div'); tx.className = 'sktx'; tx.innerHTML = `<b>${esc(s.name)}${at > 0 ? ` <span class="sk-n">[${at}]</span>` : ''}</b><small>${esc(s.desc ?? '')}</small><small class="skmeta">${kindTxt[s.kind] ?? s.kind}${s.mult ? ` · dano ×${s.mult}` : ''} · ${s.mana} mana · recarga ${(s.cd / 1000).toLocaleString('pt-BR')} s${lock ? ` · <b style="color:#ff9b8e">nível ${s.lvl}</b>` : ''}</small>`; row.appendChild(tx);
    const b = document.createElement('button'); b.textContent = pickSlotFor === s.n ? 'Cancelar' : 'Usar'; b.disabled = lock; b.onclick = () => { pickSlotFor = pickSlotFor === s.n ? 0 : s.n; renderSkills(); }; row.appendChild(b);
    W.appendChild(row);
  }
  const rs = document.createElement('button'); rs.textContent = 'Organizar automaticamente'; rs.style.marginTop = '8px'; rs.onclick = () => { slotMap = defaultSlots(); try { localStorage.removeItem(slotKey()); } catch { /* */ } slotsAuto = true; drawSkillBar(); renderSkills(); }; W.appendChild(rs);
}
function renderAch() {
  const W = $('#achp'); if (!W) return;
  if (achOff) { W.innerHTML = '<div class="info">As conquistas serão ativadas na próxima atualização do servidor.</div>'; return; }
  if (!achS) { W.innerHTML = '<div class="info">Carregando…</div>'; return; }
  const S = achS, done = S.r.length, total = ACHIEVEMENTS.length; W.replaceChildren();
  if (daily) { // Diário: recompensa de login e missões do dia
    const D = daily, fmt = (n: number) => n >= 1e6 ? (n / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mi' : n.toLocaleString('pt-BR'), itemTxt = (it: [string, number][]) => it.map(([k, q]) => `${q > 1 ? q + 'x ' : ''}${ITEMS[k].name}`).join(', ');
    const h = document.createElement('h4'); h.className = 'shoph'; h.textContent = '📅 Diário · renova à meia-noite (Brasília)'; W.appendChild(h);
    const cal = document.createElement('div'); cal.className = 'dcal';
    D.login.forEach((r: { gold: number; items: [string, number][] }, i: number) => { const day = i + 1, got = D.claimed ? day <= D.streak : day < D.streak, now = !D.claimed && day === D.streak, c = document.createElement('div'); c.className = 'dday' + (got ? ' got' : '') + (now ? ' now' : '') + (day === 7 ? ' big' : ''); c.title = `${fmt(r.gold)} moedas, ${itemTxt(r.items)}`; const ic = cv(56, 56); ic.getContext('2d')!.drawImage(hdOf(icon(r.items[0][0])), 0, 0); c.innerHTML = `<b>Dia ${day}</b>`; c.appendChild(ic); const sm = document.createElement('small'); sm.textContent = got ? '✔' : fmt(r.gold); c.appendChild(sm); cal.appendChild(c); });
    W.appendChild(cal);
    const lr = document.createElement('div'); lr.className = 'drow';
    if (D.claimed) lr.innerHTML = `<span>Recompensa de hoje recebida (dia ${D.streak} de 7). Volte amanhã para continuar a sequência!</span>`;
    else { const r = D.login[D.streak - 1]; lr.innerHTML = `<span><b>Dia ${D.streak} de 7:</b> ${fmt(r.gold)} moedas, ${esc(itemTxt(r.items))}${D.streak === 1 ? '<br><small>Entre todo dia para chegar ao Dia 7 (Baú Mítico). Faltou um dia, volta ao Dia 1.</small>' : ''}</span>`; const b = document.createElement('button'); b.className = 'main'; b.textContent = 'Pegar'; b.onclick = () => send({ t: 'dc' }); lr.appendChild(b); }
    W.appendChild(lr);
    for (const [i, t] of (D.tasks as { name: string; have: number; goal: number; done: boolean; claimed: boolean; gold: number; item: [string, number] }[]).entries()) {
      const row = document.createElement('div'); row.className = 'achrow' + (t.claimed ? ' got' : t.done ? ' ready' : '');
      row.innerHTML = `<div class="achic">${t.claimed ? '✔' : t.done ? '📅' : '◇'}</div><div class="achtx"><b>${esc(t.name)}</b><div class="achbar"><i style="width:${t.have / t.goal * 100}%"></i><span>${t.claimed ? 'Recebida' : `${t.have} / ${t.goal}`}</span></div><small class="achpz">🎁 ${fmt(t.gold)} moedas · ${esc(itemTxt([t.item]))}</small></div>`;
      if (t.done && !t.claimed) { const b = document.createElement('button'); b.className = 'main'; b.textContent = 'Pegar'; b.onclick = () => send({ t: 'dm', i }); row.appendChild(b); }
      W.appendChild(row);
    }
  }
  const head = document.createElement('div'); head.className = 'achhead';
  const titles = ACHIEVEMENTS.filter(a => a.title && S.r.includes(a.id));
  head.innerHTML = `<b>${done}/${total} conquistas</b><div class="achbar"><i style="width:${done / total * 100}%"></i></div>`;
  const sel = document.createElement('select'); sel.innerHTML = `<option value="">Sem título</option>${titles.map(a => `<option value="${a.id}"${S.t === a.id ? ' selected' : ''}>${esc(a.title!)}</option>`).join('')}`; sel.disabled = !titles.length; sel.onchange = () => send({ t: 'acht', id: sel.value });
  const lab = document.createElement('label'); lab.className = 'achtitle'; lab.append('Título acima do nome: ', sel); head.appendChild(lab); W.appendChild(head);
  for (const cat of ACH_CATS) {
    const h = document.createElement('h4'); h.className = 'shoph'; h.textContent = cat; W.appendChild(h);
    for (const a of ACHIEVEMENTS.filter(x => x.cat === cat).sort((x, y) => (S.u.includes(y.id) ? 1 : 0) - (S.u.includes(x.id) ? 1 : 0))) {
      const got = S.r.includes(a.id), ready = S.u.includes(a.id), v = Math.min(a.goal, achV[a.stat] ?? 0), row = document.createElement('div'); row.className = 'achrow' + (got ? ' got' : ready ? ' ready' : '');
      const fmt = (n: number) => n >= 1e6 ? (n / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mi' : n.toLocaleString('pt-BR');
      const prize = [a.gold ? `${fmt(a.gold)} moedas` : '', ...(a.items ?? []).map(([k, q]) => `${q > 1 ? q + 'x ' : ''}${ITEMS[k].name}`), a.title ? `título "${a.title}"` : ''].filter(Boolean).join(' · ');
      row.innerHTML = `<div class="achic">${got ? '✔' : ready ? '🏅' : '◇'}</div><div class="achtx"><b>${esc(a.name)}</b><small>${esc(a.desc)}</small><div class="achbar"><i style="width:${got || ready ? 100 : v / a.goal * 100}%"></i><span>${got || ready ? 'Concluída' : `${fmt(v)} / ${fmt(a.goal)}`}</span></div><small class="achpz">🎁 ${esc(prize)}</small></div>`;
      if (ready) { const b = document.createElement('button'); b.className = 'main'; b.textContent = 'Pegar'; b.onclick = () => send({ t: 'achc', id: a.id }); row.appendChild(b); }
      W.appendChild(row);
    }
  }
}
function renderGuild() {
  const W = $('#guildp'); if (!W) return; W.replaceChildren();
  if (!guild) { W.innerHTML = `<div class="info">Você não está em uma guilda.<br><small>Funde a sua com Bertrand, o Mestre das Guildas (Valoria e Solmira), ou peça a um mestre/assistente para te convidar.</small></div>`; return; }
  const g = guild, myRank = g.m.find(x => x.id === g.me)?.rank ?? 0, a = ents.get(you), near = a ? [...ents.values()].filter(e => e.k === 'p' && e.id !== you && e.info.gt === g.tag).length : 0;
  const h = document.createElement('div'); h.className = 'ghead'; h.innerHTML = `<b style="color:${GUILD_COLORS[g.color]}">«${esc(g.tag)}» ${esc(g.name)}</b><small>${g.m.length}/${GUILD_MAX} membros · você é ${GUILD_RANKS[myRank]} · bônus de XP agora: +${Math.min(GUILD_XP_MAX, near) * GUILD_XP * 100}%</small>`; W.appendChild(h);
  const n = document.createElement('div'); n.className = 'gnote'; n.textContent = g.notice || (myRank ? 'Sem aviso. Escreva um recado para a guilda abaixo.' : 'Sem aviso do mestre.'); W.appendChild(n);
  if (myRank >= 1) { const f = document.createElement('form'); f.className = 'row'; f.innerHTML = `<input maxlength="140" placeholder="Aviso da guilda" style="flex:1"><button>Salvar</button>`; f.onsubmit = e => { e.preventDefault(); send({ t: 'gn', m: f.querySelector('input')!.value }); }; f.querySelector('input')!.value = g.notice; W.appendChild(f); }
  const t = document.createElement('table'); t.className = 'rk'; t.innerHTML = '<thead><tr><th>Nome</th><th>Nível</th><th></th></tr></thead>'; const tb = document.createElement('tbody');
  for (const m of g.m) {
    const tr = document.createElement('tr'); tr.innerHTML = `<td><span class="grk r${m.rank}" title="${GUILD_RANKS[m.rank]}">${['', '◆', '★'][m.rank]}</span>${esc(m.name)}${m.rank ? `<small> ${GUILD_RANKS[m.rank]}</small>` : ''}</td><td>${m.res || m.mr ? `[${fmtRes(m.res, m.mr)}] ` : ''}${m.lv}</td>`; const td = document.createElement('td'); td.className = 'gact';
    const btn = (txt: string, title: string, f: () => void) => { const b = document.createElement('button'); b.textContent = txt; b.title = title; b.onclick = f; td.appendChild(b); };
    if (m.id !== g.me) {
      if (myRank === 2) { btn(m.rank ? '▽' : '△', m.rank ? 'Rebaixar a membro' : 'Promover a assistente', () => send({ t: 'gp', char: m.id })); btn('★', 'Passar a liderança', () => { if (confirm(`Passar a liderança da guilda para ${m.name}?`)) send({ t: 'gm', char: m.id }); }); }
      if (myRank > m.rank && myRank >= 1) btn('×', 'Remover da guilda', () => { if (confirm(`Remover ${m.name} da guilda?`)) send({ t: 'gk', char: m.id }); });
    }
    tr.appendChild(td); tb.appendChild(tr);
  }
  t.appendChild(tb); W.appendChild(t);
  const f = document.createElement('div'); f.className = 'row'; f.style.marginTop = '8px';
  const chatb = document.createElement('button'); chatb.textContent = 'Falar na guilda'; chatb.onclick = () => { chan = 'u'; $('#chan').textContent = 'Guilda'; closeWin('guild'); $<HTMLInputElement>('#chati').focus(); };
  const l = document.createElement('button'); l.textContent = 'Sair da guilda'; l.onclick = () => { if (confirm(myRank === 2 && g.m.length > 1 ? 'Você é o mestre: a liderança passa para o próximo da lista. Sair mesmo?' : 'Sair da guilda?')) send({ t: 'gl' }); };
  f.append(chatb, l);
  if (myRank === 2) { const d = document.createElement('button'); d.textContent = 'Desfazer'; d.className = 'danger'; d.onclick = () => { if (confirm(`Desfazer a guilda ${g.name}? Todos os membros saem e o nome fica livre.`)) send({ t: 'gd' }); }; f.appendChild(d); }
  W.appendChild(f);
  const tip = document.createElement('small'); tip.className = 'gtip'; tip.textContent = myRank >= 1 ? 'Para convidar: clique (ou toque) num jogador e escolha "Convidar para guilda".' : 'Use o canal Guilda no chat para falar com todos, em qualquer mapa.'; W.appendChild(tip);
}
function renderParty() {
  const P = $('#party'); P.replaceChildren(); P.style.display = party ? 'block' : 'none'; if (!party) return;
  const lead = party.leader === party.me;
  for (const m of party.m) { const r = document.createElement('div'); r.className = 'pm'; r.dataset.n = m.name; r.innerHTML = `<span>${m.id === party.leader ? '★ ' : ''}${esc(m.name)}</span><div class="bar hp"><i></i></div>`; if (lead && m.id !== party.me) { const k = document.createElement('button'); k.textContent = '×'; k.onclick = () => send({ t: 'pk', char: m.id }); r.prepend(k); } P.appendChild(r); }
  const f = document.createElement('div'); f.className = 'row';
  const md = document.createElement('button'); md.textContent = `XP: ${party.mode ? 'por nível' : 'igual'}`; md.disabled = !lead; md.onclick = () => send({ t: 'pm' });
  const l = document.createElement('button'); l.textContent = 'Sair'; l.onclick = () => send({ t: 'pl' }); f.append(md, l); P.appendChild(f);
}
$<HTMLFormElement>('#chatf').onsubmit = e => { e.preventDefault(); const i = $<HTMLInputElement>('#chati'); if (i.value.trim()) send({ t: 'c', ch: chan, m: i.value }); i.value = ''; i.blur(); };
$('#exit').onclick = () => leave();
// celular/tablet: ☰ mostra o resto do menu; 💬 abre o campo do chat
$('#more').onclick = e => { e.stopPropagation(); $('.menu').classList.toggle('open'); };
document.querySelectorAll<HTMLElement>('.menu .extra').forEach(b => b.addEventListener('click', () => $('.menu').classList.remove('open')));
{ // chat: botão para aumentar/diminuir o quadro (fica salvo) e rolagem com o dedo
  const big = document.createElement('button'); big.type = 'button'; big.id = 'chatbig'; big.title = 'Aumentar ou diminuir o chat'; const set = (on: boolean) => { $('#chat').classList.toggle('big', on); big.textContent = on ? '⤡' : '⤢'; try { localStorage.setItem('em_chatbig', on ? '1' : '0'); } catch { /* */ } const l = $('#log'); l.scrollTop = l.scrollHeight; };
  big.onclick = e => { e.stopPropagation(); set(!$('#chat').classList.contains('big')); };
  // barra de controles: aumentar, subir, descer (segurar ▼ vai direto para o fim)
  const ctl = document.createElement('div'); ctl.id = 'chatctl'; const L = () => $('#log');
  const mk = (t: string, tip: string, f: () => void) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.title = tip; b.onclick = e => { e.stopPropagation(); f(); }; return b; };
  const up = mk('▲', 'Subir a conversa', () => L().scrollBy({ top: -L().clientHeight * .7, behavior: 'smooth' })), down = mk('▼', 'Descer a conversa (até as mensagens novas)', () => { const l = L(); if (l.scrollHeight - l.scrollTop - l.clientHeight < l.clientHeight * .8) l.scrollTo({ top: l.scrollHeight, behavior: 'smooth' }); else l.scrollBy({ top: l.clientHeight * .7, behavior: 'smooth' }); });
  if (touch) $<HTMLInputElement>('#chati').placeholder = 'Escreva aqui para falar...';
  { // alça: arraste para baixo/cima para mudar a altura do chat (fica salva; toque duplo volta ao padrão)
    const grip = document.createElement('div'); grip.id = 'chatgrip'; grip.textContent = '⇕ arraste para aumentar'; L().after(grip); const ch = $('#chat');
    const key = () => ch.classList.contains('big') ? 'em_chathb' : 'em_chath', prop = () => ch.classList.contains('big') ? '--chathb' : '--chath';
    const apply = () => { for (const [k, pr] of [['em_chath', '--chath'], ['em_chathb', '--chathb']]) { let v = ''; try { v = localStorage.getItem(k) ?? ''; } catch { /* */ } if (v) ch.style.setProperty(pr, `${v}px`); else ch.style.removeProperty(pr); } }; apply();
    let y0 = 0, h0 = 0, drag = false;
    grip.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); drag = true; y0 = e.clientY; h0 = L().getBoundingClientRect().height; grip.setPointerCapture(e.pointerId); });
    grip.addEventListener('pointermove', e => { if (!drag) return; const top = L().getBoundingClientRect().top, h = Math.round(Math.max(60, Math.min(innerHeight - top - 90, h0 + e.clientY - y0))); ch.style.setProperty(prop(), `${h}px`); });
    const end = () => { if (!drag) return; drag = false; const v = parseInt(ch.style.getPropertyValue(prop())) || 0; try { if (v) localStorage.setItem(key(), String(v)); } catch { /* */ } const l = L(); l.scrollTop = l.scrollHeight; };
    grip.addEventListener('pointerup', end); grip.addEventListener('pointercancel', end);
    grip.addEventListener('dblclick', () => { try { localStorage.removeItem(key()); } catch { /* */ } apply(); });
  }
  { // abas do chat: Geral mostra tudo; as outras filtram e já escolhem o canal para falar
    const tabs = document.createElement('div'); tabs.id = 'chattabs'; const names: [string, string][] = [['all', 'Geral'], ['l', 'Local'], ['g', 'Global'], ['p', 'Grupo'], ['u', 'Guilda']];
    for (const [t, n] of names) { const b = document.createElement('button'); b.type = 'button'; b.dataset.t = t; b.textContent = n; b.onclick = e => { e.stopPropagation(); setChatTab(t); }; tabs.append(b); }
    $('#log').before(tabs); let saved = 'all'; try { saved = localStorage.getItem('em_chattab') || 'all'; } catch { /* */ } setChatTab(saved);
  }
  down.id = 'chatdown'; ctl.append(big, up, down); $('#chat').prepend(ctl);
  L().addEventListener('scroll', () => { const l = L(); if (l.scrollHeight - l.scrollTop - l.clientHeight < 30) down.classList.remove('new'); }); let on = false; try { on = localStorage.getItem('em_chatbig') === '1'; } catch { /* */ } set(on);
}
$('#chatb').onclick = () => { const c = $('#chat'), o = !c.classList.contains('open'); c.classList.toggle('open', o); if (o) $<HTMLInputElement>('#chati').focus(); };
$('#chati').addEventListener('blur', () => { if (touch) setTimeout(() => { if (document.activeElement !== $('#chati') && !$<HTMLInputElement>('#chati').value) $('#chat').classList.remove('open'); }, 150); });
// Auto ataque e Auto coleta são separados: dá para ligar só um, os dois ou nenhum (fica lembrado neste aparelho)
const autoUi = () => { for (const [id, on] of [['#auto', auto], ['#autoloot', autoLoot]] as [string, boolean][]) { $(id).style.borderColor = on ? 'var(--gold)' : ''; $(id).style.color = on ? 'var(--gold)' : ''; } try { localStorage.setItem('em_auto2', JSON.stringify([auto, autoLoot])); localStorage.setItem('em_auto', JSON.stringify([auto, autoLoot])); } catch { /* sem armazenamento */ } };
try { const v2 = localStorage.getItem('em_auto2'); if (v2) [auto, autoLoot] = JSON.parse(v2); else { auto = !!JSON.parse(localStorage.getItem('em_auto') ?? '[false]')[0]; autoLoot = true; } } catch { autoLoot = true; } // Coleta começa ligada
$('#snd').onclick = () => { setSound(!soundOn); log(soundOn ? 'Som ligado.' : 'Som desligado.', 'sys'); };
soundUi();
$('#auto').onclick = () => { auto = !auto; autoUi(); log(auto ? 'Auto ataque ligado.' : 'Auto ataque desligado.', 'sys'); };
const isJewelKey = (k: string | null | undefined) => !!k && (k.startsWith('jewel_') || k.startsWith('pack_'));
const LOOT_TXT = ['Coleta: pega tudo sozinho (os itens somem 30 s depois de cair).', 'Coleta: só joias. Pega sozinho apenas as joias; para pegar outro item, toque nele.', 'Coleta desligada: não pega nada sozinho, só ataca. Para pegar um item, toque nele.'];
const lootUi = () => { const b = $('#autoloot'), ic = ['✋', '💎', '🚫'][lootMode], lb = [' Coleta', ' Só joias', ' Coleta off'][lootMode]; b.firstChild!.textContent = ic; const sp = b.querySelector('.lbl'); if (sp) sp.textContent = lb; b.title = LOOT_TXT[lootMode]; try { localStorage.setItem('em_loot', String(lootMode)); } catch { /* */ } };
try { const v = Number(localStorage.getItem('em_loot')); if (v === 0 || v === 1 || v === 2) lootMode = v; else lootMode = autoLoot ? 0 : 2; } catch { /* */ } autoLoot = lootMode !== 2; lootUi();
$('#autoloot').onclick = () => { lootMode = (lootMode + 1) % 3; autoLoot = lootMode !== 2; autoUi(); lootUi(); send({ t: 'lo', on: autoLoot, mode: lootMode }); log(LOOT_TXT[lootMode], 'sys'); };
autoUi();
$('#atk').onclick = () => { const m = nearestMob(12); if (m) attack(m); };
document.querySelectorAll<HTMLElement>('[data-sk]').forEach(b => b.onclick = () => touch ? skill(slotMap[+b.dataset.sk!]) : selectSkill(+b.dataset.sk!));
document.querySelectorAll<HTMLElement>('[data-pot]').forEach(b => b.onclick = () => potion(b.dataset.pot!));
const stick = $('#stick'), knob = stick.querySelector('i') as HTMLElement; let stickId = -1;
const moveStick = (e: PointerEvent) => { const b = stick.getBoundingClientRect(); let x = (e.clientX - b.left - b.width / 2) / 50, y = (e.clientY - b.top - b.height / 2) / 50; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } knob.style.transform = `translate(${x * 40}px,${y * 40}px)`; joy = l < .18 ? { x: 0, y: 0 } : { x, y }; syncInput(); };
stick.onpointerdown = e => { stickId = e.pointerId; stick.setPointerCapture(stickId); moveStick(e); };
stick.onpointermove = e => { if (e.pointerId === stickId) moveStick(e); };
stick.onpointerup = stick.onpointercancel = () => { stickId = -1; joy = { x: 0, y: 0 }; knob.style.transform = ''; syncInput(); };
let viewX = 0, viewY = 0, holding = false, holdAt = 0, curX = 0, curY = 0, activeSkill = 1;
let pickX = 0, pickY = 0;
const toWorld = (cx: number, cy: number) => { pickX = cx; pickY = cy; return R3.groundAt(cx, cy); };
/** Distância (em tiles) entre o último ponto clicado na tela e o corpo de uma entidade de altura h. */
const scrD = (x: number, h: number, y: number) => { const p = R3.project(x, h, y); return Math.hypot(p[0] - pickX, p[1] - pickY) / R3.pxScale(x, y); };
function playerMenu(en: Ent, cx: number, cy: number) { $('#pmguild').style.display = guild && (guild.m.find(x => x.id === guild!.me)?.rank ?? 0) >= 1 && !en.info.gt ? '' : 'none'; $('#pminv').style.display = party?.m.some(m => m.name === en.info.name) ? 'none' : ''; menuFor = en; $('#pmname').textContent = en.info.name; const pm = $('#pmenu'); pm.style.display = 'block'; pm.style.left = `${Math.max(8, Math.min(innerWidth - 170, cx))}px`; pm.style.top = `${Math.max(8, Math.min(innerHeight - 110, cy))}px`; }
/** Tecla D: abre grupo/troca do jogador sob o cursor ou, sem ninguém ali, do mais próximo. */
function keyPlayerMenu() { const a = ents.get(you); if (!a) return; const w = toWorld(curX, curY); let best: Ent | null = null, bd = 1e9; for (const e of ents.values()) if (e.k === 'p' && e.id !== you && Math.hypot(e.x - a.x, e.y - a.y) <= 8) { const d = Math.hypot(e.x - w.x, e.y - .6 - w.y) < 1.2 ? -1 : Math.hypot(e.x - a.x, e.y - a.y); if (d < bd) { bd = d; best = e; } } if (best) playerMenu(best, curX || innerWidth / 2, curY || innerHeight / 2); else log('Nenhum jogador por perto.', 'sys'); }
function mobAt(_wx: number, _wy: number) { const foe = duelWith ? ents.get(duelWith) : null; if (foe && scrD(foe.x, .9, foe.y) < 1) return foe; let best: Ent | null = null, bd = 1e9; for (const en of ents.values()) if (en.k === 'm') { const h = R3.headH(en.id), d = scrD(en.x, h * .5, en.y); if (d < Math.max(1, h * .55) && d < bd) { bd = d; best = en; } } return best; }
function selectSkill(n: number) { activeSkill = n; document.querySelectorAll<HTMLElement>('[data-sk]').forEach(b => b.classList.toggle('sel', +b.dataset.sk! === n)); }
selectSkill(1);
canvas.addEventListener('contextmenu', e => e.preventDefault());
/** Cursores do jogo no PC (0.57): mãozinha apontando; espada sobre monstro; mão aberta sobre item; balão sobre NPC. */
function drawCursor(kind: 'n' | 'a' | 'i' | 't'): string {
  const c = cv(32, 32), x = c.getContext('2d')!; x.lineJoin = 'round'; x.lineCap = 'round';
  const path = (pts: number[][], fill: string | CanvasGradient, stroke = '#1a1222', w = 2) => { x.beginPath(); pts.forEach(([a, b], k) => k ? x.lineTo(a, b) : x.moveTo(a, b)); x.closePath(); x.fillStyle = fill; x.fill(); x.strokeStyle = stroke; x.lineWidth = w; x.stroke(); };
  const gold = x.createLinearGradient(0, 0, 20, 24); gold.addColorStop(0, '#fff3c4'); gold.addColorStop(.5, '#e9c46a'); gold.addColorStop(1, '#a8741a');
  if (kind === 'n') { // mãozinha com o dedo apontando, com punho dourado
    const sk = x.createLinearGradient(4, 2, 24, 30); sk.addColorStop(0, '#fff4e2'); sk.addColorStop(1, '#e0b088');
    path([[7, 3], [10, 1.5], [12.5, 3], [12.5, 12], [15, 11], [17.5, 12.5], [20, 12], [22.5, 13.5], [25, 13.5], [27, 15.5], [27, 23], [23, 29], [12, 29], [6, 21], [3.5, 16], [5, 14], [8, 16], [7.5, 4]], sk);
    x.strokeStyle = '#1a1222'; x.lineWidth = 1.2; for (const k of [17.5, 22.5]) { x.beginPath(); x.moveTo(k, 13); x.lineTo(k, 18); x.stroke(); }
    path([[11, 26], [24, 26], [23, 30.5], [12, 30.5]], gold, '#1a1222', 1.5); x.fillStyle = '#ffffffb0'; x.fillRect(8.5, 4, 1.5, 7); }
  else if (kind === 'a') { x.shadowColor = '#ff4a2a'; x.shadowBlur = 6; const bl = x.createLinearGradient(2, 2, 20, 20); bl.addColorStop(0, '#ffffff'); bl.addColorStop(1, '#9aa8bc');
    path([[2, 2], [7, 3], [21, 17], [17, 21], [3, 7]], bl); x.shadowBlur = 0; path([[15, 23], [23, 15], [25, 17], [17, 25]], gold); path([[20, 22], [22, 20], [28, 26], [26, 28]], '#6b3a1e'); x.fillStyle = '#e9c46a'; x.beginPath(); x.arc(28.5, 28.5, 2.5, 0, 7); x.fill(); x.strokeStyle = '#1a1222'; x.lineWidth = 1.2; x.stroke(); }
  else if (kind === 'i') { const sk = x.createLinearGradient(6, 6, 24, 28); sk.addColorStop(0, '#fff0d8'); sk.addColorStop(1, '#d8a878'); path([[8, 14], [8, 6], [11, 5], [12, 12], [12, 4], [15, 3], [16, 12], [16, 5], [19, 5], [20, 13], [20, 8], [23, 8], [24, 17], [21, 27], [12, 28], [7, 20], [4, 15], [6, 13]], sk); x.fillStyle = '#ffd76a'; x.beginPath(); x.arc(25, 6, 3.5, 0, 7); x.fill(); x.strokeStyle = '#1a1222'; x.lineWidth = 1.2; x.stroke(); }
  else { x.beginPath(); x.ellipse(17, 12, 13, 9, 0, 0, 7); x.fillStyle = '#fff8e8'; x.fill(); x.strokeStyle = '#1a1222'; x.lineWidth = 2; x.stroke(); path([[8, 18], [4, 27], [14, 20]], '#fff8e8'); x.fillStyle = '#7a5a2a'; for (const k of [11, 17, 23]) { x.beginPath(); x.arc(k, 12, 1.8, 0, 7); x.fill(); } }
  const hot = kind === 'n' ? '9 2' : kind === 'a' ? '2 2' : kind === 'i' ? '14 14' : '4 27';
  return `url(${c.toDataURL()}) ${hot}, ${kind === 'a' ? 'crosshair' : kind === 'i' ? 'pointer' : 'default'}`;
}
const CURS = { n: drawCursor('n'), a: drawCursor('a'), i: drawCursor('i'), t: drawCursor('t') }; let curKind = '', curCheck = 0;
canvas.addEventListener('pointermove', e => { curX = e.clientX; curY = e.clientY; const n = performance.now(); if (n > curCheck && map) { curCheck = n + 60; const w = toWorld(e.clientX, e.clientY);
  let k: keyof typeof CURS = mobAt(w.x, w.y) ? 'a' : 'n';
  if (k === 'n') { for (const en of ents.values()) if (en.k === 'd' && scrD(en.x, .4, en.y) < .7) { k = 'i'; break; } }
  if (k === 'n') { for (const np of map.npcs) if (scrD(np.x, 1, np.y) < 1.1) { k = 't'; break; } }
  if (k !== curKind) { curKind = k; canvas.style.cursor = CURS[k]; } } });
addEventListener('pointerup', () => { holding = false; holdAtk = false; holdSkill = false; });
canvas.addEventListener('pointerdown', e => {
  if (!map || !running) return;
  curX = e.clientX; curY = e.clientY;
  const { x: wx, y: wy } = toWorld(e.clientX, e.clientY);
  if (e.button === 2) { const m = mobAt(wx, wy); if (m) target = m.id; skill(slotMap[activeSkill]); if (e.pointerType === 'mouse') holdSkill = true; return; } // botão direito: habilidade selecionada
  if (e.button !== 0) return;
  $('#pmenu').style.display = 'none';
  const best = mobAt(wx, wy);
  if (best) { if (e.pointerType === 'mouse') holdAtk = true; return attack(best); }
  if (e.pointerType !== 'mouse') for (const en of ents.values()) if (en.k === 'p' && en.id !== you && scrD(en.x, .9, en.y) < .9) { playerMenu(en, e.clientX, e.clientY); return; }
  for (const n of map.npcs) if (scrD(n.x, .9, n.y) < 1.1) { const a = ents.get(you); pendingNpc = n; target = 0; if (a && Math.hypot(a.x - n.x, a.y - n.y) > 2.5) { send({ t: 'g', x: n.x, y: n.y + 1.4 }); startPred(n.x, n.y + 1.4); } return; }
  { let dp: Ent | null = null, dd = .9; for (const en of ents.values()) if (en.k === 'd') { const d = Math.hypot(en.x - wx, en.y - wy); if (d < dd) { dd = d; dp = en; } } if (dp) send({ t: 'lp', id: dp.id }); }
  autoAt = performance.now() + 1500; target = 0; pendingNpc = null; marker = { x: wx, y: wy, t: 0 }; closeWin('shop'); send({ t: 'g', x: wx, y: wy }); startPred(wx, wy);
  if (e.pointerType === 'mouse') { holding = true; holdAt = performance.now() + 250; } // segurar: segue o cursor
});
// Qualidade: 3 Ultra, 2 Alta, 1 Média, 0 Baixa. Em Auto o jogo mira 60 FPS (0.66): primeiro baixa a resolução 3D aos poucos,
// depois a qualidade; quando sobra folga, volta a subir. Celular e aparelho com pouca memória começam na Média.
// ?chuva=1 no endereço força a chuva (para ver o efeito sem esperar o ciclo de 12 minutos)
try { const cv = new URLSearchParams(location.search).get('chuva'); if (cv !== null) R3.setRain(+cv || 0); } catch { /* sem endereço */ }
const weakDev = matchMedia('(pointer: coarse)').matches || ((navigator as any).deviceMemory ?? 8) <= 4 || (navigator.hardwareConcurrency ?? 8) <= 4;
let RS = 1, quality = weakDev ? 1 : 2, gfxAuto = true, gfxHold = 0, frameAcc = 0, frameN = 0, dyn = 1, slowN = 0, fastFor = 0, upLock = 0, lastUp = 0;
const autoTop = weakDev ? 2 : 3;
try { const v = localStorage.getItem('em_gfx'); if (v !== null && v !== 'auto') { quality = +v; gfxAuto = false; } } catch { /* sem armazenamento */ }
gfx.hd = quality > 0;
function resize() {
  // Desenha na resolução real da tela (antes ficava em 1× ou 2×, e o navegador esticava a imagem).
  const cssW = innerWidth, cssH = innerHeight, dpr = devicePixelRatio || 1, cap = [1, 2, 2, 3][quality];
  let rs = Math.max(1, Math.min(dpr, cap)); const maxPx = quality >= 2 ? 4.2e6 : quality ? 2.2e6 : 1.4e6; if (cssW * cssH * rs * rs > maxPx) rs = Math.max(1, Math.sqrt(maxPx / (cssW * cssH)));
  canvas.width = Math.round(cssW * rs); canvas.height = Math.round(cssH * rs);
  const base = Math.max(1, Math.round(Math.min(cssW / (22 * 32), cssH / (13 * 32)))); // mesmo campo de visão de antes
  Z = Math.max(1, Math.round(base * rs)); // zoom inteiro: cada pixel da arte ocupa um número exato de pixels da tela
  gfx.n = Z % 3 === 0 ? 3 : 2; // o chão é refeito sozinho quando isso muda (ver chunk())
  RS = rs; R3.glSize(cssW, cssH, Math.max(.4, (Math.min(dpr, 1) * .75 + (quality ? Math.min(dpr, [1, 1, 1.5, 2][quality]) - Math.min(dpr, 1) * .75 : 0)) * dyn), quality);
}
const QNAME = ['Baixa', 'Média', 'Alta', 'Ultra'];
/** Cartão com a arte do cenário (Canva) ao entrar num mapa: aparece e some sozinho. */
function mapCard(m: GameMap) {
  const im = mapArt(m.id); if (!im) return;
  let el = document.getElementById('mapcard'); if (!el) { el = document.createElement('div'); el.id = 'mapcard'; document.body.appendChild(el); }
  el.innerHTML = ''; const pic = document.createElement('img'); pic.src = im.src; pic.alt = ''; const nm = document.createElement('div'); nm.textContent = m.name; el.append(pic, nm);
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
}
onArts(() => { if (running) { drawPortrait(); renderInv(); } });
function applyGfx() { gfx.hd = quality > 0; resize(); chunks.clear(); labels.clear(); $('#gfx').textContent = gfxAuto ? `Gráf: Auto (${QNAME[quality]})` : `Gráf: ${QNAME[quality]}`; }
$('#gfx').onclick = () => { dyn = 1; if (gfxAuto) { gfxAuto = false; quality = 3; } else if (quality > 0) quality--; else { gfxAuto = true; quality = weakDev ? 1 : 2; } try { localStorage.setItem('em_gfx', gfxAuto ? 'auto' : String(quality)); } catch { /* */ } gfxHold = performance.now() + 4000; applyGfx(); };
addEventListener('resize', resize); resize(); requestAnimationFrame(menuFrame);
canvas.addEventListener('wheel', e => { if (!running) return; e.preventDefault(); R3.setZoom(R3.getZoom() * (1 + Math.sign(e.deltaY) * .08)); }, { passive: false });
// pinça com dois dedos aproxima e afasta a câmera (o segundo dedo não vira clique de andar/atacar)
{ const tps = new Map<number, { x: number; y: number }>(); let pinchD = 0;
  canvas.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') return; tps.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (tps.size >= 2) { pinchD = 0; holding = false; e.stopImmediatePropagation(); } }, true);
  canvas.addEventListener('pointermove', e => { if (!tps.has(e.pointerId)) return; tps.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (tps.size >= 2) { const [p1, p2] = [...tps.values()], d = Math.hypot(p1.x - p2.x, p1.y - p2.y); if (pinchD && d > 0) R3.setZoom(R3.getZoom() * pinchD / d); pinchD = d; e.stopImmediatePropagation(); } }, true);
  const up = (e: PointerEvent) => { tps.delete(e.pointerId); if (tps.size < 2) pinchD = 0; }; canvas.addEventListener('pointerup', up, true); canvas.addEventListener('pointercancel', up, true); }
document.querySelectorAll<HTMLElement>('[data-pot]').forEach(b => { const c = cv(56, 56); c.getContext('2d')!.drawImage(hdOf(icon(b.dataset.pot!)), 0, 0); c.className = 'pi'; b.insertBefore(c, b.querySelector('s')); b.title = b.dataset.pot === 'pot_hp' ? 'Vida' : 'Mana'; [...b.childNodes].filter(n => n.nodeType === 3).forEach(n => n.remove()); });
{ const c = cv(56, 56); c.getContext('2d')!.drawImage(hdOf(icon('short_sword')), 0, 0); c.className = 'pi'; $('#atk').appendChild(c); [...$('#atk').childNodes].filter(n => n.nodeType === 3).forEach(n => n.remove()); }

// ---------- render ----------
let chest: ItemInst[] = [], editId = 0;
let jewelSlot = -1, gfxInit = false, trashMode = false, duelWith = 0, duelUntil = 0, duelName = '';
$('#trash').onclick = () => { trashMode = !trashMode; jewelSlot = -1; selItem = null; moveFrom = -1; trashSel.clear(); renderInv(); };
$('#stackb').onclick = () => send({ t: 'org' });
$('#trashall').onclick = () => { const list = items.filter(junk); if (!list.length) return log('Nenhum item comum para descartar.', 'sys'); if (confirm(`Descartar ${list.length} item(ns) comum(ns)?\n\n${list.map(i => ITEMS[i.key].name).join(', ')}`)) send({ t: 'xa', slots: list.map(i => i.slot) }); };
const bloomC = cv(16, 16), bloomX = bloomC.getContext('2d')!; noHd.add(bloomC);
let ghosts: { c: Cv; x: number; y: number; t: number }[] = [];
let inviteKind = 'p', trade: any = null, lootHidden = true;
let miniAt = 0, autoAt = 0; const cdEl: Record<number, HTMLElement> = {}, cdVal: Record<number, string> = {}; let shopKey = ''; const shopTab: Record<string, string> = {};
function menuFrame(ts: number) {
  if (!menuOn || running) return; requestAnimationFrame(menuFrame);
  const m = getMap('valoria');
  if (R3.mapId() !== m.id) { buildRows(m); R3.buildMap(m, (cx, cy) => bakeChunk(m, cx, cy), n => npcLooks[n.look]); }
  menuX = 25 + Math.sin(ts / 16000) * 8; R3.placeCam(menuX, 21); R3.setAmbience(nightFactor() * .5, [122, 130, 188], null);
  R3.syncFx({ rings: [], slashes: [], bolts: [], parts: [], marker: null }); R3.render(ts, null);
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height);
}
/** Bloco 12×12 do chão em pixel art (1 pixel da arte = 1 texel), usado como textura do chão 3D. */
function bakeChunk(m: GameMap, cx: number, cy: number): Cv {
  const c = cv(CH * 32, CH * 32), x = c.getContext('2d')!, x0 = cx * CH, y0 = cy * CH; x.imageSmoothingEnabled = false; x.translate(-x0 * 32, -y0 * 32);
  for (let j = y0; j < Math.min(m.h, y0 + CH); j++) for (let i = x0; i < Math.min(m.w, x0 + CH); i++) {
    const t = m.tiles[j * m.w + i], v = (i * 7 + j * 13) % 4;
    if (t !== T.WATER && t !== T.LAVA && t !== T.CLOUD) x.drawImage(tile(t, t === T.DWALL && j + 1 < m.h && m.tiles[(j + 1) * m.w + i] !== T.DWALL ? 7 : v, 0), i * 32, j * 32);
    if (t === T.DWALL) continue;
    const P = tilePrio(t), nb = (a: number, b: number, side: number) => { if (a < 0 || b < 0 || a >= m.w || b >= m.h) return; const nt = m.tiles[b * m.w + a]; if (tilePrio(nt) > P) x.drawImage(edge(nt, side, t === T.WATER), i * 32, j * 32); };
    nb(i, j - 1, 0); nb(i, j + 1, 1); nb(i - 1, j, 2); nb(i + 1, j, 3);
    if (t !== T.STONE && t !== T.WATER && t !== T.LAVA && t !== T.CLOUD && t !== T.MARBLE && t !== T.DUNGEON && t !== T.SAND) { const q = (Math.sin(i * .37 + j * .11) + Math.sin(j * .29 - i * .17) + 2) / 4; x.fillStyle = t === T.GRASS ? '#123a1a' : t === T.MOSS ? '#0a1a10' : t === T.ASH ? '#120609' : '#6a8fc8'; x.globalAlpha = q * .2; x.fillRect(i * 32, j * 32, 32, 32); x.globalAlpha = 1; }
    if (!m.solid[j * m.w + i]) { decal(x, t, i, j); if (t === T.SAND) sandDecal(x, i, j); edgeDepth(x, m, i, j, t); }
  }
  x.imageSmoothingEnabled = true; x.globalAlpha = .4;
  for (let r = Math.max(0, y0 - 4); r < Math.min(m.h, y0 + CH + 2); r++) for (const o of objRows[r]) if (o.x + o.w >= x0 - 2 && o.x <= x0 + CH + 2) objShadow(x, o);
  return c;
}
/** Mira 60 FPS: mede meio segundo de quadros; se ficou lento, baixa a resolução 3D (até 55%) e depois a qualidade.
 *  Com folga por 8 s, sobe de volta (resolução primeiro). Uma subida que logo deu lentidão trava novas subidas por 1 minuto. */
function autoFps(dt: number, ts: number) {
  if (document.hidden || dt <= 0) return; frameAcc += dt; if (++frameN < 30) return;
  const fps = frameN / frameAcc; frameAcc = 0; frameN = 0; if (ts < gfxHold) return;
  if (fps < 56) { fastFor = 0; if (++slowN < 2 && fps > 45) return; slowN = 0;
    if (ts - lastUp < 6000) upLock = ts + 60000;
    if (dyn > .56) { dyn = Math.max(.55, dyn - (fps < 40 ? .2 : .1)); resize(); gfxHold = ts + 700; }
    else if (quality > 0) { quality--; dyn = .85; gfxHold = ts + 2500; applyGfx(); }
    return; }
  slowN = 0; if (fps < 58.5) { fastFor = 0; return; }
  fastFor += 1; if (fastFor < 16 || ts < upLock) return; fastFor = 0; lastUp = ts;
  if (dyn < 1) { dyn = Math.min(1, dyn + .1); resize(); } else if (quality < autoTop) { quality++; dyn = .8; gfxHold = ts + 2500; applyGfx(); }
}
function frame(ts: number) {
  if (!running) return; requestAnimationFrame(frame);
  const dt = Math.min(.1, (ts - (lastFrame || ts)) / 1000); lastFrame = ts; if (!map) return;
  if (gfxAuto) autoFps(dt, ts);
  if (!fpsSince) fpsSince = ts; fpsFrames++; if (ts - fpsSince >= 1000) { fpsMeasured = Math.round(fpsFrames * 1000 / (ts - fpsSince)); fpsFrames = 0; fpsSince = ts; if (ws?.readyState === 1) setConn(true); }
  const renderT = snapshotClock.renderTime(ts, rtt), simNow = snapshotClock.serverNow(ts);
  for (const e of ents.values()) {
    const px = e.x, py = e.y; const s = e.snaps;
    if (e.id === you && pred && s.length) {
      const l = s[s.length - 1], sp = CONFIG.playerSpeed * dt; let active = false;
      if (joyQ.x || joyQ.y) { step(map, pred, joyQ.x * sp, joyQ.y * sp); pred.path = null; active = true; }
      else if (pred.path) { let left = sp; while (left > 0 && pred.path?.length) { if (pred.stop && Math.hypot(pred.x - pred.tx, pred.y - pred.ty) <= pred.stop) { pred.path = null; break; } const n = pred.path[0], d = Math.hypot(n.x - pred.x, n.y - pred.y); if (d <= left) { pred.x = n.x; pred.y = n.y; left -= d; pred.path.shift(); } else { pred.x += (n.x - pred.x) / d * left; pred.y += (n.y - pred.y) / d * left; left = 0; } } active = !!pred.path?.length; if (!active) pred.path = null; }
      if (active) pred.hold = ts + 700;
      const err = Math.hypot(l.x - pred.x, l.y - pred.y);
      if (err > 4 || me?.dead || (!active && (err < .3 || ts > pred.hold))) pred = null; else { const k = Math.min(1, dt * 30); e.x += (pred.x - e.x) * k; e.y += (pred.y - e.y) * k; }
    }
    if (e.id === you && pred) { /* previsão local ativa */ }
    else if (e.id === you) { const l = s[s.length - 1], p0 = s[s.length - 2]; if (l) { let tx = l.x, ty = l.y; if (p0 && l.t > p0.t) { const age = Math.max(0, Math.min(110, simNow - l.t)), span = l.t - p0.t; tx += (l.x - p0.x) / span * age; ty += (l.y - p0.y) / span * age; } const k = Math.min(1, dt * 22); e.x += (tx - e.x) * k; e.y += (ty - e.y) * k; } }
    else if (s.length) { let a = s[0], b = s[s.length - 1]; for (let i = 0; i < s.length - 1; i++) if (s[i].t <= renderT && s[i + 1].t >= renderT) { a = s[i]; b = s[i + 1]; break; } const u = b.t > a.t ? Math.max(0, Math.min(1, (renderT - a.t) / (b.t - a.t))) : 1; if (renderT > s[s.length - 1].t) { e.x = b.x; e.y = b.y; } else { e.x = a.x + (b.x - a.x) * u; e.y = a.y + (b.y - a.y) * u; } }
    const dx = e.x - px, dy = e.y - py, mv = Math.hypot(dx, dy); e.moving = mv > .003;
    if (e.moving && e.k === 'p' && Math.floor(e.anim / 2) !== e.stepN) { e.stepN = Math.floor(e.anim / 2); if (e.id === you) stepSound(map.id); const tt = map.tiles[Math.floor(e.y) * map.w + Math.floor(e.x)]; if (tt === T.SNOW) { prints.push({ x: e.x + (e.stepN % 2 ? .12 : -.12), y: e.y, t: 0 }); if (prints.length > 140) prints.shift(); } else if (tt !== T.WATER) parts.push({ x: e.x, y: e.y + .1, vx: (Math.random() - .5) * .8, vy: -.5, life: 0, max: .35, c: tt === T.SAND ? '#e9cf94' : tt === T.DIRT ? '#b79a70' : '#d8d2c2', s: 2 }); }
    if (e.moving) { e.anim += mv * 1.8; if (ts > e.atkUntil) e.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 2 : 3) : dy > 0 ? 0 : 1; }
  }
  const a = ents.get(you);
  if (a) {
    const k = Math.min(1, dt * 12); camX += (a.x - camX) * k; camY += (a.y - camY) * k;
    if (pendingNpc && Math.hypot(a.x - pendingNpc.x, a.y - pendingNpc.y) < 2.6) { const n = pendingNpc; pendingNpc = null; log(`${n.name}: ${n.line}`, 'sys'); if (n.shop) { shop = n; renderShop(); openW('shop'); } }
    if (shop && Math.hypot(a.x - shop.x, a.y - shop.y) > 3.8) closeWin('shop');
    if (target && !ents.has(target)) target = 0;
    updateBoss(a); if (duelWith) { const left = Math.max(0, Math.ceil((duelUntil - ts) / 1000)), o = ents.get(duelWith); $('#duelbar').textContent = `⚔ Duelo: ${duelName}${o ? ` · ${o.hp}% de vida` : ''} · ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; }
    if ((auto || autoLoot) && ts > autoAt && me && !me.dead && !map.safe) { autoAt = ts + 280; autoPlay(a, ts); }
  }
  const W = canvas.width, H = canvas.height, sh = ts < shakeUntil ? shakeAmp * (shakeUntil - ts) / 160 / 32 : 0;
  if (chunkMap !== map.id) buildRows(map);
  if (R3.mapId() !== map.id) { if (R3.mapId()) sfx('teleport'); mapCard(map); setScene(map.id, map.safe); R3.clearEnts(); const mm = map; R3.buildMap(mm, (cx, cy) => bakeChunk(mm, cx, cy), n => npcLooks[n.look]); const fx = MAP_FX[mm.id] ?? AMB_EXTRA[mm.id]; R3.setAmbientFx(fx && (!mm.safe || AMB_EXTRA[mm.id]) ? fx.amb : null, fx?.c, fx?.n ?? 1); }
  R3.placeCam(camX, camY, (Math.random() - .5) * sh, (Math.random() - .5) * sh);
  if (a) {
    if (holdAtk && !target) { const w = toWorld(curX, curY), m = mobAt(w.x, w.y) ?? nearestMob(7); if (m) attack(m); }
    if (holdSkill && ts > skillAt) { skillAt = ts + 180; const w = toWorld(curX, curY), m = mobAt(w.x, w.y); if (m) target = m.id; skill(slotMap[activeSkill], true); }
    if (queued) { const q = queued, sk = myCls.skills.find(s => s.n === q.n)!, t = ents.get(target); if (ts > q.until || !t) queued = null; else if (Math.hypot(t.x - a.x, t.y - a.y) <= (selfArea(sk) ? (sk.radius ?? 2.5) - .4 : skillReach(sk) - .1)) { queued = null; send({ t: 'k', n: q.n, id: selfArea(sk) ? 0 : t.id }); } }
  }
  if (holding && ts > holdAt) { holdAt = ts + 200; const w = toWorld(curX, curY); target = 0; pendingNpc = null; send({ t: 'g', x: w.x, y: w.y }); startPred(w.x, w.y); }
  const x0 = Math.max(0, Math.floor(camX - 14)), x1 = Math.min(map.w - 1, Math.ceil(camX + 14)), y0 = Math.max(0, Math.floor(camY - 10)), y1 = Math.min(map.h - 1, Math.ceil(camY + 10));
  prints = prints.filter(p => (p.t += dt) < 9); ghosts = [];
  if (marker) { marker.t += dt; if (marker.t > .5) marker = null; }
  for (const p of map.portals) { const th = R3.portalTheme(p.to), [pc, pc2] = R3.PORTAL_COL[th]; if (Math.random() < .5 * fxQ() + .2) { const a = Math.random() * 6.283, R = rnd(.3, 1.05); // 0.64: redemoinho na cor do destino
      fxp(p.x + Math.cos(a) * R, p.y + .05, 1.55 + Math.sin(a) * R, { vx: -Math.sin(a) * 1.4 - Math.cos(a) * .6, vy: -Math.cos(a) * 1.4 + Math.sin(a) * .6, max: .6, c: pc2, c2: pc, s: rnd(2.5, 4) }); }
    if (Math.random() < .35 * fxQ()) { const sx = Math.random() < .5 ? -1 : 1;
      if (th === 'lava') fxp(p.x + sx * 1.3 + rnd(-.2, .2), p.y, rnd(.2, 2.4), { vy: -rnd(.8, 1.6), g: -.2, max: 1, c: '#ffd27a', c2: '#ff3010', s: 2.5 });
      else if (th === 'ice') fxp(p.x + rnd(-1.6, 1.6), p.y + rnd(-.4, .4), rnd(2, 3.2), { vy: .8, vx: rnd(-.2, .2), max: 1.6, c: '#ffffff', c2: '#7fe3ff', s: 2 });
      else if (th === 'gold') fxp(p.x + rnd(-1.6, 1.6), p.y, rnd(.3, 3), { vy: -.4, max: 1.2, c: '#ffffff', c2: '#ffd76a', s: rnd(1.5, 3) });
      else if (th === 'root') fxp(p.x + rnd(-1.4, 1.4), p.y + rnd(-.3, .3), rnd(1, 2.8), { vy: .5, vx: rnd(-.4, .4), max: 1.6, c: '#c8ff8a', c2: '#3a8a20', s: 2.5 });
      else if (th === 'bone') fxp(p.x + rnd(-1, 1), p.y + rnd(-.3, .3), .15, { vy: -rnd(.3, .7), max: 1.4, c: '#9dff6b', c2: '#3a1a6a', s: rnd(5, 8), sg: 1.5 });
      else if (th === 'sand') fxp(p.x + rnd(-1.6, 1.6), p.y, rnd(.1, .6), { vx: rnd(.5, 1.2) * sx, vy: -.1, max: 1, c: '#ffe0a0', c2: '#a07040', s: 2 });
      else fxp(p.x + sx * 1.3, p.y + .21, rnd(.5, 2.2), { vy: -.3, max: .8, c: '#ffffff', c2: pc, s: 2 }); } }
  for (let r = Math.max(0, y0 - 3); r <= Math.min(map.h - 1, y1 + 3); r++) for (const o of objRows[r]) { if (o.x + o.w < x0 - 2 || o.x > x1 + 2) continue;
    if (o.k === 'house' && Math.random() < .05) parts.push({ x: o.x + o.w * .75, y: o.y - .9, vx: .2, vy: -.7, life: 0, max: 1.8, c: '#c9c9d6', s: 4 });
    if (o.k === 'fountain' && Math.random() < .5) parts.push({ x: o.x + 1.5 + (Math.random() - .5) * .2, y: o.y + 1, vx: (Math.random() - .5) * 2, vy: -3.5, life: 0, max: .6, c: '#a8dcff', s: 2, g: 12 }); }
  lights = lights.filter(l => (l.t += dt) < l.max); rings = rings.filter(r => (r.t += dt) < r.max); slashes = slashes.filter(s => (s.t += dt) < .18);
  bolts = bolts.filter(b => { b.t += dt; if (b.t < .16) return true; if (b.el) impact(b.el, b.tx, b.ty, .7, b.pw ?? .45); return false; }); for (const b of bolts) { const u = b.t / .16, x = b.x + (b.tx - b.x) * u, y = b.y + (b.ty - b.y) * u; if (b.el) { trail(b.el, x, y, 1); trail(b.el, x, y, 1); } else parts.push({ x, y: y - .2, vx: (Math.random() - .5) * 1.4, vy: (Math.random() - .5) * 1.4, life: 0, max: .28, c: b.c, s: 3 }); }
  if (Math.random() < .5) { const ri = x0 + Math.floor(Math.random() * (x1 - x0 + 1)), rj = y0 + Math.floor(Math.random() * (y1 - y0 + 1)), tt = map.tiles[rj * map.w + ri]; if (tt === T.LAVA) parts.push({ x: ri + Math.random(), y: rj + .9, vx: 0, vy: -1.6, life: 0, max: .5, c: '#ffd76a', s: 3, g: 3 }); else if (tt === T.WATER || tt === T.ICE) parts.push({ x: ri + Math.random(), y: rj + Math.random() + .3, vx: 0, vy: 0, life: 0, max: .35, c: '#ffffff', s: 2 }); }
  for (const e of ents.values()) {
    if (e.k === 'p') { const wd = e.info.wings ? ITEMS[e.info.wings] : null; if (wd && wd.wtier! >= 2 && Math.random() < [0, 0, .35, .5, .65, .8][wd.wtier!]) parts.push({ x: e.x + (Math.random() - .5) * 2.6, y: e.y - .6 - Math.random(), vx: 0, vy: .6, life: 0, max: .9, c: wd.blade!, s: 2 });
      const fs = fullSetOf(SET_PIECES.map(p => e.info[p])); if (fs && Math.random() < .25) parts.push({ x: e.x + (Math.random() - .5) * .9, y: e.y + .3, vx: 0, vy: -1.4, life: 0, max: .8, c: SETS[fs].key === 'dragon' ? '#7dffb0' : SETS[fs].trim, s: 2 });
      const tier = glowTier(e.info.plus ?? 0); if (tier && (e.info.plus ?? 0) >= 13 && Math.random() < .3) parts.push({ x: e.x + (Math.random() - .5) * .8, y: e.y - Math.random(), vx: 0, vy: -1, life: 0, max: .6, c: tier, s: 2 });
      if (e.info.pet && (e.info.pet === 'pet_dragon' || e.info.pet === 'pet_fenrir') && Math.random() < .1) parts.push({ x: e.x + (Math.random() - .5) * 2.4, y: e.y - .8, vx: 0, vy: -.6, life: 0, max: .6, c: ITEMS[e.info.pet].blade!, s: 2 }); }
    else if (e.k === 'm') { if (e.info.g && Math.random() < .12) parts.push({ x: e.x + (Math.random() - .5) * 1.2, y: e.y - Math.random() * 1.4, vx: 0, vy: -1.2, life: 0, max: .7, c: Math.random() < .5 ? '#ffe08a' : '#fff8d0', s: 2 }); if (e.info.wb && Math.random() < .3) parts.push({ x: e.x + (Math.random() - .5) * 2.4, y: e.y - Math.random() * 2.2, vx: 0, vy: -1, life: 0, max: .9, c: Math.random() < .5 ? '#ff3a2a' : '#2a0a12', s: 3 }); }
    else if (e.k === 'd' && (e.info.pl ?? 0) >= 9 && Math.random() < .05) parts.push({ x: e.x + (Math.random() - .5) * .6, y: e.y - .3, vx: 0, vy: -1, life: 0, max: .6, c: '#ff9de6', s: 2 });
  }
  parts = parts.filter(p => (p.life += dt) < p.max); { const cap = Math.round(950 * fxQ()); if (parts.length > cap) parts.splice(0, parts.length - cap); } for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.g ?? 0) * dt; if (p.vz) p.z = (p.z ?? 0) + p.vz * dt; }
  const night = map.id in DARK_MAPS ? DARK_MAPS[map.id] : map.id === 'dunas' ? 0 : map.id === 'ashen' ? .95 : map.id === 'celestial' ? 0 : map.id === 'eldergrove' ? Math.max(.42, nightFactor()) : nightFactor();
  rainA += (rainTarget(map.id) - rainA) * Math.min(1, dt * 1.2); if (evK && performance.now() > evEnd + 3000) evK = null;
  R3.setAmbience(Math.min(1, night * .85 + rainA * .32), MAP_FX[map.id]?.night ?? [122, 130, 188], evK === 'nevoa' ? '#8a8aa6' : FOG[map.id] ?? MAP_FX[map.id]?.fog ?? null, evK === 'furia' ? .9 : 1, evK === 'nevoa' ? .42 : 1);
  if (evK === 'bencao' && a && Math.random() < .5) parts.push({ x: a.x + (Math.random() - .5) * 14, y: a.y + (Math.random() - .5) * 10 - 2.5, vx: 0, vy: 1.6, life: 0, max: 1.4, c: Math.random() < .5 ? '#ffe08a' : '#fff6c8', s: 3 });
  R3.syncEnts(ents, { you, target, ts, dt, lookOf: e => e.id === you && items.length ? myGear() : lookFromGear(e.info.cls, HAIR_COLORS[e.info.hc], e.info.hs, e.info) });
  R3.syncFx({ rings, slashes, bolts, parts, lights, marker });
  R3.render(ts, a ? { x: a.x, y: a.y } : null);
  // camada 2D por cima do 3D: nomes, barras, números e clima
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.setTransform(Z, 0, 0, Z, 0, 0); g.imageSmoothingEnabled = false;
  const kk = RS / Z, P = (x: number, h: number, z: number) => { const r = R3.project(x, h, z); return [Math.round(r[0] * kk), Math.round(r[1] * kk), r[2]] as const; };
  g.textAlign = 'center';
  for (const n of map.npcs) { const [X, Y, ok] = P(n.x, n.id === 'bau' ? 1.4 : 2.35, n.y); if (!ok) continue; label(X, Y, n.name, '#ffe08a'); if (n.shop && n.id !== 'bau' && n.id !== 'prensa') label(X, Y - 12 + Math.sin(ts / 260) * 2, '$', '#ffd76a'); }
  for (const p of map.portals) { const [X, Y, ok] = P(p.x, 3.35, p.y); if (!ok) continue; label(X, Y, p.mr ? `👑 ${p.label} (MR ${p.mr})` : p.y > 30 && map.id === 'solmira' ? `👑 ${p.label} (Nv ${p.lvl})` : `» ${p.label}${p.lvl ? ` (Nv ${p.lvl})` : ''}`, me && (p.lvl && me.level < p.lvl || p.mr && (me.mr ?? 0) < p.mr) ? '#ff9b8e' : p.mr || p.y > 30 && map.id === 'solmira' ? '#ffd76a' : '#d6bcff'); }
  const hoverW = matchMedia('(pointer: fine)').matches && curX ? R3.groundAt(curX, curY) : null;
  for (const e of [...ents.values()].filter(x => x.id !== you).concat(ents.get(you) ?? [])) { // o seu nome e sua vida por último: nunca ficam por baixo das barras dos monstros
    if (e.k === 's') continue;
    if (e.k === 'd') { // nome só de itens especiais, ou de qualquer item bem perto de você (0.57): a tela não fica coberta de nomes
      const dd = e.info.key ? ITEMS[e.info.key] : null, special = !!dd && (!!dd.set || (e.info.rarity ?? 0) >= 2 || (e.info.pl ?? 0) >= 7 || ['box', 'jewel', 'wings', 'pet'].includes(dd.kind));
      if (!special && !(hoverW && Math.hypot(e.x - hoverW.x, e.y - hoverW.y) < .8)) continue; // 0.58.2: itens comuns e moedas só mostram o nome com o mouse em cima
      const [X, Y, ok] = P(e.x, 1.05, e.y); if (!ok) continue; label(X, Y, e.info.key ? `${cmpItem({ key: e.info.key, rarity: e.info.rarity })?.arrow === '▲' ? '▲ ' : ''}${ITEMS[e.info.key].name}${e.info.pl ? ` +${e.info.pl}` : ''}${e.info.rarity >= 2 ? ` · ${RARITY[e.info.rarity].name}` : ''}` : `${e.info.gold} moedas`, e.info.key ? (ITEMS[e.info.key].set ? '#ffd76a' : e.info.rarity ? RARITY[e.info.rarity].color : (e.info.pl ?? 0) >= 9 ? '#ffb5f0' : (e.info.pl ?? 0) >= 5 ? '#bfe3ff' : RARITY[0].color) : '#f0d27a'); continue; }
    const [X, Y, ok] = P(e.x, R3.headH(e.id) + .22, e.y); if (!ok) continue; const boss = e.k === 'm' && MOBS[e.info.mob].boss, bw = boss ? 72 : 32;
    if (e.k === 'p' && e.info.ti) label(X, Y - 19, `✦ ${e.info.ti} ✦`, '#ffd76a');
    if (e.k === 'p' || e.id === target || boss || e.info.g) label(X, Y - 6, e.k === 'p' ? `${e.info.gt ? `«${e.info.gt}» ` : ''}${e.info.res || e.info.mr ? `[${fmtRes(e.info.res, e.info.mr)}] ` : ''}${e.info.name}` : `${e.info.g ? '★ ' : e.info.wb ? '☠ ' : ''}${MOBS[e.info.mob].name}${e.info.g ? ' Dourado' : e.info.wb ? ' Desperto' : ''} Nv${MOBS[e.info.mob].level}`, e.id === target ? '#ffd24a' : e.k === 'p' ? '#fff' : e.info.g ? '#ffe08a' : e.info.wb ? '#ff6a4a' : '#ffb4a8');
    g.fillStyle = '#0a0814'; g.fillRect(X - bw / 2 - 1, Y - 3, bw + 2, 6); g.fillStyle = '#3a2f4a'; g.fillRect(X - bw / 2, Y - 2, bw, 4); { const w = Math.round(bw * Math.max(0, Math.min(100, e.hp)) / 100); g.fillStyle = e.k !== 'p' ? '#e0425a' : e.hp > 50 ? '#58d36a' : e.hp > 25 ? '#f0cf65' : '#ff6b6b'; g.fillRect(X - bw / 2, Y - 2, w, 4); g.fillStyle = '#ffffff66'; g.fillRect(X - bw / 2, Y - 2, w, 1); }
  }
  texts = texts.filter(t => (t.t += dt) < .85); for (const t of texts) { const u = t.t / .85, [tX, tY, ok] = P(t.x, 1.75, t.y); if (!ok) continue; g.font = `bold ${Math.round((t.big ? 17 : 12) * (1 + Math.max(0, .12 - t.t) * 4))}px system-ui,Segoe UI,Roboto,sans-serif`; g.globalAlpha = 1 - u * u; g.lineJoin = 'round'; g.lineWidth = 3; g.strokeStyle = '#0a0814'; const y = tY - u * 26; g.strokeText(t.s, tX, y); g.fillStyle = t.c; g.fillText(t.s, tX, y); } g.globalAlpha = 1;
  // clima e iluminação
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (rainA > .02 && !map.safe || rainA > .02 && RAINY.has(map.id)) { // chuva: riscos inclinados por cima de tudo, relâmpagos na tempestade
    const n = Math.round(rainDrops.length * rainA * [.4, .7, 1, 1][quality]); g.strokeStyle = evK === 'furia' ? 'rgba(215,200,255,.55)' : 'rgba(195,215,255,.45)'; g.lineWidth = Math.max(1.2, Z * .7); g.beginPath();
    for (let k = 0; k < n; k++) { const d = rainDrops[k]; d.y += dt * 1.6 * d.s; d.x -= dt * .25 * d.s; if (d.y > 1.05) { d.y = -.05; d.x = Math.random() * 1.2; } if (d.x < -.05) d.x += 1.1; const X = d.x * W, Y = d.y * H, L = 14 * Z * d.s; g.moveTo(X, Y); g.lineTo(X - L * .22, Y + L); }
    g.stroke(); g.fillStyle = `rgba(20,24,40,${rainA * .16})`; g.fillRect(0, 0, W, H);
    if (evK === 'furia' && Math.random() < dt * .18) flashAt = ts;
    const fa = 1 - (ts - flashAt) / 220; if (fa > 0) { g.fillStyle = `rgba(235,225,255,${fa * .45})`; g.fillRect(0, 0, W, H); }
  }
  { const fx = MAP_FX[map.id]; if (fx && !map.safe) {
    if (fx.fog) { g.globalAlpha = .1; for (let i = 0; i < 4; i++) { const fxp = ((ts / (26000 + i * 7000) + i * .29) % 1.4 - .2) * W, fyp = H * (.2 + i * .22) + Math.sin(ts / 5000 + i) * H * .05; g.drawImage(glowSprite(fx.fog), fxp - W * .45, fyp - H * .2, W * .9, H * .4); } g.globalAlpha = 1; }
    const n = R3.ambient3D() ? 0 : Math.round(snow.length * Math.min(1, fx.n ?? 1)), sp = fx.n && fx.n > 1 ? fx.n : 1, glowy = fx.amb === 'fireflies' || fx.amb === 'void' || fx.amb === 'wisps' || fx.amb === 'motes';
    if (glowy) g.globalCompositeOperation = 'lighter';
    for (let k = 0; k < n; k++) {
      const f = snow[k], col = fx.c[k % fx.c.length]; let a = .35 + f.s * 8, sz = (f.s > .055 ? 3 : 2) * Z;
      switch (fx.amb) {
        case 'snow': f.y += f.s * dt * 5 * sp; f.x += Math.sin(ts / 900 + f.d) * .0006; break;
        case 'ash': f.y += f.s * dt * 2; f.x += Math.sin(ts / 1400 + f.d) * .0005 + .00015; a *= .8; break;
        case 'embers': f.y -= f.s * dt * 4 * sp; f.x += Math.sin(ts / 700 + f.d) * .0008; a = (.4 + f.s * 7) * (.6 + Math.sin(ts / 90 + f.d * 7) * .4); break;
        case 'sand': f.x += f.s * dt * 9; f.y += Math.sin(ts / 600 + f.d) * .0004 + f.s * dt * .4; a *= .7; break;
        case 'spores': f.y -= f.s * dt * 1.2; f.x += Math.sin(ts / 1300 + f.d) * .0007; a *= .75; break;
        case 'motes': f.y -= f.s * dt * 1.4; f.x += Math.sin(ts / 1700 + f.d) * .0005; a = .25 + Math.sin(ts / 400 + f.d * 5) * .2 + f.s * 4; break;
        case 'fireflies': f.x += Math.sin(ts / 2100 + f.d * 3) * .0009; f.y += Math.cos(ts / 1800 + f.d * 2) * .0007; a = Math.max(0, Math.sin(ts / 520 + f.d * 9)) * .9; break;
        case 'void': f.y -= f.s * dt * .8; f.x += Math.cos(ts / 2400 + f.d) * .0007; a = .2 + Math.max(0, Math.sin(ts / 700 + f.d * 6)) * .6; break;
        case 'wisps': f.x += Math.sin(ts / 3000 + f.d) * .0006 + .0002; f.y -= f.s * dt * .5; a = .12 + Math.max(0, Math.sin(ts / 900 + f.d * 4)) * .25; break;
      }
      if (f.y > 1.02) f.y = -.02; if (f.y < -.02) f.y = 1.02; if (f.x > 1.02) f.x -= 1.04;
      const X = Math.round(((f.x % 1) + 1) % 1 * W), Y = Math.round(f.y * H);
      if (glowy) { const r = (fx.amb === 'wisps' ? 13 : fx.amb === 'fireflies' ? 9 : 7) * Z * (f.s > .055 ? 1.3 : 1); g.globalAlpha = Math.min(1, a); g.drawImage(glowSprite(col), X - r, Y - r, r * 2, r * 2); g.fillStyle = '#ffffff'; g.globalAlpha = Math.min(1, a * .8); g.fillRect(X - Z, Y - Z, 2 * Z, 2 * Z); }
      else { g.globalAlpha = Math.min(1, a); g.fillStyle = col; if (fx.amb === 'sand') g.fillRect(X, Y, sz * 2.5, Math.max(1, sz / 2)); else g.fillRect(X, Y, sz, sz); }
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  } }
  const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .42, W / 2, H / 2, Math.max(W, H) * .72); vg.addColorStop(0, '#0a081400'); vg.addColorStop(1, map.safe ? '#1a103040' : map.id === 'infernal' || map.id === 'vulcao' || map.id === 'caos' ? '#40080888' : map.id === 'vazio' || map.id === 'abismo' ? '#1a0a4080' : map.id === 'pantano' ? '#0a2a1070' : '#0a1a4060'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
  if (me?.dead) { g.fillStyle = '#50000066'; g.fillRect(0, 0, W, H); }
  for (const n of [1, 2, 3, 4, 5, 6, 7]) { const c = cds[slotMap[n]], el = cdEl[n] ??= document.querySelector(`[data-sk="${n}"] .cd`) as HTMLElement, h = c && c.until > ts ? `${Math.ceil((c.until - ts) / c.ms * 20) * 5}%` : '0'; if (cdVal[n] !== h) { cdVal[n] = h; el.style.height = h; } }
  if (ts > miniAt) { miniAt = ts + 200; renderMini(); { const eb = $('#evbar'), left = Math.max(0, evEnd - performance.now()), info = evK ? EV_INFO[evK] : null;
    const key = `${evK}|${threat}|${Math.ceil(left / 1000)}`; if (key !== evShown) { evShown = key;
      eb.style.display = info || threat ? 'flex' : 'none'; eb.classList.toggle('ev-' + (evK ?? 'none'), true); eb.className = evK ? 'ev-' + evK : '';
      eb.style.display = info || threat ? 'flex' : 'none';
      eb.innerHTML = (info ? `<span class="ei">${info[0]}</span><span class="et"><b>${info[1]}</b><small>${info[2]}</small></span><span class="ec">${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}</span>` : '') + (threat ? `<span class="th" title="Ameaça do mundo: monstros mais fortes, mais XP e moedas">Ameaça ${'◆'.repeat(threat)}${'◇'.repeat(5 - threat)}</span>` : ''); } } { const te = ents.get(target), tf = $('#tframe'); if (te?.k === 'm') { const d = MOBS[te.info.mob]; tf.style.display = 'block'; $('#tfn').textContent = `${d.name} · Nv ${d.level}`; $('#tfb').style.width = `${te.hp}%`; } else if (tf.style.display !== 'none') tf.style.display = 'none'; } if (party) document.querySelectorAll<HTMLElement>('.pm').forEach(r => { const e = [...ents.values()].find(x => x.k === 'p' && x.info.name === r.dataset.n), b = r.querySelector('i') as HTMLElement; b.style.width = `${e ? e.hp : 0}%`; r.style.opacity = e ? '1' : '.55'; }); }
}
function ell2(x: number, y: number, rx: number, ry: number) { g.beginPath(); g.ellipse(Math.round(x), Math.round(y), Math.max(.1, rx), Math.max(.1, ry), 0, 0, 6.3); g.fill(); }
const labels = new Map<string, Cv>();
function label(x: number, y: number, s: string, c: string) {
  const k = `${Z}|${c}|${s}`; let l = labels.get(k);
  if (!l) { const m = g.font; g.font = 'bold 10px system-ui,Segoe UI,Roboto,sans-serif'; const w = Math.ceil(g.measureText(s).width) + 8; g.font = m; l = cv(w * Z, 16 * Z); noHd.add(l); const b = l.getContext('2d')!; b.scale(Z, Z); b.font = 'bold 10px system-ui,Segoe UI,Roboto,sans-serif'; b.textAlign = 'center'; b.lineJoin = 'round'; b.lineWidth = 3; b.strokeStyle = '#0a0814cc'; b.strokeText(s, w / 2, 12); b.fillStyle = c; b.fillText(s, w / 2, 12); if (labels.size > 400) labels.clear(); labels.set(k, l); }
  g.drawImage(l, Math.round(x - l.width / Z / 2), Math.round(y - 12), l.width / Z, l.height / Z);
}
const CH = 12, chunks = new Map<string, { c: Cv; anim: number[] }>(); let chunkN = 0; let chunkMap = '', objRows: GameMap['objs'][] = [];
function buildRows(m: GameMap) { chunks.clear(); chunkMap = m.id; objRows = Array.from({ length: m.h }, () => []); for (const o of m.objs) objRows[o.y].push(o); }
/** Detalhes espalhados no chão, sempre iguais para o mesmo lugar do mapa. */
function decal(x: CanvasRenderingContext2D, t: number, i: number, j: number) {
  const h = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) >>> 0, n = h % 100, X = i * 32 + 4 + (h >> 7) % 20, Y = j * 32 + 4 + (h >> 12) % 20, p = (cx: number, cy: number, w: number, hh: number, c: string) => { x.fillStyle = c; x.fillRect(cx, cy, w, hh); };
  if (t === T.GRASS) {
    if (n < 6) { const c = ['#f4e36b', '#f2a0c0', '#ffffff', '#b58cff'][h % 4]; for (const [a, b] of [[0, 0], [6, 3], [2, 7], [9, 8]]) { p(X + a + 1, Y + b + 2, 1, 3, '#2f6b34'); p(X + a, Y + b, 3, 3, c); p(X + a + 1, Y + b + 1, 1, 1, '#f4c23e'); } }
    else if (n < 9) { p(X + 1, Y + 4, 2, 4, '#e8e0cc'); p(X - 1, Y + 1, 6, 3, '#c8402f'); p(X, Y + 1, 1, 1, '#fff'); p(X + 3, Y + 2, 1, 1, '#fff'); }
    else if (n < 14) { p(X, Y + 2, 5, 3, '#7c8078'); p(X + 1, Y + 1, 3, 2, '#a4a89e'); p(X + 8, Y + 4, 3, 2, '#8a8e84'); }
    else if (n < 24) for (let a = 0; a < 5; a++) p(X + a * 2, Y + 5 - (a % 3) * 2, 1, 3 + (a % 3) * 2, a % 2 ? '#74bb5f' : '#3e7a36');
  } else if (t === T.STONE) {
    if (n < 6) { let a = X, b = Y; for (let k = 0; k < 9; k++) { p(a, b, 1, 1, '#5f584e'); a += (k % 3) - 1; b += 1; } }
    else if (n < 11) { p(X, Y, 8, 2, '#5f8450'); p(X + 2, Y + 2, 5, 1, '#4b7040'); }
    else if (n < 13) { p(X, Y, 3, 2, '#c4823a'); p(X + 1, Y + 1, 1, 2, '#8a5a2f'); }
  } else if (t === T.DIRT) {
    if (n < 18) { p(X, Y, 4, 2, '#7a7468'); p(X + 1, Y, 2, 1, '#a39b8c'); }
    else if (n < 30) { p(i * 32 + 6, j * 32, 2, 32, '#7a5c3a'); p(i * 32 + 22, j * 32, 2, 32, '#7a5c3a'); }
  } else if (t === T.SNOW) {
    if (n < 4) { p(X, Y + 2, 6, 3, '#8c9aab'); p(X + 1, Y + 1, 4, 2, '#eef5fb'); }
    else if (n < 7) { p(X, Y + 4, 9, 1, '#6b5a4a'); p(X + 3, Y + 2, 1, 3, '#6b5a4a'); p(X + 6, Y + 1, 1, 4, '#6b5a4a'); }
    else if (n < 12) { p(X, Y + 4, 12, 2, '#f8fcff'); p(X + 2, Y + 3, 8, 1, '#ffffff'); p(X, Y + 6, 12, 1, '#c5d5e7'); }
  } else if (t === T.ICE) { if (n < 20) { p(X, Y, 1, 5, '#fff'); p(X - 2, Y + 2, 5, 1, '#fff'); } }
  else if (t === T.MOSS) { if (n < 7) { p(X + 1, Y + 4, 2, 4, '#d6d0c0'); p(X - 1, Y + 1, 6, 3, n % 2 ? '#3fd6c0' : '#b06bff'); } else if (n < 16) for (let a = 0; a < 5; a++) p(X + a * 2, Y + 5 - (a % 3) * 2, 1, 3 + (a % 3) * 2, a % 2 ? '#4f8f50' : '#2f6b3a'); }
  else if (t === T.DUNGEON) { if (n < 5) { p(X, Y + 3, 10, 2, '#b8b09e'); p(X - 1, Y + 2, 2, 4, '#cfc7b4'); p(X + 9, Y + 2, 2, 4, '#cfc7b4'); } else if (n < 8) { p(X, Y, 7, 6, '#b8b09e'); p(X + 1, Y + 2, 2, 2, '#1a1416'); p(X + 4, Y + 2, 2, 2, '#1a1416'); } else if (n < 16) { let a = X; for (let k = 0; k < 8; k++) { p(a, Y + k, 1, 1, '#23202b'); a += (h >> k) % 3 - 1; } } }
  else if (t === T.ASH) {
    if (n < 3) { p(X, Y, 7, 6, '#cfc7b4'); p(X + 1, Y + 6, 5, 2, '#a8a08e'); p(X + 1, Y + 2, 2, 2, '#1a1416'); p(X + 4, Y + 2, 2, 2, '#1a1416'); }
    else if (n < 7) { p(X, Y + 3, 11, 2, '#b8b09e'); p(X - 1, Y + 2, 2, 4, '#cfc7b4'); p(X + 10, Y + 2, 2, 4, '#cfc7b4'); }
    else if (n < 13) { let a = X; for (let k = 0; k < 8; k++) { p(a, Y + k, 2, 1, k % 3 ? '#ff7a2b' : '#ffd76a'); a += (h >> k) % 3 - 1; } }
  }
}
function objShadow(x: CanvasRenderingContext2D, o: GameMap['objs'][number]) {
  const sh = glowSprite('#0a0814'), put = (cx: number, cy: number, rx: number, ry: number) => x.drawImage(sh, cx - rx, cy - ry, rx * 2, ry * 2), X = o.x * 32 + 16, Y = o.y * 32;
  if (o.k === 'tree' || o.k === 'pine') put(X, Y + 28, 28, 11); else if (o.k === 'oak') put(X, Y + 28, 34, 13); else if (o.k === 'rock' || o.k === 'lamp' || o.k === 'barrel' || o.k === 'spire' || o.k === 'deadtree' || o.k === 'shroom' || o.k === 'pillar' || o.k === 'statue' || o.k === 'palm') put(X, Y + 28, 20, 8); else if (o.k === 'house' || o.k === 'stall') put(o.x * 32 + o.w * 16, (o.y + o.h) * 32, o.w * 18, 12);
}
/** Bloco 12×12 do chão já desenhado: tiles, bordas e sombras saem prontos de uma vez. */
function chunk(m: GameMap, cx: number, cy: number) {
  if (chunkN !== gfx.n) { chunkN = gfx.n; chunks.clear(); }
  const k = `${cx},${cy}`; let ch = chunks.get(k); if (ch) { chunks.delete(k); chunks.set(k, ch); return ch; }
  const S = gfx.hd ? gfx.n : 1, c = cv(CH * 32 * S, CH * 32 * S), x = c.getContext('2d')!, anim: number[] = [], x0 = cx * CH, y0 = cy * CH; noHd.add(c); hdCtx(x); x.imageSmoothingEnabled = false; x.scale(S, S); x.translate(-x0 * 32, -y0 * 32);
  for (let j = y0; j < Math.min(m.h, y0 + CH); j++) for (let i = x0; i < Math.min(m.w, x0 + CH); i++) {
    const t = m.tiles[j * m.w + i], v = (i * 7 + j * 13) % 4;
    if (t === T.WATER || t === T.LAVA || t === T.CLOUD) anim.push(i, j); else x.drawImage(tile(t, t === T.DWALL && j + 1 < m.h && m.tiles[(j + 1) * m.w + i] !== T.DWALL ? 7 : v, 0), i * 32, j * 32);
    if (t === T.DWALL) continue;
    const P = tilePrio(t), nb = (a: number, b: number, side: number) => { if (a < 0 || b < 0 || a >= m.w || b >= m.h) return; const nt = m.tiles[b * m.w + a]; if (tilePrio(nt) > P) x.drawImage(edge(nt, side, t === T.WATER), i * 32, j * 32); };
    nb(i, j - 1, 0); nb(i, j + 1, 1); nb(i - 1, j, 2); nb(i + 1, j, 3);
    if (t !== T.STONE && t !== T.WATER && t !== T.LAVA && t !== T.CLOUD && t !== T.MARBLE && t !== T.DUNGEON && t !== T.SAND) { const q = (Math.sin(i * .37 + j * .11) + Math.sin(j * .29 - i * .17) + 2) / 4; x.fillStyle = t === T.GRASS ? '#123a1a' : t === T.MOSS ? '#0a1a10' : t === T.ASH ? '#120609' : '#6a8fc8'; x.globalAlpha = q * .2; x.fillRect(i * 32, j * 32, 32, 32); x.globalAlpha = 1; }
    if (!m.solid[j * m.w + i]) { decal(x, t, i, j); if (t === T.SAND) sandDecal(x, i, j); edgeDepth(x, m, i, j, t); }
  }
  x.imageSmoothingEnabled = true; x.globalAlpha = .55;
  for (let r = Math.max(0, y0 - 4); r < Math.min(m.h, y0 + CH + 2); r++) for (const o of objRows[r]) if (o.x + o.w >= x0 - 2 && o.x <= x0 + CH + 2) objShadow(x, o);
  ch = { c, anim }; chunks.set(k, ch); if (chunks.size > (S === 3 ? 14 : 20)) chunks.delete(chunks.keys().next().value!); return ch;
}
function sandDecal(x: CanvasRenderingContext2D, i: number, j: number) {
  const h = ((i * 73856093) ^ (j * 19349663)) >>> 0, X = i * 32, Y = j * 32, q = h % 23;
  if (q === 0) { x.fillStyle = '#8f7446'; x.fillRect(X + 9, Y + 18, 7, 4); x.fillStyle = '#c9ad72'; x.fillRect(X + 10, Y + 17, 5, 2); }
  else if (q === 1) { x.fillStyle = '#6f8a3a'; for (const [a, b] of [[12, 15], [15, 12], [18, 14], [10, 19], [20, 18]]) x.fillRect(X + a, Y + b, 2, 26 - b); }
  else if (q === 2) { x.fillStyle = '#f2e7cf'; x.fillRect(X + 20, Y + 9, 4, 3); x.fillStyle = '#b39a70'; x.fillRect(X + 21, Y + 11, 2, 1); }
  else if (q < 7) { x.fillStyle = '#c4a262'; x.globalAlpha = .55; x.fillRect(X + h % 18, Y + 6 + (h >> 5) % 20, 12, 1); x.fillRect(X + 4 + (h >> 3) % 16, Y + 8 + (h >> 7) % 18, 9, 1); x.globalAlpha = 1; }
}
/** Sombra de encosto em paredes e brilho nas margens de água e lava. */
function edgeDepth(x: CanvasRenderingContext2D, m: GameMap, i: number, j: number, t: number) {
  if (t === T.WATER || t === T.LAVA || t === T.CLOUD) return;
  const at = (a: number, b: number) => a < 0 || b < 0 || a >= m.w || b >= m.h ? -1 : m.tiles[b * m.w + a], X = i * 32, Y = j * 32;
  const band = (c: string, al: number, f: (d: number, w: number) => void) => { x.fillStyle = c; for (let d = 0; d < 3; d++) { x.globalAlpha = al * (1 - d / 3); f(d * 3, 3); } x.globalAlpha = 1; };
  const up = at(i, j - 1), dn = at(i, j + 1), l = at(i - 1, j), rr = at(i + 1, j);
  if (up === T.DWALL) band('#05030a', .55, (d, w) => x.fillRect(X, Y + d, 32, w));
  if (l === T.DWALL) band('#05030a', .34, (d, w) => x.fillRect(X + d, Y, w, 32));
  if (rr === T.DWALL) band('#05030a', .34, (d, w) => x.fillRect(X + 32 - d - w, Y, w, 32));
  for (const [nt, a, b] of [[up, 0, -1], [dn, 0, 1], [l, -1, 0], [rr, 1, 0]] as number[][]) {
    if (nt !== T.WATER && nt !== T.LAVA && nt !== T.CLOUD) continue; const c = nt === T.LAVA ? '#ff7a2b' : nt === T.CLOUD ? '#e8f1ff' : '#0d2a3c', al = nt === T.WATER ? .3 : .42;
    band(c, al, (d, w) => { if (b < 0) x.fillRect(X, Y + d, 32, w); else if (b > 0) x.fillRect(X, Y + 32 - d - w, 32, w); else if (a < 0) x.fillRect(X + d, Y, w, 32); else x.fillRect(X + 32 - d - w, Y, w, 32); });
  }
}
const okCol = (c: unknown): c is string => typeof c === 'string' && c.length === 7;
const GRADE: Record<string, [string, string, number]> = { valoria: ['#ffe9b0', '#2a3a6a', .3], frostvale: ['#dff1ff', '#1d3a78', .34], infernal: ['#ffb070', '#3a0812', .42], eldergrove: ['#d8ffb0', '#0a2a20', .38], ashen: ['#8a80b0', '#0a0818', .4], celestial: ['#ffe2b0', '#34488f', .62], solmira: ['#ffe0a0', '#7a3a20', .34], dunas: ['#fff0b8', '#8a4a20', .38] };
const FOG: Record<string, string> = { frostvale: '#dcebff', eldergrove: '#7fbf8a', ashen: '#3a3550', infernal: '#5a2418', dunas: '#f0d8a0' };
/** Escuridão fixa dos mundos de alto nível (0 = dia, 1 = breu). */
type Amb = 'snow' | 'ash' | 'embers' | 'fireflies' | 'sand' | 'motes' | 'void' | 'spores' | 'wisps';
/** 0.66: cidades também ganham partículas 3D leves (poeira dourada em Valoria, areia em Solmira). */
const AMB_EXTRA: Record<string, { amb: Amb; c: string[]; n?: number }> = { valoria: { amb: 'motes', c: ['#fff1c8', '#ffe08a'], n: .35 }, solmira: { amb: 'sand', c: ['#e9cf94', '#d8b46a'], n: .5 } };
/** Clima e luz de cada mundo: partículas no ar, cor da noite, brilho de chão e neblina. */
const MAP_FX: Record<string, { amb: Amb; c: string[]; n?: number; night?: [number, number, number]; glow?: [number, string, number, number, number][]; fog?: string }> = {
  frostvale: { amb: 'snow', c: ['#ffffff', '#dff2ff'] }, cume: { amb: 'snow', c: ['#ffffff', '#cfeeff'], n: 1.3 },
  eldergrove: { amb: 'fireflies', c: ['#c6ff7a', '#ffe98a'], n: .5 }, infernal: { amb: 'embers', c: ['#ffd76a', '#ff7a2b'], glow: [[T.LAVA, '#ff5a1c', 118, .34, 4]] },
  ashen: { amb: 'ash', c: ['#8a8496', '#5f596c'] }, celestial: { amb: 'motes', c: ['#ffe9a8', '#fff6d8'], n: .7 }, dunas: { amb: 'sand', c: ['#e9cf94', '#d8b46a'] },
  pantano: { amb: 'spores', c: ['#b6f06a', '#7dd65a'], night: [120, 160, 112], glow: [[T.WATER, '#7dff6a', 64, .12, 5]], fog: '#9ad48a' },
  vulcao: { amb: 'embers', c: ['#ffd76a', '#ff6a2b', '#ff3a1a'], n: 1.2, night: [176, 104, 84], glow: [[T.LAVA, '#ff5a1c', 118, .38, 4]] },
  necropole: { amb: 'wisps', c: ['#9fffe0', '#cfe8ff'], n: .35, night: [86, 104, 120], fog: '#8ab8b0' },
  sombria: { amb: 'fireflies', c: ['#7dffd0', '#c6ff7a', '#8ad0ff'], n: .8, night: [74, 98, 140], fog: '#6a8ab8' },
  abismo: { amb: 'motes', c: ['#8ae8ff', '#c8f4ff', '#a08aff'], n: .55, night: [78, 128, 172] },
  caos: { amb: 'embers', c: ['#ff4a5a', '#ffb13d', '#ff2a6a'], n: 1.1, night: [166, 78, 92], glow: [[T.LAVA, '#ff3a2a', 118, .36, 4]] },
  rubra: { amb: 'embers', c: ['#ff3a4a', '#ff8a8a', '#a01a2a'], n: .8, night: [150, 70, 80], fog: '#8a1a2a' },
  jardim: { amb: 'motes', c: ['#fff1a8', '#ffffff', '#ffe08a'], n: .9, night: [255, 246, 220] },
  forja: { amb: 'embers', c: ['#ff8a2a', '#ffd76a', '#ff4a1a'], n: 1.3, night: [176, 96, 70], glow: [[T.LAVA, '#ff5a1a', 118, .4, 4]] },
  estrelas: { amb: 'void', c: ['#ffffff', '#b07aff', '#8ad0ff'], n: 1.2, night: [70, 70, 140], fog: '#5a4aff' },
  criador: { amb: 'motes', c: ['#ffffff', '#ffd76a', '#fff8e0'], n: 1, night: [235, 228, 210], fog: '#ffe8a0' },
  vazio: { amb: 'void', c: ['#c58bff', '#8ad0ff', '#ffffff'], n: .9, night: [118, 88, 172], fog: '#8a6aff' },
};
let shakeUntil = 0, shakeAmp = 0;
const DARK_MAPS: Record<string, number> = { pantano: .45, vulcao: .55, necropole: .92, sombria: .7, abismo: .85, caos: .5, vazio: .75 };
const RAYS = new Set(['valoria', 'solmira', 'dunas', 'eldergrove']);
/** Luz solar, névoa e cor de cada mapa, em tela cheia e abaixo dos nomes. */
function atmosphere(W: number, H: number, ts: number, night: number) {
  if (quality === 0 || !map) return; g.setTransform(1, 0, 0, 1, 0, 0); const sm = g.imageSmoothingEnabled; g.imageSmoothingEnabled = true;
  const fog = FOG[map.id]; if (fog) { for (let i = 0; i < 6; i++) { const w = W * (.55 + i * .07), h = H * .3, x = ((ts * (.012 + i * .004) + i * W * .37) % (W + w)) - w, y = H * (.12 + i * .15) + Math.sin(ts / 4200 + i) * 22; g.globalAlpha = map.id === 'ashen' ? .34 : .16; g.drawImage(glowSprite(fog), x, y, w, h); } g.globalAlpha = 1; }
  if (RAYS.has(map.id) && night < .55) { const gr = g.createLinearGradient(0, 0, 0, H * .95); gr.addColorStop(0, '#fff3c855'); gr.addColorStop(1, '#fff3c800'); g.globalCompositeOperation = 'lighter'; g.fillStyle = gr; for (let i = 0; i < 5; i++) { const x = W * (.04 + i * .23) + Math.sin(ts / 5000 + i * 2) * 30, w = W * (.05 + (i % 3) * .025), sl = H * .5; g.globalAlpha = (.2 + Math.sin(ts / 2300 + i * 1.7) * .08) * (1 - night * 1.6); g.beginPath(); g.moveTo(x, 0); g.lineTo(x + w, 0); g.lineTo(x + w - sl, H); g.lineTo(x - sl, H); g.fill(); } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
  const G = GRADE[map.id]; if (G && quality === 2 && false) { /* 0.66: a cor de filme agora é feita na placa de vídeo (gfx.ts) */ const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, G[0]); gr.addColorStop(1, G[1]); g.globalCompositeOperation = 'soft-light'; g.globalAlpha = G[2]; g.fillStyle = gr; g.fillRect(0, 0, W, H); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
  g.imageSmoothingEnabled = sm; g.setTransform(Z, 0, 0, Z, camOX * Z, camOY * Z);
}
let camOX = 0, camOY = 0;
function shadow(x: number, y: number, rx: number, ry: number) { const sm = g.imageSmoothingEnabled; g.imageSmoothingEnabled = true; g.globalAlpha = .55; g.drawImage(glowSprite('#0a0814'), x - rx, y - ry, rx * 2, ry * 2); g.globalAlpha = 1; g.imageSmoothingEnabled = sm; }
const lerpCol = (a: number[], b: number[], t: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`;
function nightFactor() { const p = Date.now() / 1200000 % 1; return Math.max(0, Math.min(1, Math.sin(p * 6.283) * 1.7 - .25)); } // ciclo de 20 minutos, igual para todos
function drawObj(o: GameMap['objs'][number], ts: number) {
  let s = objSprite(o), X = o.x * 32 + s.ox, Y = o.y * 32 + s.oy;
  if (o.k === 'rock' && (o.x + o.y) % 5 === 0) { g.drawImage(crystalSprite(o.v % 2), o.x * 32 - 2, o.y * 32 - 14); return; }
  if (o.k === 'house' && Math.random() < .05) parts.push({ x: o.x + o.w * .75, y: o.y - .9, vx: .2, vy: -.7, life: 0, max: 1.8, c: '#c9c9d6', s: 4 });
  if (o.k === 'fountain' && Math.random() < .5) parts.push({ x: o.x + 1.5 + (Math.random() - .5) * .2, y: o.y + 1, vx: (Math.random() - .5) * 2, vy: -3.5, life: 0, max: .6, c: '#a8dcff', s: 2, g: 12 });
  if (s.sway) { const q = Math.sin(ts / 700 + o.x * 1.7 + o.y) * 2, a = 18, b = 38; g.drawImage(s.c, 0, 0, s.c.width, a, X + Math.round(q), Y, s.c.width, a); g.drawImage(s.c, 0, a, s.c.width, b - a, X + Math.round(q * .5), Y + a, s.c.width, b - a); g.drawImage(s.c, 0, b, s.c.width, s.c.height - b, X, Y + b, s.c.width, s.c.height - b); }
  else g.drawImage(s.c, X, Y);
}
const npcLooks: Look[] = [{ hc: '#000', hs: 0 }, { hc: '#d8dde6', hs: 2, robe: '#6a3f96' }, { hc: '#b23a2e', hs: 0, armor: '#7a5230', weapon: 'iron_axe', boots: '#3c2a1c' }, { hc: '#2b2230', hs: 0, helm: '#8b95a6', armor: '#8b95a6', pants: '#5c6577', weapon: 'short_sword' }, lookFromGear('Dark Warrior', '#d9b24a', 2, { helm: null, armor: 'lion_armor', pants: 'lion_pants', boots: 'lion_boots', weapon: 'frost_blade' }), { hc: '#d8dde6', hs: 1, armor: '#3e5a9a', pants: '#2a3a68', boots: '#c9a44c' }, { hc: '#e8e6df', hs: 2, robe: '#7a2f3a', weapon: 'glacier_staff' }];
const skillLock: Record<number, number> = {}, lootTried = new Set<number>();
/** Auto ataque: poções, habilidades e ataca o monstro mais próximo. Auto coleta: anda até os itens caídos por perto. */
function autoPlay(a: Ent, ts: number) {
  const m0 = me!, ready = (s: { n: number; mana: number; lvl?: number }) => m0.level >= (s.lvl ?? 1) && m0.mp >= s.mana && ts > (cds[s.n]?.until ?? 0) && ts > (skillLock[s.n] ?? 0), cast = (s: { n: number }, id: number) => { skillLock[s.n] = ts + 500; send({ t: 'k', n: s.n, id }); };
  const heal = myCls.skills.find(s => s.kind === 'heal');
  if (auto) { if (m0.hp < m0.maxHp * .4) potion('pot_hp'); else if (m0.mp < m0.maxMp * .25) potion('pot_mp'); if (heal && m0.hp < m0.maxHp * .6 && ready(heal)) return cast(heal, 0); }
  let t = ents.get(target); if (!t || t.k !== 'm') t = undefined;
  if (!t && autoLoot) {
    let drop: Ent | null = null, bd = auto ? 6 : 8; for (const e of ents.values()) if (e.k === 'd' && !lootTried.has(e.id) && (lootMode !== 1 || isJewelKey(e.info.key))) { const d = Math.hypot(e.x - a.x, e.y - a.y); if (d < bd) { bd = d; drop = e; } }
    if (drop) { lootTried.add(drop.id); if (lootTried.size > 300) lootTried.clear(); send({ t: 'g', x: drop.x, y: drop.y }); startPred(drop.x, drop.y); autoAt = ts + Math.min(1400, 250 + bd * 210); return; }
  }
  if (!auto) return;
  if (!t) { const near = nearestMob(14); if (near) { attack(near); t = near; } else return; }
  const dist = Math.hypot(t.x - a.x, t.y - a.y);
  for (const s of [...myCls.skills].reverse()) {
    if (!ready(s)) continue;
    if (s.kind === 'buff' || s.kind === 'summon') { if (dist < 9) return cast(s, 0); continue; }
    if (s.kind === 'heal' || s.kind === 'teleport') continue;
    if (selfArea(s) ? dist <= (s.radius ?? 2.5) - .4 : dist <= skillReach(s) - .2) return cast(s, selfArea(s) ? 0 : t.id);
  }
}
function drawNpc(n: Npc) { if (n.id === 'prensa') { shadow(n.x * 32, n.y * 32 + 4, 28, 9); g.drawImage(pressSprite(), Math.round(n.x * 32) - 26, Math.round(n.y * 32) - 56); return; } if (n.id === 'bau') { shadow(n.x * 32, n.y * 32 + 4, 24, 8); g.drawImage(chestSprite(), Math.round(n.x * 32) - 22, Math.round(n.y * 32) - 34); return; } if (n.id === 'artifice') { const w = wingSprites('arcane_wizard', 1)[Math.floor(performance.now() / 135) % 6], fw = w.width / 2; g.imageSmoothingEnabled = true; g.drawImage(w, Math.round(n.x * 32 - fw / 2), Math.round(n.y * 32) - 27 - WING_ROOT, fw, w.height / 2); g.imageSmoothingEnabled = false; } shadow(n.x * 32, n.y * 32 + 2, 15, 6); g.drawImage(heroSprites(npcLooks[n.look])[0][0], Math.round(n.x * 32 - FRAME_W / 2), Math.round(n.y * 32 - FRAME_H + 6)); }
let meFrame: { c: CanvasImageSource; x: number; y: number } | null = null;
function drawEnt(e: Ent, ts: number) {
  const X = Math.round(e.x * 32), Y = Math.round(e.y * 32);
  if (e.k === 'p') {
    e.look ??= heroSprites(e.id === you && items.length ? myGear() : lookFromGear(e.info.cls, HAIR_COLORS[e.info.hc], e.info.hs, e.info));
    const Yb = Y + (!e.moving && ts > e.atkUntil ? Math.round(Math.sin(ts / 420 + e.id) * .7) : 0);
    const f = e.hp <= 0 ? 5 : ts < e.atkUntil ? 4 : e.moving ? [0, 1, 0, 3][Math.floor(e.anim) % 4] : 0;
    if (e.id === target) { g.strokeStyle = '#ffd24a'; g.lineWidth = 2; g.beginPath(); g.ellipse(X, Y + 3, 14, 6, 0, 0, 6.3); g.stroke(); }
    let petDraw: (() => void) | null = null;
    if (e.info.pet) { // pet: segue ao lado do jogador, com atraso e flutuando
      const dtp = Math.min(.1, (ts - (e.pt ?? ts)) / 1000); e.pt = ts; const side = e.dir === 3 ? 1 : -1, tx = e.x + side * 1.35, ty = e.y + .2;
      if (e.px === undefined || Math.hypot(tx - e.px, ty - (e.py ?? 0)) > 6) { e.px = tx; e.py = ty; } else { e.px += (tx - e.px) * Math.min(1, dtp * 4.5); e.py! += (ty - e.py!) * Math.min(1, dtp * 4.5); }
      if (e.dir === 2 || e.dir === 3) e.pf = e.dir === 3 ? 1 : 0;
      const fly = e.info.pet === 'pet_angel' || e.info.pet === 'pet_imp' || e.info.pet === 'pet_dragon', walking = Math.hypot(tx - e.px, ty - e.py!) > .08, pfr = Math.floor(ts / (fly ? 160 : walking ? 120 : 600) + e.id) % 2;
      const sp = petSprites(e.info.pet)[pfr][e.pf ?? 0], PX = Math.round(e.px * 32), PY = Math.round(e.py! * 32), lift = fly ? 14 + Math.round(Math.sin(ts / 300 + e.id) * 3) : 0;
      shadow(PX, PY + 3, fly ? 8 : 12, fly ? 3 : 5); petDraw = () => { g.drawImage(sp, PX - 20, PY - 37 - lift, 40, 40); };
      if (e.info.pet === 'pet_dragon' || e.info.pet === 'pet_fenrir') { if (Math.random() < .15) parts.push({ x: e.px + (Math.random() - .5) * .6, y: e.py! - .4 - lift / 32 - Math.random() * .4, vx: 0, vy: -.6, life: 0, max: .6, c: ITEMS[e.info.pet].blade!, s: 2 }); }
    }
    shadow(X, Y + 3, 15, 6); const wd = e.info.wings ? ITEMS[e.info.wings] : null, wf2 = wd ? wingSprites(wd.cls!, wd.wtier!)[Math.floor(ts / (e.moving ? 75 : 135) + e.id) % 6] : null, drawW = () => { if (!wf2) return; const fw = wf2.width / 2, fh = wf2.height / 2, nw = e.dir === 2 || e.dir === 3 ? fw * .62 : fw; g.imageSmoothingEnabled = true; g.drawImage(wf2, Math.round(X - nw / 2), Yb - 27 - WING_ROOT, nw, fh); g.imageSmoothingEnabled = false; }; if (e.dir !== 1) drawW(); g.drawImage(e.look[e.dir][f], X - FRAME_W / 2, Yb - FRAME_H + 6); if (e.id === you) meFrame = { c: e.look[e.dir][f], x: X - FRAME_W / 2, y: Yb - FRAME_H + 6 }; if (e.dir === 1) drawW(); { const tier = glowTier(e.info.plus ?? 0); if (tier) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = .11 + Math.sin(ts / 260) * .07; g.drawImage(tintFrame(e.look[e.dir][f], tier), X - FRAME_W / 2, Yb - FRAME_H + 6); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; if ((e.info.plus ?? 0) >= 13 && Math.random() < .3) parts.push({ x: e.x + (Math.random() - .5) * .8, y: e.y - Math.random(), vx: 0, vy: -1, life: 0, max: .6, c: tier, s: 2 }); } }
    if (ts < (e.flash ?? 0)) { g.globalCompositeOperation = 'lighter'; g.drawImage(e.look[e.dir][f], X - FRAME_W / 2, Yb - FRAME_H + 6); g.globalCompositeOperation = 'source-over'; } petDraw?.(); return;
  }
  if (e.info.g && Math.random() < .12) parts.push({ x: e.x + (Math.random() - .5) * 1.2, y: e.y - Math.random() * 1.4, vx: 0, vy: -1.2, life: 0, max: .7, c: Math.random() < .5 ? '#ffe08a' : '#fff8d0', s: 2 });
  const sp = e.info.g ? goldSprites(e.info.mob) : mobSprites(e.info.mob), sz = mobSize(e.info.mob), fr = Math.floor(ts / 280 + e.id) % 2, c = sp[fr][e.dir === 3 ? 1 : 0], lunge = ts < e.atkUntil ? 4 : 0;
  if (e.id === target) { g.strokeStyle = '#ff5a5a'; g.lineWidth = 2; g.beginPath(); g.ellipse(X, Y + 2, sz * .55, sz * .24, 0, 0, 6.3); g.stroke(); }
  const kk = e.info.wb ? 1.4 : 1, cw = c.width * kk, ch = c.height * kk; if (e.info.wb && Math.random() < .3) parts.push({ x: e.x + (Math.random() - .5) * 2.4, y: e.y - Math.random() * 2.2, vx: 0, vy: -1, life: 0, max: .9, c: Math.random() < .5 ? '#ff3a2a' : '#2a0a12', s: 3 }); shadow(X, Y + 2, sz * .55 * kk, sz * .22 * kk); g.drawImage(c, X - cw / 2 + (e.dir === 3 ? -lunge : lunge), Y - ch + 6, cw, ch); if (ts < (e.flash ?? 0)) { g.globalCompositeOperation = 'lighter'; g.drawImage(c, X - cw / 2 + (e.dir === 3 ? -lunge : lunge), Y - ch + 6, cw, ch); g.globalCompositeOperation = 'source-over'; }
}
showChars();

/** Arruma o HUD sozinho: painéis do alto (missão, grupo, chefe, arena, duelo, alvo) nunca ficam um em cima do outro,
 *  o ranking do chefe procura um canto livre e as mensagens do sistema desviam do que estiver na tela. */
function hudLayout() {
  const W = innerWidth, H = innerHeight, vis = (e: HTMLElement | null): e is HTMLElement => !!e && getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0;
  const hit = (a: DOMRect, b: DOMRect) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 4 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2;
  const q = (s: string) => document.querySelector<HTMLElement>(s), placed: DOMRect[] = [];
  { const mn = q('.menu'), b0 = q('#bar'); if (mn) { mn.style.maxHeight = ''; if (mn.classList.contains('open') && vis(b0)) { const mr = mn.getBoundingClientRect(), br = b0.getBoundingClientRect(); if (Math.min(mr.right, br.right) - Math.max(mr.left, br.left) > 4 && mr.bottom > br.top - 6) mn.style.maxHeight = `${Math.max(120, Math.round(br.top - mr.top - 8))}px`; } } }
  for (const s of ['#portrait', '#minimap', '.menu', '#lootc']) { const e = q(s); if (vis(e)) placed.push(e.getBoundingClientRect()); }
  { const ch = q('#chat'), lg = q('#log'); if (ch && lg && !ch.classList.contains('big') && vis(lg) && lg.getBoundingClientRect().top < H * .5) { const a = lg.getBoundingClientRect(), b = ch.getBoundingClientRect(); placed.push(new DOMRect(Math.min(a.left, b.left), Math.min(a.top, b.top), Math.max(a.right, b.right) - Math.min(a.left, b.left), Math.max(a.bottom, b.bottom) - Math.min(a.top, b.top))); } } // o chat normal empurra a missão e o grupo para baixo; o chat grande fica por cima de tudo
  const bar = q('#bar'), barR = vis(bar) ? bar.getBoundingClientRect() : null;
  for (const s of ['#tframe', '#bossbar', '#arenabar', '#duelbar', '#party', '#qtrack']) {
    const e = q(s); if (!e) continue; e.style.top = ''; if (!vis(e)) continue;
    let r = e.getBoundingClientRect(); if (s === '#qtrack' && r.top > H * .55) { placed.push(r); continue; } // a missão fica embaixo no celular deitado
    for (let k = 0; k < 8; k++) { const o = placed.find(p => hit(r, p)); if (!o) break; e.style.top = `${Math.round(o.bottom + 5)}px`; r = e.getBoundingClientRect(); }
    placed.push(r);
  }
  const wb = q('#wbrank');
  if (wb) { const disp = wb.style.display; wb.style.cssText = ''; wb.style.display = disp; wb.classList.remove('mini');
    if (vis(wb)) { const blocked = () => { const r = wb.getBoundingClientRect(); return placed.some(p => hit(r, p)) || r.bottom > H - 4 || r.top < 0; };
      const tries: (() => void)[] = [() => {}, () => { const below = Math.max(0, ...placed.filter(p => p.right > W - 200 && p.top < H * .5).map(p => p.bottom)); Object.assign(wb.style, { left: 'auto', right: '8px', bottom: 'auto', top: `${Math.round(below + 6)}px` }); },
        () => { const below = Math.max(0, ...placed.filter(p => p.left < W / 2 + 90 && p.right > W / 2 - 90 && p.top < H * .5).map(p => p.bottom)); Object.assign(wb.style, { left: `${Math.round(W / 2 - wb.offsetWidth / 2)}px`, right: 'auto', bottom: 'auto', top: `${Math.round(below + 6)}px` }); }];
      const area = (a: DOMRect, b: DOMRect) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
      const score = () => { const r = wb.getBoundingClientRect(); return placed.reduce((n, p) => n + area(r, p) * 4, 0) + (barR && W < 900 ? area(r, barR) : 0) + Math.max(0, r.bottom - H) * 999 + Math.max(0, -r.top) * 999; };
      let best = Infinity, pick: [boolean, number] = [false, 0];
      for (const mini of [false, true]) for (let i = 0; i < tries.length; i++) { wb.style.cssText = ''; wb.style.display = disp; wb.classList.toggle('mini', mini); tries[i](); const sc = score() + (mini ? 1 : 0); if (sc < best - .5) { best = sc; pick = [mini, i]; } }
      wb.style.cssText = ''; wb.style.display = disp; wb.classList.toggle('mini', pick[0]); tries[pick[1]](); placed.push(wb.getBoundingClientRect()); } }
  const nt = q('#notes');
  if (nt) { nt.style.cssText = '';
    if (barR) { const n0 = nt.getBoundingClientRect(); if (Math.min(barR.right, n0.right) - Math.max(barR.left, n0.left) > 4 && n0.bottom > barR.top - 4 && barR.top > H * .6 && W >= 700) nt.style.bottom = `${Math.round(H - barR.top + 6)}px`; }
    let r = nt.getBoundingClientRect();
    for (const p of placed) if (p.top > H * .3 && p.top < r.bottom && p.bottom > r.top + 4 && p.left >= W * .2 && p.right <= W * .8 && Math.min(p.right, r.right) - Math.max(p.left, r.left) > 4) { nt.style.bottom = `${Math.round(H - p.top + 4)}px`; r = nt.getBoundingClientRect(); }
    let L = r.left, R = r.right;
    for (const p of barR ? [...placed, barR] : placed) { if (!(p.top < r.bottom && p.bottom > r.top - 200)) continue; if (Math.min(p.right, R) - Math.max(p.left, L) <= 4) continue;
      if (p.bottom > r.bottom - 40 && p.right < W * .45) L = Math.max(L, p.right + 6); else if (p.bottom > r.bottom - 40 && p.left > W * .55) R = Math.min(R, p.left - 6); }
    if (R - L < 170) { nt.style.maxHeight = '0px'; return; } // sem espaço: esconde as mensagens até sobrar lugar
    if (L !== r.left || R !== r.right) Object.assign(nt.style, { left: `${Math.round(L)}px`, width: `${Math.round(R - L)}px`, transform: 'none' });
    r = nt.getBoundingClientRect();
    { const above = placed.filter(p => p.top < r.top + 4 && p.bottom > r.top + 4 && Math.min(p.right, r.right) - Math.max(p.left, r.left) > (r.right - r.left) * .4); // algo grande (como o chat aumentado) desce por cima dos avisos: os avisos vão para baixo dele
      if (above.length) { const top = Math.max(...above.map(p => p.bottom)) + 6, lim = Math.min((barR && barR.left < r.right ? barR.top : H - 30), ...placed.filter(p => p.top >= top - 2 && Math.min(p.right, r.right) - Math.max(p.left, r.left) > 4).map(p => p.top)) - top - 6; Object.assign(nt.style, { top: `${Math.round(top)}px`, bottom: 'auto', maxHeight: `${Math.max(0, Math.round(lim))}px` });
        const kids = [...nt.children] as HTMLElement[]; for (const c of kids) c.classList.remove('cut'); let h = kids.reduce((n, c) => n + c.offsetHeight + 3, 0); for (const c of kids.slice(0, -1)) { if (h <= lim) break; h -= c.offsetHeight + 3; c.classList.add('cut'); } if (lim < 24) nt.style.maxHeight = '0px'; return; } }
    const roof = Math.max(H * .5 + 12, ...placed.filter(p => p.bottom <= r.bottom && p.top < H * .6 && Math.min(p.right, r.right) - Math.max(p.left, r.left) > 4).map(p => p.bottom));
    for (const c of nt.children) c.classList.remove('cut');
    if (roof > r.top - 4) { const room = Math.max(0, Math.round(r.bottom - roof - 6)); nt.style.maxHeight = `${room}px`; // esconde os avisos mais antigos inteiros em vez de cortar no meio
      const kids = [...nt.children] as HTMLElement[]; let h = kids.reduce((n, c) => n + c.offsetHeight + 3, 0); for (const c of kids.slice(0, -1)) { if (h <= room) break; h -= c.offsetHeight + 3; c.classList.add('cut'); } } }
}
(window as any).__hud = hudLayout; setInterval(hudLayout, 250); addEventListener('resize', () => setTimeout(hudLayout, 50));
