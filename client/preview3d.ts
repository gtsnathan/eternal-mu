// Bonecos 3D da aba Minha conta: usa o mesmo código do jogo (modelos KayKit, equipamento, asas, montaria).
// Fica num arquivo separado (preview3d.js), carregado só quando a conta tem personagens, para não pesar o site.
import * as THREE from 'three';
import * as MD from './models';
import { heroForSite } from './r3d';
import { lookFromGear } from './art';
import { HAIR_COLORS } from '../shared/data';

export interface Want { el: HTMLElement; cls: string; hc: number; hs: number; gear: Record<string, string> }

let R: THREE.WebGLRenderer | null = null;
function renderer() {
  if (R) return R;
  R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  R.setPixelRatio(1); R.setClearColor(0x000000, 0); R.toneMapping = THREE.ACESFilmicToneMapping; R.outputColorSpace = THREE.SRGBColorSpace;
  return R;
}
const ready = () => new Promise<boolean>(res => {
  MD.loadModels(); const t0 = performance.now();
  const tick = () => { if (MD.modelsReady() && MD.modelsVer >= MD.MODEL_FILES.length + 1) return res(true); if (performance.now() - t0 > 20000) return res(MD.modelsReady()); setTimeout(tick, 150); };
  tick();
});

/** Confere se a imagem tem algum ponto desenhado (evita trocar o desenho antigo por um quadro vazio). */
function drewSomething(src: HTMLCanvasElement) {
  const c = document.createElement('canvas'); c.width = 40; c.height = 46; const x = c.getContext('2d'); if (!x) return true;
  x.drawImage(src, 0, 0, 40, 46); const d = x.getImageData(0, 0, 40, 46).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 20) n++;
  return n > 30;
}
/** Desenha cada personagem e troca o desenho antigo pela imagem 3D. */
export async function renderAll(list: Want[]) {
  if (!list.length || !(await ready())) return;
  const W = 400, H = 460, r = renderer(); r.setSize(W, H, false);
  for (const w of list) {
    try {
      const look = lookFromGear(w.cls, HAIR_COLORS[w.hc], w.hs, w.gear as any), made = heroForSite(look, w.gear.wings ?? null, w.gear.pet ?? null); if (!made) continue;
      const scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight(0xfff4e0, 0x50483a, 1.7));
      const sun = new THREE.DirectionalLight(0xffe6c0, 2.3); sun.position.set(-2, 4, 4); scene.add(sun);
      const rim = new THREE.DirectionalLight(0xffc890, 1.4); rim.position.set(3, 2.5, -3); scene.add(rim);
      made.g.rotation.y = .3; scene.add(made.g); made.g.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(made.g), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
      const cam = new THREE.PerspectiveCamera(28, W / H, .05, 100), fit = Math.max(size.y, size.x * H / W) * 1.12, dist = fit / 2 / Math.tan(THREE.MathUtils.degToRad(14));
      cam.position.set(c.x, c.y + size.y * .08, c.z + dist); cam.lookAt(c.x, c.y, c.z);
      r.render(scene, cam);
      if (!drewSomething(r.domElement)) continue; // imagem vazia: fica o desenho antigo
      const img = new Image(); img.alt = ''; img.className = 'char3d'; img.src = r.domElement.toDataURL('image/png');
      w.el.replaceWith(img);
    } catch (e) { console.warn('boneco 3D', e); }
  }
}
(window as any).EMU3D = { renderAll };
