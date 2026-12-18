import {chromium} from 'playwright';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const [w,h]=(process.env.SIZE||'1080x1440').split('x').map(Number);
const browser=await chromium.launch({headless:true,channel: 'chrome',args:['--allow-file-access-from-files','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:w,height:h},deviceScaleFactor:+(process.env.DSF||1)});
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
await page.goto(pathToFileURL(path.join(root,'星空湖.html')).href+'?manual&clean'+(process.env.Q||''));
await page.waitForFunction(()=>window.__starlake&&window.__starlake.ready(),null,{timeout:120000});
if(process.env.LOOK){const [y,p]=process.env.LOOK.split(',').map(Number);await page.evaluate(([y,p])=>window.__starlake.look(y,p),[y,p]);}
if(process.env.HIDE)await page.evaluate(n=>window.__starlake.hide(...n.split(',')),process.env.HIDE);
if(process.env.DEBUGUV)await page.evaluate(()=>window.__starlake.debugUv());
const s=await page.evaluate(t=>window.__starlake.frame(t),+(process.env.FT||1.3));
const out=path.join(root,process.env.OUT||'evidence/hero_test.png');
await page.screenshot({path:out});
console.log(JSON.stringify({out,view:s.view,castor:s.castor,betelgeuse:s.betelgeuse,sirius:s.sirius,meteors:s.meteors.length,calls:s.drawCalls,tris:s.triangles,errors}));
await browser.close();
