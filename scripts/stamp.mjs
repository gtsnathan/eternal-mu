// Põe a versão do jogo no endereço do game.js e do site.js (game.js?v=0.54.0), para o navegador baixar a versão nova logo depois de cada atualização.
import { readFileSync, writeFileSync } from 'fs';
const v = /VERSION = '([^']+)'/.exec(readFileSync('shared/version.ts', 'utf8'))[1];
for (const [f, js] of [['public/jogar.html', 'game.js'], ['public/index.html', 'site.js']]) {
  const s = readFileSync(f, 'utf8'), out = s.replace(new RegExp(`(src="/?)${js.replace('.', '\\.')}(\\?v=[^"]*)?"`, 'g'), `$1${js}?v=${v}"`);
  if (out !== s) writeFileSync(f, out);
}
console.log('versão nos endereços:', v);
