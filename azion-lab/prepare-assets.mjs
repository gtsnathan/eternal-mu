// Build a flat upload directory for the Azion Console's regular-file chooser.
// Run after npm run build; paths served to the browser remain unchanged.
import {readdir, mkdir, copyFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
const root='public', dest='azion-lab/dist/upload';
await mkdir(dest,{recursive:true});
const manifest={};
async function scan(dir, prefix=''){
  for(const item of await readdir(dir,{withFileTypes:true})){
    const rel=prefix+item.name;
    if(item.isDirectory()){await scan(join(dir,item.name),rel+'/');continue;}
    if(!item.isFile())continue;
    const key=rel.includes('/')?'asset__'+rel.replaceAll('/','__'):rel;
    if(Object.values(manifest).includes(key))throw Error('Duplicate flat key '+key);
    await copyFile(join(dir,item.name),join(dest,key));
    if(rel!=='_headers')manifest[rel]=key;
  }
}
await scan(root);
await writeFile('azion-lab/asset-manifest.mjs','export const ASSETS = '+JSON.stringify(manifest,null,2)+';\n');
console.log(Object.keys(manifest).length+' public paths prepared');
