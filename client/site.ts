import { GUILD_COLORS } from '../shared/data';
import { upcomingBosses, WB_NAMES, WB_LIFE, arenaAt, nextArena } from '../shared/events';
import { VERSION, CHANGELOG } from '../shared/version';
import { fmtRes, CLASSES, HAIR_COLORS, ITEMS, MOBS, SETS, WING_THEME } from '../shared/data';
import { FRAME_H, FRAME_W, hdOf, heroSprites, lookFromGear, wingSprites, WING_ROOT } from './art';

const $ = <E extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as E;
const el = (t: string, c?: string, x?: string | number) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = String(x); return e; };
async function api(p: string, b?: unknown) { const r = await fetch('/api/' + p, b === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error ?? 'Falha de conexão.'), { status: r.status }); return j; }
const fmt = (n: number) => Number(n).toLocaleString('pt-BR');

// ---------- abertura e vitrine com as artes pintadas (public/art) ----------
const SHOW: Record<string, { role: string; c: string; tag: string }> = {
  dark_warrior: { role: 'Guerreiro', c: '#7f9cd8', tag: 'Aço, fúria e muita vida. Segura a linha de frente e gira a arma no meio dos inimigos.' },
  arcane_wizard: { role: 'Mago', c: '#4f8dff', tag: 'Fogo, gelo, raio e meteoro. Dano altíssimo à distância, mas pouca defesa.' },
  mystic_archer: { role: 'Arqueira', c: '#6fd08a', tag: 'Veloz, com cura e um espírito da mata que luta ao seu lado.' },
  spell_knight: { role: 'Cavaleiro mágico', c: '#e0556a', tag: 'Espada numa mão, fogo na outra. Mistura força e energia.' },
  shadow_summoner: { role: 'Invocadora', c: '#a86bff', tag: 'Invoca sombras e amaldiçoa os inimigos para que recebam mais dano.' },
};
const HERO_ORDER = ['shadow_summoner', 'mystic_archer', 'dark_warrior', 'arcane_wizard', 'spell_knight'];
const WORLDS: [string, string, string][] = [['valoria', 'Valoria', 'Cidade inicial'], ['frostvale', 'Frostvale', 'A partir do nível 1'], ['eldergrove', 'Eldergrove', 'A partir do nível 10'], ['infernal', 'Infernal Dominion', 'A partir do nível 20'], ['ashen', 'Ashen Depths', 'A partir do nível 32'], ['celestial', 'Celestial Ruins', 'A partir do nível 60'], ['solmira', 'Solmira', 'Cidade do deserto · nível 70'], ['dunas', 'Dunas de Solmira', 'A partir do nível 70']];
const BOSSES: [string, string, string, number][] = [['hrimara', 'Hrímara, a Soberana', 'Frostvale', 24], ['aracnia', 'Aracnia, Mãe da Teia', 'Eldergrove', 28], ['ignarok', 'Ignarok, o Dragão Ancestral', 'Infernal Dominion', 60], ['vorgath', 'Vorgath, Rei da Cripta', 'Ashen Depths', 65]];
const MONSTERS: [string, string][] = [['gelatina', 'Gelatina Gélida'], ['lobo', 'Lobo Geladiço'], ['aranha', 'Aranha Tecelã'], ['esqueleto', 'Esqueleto Guerreiro']];
const WEAPONS: [string, string][] = [['w_sword_44', 'Espada do Crepúsculo'], ['w_gsword_70', 'Montante Infernal'], ['w_axe_26', 'Machado Rúnico'], ['w_mace_26', 'Maça Estrelada'], ['w_spear_56', 'Tridente Abissal'], ['w_staff_26', 'Cajado Astral'], ['w_scepter_56', 'Cetro das Almas'], ['w_bow_56', 'Arco Celestial'], ['w_crossbow_44', 'Besta Glacial']];
const img = (src: string, alt = '') => { const i = document.createElement('img'); i.src = src; i.alt = alt; i.loading = 'lazy'; i.decoding = 'async'; return i; };
/** Os personagens como estão no jogo (modelos 3D KayKit com as cores de cada classe), renderizados em imagem. */
const classPic = (k: string) => `/art/herois/${k}.webp`;

function heroScene() {
  // cenários pintados se revezando no fundo
  const bg = $('#hbg'), layers = WORLDS.map(([k]) => { const d = el('div'); d.style.backgroundImage = `url(/art/maps/${k}.jpg)`; bg.append(d); return d; });
  let cur = 0; layers[0].classList.add('on');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!still) setInterval(() => { if (document.hidden) return; layers[cur].classList.remove('on'); cur = (cur + 1) % layers.length; layers[cur].classList.add('on'); }, 7000);
  // as 5 classes lado a lado
  const line = $('#hline');
  HERO_ORDER.forEach((k, i) => { const f = el('figure', i === 2 ? 'hf mid' : 'hf'); f.style.setProperty('--c', SHOW[k].c); f.style.setProperty('--i', String(i)); const im = img(classPic(k), CLASSES[k].name); im.loading = 'eager'; f.append(im, el('figcaption', '', CLASSES[k].name)); line.append(f); });
  // brasas subindo
  const em = $('#embers'); if (!still) for (let i = 0; i < 34; i++) { const e = el('i'); e.style.left = `${Math.random() * 100}%`; e.style.setProperty('--dx', `${(Math.random() - .5) * 120}px`); e.style.animationDuration = `${7 + Math.random() * 9}s`; e.style.animationDelay = `${-Math.random() * 14}s`; const s = 2 + Math.random() * 3; e.style.width = e.style.height = `${s}px`; em.append(e); }
}

function showcase() {
  const cg = $('#cgrid'); cg.replaceChildren();
  for (const k of Object.keys(CLASSES)) { const s = SHOW[k] ?? { role: '', c: '#e9c46a', tag: CLASSES[k].desc }, a = el('a', 'ccard') as HTMLAnchorElement; a.href = '#classes'; a.style.setProperty('--c', s.c); const pic = el('div', 'pic'); pic.append(img(classPic(k), CLASSES[k].name)); const t = el('div', 'tx'); t.append(el('div', 'role', s.role), el('h3', '', CLASSES[k].name), el('p', '', s.tag)); a.append(pic, t); cg.append(a); }
  const wg = $('#wgrid'); wg.replaceChildren();
  for (const [k, n, lv] of WORLDS) { const c = el('div', 'wcard'), t = el('div'); t.append(el('b', '', n), el('span', lv.startsWith('Cidade') ? 'city' : '', lv)); c.append(img(`/art/maps/${k}.jpg`, n), t); wg.append(c); }
  const bg = $('#bgrid'); bg.replaceChildren();
  for (const [k, n, map, lv] of BOSSES) { const c = el('div', 'bcard'), t = el('div'); t.append(el('b', '', n), el('span', '', map)); c.append(img(`/art/site/${k}.jpg`, n), el('span', 'lv', `Nível ${lv}`), t); bg.append(c); }
  const mr = $('#mrow'); mr.replaceChildren();
  for (const [k, n] of MONSTERS) { const f = el('figure'); f.append(img(`/art/site/${k}.jpg`, n), el('figcaption', '', n)); mr.append(f); }
  const ag = $('#agrid'); ag.replaceChildren();
  for (const [k, n] of WEAPONS) { const d = el('div', 'aw'); d.title = n; d.append(img(`/art/weapons/${k}.png`, n), el('span', '', n)); ag.append(d); }
}

// ---------- classes ----------
function classes() {
  const box = $('#classlist'); box.replaceChildren();
  for (const k of Object.keys(CLASSES)) {
    const c = CLASSES[k], s = SHOW[k], card = el('article', 'cls'), pic = el('div', 'pic'); card.style.setProperty('--c', s?.c ?? '#e9c46a'); pic.append(img(classPic(k), c.name));
    const t = el('div', 'clst'); t.append(el('h3', '', c.name), el('div', 'role', s?.role ?? ''), el('p', '', s ? `${c.desc} ${s.tag}` : c.desc)); const sk = el('ul'); c.skills.forEach(x => sk.append(el('li', '', x.name))); t.append(sk, el('small', '', `Sets: ${Object.values(SETS).filter(x => x.cls === k).sort((a, b) => a.lvl - b.lvl).map(x => x.name).join(', ')}`)); card.append(pic, t); box.append(card);
  }
}

// ---------- ranking e situação ----------
/** Lista de quem está jogando agora, agrupada por mapa/cidade. */
function drawBosses() {
  const box = document.getElementById('wboss'); if (!box) return; const now = Date.now();
  const t = (ms: number) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }), d = (ms: number) => new Date(ms).toDateString() === new Date().toDateString() ? 'hoje' : 'amanhã';
  box.innerHTML = '<h3>☠ Chefe Mundial</h3>' + upcomingBosses(now, 4).map(b => { const [n, l] = WB_NAMES[b.map]; return `<div class="st"><span>${n}<small>a partir do nível ${l}</small></span><b${b.live ? ' class="live"' : ''}>${b.live ? `AGORA · ${Math.max(1, Math.ceil((b.start + WB_LIFE - now) / 60000))} min` : `${d(b.start)} ${t(b.start)}`}</b></div>`; }).join('') + '<p>A cada 2 horas um chefe desperta. Todo mundo que ajudar ganha XP, moedas, baús e joias conforme o dano causado.</p>';
  { const a = arenaAt(now), n = nextArena(now); box.innerHTML += `<h3 style="margin-top:14px">⚔ Arena dos Demônios</h3><div class="st"><span>${a.open ? 'Entrada aberta!' : a.running ? 'Em andamento' : 'Próxima sessão'}<small>entrada 5 min antes, com Convite da Arena</small></span><b${a.open || a.running ? ' class="live"' : ''}>${a.running ? `até ${t(a.end)}` : t(n.start)}</b></div><p>Toda hora no minuto 30: 4 ondas de monstros em 10 minutos, ranking por pontos e prêmios para os melhores.</p>`; }
}
function drawOnline(list: { name: string; cls: string; level: number; resets: number; mr: number; map: string }[]) {
  const u = $('#onl'); u.replaceChildren(); if (!list.length) { u.append(el('li', '', 'Ninguém online agora.')); return; }
  const by = new Map<string, typeof list>(); for (const p of list) by.set(p.map, [...(by.get(p.map) ?? []), p]);
  for (const [map, ps] of [...by].sort((a, b) => b[1].length - a[1].length)) {
    const h = el('li'); h.append(el('b', '', `📍 ${map}`), el('span', '', `${ps.length} online`)); h.style.marginTop = '6px'; u.append(h);
    for (const p of ps.sort((a, b) => (b.mr ?? 0) - (a.mr ?? 0) || b.resets - a.resets || b.level - a.level)) { const r = el('li'); r.append(el('span', '', `${p.name} · ${p.cls}`), el('span', '', `${p.resets || p.mr ? `${fmtRes(p.resets, p.mr)} · ` : ''}Nv ${p.level}`)); u.append(r); }
  }
}
let ranking: any[] = [];
function drawGuilds(list: { name: string; tag: string; color: number; leader: string; n: number; mr: number; res: number }[]) {
  const b = document.getElementById('guildb'); if (!b) return; b.replaceChildren();
  if (!list.length) { const r = el('tr'), d = el('td', '', 'Nenhuma guilda ainda. Funde a primeira com Bertrand, em Valoria ou Solmira!'); d.setAttribute('colspan', '5'); r.append(d); b.append(r); return; }
  list.forEach((g, i) => { const r = el('tr'), n = el('td'), t = el('b', '', `«${g.tag}» `); t.style.color = GUILD_COLORS[g.color] ?? '#ffd76a'; n.append(t, document.createTextNode(g.name)); r.append(el('td', '', i + 1), n, el('td', '', g.leader ?? '—'), el('td', '', g.n), el('td', '', fmtRes(g.res, g.mr))); b.append(r); });
}
function drawRank() {
  const f = $<HTMLSelectElement>('#rankf').value, list = f ? ranking.filter(r => r.class === f) : ranking, b = $('#rankb'); b.replaceChildren();
  list.forEach((r, i) => { const tr = el('tr', i < 3 ? 'top' : ''); for (const v of [i + 1, r.name, r.class, fmtRes(r.resets, r.mr), r.ml, r.level]) tr.append(el('td', '', v)); b.append(tr); });
  if (!list.length) { const tr = el('tr'), td = el('td', '', 'Nenhum herói ainda. Seja o primeiro!'); td.setAttribute('colspan', '6'); tr.append(td); b.append(tr); }
  const side = $('#ranks'); side.replaceChildren(); ranking.slice(0, 5).forEach((r, i) => { const row = el('li'); row.append(el('b', '', `${i + 1}. ${r.name}`), el('span', '', `${fmtRes(r.resets, r.mr)} · Nv ${r.level}`)); side.append(row); }); if (!ranking.length) side.append(el('li', '', 'Sem heróis ainda.'));
}
/** Versão no topo/rodapé e a lista de Atualizações na página inicial. */
function drawUpdates(all = false) {
  document.querySelectorAll('.ver').forEach(e => { e.textContent = VERSION; }); { const rt = document.getElementById('rib-t'); if (rt && CHANGELOG[0]) rt.textContent = CHANGELOG[0].title + '.'; }
  const box = document.getElementById('updates'); if (!box) return; box.className = 'upd'; box.replaceChildren(el('h3', '', `Atualizações · versão atual ${VERSION}`));
  for (const [n, r] of CHANGELOG.slice(0, all ? CHANGELOG.length : 4).entries()) {
    const d = el('div', 'rel'), h = el('div'); h.append(el('span', n === 0 ? 'tag new' : 'tag', `v${r.v}`), el('b', '', r.title), el('small', '', ` · ${r.date}`));
    const ul = el('ul'); for (const i of r.items) ul.append(el('li', '', i)); d.append(h, ul); box.append(d);
  }
  if (CHANGELOG.length > 4) { const b = el('button', '', all ? 'Mostrar menos' : `Ver todas as ${CHANGELOG.length} atualizações`); b.onclick = () => drawUpdates(!all); box.append(b); }
}
drawUpdates(); drawBosses(); setInterval(drawBosses, 30000);
async function loadPublic() {
  try { const s = await api('status'); $('#online').textContent = fmt(s.online); $('#accs').textContent = fmt(s.accounts); $('#chars').textContent = fmt(s.characters); $('#rx').textContent = `x${s.xp}`; $('#rd').textContent = `x${s.drop}`; $('#rg').textContent = `x${s.gold}`; $('#rr').textContent = s.resetLevel; document.querySelectorAll('.v-rl').forEach(e => e.textContent = s.resetLevel); document.querySelectorAll('.v-rg').forEach(e => e.textContent = fmt(s.resetGold)); document.querySelectorAll('.v-rp').forEach(e => e.textContent = fmt(s.resetPoints)); } catch { $('#online').textContent = '—'; }
  try { ranking = (await api('ranking')).ranking; drawRank(); } catch { /* sem conexão */ }
  try { drawGuilds((await api('guilds')).guilds); } catch { drawGuilds([]); }
  try { drawOnline((await api('online')).online); } catch { /* sem conexão */ }
}

// ---------- conta ----------
let regMode = false;
function authBox(msg = '') {
  const box = $('#auth'); box.replaceChildren(); const f = el('form') as HTMLFormElement, m = el('div', 'err', msg), inp = (n: string, ph: string, t = 'text') => { const i = document.createElement('input'); i.name = n; i.placeholder = ph; i.type = t; i.required = true; i.autocomplete = (n === 'password' ? (regMode ? 'new-password' : 'current-password') : n) as AutoFill; return i; };
  f.append(el('h3', '', regMode ? 'Criar conta' : 'Entrar'), inp('username', 'Usuário')); if (regMode) f.append(inp('email', 'E-mail', 'email')); f.append(inp('password', 'Senha', 'password')); if (regMode) { f.append(inp('confirm', 'Confirmar senha', 'password')); const l = el('label', 'chk'), c = document.createElement('input'); c.type = 'checkbox'; c.name = 'terms'; l.append(c, ' Aceito os termos de uso'); f.append(l); } f.append(m); const b = el('button', 'gold', regMode ? 'Cadastrar' : 'Entrar'); f.append(b); const sw = el('button', 'lnk', regMode ? 'Já tenho conta' : 'Criar conta'); (sw as HTMLButtonElement).type = 'button'; sw.onclick = () => { regMode = !regMode; authBox(); }; f.append(sw);
  f.onsubmit = async e => { e.preventDefault(); const d = new FormData(f), v: any = Object.fromEntries(d); if (regMode) v.terms = d.get('terms') === 'on'; try { await api(regMode ? 'register' : 'login', v); regMode = false; await account(); location.hash = 'conta'; show('conta'); } catch (x: any) { m.textContent = x.message; } };
  box.append(f);
}
// Bonecos 3D (iguais aos do jogo) no lugar do desenho antigo: o código 3D fica em preview3d.js, baixado só quando precisa.
let want3d: { el: HTMLElement; cls: string; hc: number; hs: number; gear: Record<string, string> }[] = [];
let p3d: Promise<void> | null = null;
function load3d() { return p3d ??= new Promise<void>((res, rej) => { const s = document.createElement('script'); s.src = '/preview3d.js?v=' + VERSION; s.onload = () => res(); s.onerror = () => { p3d = null; rej(); }; document.head.append(s); }); }
function draw3d() { const list = want3d; want3d = []; if (!list.length) return; load3d().then(() => (window as any).EMU3D?.renderAll(list)).catch(() => { /* fica o desenho antigo */ }); }
function charCard(c: any, reload: () => void) {
  const card = el('article', 'char'), cv = document.createElement('canvas'); cv.width = 200; cv.height = 230; const g = cv.getContext('2d')!, s = 3, wk = c.gear.wings as string | undefined, f = heroSprites(lookFromGear(c.class, HAIR_COLORS[c.hair_color], c.hair_style, c.gear))[0][0];
  if (wk && ITEMS[wk]) { const wf = wingSprites(ITEMS[wk].cls!, ITEMS[wk].wtier!)[2]; g.imageSmoothingEnabled = true; g.drawImage(wf, 100 - wf.width / 2 * s / 2, 210 - (27 + WING_ROOT) * s, wf.width / 2 * s, wf.height / 2 * s); } g.imageSmoothingEnabled = false; g.drawImage(hdOf(f), 100 - FRAME_W * s / 2, 210 - FRAME_H * s + 6 * s, FRAME_W * s, FRAME_H * s);
  const info = el('div', 'info2'); info.append(el('h3', '', c.name), el('p', '', `${c.class} · Nível ${c.level} · ${c.master_resets ? `Master Reset ${c.master_resets} · ` : ''}Reset ${c.resets} · Master Level ${c.master_level}`), el('p', 'dim', `Moedas: ${fmt(c.gold)}`));
  const left = el('div', 'pts'); const add: Record<string, number> = { str: 0, agi: 0, vit: 0, ene: 0 }, used = () => add.str + add.agi + add.vit + add.ene, sync = () => { left.textContent = `Pontos livres: ${fmt(c.points - used())}`; for (const k in add) { (rows[k].querySelector('input') as HTMLInputElement).value = String(add[k]); rows[k].querySelector('b')!.textContent = fmt(c[k] + add[k]); } (go as HTMLButtonElement).disabled = !used(); };
  const go = el('button', 'gold', 'Aplicar pontos'), rows: Record<string, HTMLElement> = {}, m = el('div', 'err'); info.append(left);
  for (const [k, n] of [['str', 'Força'], ['agi', 'Agilidade'], ['vit', 'Vitalidade'], ['ene', 'Energia']]) { const r = el('div', 'stat'); r.append(el('span', '', n), el('b', '', fmt(c[k]))); const i = document.createElement('input'); i.type = 'number'; i.min = '0'; i.value = '0'; i.setAttribute('aria-label', n); i.oninput = () => { const other = used() - add[k]; add[k] = Math.max(0, Math.min(c.points - other, Math.floor(+i.value) || 0)); sync(); }; r.append(i); for (const q of [10, 100]) { const b = el('button', 'mini', `+${q}`) as HTMLButtonElement; b.type = 'button'; b.onclick = () => { add[k] += Math.min(q, c.points - used()); sync(); }; r.append(b); } const mx = el('button', 'mini', 'Máx') as HTMLButtonElement; mx.type = 'button'; mx.onclick = () => { add[k] += c.points - used(); sync(); }; r.append(mx); rows[k] = r; info.append(r); }
  go.onclick = async () => { m.className = 'err'; m.textContent = ''; try { await api(`characters/${c.id}/points`, add); reload(); } catch (x: any) { m.textContent = x.message; } }; const foot = el('div', 'foot'); foot.append(go); info.append(foot, m); card.append(cv, info); sync(); want3d.push({ el: cv, cls: c.class, hc: c.hair_color, hs: c.hair_style, gear: c.gear ?? {} }); return card;
}
function pwBox() {
  const d = el('details', 'pwb'), f = el('form') as HTMLFormElement, m = el('div', 'err'), inp = (n: string, ph: string, ac: AutoFill) => { const i = document.createElement('input'); i.name = n; i.type = 'password'; i.placeholder = ph; i.required = true; i.autocomplete = ac; return i; }, b = el('button', 'gold', 'Salvar nova senha');
  d.append(el('summary', '', 'Alterar senha')); f.append(inp('current', 'Senha atual', 'current-password'), inp('password', 'Nova senha (mínimo 8 caracteres)', 'new-password'), inp('confirm', 'Confirmar nova senha', 'new-password'), m, b);
  f.onsubmit = async e => { e.preventDefault(); m.className = 'err'; m.textContent = ''; try { await api('password', Object.fromEntries(new FormData(f))); f.reset(); m.className = 'okm'; m.textContent = 'Senha alterada. Outros dispositivos foram desconectados.'; } catch (x: any) { m.textContent = x.message; } };
  d.append(f); return d;
}
async function account() {
  let me: any; try { me = await api('site/characters'); } catch { $('#acc').replaceChildren(el('p', 'dim', 'Entre com sua conta na coluna ao lado para ver seus personagens e distribuir pontos.')); $('#nav-out').style.display = 'none'; document.body.classList.remove('logged'); authBox(); return; }
  $('#nav-out').style.display = ''; document.body.classList.add('logged'); const box = $('#auth'); box.replaceChildren(el('h3', '', `Olá, ${me.username}`)); const play = el('a', 'gold', 'Jogar agora') as HTMLAnchorElement; play.href = '/jogar'; const out = el('button', 'lnk', 'Sair'); out.onclick = logout; box.append(play); if (me.admin) { const a = el('a', 'lnk', 'Painel Admin') as HTMLAnchorElement; a.href = '/admin'; box.append(a); } box.append(out);
  const list = $('#acc'); list.replaceChildren(pwBox()); if (!me.characters.length) { const a = el('a', 'gold', 'Criar personagem no jogo') as HTMLAnchorElement; a.href = '/jogar'; list.append(el('p', 'dim', 'Você ainda não tem personagens.'), a); return; } want3d = []; for (const c of me.characters) list.append(charCard(c, account)); draw3d();
}
async function logout() { await api('logout', {}).catch(() => {}); await account(); }
$('#nav-out').onclick = logout;
/** Botões da abertura: levam ao quadro de entrar/criar conta (ou à conta, se já entrou). */
function goAuth(mode: string) {
  if (document.body.classList.contains('logged') || mode === 'acc') { location.hash = 'conta'; show('conta'); return; }
  regMode = mode === 'reg'; authBox(); const p = $('#auth'); p.scrollIntoView({ behavior: 'smooth', block: 'center' }); p.classList.remove('flash'); void p.offsetWidth; p.classList.add('flash'); setTimeout(() => (p.querySelector('input') as HTMLInputElement | null)?.focus({ preventScroll: true }), 450);
}
document.querySelectorAll<HTMLElement>('[data-auth]').forEach(b => { b.onclick = e => { e.preventDefault(); goAuth(b.dataset.auth!); }; });
$('#vbadge').onclick = $('#see-upd').onclick = (e: Event) => { e.preventDefault(); if (location.hash && location.hash !== '#inicio') { location.hash = 'inicio'; } setTimeout(() => document.getElementById('updates')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60); };

const PAGES = ['inicio', 'conta', 'ranking', 'classes', 'ajuda'];
function show(p: string) { const k = PAGES.includes(p) ? p : 'inicio'; for (const x of PAGES) { $('#p-' + x).style.display = x === k ? 'block' : 'none'; document.querySelector(`[href="#${x}"]`)?.classList.toggle('on', x === k); } if (k !== 'inicio') scrollTo({ top: Math.max(0, (document.querySelector('main') as HTMLElement).offsetTop - 56), behavior: 'smooth' }); }
addEventListener('hashchange', () => show(location.hash.slice(1)));
$('#rankf').onchange = drawRank;
for (const c of Object.values(CLASSES)) { const o = document.createElement('option'); o.value = c.name; o.textContent = c.name; $('#rankf').append(o); }
void MOBS; void WING_THEME;
heroScene(); showcase(); classes(); loadPublic(); account(); show(location.hash.slice(1)); setInterval(loadPublic, 60000);
