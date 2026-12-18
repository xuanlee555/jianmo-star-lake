import {chromium} from 'playwright';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const browser=await chromium.launch({headless:true,channel: 'chrome',args:['--allow-file-access-from-files','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:960,height:540}});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto(pathToFileURL(path.join(root,'星空湖.html')).href+'?manual&film&cursor');
await page.waitForFunction(()=>window.__starlake&&window.__starlake.ready(),null,{timeout:120000});
for(const t of process.argv.slice(2).map(Number)){const s=await page.evaluate(t=>window.__starlake.frame(t),t);await page.screenshot({path:path.join(root,`evidence/w_${t}.png`)});console.log(t,s.view.yaw.toFixed(1),s.view.pitch.toFixed(1));}
console.log('errors',errors,'meteors',await page.evaluate(()=>window.__starlake.meteorCount()));
await browser.close();
