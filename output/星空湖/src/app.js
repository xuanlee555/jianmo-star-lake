import * as T from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {eqToWorld,eqVec,apply,altAz,SITE} from './astro.js';
import {buildSky,mulberry} from './sky.js';
import {buildLand,height,VIEW_AZ} from './land.js';

const params=new URLSearchParams(location.search);
if(params.has('clean'))document.body.classList.add('clean');
const canvas=document.querySelector('#scene');
// 2026-12-13 22:45 Beijing time; the crescent moon set in the WSW at about 22:40.
const BASE_TIME=Date.UTC(2026,11,13,14,45);

const renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.localClippingEnabled=true;
renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.55;
const scene=new T.Scene();
const camera=new T.PerspectiveCamera(78,1,.1,40000);

const sky=buildSky(scene,renderer);
if(params.has('mw'))sky.uniforms.uMwGain.value*=+params.get('mw')||1; // ?mw=1.4 brightens the Milky Way (used for stills only)
const land=buildLand(scene,renderer);
const hemi=new T.HemisphereLight('#4a5d86','#0c0b0a',.85);scene.add(hemi);
scene.fog=new T.FogExp2('#0d1526',.000055);
const skyglow=new T.DirectionalLight('#8fa2c8',.42);   // residual glow where the moon just set
const sg=[Math.sin(250*Math.PI/180),.14,-Math.cos(250*Math.PI/180)];skyglow.position.set(sg[0]*100,sg[1]*100,sg[2]*100);scene.add(skyglow);

// ---- Camera: eye height at the water's edge, looking east over the lake ----
let yaw=VIEW_AZ,pitch=+5,fovMul=1; // fovMul: mouse-wheel zoom (1 = default lens, >1 = wider)
const eyeY=height(0,0)+.7;camera.position.set(0,eyeY,0);
const baseFov=()=>innerWidth/innerHeight<1?78:58;
function aimCamera(){
  const f=baseFov()*fovMul;if(Math.abs(camera.fov-f)>1e-6){camera.fov=f;camera.updateProjectionMatrix();}
  const a=yaw*Math.PI/180,p=pitch*Math.PI/180;camera.lookAt(Math.sin(a)*Math.cos(p),eyeY+Math.sin(p),-Math.cos(a)*Math.cos(p));
}

// ---- Mirror pass: same camera, world flipped about the water plane ----
const reflectRT=new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType});
land.water.material.uniforms.tReflect.value=reflectRT.texture;
const mirrorRoot=new T.Group();scene.add(mirrorRoot);
function renderReflection(){
  const lw=land.water;lw.visible=false;
  for(const o of land.mirrored){o.userData.parent=o.parent;mirrorRoot.attach(o);}
  mirrorRoot.scale.y=-1;mirrorRoot.updateMatrixWorld(true);
  land.below[0].normal.set(0,-1,0); // after the flip, keep what was above water
  sky.uniforms.uMirror.value=-1;
  const hs=hemi.color.clone();hemi.color.copy(hemi.groundColor);hemi.groundColor.copy(hs);
  skyglow.position.y*=-1;
  renderer.setRenderTarget(reflectRT);renderer.clear();renderer.render(scene,camera);renderer.setRenderTarget(null);
  skyglow.position.y*=-1;hemi.groundColor.copy(hemi.color);hemi.color.copy(hs);
  sky.uniforms.uMirror.value=1;land.below[0].normal.set(0,1,0);
  mirrorRoot.scale.y=1;mirrorRoot.updateMatrixWorld(true);
  for(const o of land.mirrored)o.userData.parent.attach(o);
  lw.visible=true;
}

// ---- Post: bloom for bright stars and the tent, then grain and vignette ----
const composer=new EffectComposer(renderer);
composer.addPass(new RenderPass(scene,camera));
const bloom=new UnrealBloomPass(new T.Vector2(512,512),.55,.45,.55);composer.addPass(bloom);
const finish=new ShaderPass({
  uniforms:{tDiffuse:{value:null},uTime:{value:0},uRes:{value:new T.Vector2(1,1)}},
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:/*glsl*/`
    uniform sampler2D tDiffuse;uniform float uTime;uniform vec2 uRes;varying vec2 vUv;
    float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    void main(){
      vec3 c=texture2D(tDiffuse,vUv).rgb;
      vec2 q=vUv-.5;q.x*=uRes.x/uRes.y;
      c*=mix(1.,.62,smoothstep(.35,.95,length(q)));          // lens vignette
      float g=h(vUv*uRes+fract(uTime)*91.)-.5;
      c+=g*.012*(1.-smoothstep(0.,.25,dot(c,vec3(.33))));    // sensor grain in the shadows
      gl_FragColor=vec4(max(c,0.),1.);
    }`
});
composer.addPass(finish);composer.addPass(new OutputPass());

// ---- Time & meteors ----
let simTime=BASE_TIME;
function setSky(ms){simTime=ms;sky.setTime(new Date(ms),eqToWorld(new Date(ms)));}
setSky(BASE_TIME);
function seedMeteors(count,seed=3){
  const R=mulberry(seed);const M=eqToWorld(new Date(simTime));const tries=[];
  aimCamera();camera.updateMatrixWorld();
  for(let i=0;i<400&&tries.length<count;i++){
    const sep=14+R()*34,pa=R()*360,len=[15,8,5][tries.length]*(.85+R()*.3); // one bright, two faint
    // check head and tail in frame and well above the horizon
    const okAt=k=>{const ang=(sep+len*k);return pointOnArc(sep,pa,ang);};
    const pts=[okAt(0),okAt(.5),okAt(1)].map(v=>apply(M,v));
    if(pts.some(w=>altAz(w).alt<9))continue;
    const ndc=pts.map(w=>new T.Vector3(...w).multiplyScalar(1000).add(camera.position).project(camera));
    if(ndc.some(p=>Math.abs(p.x)>.86||p.y>.9||p.y<-.1||p.z>1))continue;
    tries.push([sep,pa,len]);
  }
  const BRIGHT=[1,.42,.26];tries.forEach(([s,p,l],i)=>sky.addMeteor(s,p,l,BRIGHT[i]));
  return tries;
}
function pointOnArc(sepDeg,paDeg,angDeg){
  const r=eqVec(112.3,32.5);const north=[0,0,1];
  const cr=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],nm=a=>{const l=Math.hypot(...a);return a.map(v=>v/l);};
  const e=nm(cr(north,r)),n=cr(r,e),pa=paDeg*Math.PI/180;
  const dir=nm(n.map((v,i)=>v*Math.cos(pa)+e[i]*Math.sin(pa)));const a=angDeg*Math.PI/180;
  return r.map((v,i)=>v*Math.cos(a)+dir[i]*Math.sin(a));
}

// ---- Resize / render ----
function resize(){
  const w=innerWidth,h=innerHeight;renderer.setSize(w,h,false);composer.setSize(w,h);
  camera.aspect=w/h;camera.fov=baseFov()*fovMul;camera.updateProjectionMatrix();
  finish.uniforms.uRes.value.set(w*renderer.getPixelRatio(),h*renderer.getPixelRatio());
  reflectRT.setSize(w*renderer.getPixelRatio(),h*renderer.getPixelRatio());land.water.material.uniforms.uRes.value.set(w*renderer.getPixelRatio(),h*renderer.getPixelRatio());
  sky.uniforms.uPixel.value=renderer.getPixelRatio()*Math.max(.8,Math.min(1.4,h/1100));
}
let t0=performance.now(),manual=params.has('manual'),clock=0;
function render(t){
  clock=t;if(ANIM)animate(t);sky.uniforms.uTime.value=t;land.water.material.uniforms.uTime.value=t;finish.uniforms.uTime.value=t;
  aimCamera();camera.updateMatrixWorld();renderReflection();composer.render();
}
// Drag to look around.
let drag=null;
canvas.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY,yaw,pitch};canvas.setPointerCapture(e.pointerId);});
canvas.addEventListener('pointermove',e=>{if(!drag)return;yaw=drag.yaw-(e.clientX-drag.x)/innerHeight*70;pitch=Math.max(-25,Math.min(70,drag.pitch+(e.clientY-drag.y)/innerHeight*70));if(manual)render(clock);});
const end=()=>{drag=null;};canvas.addEventListener('pointerup',end);canvas.addEventListener('pointercancel',end);
addEventListener('resize',()=>{resize();if(manual)render(clock);});
resize();
// ---- Animation: time-lapse sky, a slow hand-held look, meteors coming and going ----
const FILM=params.has('film'),ANIM=!(params.has('manual')&&!FILM);
// Screen-recording mode: a visible cursor drags the view. Camera follows the same rule as real dragging.
const CURSOR=params.has('cursor');
const DURATION=CURSOR?33:18,SKY_RATE=140;  // 18 s of video ~ 40 min of sky; the cursor film adds the Milky Way sweep and end card
const lamp=(()=>{let l=null;land.tent.traverse(o=>{if(o.isPointLight)l=o;});return l;})();
const ease=p=>{p=Math.max(0,Math.min(1,p));return p*p*(3-2*p);};
const DRAGS=[ // [t0,t1,[x0,y0],[x1,y1],pressed,[cx,cy]?] in fractions of the viewport; optional control point curves the path
  [0,1.6,[.62,.42],[.62,.42],false],[1.6,2.5,[.62,.42],[.57,.41],false],
  [2.5,6.8,[.57,.41],[.74,.43],true],[6.8,7.9,[.74,.43],[.46,.45],false],
  [7.9,13.4,[.46,.45],[.12,.47],true],[13.4,14.3,[.12,.47],[.40,.34],false],
  [14.3,16.9,[.40,.34],[.42,.50],true],
  // Milky Way sweep: a curved drag up and over the top of the sky, then down its bright north-west arm to the horizon.
  [16.9,17.6,[.42,.50],[.14,.17],false],[17.6,21.8,[.14,.17],[.868,.886],true,[.30,.80]],
  [21.8,22.5,[.868,.886],[.20,.90],false],[22.5,26.1,[.20,.90],[.711,.235],true,[.60,.86]],
  [26.1,33,[.711,.235],[.725,.255],false]];
// Ending: hold the full view, fade to black, then the credit.
const ENDCARD={black:[27.9,29.1],textIn:[29.3,30.1],textOut:[32.2,32.9]};
const smooth=p=>{p=Math.max(0,Math.min(1,p));return p*p*p*(p*(p*6-15)+10);};
// Cursor position along a segment at progress k (straight line, or quadratic curve through the control point).
function segPoint([,,f,g,,c],k){
  if(!c)return[f[0]+(g[0]-f[0])*k,f[1]+(g[1]-f[1])*k];
  const u=1-k;return[u*u*f[0]+2*u*k*c[0]+k*k*g[0],u*u*f[1]+2*u*k*c[1]+k*k*g[1]];
}
function cursorAt(t){
  for(const s of DRAGS){const [a,b,,,pr]=s;if(t<=b||b===DRAGS[DRAGS.length-1][1]){const [x,y]=segPoint(s,smooth((t-a)/(b-a)));return{x,y,pressed:pr&&t>a&&t<b};}}
}
function cursorCamera(t){
  let y=VIEW_AZ,p=5;const W=innerWidth,H=innerHeight;
  for(const s of DRAGS){const [a,b,f,,pr]=s;if(!pr||t<=a)continue;const [x1,y1]=segPoint(s,smooth((Math.min(t,b)-a)/(b-a)));
    y-=(x1-f[0])*W/H*70;p+=(y1-f[1])*70;} // identical mapping to the pointer handler
  return{yaw:y,pitch:Math.max(-25,Math.min(70,p))};
}
function filmCamera(t){if(CURSOR)return cursorCamera(t);const p=ease(t/DURATION);return{yaw:VIEW_AZ+7*p,pitch:4+5*p};}
const cursorEl=document.querySelector('#cursor');if(CURSOR)document.body.classList.add('cursor');
const endEl=document.querySelector('#endcard'),endText=endEl.querySelector('p');
const ramp=(t,[a,b])=>Math.max(0,Math.min(1,(t-a)/(b-a)));
const schedule=[];
function buildSchedule(){
  const keep={yaw,pitch};
  const cues=[[4.2,1.15,15],[14.8,0.72,11.5]]; // two well-spaced lone meteors across the 18 s loop
  cues.forEach(([t0,bright,len],idx)=>{
    const R=mulberry(21+idx*17);
    const cam=filmCamera(t0);yaw=cam.yaw;pitch=cam.pitch;aimCamera();camera.updateMatrixWorld();
    const M=eqToWorld(new Date(BASE_TIME+t0*SKY_RATE*1000));
    const pick=(strict)=>{
      for(let i=0;i<400;i++){
        const sep=12+R()*26,pa=R()*360;
        const pts=[0,.5,1].map(k=>apply(M,pointOnArc(sep,pa,sep+len*k)));
        const alts=pts.map(w=>altAz(w).alt);
        if(alts.some(a=>a<(strict?14:10)))continue;
        if(strict&&idx===0&&alts.some(a=>a>45))continue;
        const ndc=pts.map(w=>new T.Vector3(...w).multiplyScalar(1000).add(camera.position).project(camera));
        if(strict?ndc.some(p=>Math.abs(p.x)>.70||p.y>.78||p.y<.08||p.z>1):ndc.some(p=>Math.abs(p.x)>.85||p.y>.90||p.y<-.05||p.z>1))continue;
        const dur=.62+len/25*.36;
        const mesh=sky.addMeteor(sep,pa,len,bright);mesh.visible=false;
        schedule.push({t0,dur,mesh});
        return true;
      }
      return false;
    };
    if(!pick(true))pick(false);
  });
  yaw=keep.yaw;pitch=keep.pitch;
}
function animate(t){
  const loopT=t%DURATION;
  setSky(BASE_TIME+(FILM?t:t*.15)*SKY_RATE*1000);
  if(FILM){const c=filmCamera(t);yaw=c.yaw;pitch=c.pitch;}
  if(CURSOR){const c=cursorAt(t);cursorEl.style.transform=`translate(${c.x*innerWidth}px,${c.y*innerHeight}px)`;cursorEl.classList.toggle('down',c.pressed);
    const black=ease(ramp(t,ENDCARD.black)),txt=ease(ramp(t,ENDCARD.textIn))*(1-ease(ramp(t,ENDCARD.textOut)));
    endEl.style.opacity=black.toFixed(4);endText.style.opacity=txt.toFixed(4);}
  for(const s of schedule){
    const k=(loopT-s.t0)/s.dur,u=s.mesh.material.uniforms;
    const on=k>=0&&k<1.6;s.mesh.visible=on;if(!on)continue;
    u.uHead.value=Math.min(k,1);u.uLife.value=k<1?1:1-(k-1)/.6;
  }
  if(lamp)lamp.intensity=4*(1+.05*Math.sin(t*7.3)+.03*Math.sin(t*17.1));
}
let meteors=[];
if(ANIM)buildSchedule();else meteors=seedMeteors(params.has('nometeor')?0:3,+(params.get('seed')||3));
function loop(now){if(!manual)render((now-t0)/1000);requestAnimationFrame(loop);}
sky.ready.then(()=>{render(0);document.body.classList.add('ready');requestAnimationFrame(loop);});

window.__starlake={
  ready:()=>document.body.classList.contains('ready'),
  duration:DURATION,meteorCount:()=>schedule.length,
  frame(t=0){manual=true;render(t);return this.state();},
  look(y,p){yaw=y;pitch=p;},
  zoom(m){fovMul=m;},
  hide(...names){for(const n of names){const o=scene.getObjectByName(n);if(o)o.visible=false;}},
  state(){const M=eqToWorld(new Date(simTime));const pick=(ra,dec)=>altAz(apply(M,eqVec(ra,dec)));
    return{site:SITE,timeUTC:new Date(simTime).toISOString(),view:{yaw,pitch,fov:camera.fov},meteors,
      castor:pick(113.65,31.89),betelgeuse:pick(88.79,7.41),sirius:pick(101.29,-16.72),
      drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,revision:T.REVISION};}
};
