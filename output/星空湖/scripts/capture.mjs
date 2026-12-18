import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const [W,H]=(process.env.SIZE||'1080x1440').split('x').map(Number);
const out=path.join(root,process.env.OUT||'星空湖_18秒.mp4');
const browser=await chromium.launch({headless:true,channel: 'chrome',args:['--allow-file-access-from-files','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:W,height:H},deviceScaleFactor:1});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
  await page.goto(pathToFileURL(path.join(root,'星空湖.html')).href+(process.env.Q||'?manual&clean&film'));
  await page.waitForFunction(()=>window.__starlake&&window.__starlake.ready(),null,{timeout:120000});
  const dur=await page.evaluate(()=>window.__starlake.duration),fps=30,n=Math.round(dur*fps);
  const ff=spawn('ffmpeg',['-y','-hide_banner','-loglevel','error','-f','image2pipe','-framerate',String(fps),'-vcodec','mjpeg','-i','pipe:0','-an','-c:v','libx264','-preset','slow','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart',out],{stdio:['pipe','ignore','pipe']});
  let log='';ff.stderr.on('data',d=>log+=d);const done=once(ff,'close');
  for(let f=0;f<n;f++){
    await page.evaluate(t=>window.__starlake.frame(t),f/fps);
    const buf=await page.screenshot({type:'jpeg',quality:95});
    if(!ff.stdin.write(buf))await once(ff.stdin,'drain');
    if(f%60===0)console.log('frame',f,'/',n);
  }
  ff.stdin.end();const [code]=await done;if(code!==0)throw Error(log);
  if(errors.length)throw Error(errors.join('\n'));
  console.log('saved',out);
}finally{await browser.close();}
