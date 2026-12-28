// Modelos 3D prontos (glTF) com esqueleto e animações: pacotes KayKit de Kay Lousberg (CC0, www.kaylousberg.com).
// Heróis (Knight, Barbarian, Mage, Rogue) e esqueletos; as animações ficam num arquivo só e servem para todos (mesmo esqueleto).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as skClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { roughMetal } from './gfx';
/** 3. mapa de rugosidade nos bonecos (Alta+, quando há céu HDRI para refletir). */
let pbrOn = false;
export function setPbr(on: boolean) { pbrOn = on; }

export const MODEL_FILES = ['knight', 'barbarian', 'mage', 'rogue', 'rogue_hooded', 'skel_warrior', 'skel_mage', 'skel_minion', 'skel_rogue'];
interface Rig { scene: THREE.Object3D; height: number; hat: string | null }
const rigs = new Map<string, Rig>();
let clips: THREE.AnimationClip[] = [];
/** Sobe quando um modelo termina de carregar: os personagens já na tela são refeitos. */
export let modelsVer = 0;

export function addRig(name: string, scene: THREE.Object3D) {
  scene.updateMatrixWorld(true); const box = new THREE.Box3();
  const body = new THREE.Box3(); let hat: string | null = null;
  scene.traverse(o => { const m = o as THREE.SkinnedMesh; if (m.isMesh) { m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox!.clone(); b.applyMatrix4(m.matrixWorld); box.union(b); if (/_Hat$/.test(m.name)) hat = m.name; else body.union(b); } });
  // a altura vem do corpo sem o chapéu, para o mago não ficar menor que os outros; o chapéu dá para esconder (coroa no lugar)
  rigs.set(name, { scene, height: Math.max(.5, (hat ? body : box).max.y - Math.max(0, box.min.y)), hat }); modelsVer++;
}
export function setClips(c: THREE.AnimationClip[]) { clips = c; modelsVer++; }
export const modelsReady = () => clips.length > 0;

let started = false;
/** Baixa os modelos uma vez (só quando o jogo pede, para não pesar no site). */
export function loadModels(base = '/models/') {
  if (started || typeof window === 'undefined') return; started = true;
  const ld = new GLTFLoader();
  ld.load(base + 'anims.glb', g => setClips(g.animations), undefined, () => { /* sem animações: fica nos modelos montados por código */ });
  for (const f of MODEL_FILES) ld.load(base + f + '.glb', g => addRig(f, g.scene), undefined, () => { /* */ });
}

export interface Puppet {
  root: THREE.Group; mixer: THREE.AnimationMixer; act: Map<string, THREE.AnimationAction>; cur: string;
  handR: THREE.Object3D | null; handL: THREE.Object3D | null; head: THREE.Object3D | null; chest: THREE.Object3D | null; k: number; mats: THREE.MeshStandardMaterial[];
}
const WHITE = new THREE.Color('#ffffff');
/** Troca de cor na textura: pixels com matiz entre h0 e h1 (graus) passam para a cor 'to', guardando o claro/escuro. */
export interface Swap { h0: number; h1: number; to: string; grey?: string }
const swapCache = new Map<string, THREE.Texture>();
function swapTex(src: THREE.Texture, key: string, sw: Swap): THREE.Texture {
  const ck = key + sw.h0 + sw.h1 + sw.to + (sw.grey ?? ''), hit = swapCache.get(ck); if (hit) return hit;
  const img = src.image as CanvasImageSource & { width: number; height: number }; if (!img || !img.width || typeof document === 'undefined') return src;
  const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height; const cx = cv.getContext('2d'); if (!cx) return src;
  cx.drawImage(img, 0, 0); const d = cx.getImageData(0, 0, cv.width, cv.height), a = d.data, to = new THREE.Color(sw.to), th = { h: 0, s: 0, l: 0 }, c = new THREE.Color(), hs = { h: 0, s: 0, l: 0 };
  to.getHSL(th); const gh = { h: 0, s: 0, l: 0 }; if (sw.grey) new THREE.Color(sw.grey).getHSL(gh);
  for (let i = 0; i < a.length; i += 4) {
    c.setRGB(a[i] / 255, a[i + 1] / 255, a[i + 2] / 255, THREE.SRGBColorSpace); c.getHSL(hs); const h = hs.h * 360;
    if (sw.grey && hs.s < .12 && hs.l > .45) { c.setHSL(gh.h, gh.s * .75, Math.min(.85, hs.l * (.35 + gh.l * .8))); c.getRGB(c, THREE.SRGBColorSpace); a[i] = c.r * 255; a[i + 1] = c.g * 255; a[i + 2] = c.b * 255; continue; }
    if (hs.s < .2 || h < sw.h0 || h > sw.h1) continue;
    c.setHSL(th.h, Math.min(1, th.s * .6 + hs.s * .4), Math.min(.92, hs.l * (.55 + th.l * .9))); c.getRGB(c, THREE.SRGBColorSpace);
    a[i] = c.r * 255; a[i + 1] = c.g * 255; a[i + 2] = c.b * 255;
  }
  cx.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(cv); t.flipY = src.flipY; t.colorSpace = src.colorSpace; t.magFilter = src.magFilter; t.minFilter = src.minFilter; t.wrapS = src.wrapS; t.wrapT = src.wrapT;
  swapCache.set(ck, t); return t;
}
/** Cópia animada de um modelo, com a altura pedida (em tiles) e uma cor por cima da textura original. */
export function puppet(name: string, height: number, tint: string | null, hide: RegExp | null = null, mixAmt = .6, swap: Swap | null = null, noHat = false): Puppet | null {
  const r = rigs.get(name); if (!r || !clips.length) return null;
  const sc = skClone(r.scene), k = height / r.height; sc.scale.setScalar(k);
  const mats: THREE.MeshStandardMaterial[] = [], tc = tint ? WHITE.clone().lerp(new THREE.Color(tint), mixAmt) : null;
  sc.traverse(o => {
    const m = o as THREE.SkinnedMesh; if (!m.isMesh) return;
    if ((hide && hide.test(m.name)) || (noHat && m.name === r.hat)) { m.visible = false; return; }
    const mt = (m.material as THREE.MeshStandardMaterial).clone(); mt.roughness = Math.max(.55, mt.roughness ?? 1); mt.metalness = 0;
    if (pbrOn && mt.map) { const rm = roughMetal(mt.map); if (rm) { mt.roughnessMap = rm; mt.metalnessMap = rm; mt.roughness = 1; mt.metalness = 1; } }
    if (tc) mt.color.copy(tc); if (swap && mt.map) mt.map = swapTex(mt.map, name, swap); mt.userData.swap = swap; m.material = mt; mats.push(mt); m.castShadow = true; m.frustumCulled = false;
  });
  const root = new THREE.Group(); root.add(sc);
  const mixer = new THREE.AnimationMixer(sc), act = new Map<string, THREE.AnimationAction>();
  for (const c of clips) act.set(c.name, mixer.clipAction(c));
  const p: Puppet = { root, mixer, act, cur: '', handR: bone(sc, 'handslot.r'), handL: bone(sc, 'handslot.l'), head: sc.getObjectByName('head') ?? null, chest: sc.getObjectByName('chest') ?? null, k, mats };
  play(p, 'Idle'); mixer.update(Math.random() * 2); return p;
}
/** Troca a animação com uma transição curta. once: toca uma vez e para no último quadro (golpe, morte). */
export function play(p: Puppet, name: string, opt: { once?: boolean; speed?: number; fade?: number; restart?: boolean } = {}) {
  const a = p.act.get(name); if (!a) return;
  if (p.cur === name && !opt.restart) { if (opt.speed) a.timeScale = opt.speed; return; }
  const prev = p.act.get(p.cur), fade = opt.fade ?? .15;
  a.reset(); a.timeScale = opt.speed ?? 1; a.setLoop(opt.once ? THREE.LoopOnce : THREE.LoopRepeat, opt.once ? 1 : Infinity); a.clampWhenFinished = !!opt.once;
  a.enabled = true; a.setEffectiveWeight(1); a.fadeIn(fade).play(); if (prev && prev !== a) prev.fadeOut(fade);
  p.cur = name;
}
/** Grupo preso a um osso já com a escala desfeita: o que for posto nele usa as medidas normais do jogo. */
/** O GLTFLoader tira os pontos dos nomes dos ossos ('handslot.r' vira 'handslotr'). */
const bone = (sc: THREE.Object3D, n: string) => sc.getObjectByName(n) ?? sc.getObjectByName(n.replace(/\./g, '')) ?? null;
export function attach(p: Puppet, bone: THREE.Object3D | null): THREE.Group | null {
  if (!bone) return null; const g = new THREE.Group(); g.scale.setScalar(1 / p.k); bone.add(g); return g;
}
