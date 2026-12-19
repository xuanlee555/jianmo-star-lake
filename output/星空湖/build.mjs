import {build,transform} from 'esbuild';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=path.dirname(fileURLToPath(import.meta.url));
const [template,css,bundle,license]=await Promise.all([
  readFile(path.join(root,'src/page.html'),'utf8'),
  readFile(path.join(root,'src/style.css'),'utf8'),
  build({entryPoints:[path.join(root,'src/app.js')],bundle:true,format:'iife',minify:true,target:'es2021',write:false,legalComments:'inline',loader:{'.jpg':'dataurl'}}),
  readFile(path.join(root,'node_modules/three/LICENSE'),'utf8')
]);
const minCss=await transform(css,{loader:'css',minify:true});
const bsc=await readFile(path.join(root,'../../BSC-LICENSE.txt'),'utf8');
const nasa='Milky Way imagery adapted from NASA Scientific Visualization Studio, Deep Star Maps 2020, Ernie Wright (USRA), including Gaia team/ESA data. https://science.nasa.gov/svs/deep-star-maps-2020/ | https://www.nasa.gov/nasa-brand-center/images-and-media/';
const js=('/* '+nasa+'\nYale Bright Star Catalog JSON:\n'+bsc+'\nThree.js:\n'+license+' */\n'+bundle.outputFiles[0].text).replace(/<\/script/gi,'<\\/script');
const html=template.replace('/*__CSS__*/',()=>minCss.code).replace('/*__JS__*/',()=>js);
await writeFile(path.join(root,'星空湖.html'),html);
console.log('Built standalone HTML:',(Buffer.byteLength(html)/1048576).toFixed(1),'MB');
