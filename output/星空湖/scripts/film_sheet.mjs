import {chromium} from 'playwright';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const browser=await chromium.launch({headless:true,channel: 'chrome',args:['--allow-file-access-from-files','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:540,height:720}});
await page.goto(pathToFileURL(path.join(root,'星空湖.html')).href+'?manual&clean&film');
await page.waitForFunction(()=>window.__starlake&&window.__starlake.ready(),null,{timeout:120000});
const sched=await page.evaluate(()=>window.__starlake.meteorCount());console.log('meteors scheduled',sched);
const times=process.argv.slice(2).map(Number);
for(const t of times){await page.evaluate(t=>window.__starlake.frame(t),t);await page.screenshot({path:path.join(root,`evidence/fs_${t}.png`)});}
await browser.close();
