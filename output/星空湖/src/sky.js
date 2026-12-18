import * as T from 'three';
import {eqVec,GEMINID_RADIANT} from './astro.js';
import starData from './stars.json';
import mwUrl from './milkyway.jpg';
import glowUrl from './milkyway_glow.jpg';

const SKY_R=15000, STAR_R=14000;

// Shared GLSL: world direction -> equatorial -> texture uv.
const EQ_GLSL=/*glsl*/`
uniform mat3 uWorldToEq;
vec2 eqUv(vec3 d){
  vec3 e=uWorldToEq*d;
  float ra=atan(e.y,e.x), dec=asin(clamp(e.z,-1.,1.));
  return vec2(fract(.5-ra/6.2831853), .5+dec/3.1415927);
}`;

export function buildSky(scene,renderer){
  const uniforms={uWorldToEq:{value:new T.Matrix3()},uEqToWorld:{value:new T.Matrix3()},uMw:{value:null},uGlow:{value:null},uMwGain:{value:4.3},uTime:{value:0},uPixel:{value:1},uMirror:{value:1}};
  const tex=new T.TextureLoader().load(mwUrl);
  tex.colorSpace=T.SRGBColorSpace;tex.generateMipmaps=false;tex.minFilter=T.LinearFilter;tex.magFilter=T.LinearFilter;tex.wrapS=T.RepeatWrapping;
  tex.anisotropy=renderer.capabilities.getMaxAnisotropy();
  uniforms.uMw.value=tex;
  const glow=new T.TextureLoader().load(glowUrl);glow.colorSpace=T.SRGBColorSpace;glow.generateMipmaps=false;glow.minFilter=T.LinearFilter;glow.wrapS=T.RepeatWrapping;uniforms.uGlow.value=glow;

  // ---- Sky dome: Milky Way, night-sky base colour, airglow and horizon extinction ----
  const dome=new T.Mesh(new T.SphereGeometry(SKY_R,96,48),new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,depthWrite:false, // double-sided: the mirror pass flips winding
    vertexShader:/*glsl*/`uniform float uMirror;varying vec3 vDir;void main(){vDir=normalize(position);gl_Position=projectionMatrix*viewMatrix*vec4(position.x,position.y*uMirror,position.z,1.);}`,
    fragmentShader:/*glsl*/`
      ${EQ_GLSL}
      uniform sampler2D uMw,uGlow;uniform float uMwGain;varying vec3 vDir;
      void main(){
        vec3 d=normalize(vDir);
        float alt=d.y;
        vec2 suv=eqUv(d);
        vec3 det=texture2D(uMw,suv).rgb,gl=texture2D(uGlow,suv).rgb;
        vec3 mw=gl+(det-gl)*.5;                         // smooth glow + softened detail (dust lanes)
        mw=max(mw-vec3(.04),0.)*1.3;                  // lift the map's black floor
        mw=pow(mw,vec3(1.08))*uMwGain;
        float ml=dot(mw,vec3(.2126,.7152,.0722));mw=mix(vec3(ml),mw,.5)*vec3(1.04,.98,.95); // tame colour noise, neutral-warm glow
        float airmass=1./max(alt+.025,.025);
        float ext=exp(-.11*min(airmass,40.));           // atmospheric extinction near horizon
        vec3 base=mix(vec3(.010,.016,.034),vec3(.004,.007,.018),smoothstep(0.,.9,alt)); // dark blue night sky
        float glowBand=exp(-pow((alt-.07)/.06,2.));     // faint greenish airglow layer ~4 deg up
        vec3 airglow=vec3(.006,.013,.008)*glowBand;
        vec3 horizon=vec3(.030,.030,.040)*exp(-max(alt,0.)*22.); // faint skyglow at the horizon
        vec3 col=base+airglow+horizon+mw*ext;
        if(alt<0.) col=vec3(.006,.008,.014);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`
  }));
  dome.frustumCulled=false;dome.renderOrder=-10;dome.name='sky';scene.add(dome);

  // ---- Catalogue stars (Yale Bright Star Catalogue) + faint field stars ----
  const pos=[],mag=[],col=[],seed=[];
  const kelvin=k=>{ // approximate blackbody colour, slightly desaturated
    const t=k/100;let r,g,b;
    if(t<=66){r=1;g=Math.min(1,Math.max(0,(99.47*Math.log(t)-161.12)/255));b=t<=19?0:Math.min(1,Math.max(0,(138.52*Math.log(t-10)-305.04)/255));}
    else{r=Math.min(1,329.7*Math.pow(t-60,-.1332)/255);g=Math.min(1,288.1*Math.pow(t-60,-.0755)/255);b=1;}
    const l=(r+g+b)/3;return[l+(r-l)*.75,l+(g-l)*.75,l+(b-l)*.75];
  };
  for(let i=0;i<starData.length;i+=4){
    const v=eqVec(starData[i],starData[i+1]);pos.push(...v);mag.push(starData[i+2]);col.push(...kelvin(starData[i+3]||6000));seed.push(Math.random());
  }
  const brightCount=mag.length;
  // Faint stars follow the Milky Way: sample its brightness once the image is ready.
  const field={pos:[],mag:[],col:[],seed:[]};
  const img=new Image();
  const fieldReady=new Promise(res=>{img.onload=()=>{
    const c=document.createElement('canvas');c.width=512;c.height=256;const g=c.getContext('2d');g.drawImage(img,0,0,512,256);
    const px=g.getImageData(0,0,512,256).data;
    let n=0;const rnd=mulberry(11);
    while(n<34000){
      const z=rnd()*2-1,a=rnd()*Math.PI*2,r=Math.sqrt(1-z*z);
      const v=[r*Math.cos(a),r*Math.sin(a),z];
      const ra=Math.atan2(v[1],v[0]),dec=Math.asin(z);
      const u=((.5-ra/(2*Math.PI))%1+1)%1,vv=.5-dec/Math.PI;
      const idx=(Math.floor(vv*255)*512+Math.floor(u*511))*4;
      const lum=(px[idx]+px[idx+1]+px[idx+2])/765;
      if(rnd()>.07+Math.min(.93,lum*lum*9.))continue;
      field.pos.push(...v);field.mag.push(6.5+Math.pow(rnd(),.6)*2.6);
      const w=rnd();field.col.push(...(w<.3?[1,.95,.88]:w<.7?[.97,.97,1]:[.9,.94,1]));field.seed.push(rnd());n++;
    }
    res();
  };});
  img.src=mwUrl;

  const starMat=new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:/*glsl*/`
      uniform mat3 uEqToWorld;uniform float uTime,uPixel,uMirror;
      attribute float aMag,aSeed;attribute vec3 aCol;
      varying vec3 vCol;varying float vA;
      void main(){
        vec3 d=normalize(uEqToWorld*position);
        float alt=d.y;
        float airmass=1./max(alt+.025,.025);
        float ext=exp(-.11*min(airmass,40.));
        float flux=pow(10.,-.4*(aMag-1.));                 // relative to a 1st-magnitude star
        float tw=1.+.18*sin(uTime*(3.+aSeed*7.)+aSeed*40.)*smoothstep(.5,0.,alt); // twinkle near horizon
        vA=clamp(pow(flux,.42)*1.3,.085,1.6)*ext*tw*step(-.01,alt);
        vCol=aCol;
        float size=(1.35+5.4*pow(min(flux,25.),.42))*uPixel;
        gl_PointSize=size;
        gl_Position=projectionMatrix*viewMatrix*vec4(d*vec3(1.,uMirror,1.)*${STAR_R.toFixed(1)},1.);
      }`,
    fragmentShader:/*glsl*/`
      varying vec3 vCol;varying float vA;
      void main(){
        vec2 p=gl_PointCoord-.5;float r=length(p)*2.;
        float core=exp(-r*r*7.);float halo=exp(-r*2.6)*.18;
        float a=(core+halo)*vA;if(a<.002)discard;
        gl_FragColor=vec4(vCol*a,1.);
      }`
  });
  const makePoints=(P,M,C,S)=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('aMag',new T.Float32BufferAttribute(M,1));g.setAttribute('aCol',new T.Float32BufferAttribute(C,3));g.setAttribute('aSeed',new T.Float32BufferAttribute(S,1));const o=new T.Points(g,starMat);o.frustumCulled=false;o.renderOrder=-9;return o;};
  const stars=makePoints(pos,mag,col,seed);stars.name='catalog-stars';scene.add(stars);
  fieldReady.then(()=>{const f=makePoints(field.pos,field.mag,field.col,field.seed);f.name='field-stars';scene.add(f);});

  // ---- Geminid meteors: great-circle streaks radiating from the radiant ----
  const meteorGroup=new T.Group();meteorGroup.name='meteors';scene.add(meteorGroup);
  const meteorMat=new T.ShaderMaterial({
    uniforms:{uEqToWorld:uniforms.uEqToWorld,uMirror:uniforms.uMirror,uLife:{value:1},uBright:{value:1},uHead:{value:2}},transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
    vertexShader:/*glsl*/`
      uniform mat3 uEqToWorld;uniform float uMirror;attribute float aT;attribute float aSide;attribute vec3 aAxis;
      varying float vT;varying float vSide;
      void main(){
        vec3 d=normalize(uEqToWorld*position);vec3 ax=normalize(uEqToWorld*aAxis);
        vec3 w=d*${(STAR_R-200).toFixed(1)}+ax*aSide*(3.+8.*sin(3.1416*aT));
        vT=aT;vSide=aSide;gl_Position=projectionMatrix*viewMatrix*vec4(w*vec3(1.,uMirror,1.),1.);
      }`,
    fragmentShader:/*glsl*/`
      uniform float uLife,uBright,uHead;varying float vT;varying float vSide;
      void main(){
        float across=exp(-vSide*vSide*6.);
        float along;
        if(uHead>1.5){
          // Still frame: as photographed, thin, brightening then burning out, tapering at both ends.
          along=smoothstep(0.,.45,vT)*smoothstep(1.,.78,vT)*(.55+.45*vT);
        }else{
          // In motion: a bright head travelling along the arc with a quickly fading train.
          float d=uHead-vT;if(d<0.)discard;
          along=(exp(-d*1.7)*1.25+smoothstep(.035,0.,d)*2.)*smoothstep(0.,.06,vT)*smoothstep(1.,.85,uHead*.5+vT*.5);
        }
        vec3 c=mix(vec3(.62,.86,1.),vec3(.78,1.,.86),smoothstep(.3,.9,vT));
        float a=across*along*uLife*uBright;
        gl_FragColor=vec4(c*a*1.05,1.);
      }`
  });
  function addMeteor(sepDeg,paDeg,lenDeg,bright=1){
    // Start point: sepDeg from radiant at position angle paDeg; travel away from radiant.
    const r=eqVec(GEMINID_RADIANT.ra,GEMINID_RADIANT.dec);
    const north=[0,0,1];
    let e=cross(north,r);e=norm(e);const n=cross(r,e);
    const pa=paDeg*Math.PI/180;const dir=norm(add(scale(n,Math.cos(pa)),scale(e,Math.sin(pa)))); // tangent at radiant
    const P=[],TT=[],SD=[],AX=[];
    const seg=40;
    for(let i=0;i<=seg;i++){
      const t=i/seg,ang=(sepDeg+lenDeg*t)*Math.PI/180;
      const p=add(scale(r,Math.cos(ang)),scale(dir,Math.sin(ang)));
      const tangent=add(scale(r,-Math.sin(ang)),scale(dir,Math.cos(ang)));
      const axis=norm(cross(p,tangent));
      for(const s of [-1,1]){P.push(...p);TT.push(t);SD.push(s);AX.push(...axis);}
    }
    const idx=[];for(let i=0;i<seg;i++){const a=i*2;idx.push(a,a+1,a+2,a+1,a+3,a+2);}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('aT',new T.Float32BufferAttribute(TT,1));g.setAttribute('aSide',new T.Float32BufferAttribute(SD,1));g.setAttribute('aAxis',new T.Float32BufferAttribute(AX,3));g.setIndex(idx);
    const m=new T.Mesh(g,meteorMat.clone());m.material.uniforms.uEqToWorld=uniforms.uEqToWorld;m.material.uniforms.uMirror=uniforms.uMirror;m.material.uniforms.uBright.value=bright;m.frustumCulled=false;m.renderOrder=-8;meteorGroup.add(m);return m;
  }

  return{
    uniforms,dome,stars,meteorGroup,addMeteor,ready:fieldReady,
    setTime(date,eqToWorld){ // eqToWorld: row-major 3x3
      const m=uniforms.uEqToWorld.value;m.set(...eqToWorld);
      uniforms.uWorldToEq.value.copy(m).transpose();
    }
  };
}
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>{const l=Math.hypot(...a);return a.map(v=>v/l);};
const add=(a,b)=>a.map((v,i)=>v+b[i]);const scale=(a,s)=>a.map(v=>v*s);
export function mulberry(s){return()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
