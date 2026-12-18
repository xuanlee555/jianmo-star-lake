import * as T from 'three';
import {mulberry} from './sky.js';

// ---- Noise ----
function hash2(x,y){const s=Math.sin(x*127.1+y*311.7)*43758.5453;return s-Math.floor(s);}
function vnoise(x,y){const xi=Math.floor(x),yi=Math.floor(y),xf=x-xi,yf=y-yi;const u=xf*xf*(3-2*xf),v=yf*yf*(3-2*yf);
  const a=hash2(xi,yi),b=hash2(xi+1,yi),c=hash2(xi,yi+1),d=hash2(xi+1,yi+1);return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;}
function fbm(x,y,o=5){let s=0,a=.5,f=1;for(let i=0;i<o;i++){s+=a*vnoise(x*f,y*f);f*=2.03;a*=.5;}return s;}
function ridged(x,y,o=6){let s=0,a=.5,f=1,w=1;for(let i=0;i<o;i++){let n=1-Math.abs(vnoise(x*f,y*f)*2-1);n*=n;n*=w;w=Math.min(1,n*1.6);s+=n*a;f*=2.1;a*=.5;}return s;}

// View azimuth (deg from north towards east) – the lake opens towards this direction.
export const VIEW_AZ=94;
const az=a=>[Math.sin(a*Math.PI/180),-Math.cos(a*Math.PI/180)];
const [vx,vz]=az(VIEW_AZ);
// Lake: an irregular basin whose west shore is a few metres in front of the camera.
const LAKE_R=2300;
const lakeR=(ang)=>LAKE_R*(1+.16*(fbm(Math.cos(ang)*1.3+4,Math.sin(ang)*1.3+9,4)-.5)*2);
const backAng=Math.atan2(-vz,-vx);
const C=[vx*(lakeR(backAng)+.9),vz*(lakeR(backAng)+.9)];
// A low gravel spit reaching into the lake on the left; the tent sits on its tip.
const lx=vz,lz=-vx; // unit vector to the left of the view
export const SPIT={x:vx*44+lx*19,z:vz*44+lz*19};
const spitA={x:vx*6+lx*34,z:vz*6+lz*34};
function spitDist(x,z){ // signed distance to a capsule from spitA to SPIT, radius ~7 m
  const ax=SPIT.x-spitA.x,az=SPIT.z-spitA.z,px=x-spitA.x,pz=z-spitA.z;
  const t=Math.max(0,Math.min(1,(px*ax+pz*az)/(ax*ax+az*az)));
  const r=7.5-3*t+fbm(x*.15,z*.15,3)*2.5;
  return Math.hypot(px-ax*t,pz-az*t)-r;
}
export function shoreDist(x,z){const dx=x-C[0],dz=z-C[1];const lake=Math.hypot(dx,dz)-lakeR(Math.atan2(dz,dx));return Math.max(lake,-spitDist(x,z));}
export function height(x,z){
  const d=shoreDist(x,z);
  if(d<0)return Math.max(-14,d*.06)-.25+fbm(x*.05,z*.05,3)*.2;
  const nearShore=.15+Math.min(d,60)*.02+fbm(x*.08,z*.08,3)*.35;
  const hills=fbm(x/900+3,z/900+7,5)*60*smoothstep(80,900,d);
  const m=ridged(x/2600+11,z/2600+5,7);
  const mountains=Math.pow(m,1.45)*1450*smoothstep(1200,5200,d)+m*160*smoothstep(300,2500,d);
  return nearShore+hills+mountains;
}
function smoothstep(a,b,x){const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);}

export function buildLand(scene,renderer){
  const group=new T.Group();group.name='land';scene.add(group);
  // Polar grid around the camera: millimetre detail at the feet, kilometres at the horizon.
  const AS=2000,RS=640,R0=1,R1=12000;
  const P=new Float32Array((AS+1)*RS*3),Col=new Float32Array((AS+1)*RS*3),idx=[];
  const rock=new T.Color('#3b3833'),grass=new T.Color('#4a4330'),snow=new T.Color('#d9e2ee'),wet=new T.Color('#1d1c1a'),scree=new T.Color('#5b5650'),tmp=new T.Color();
  for(let i=0;i<=AS;i++){
    const a=i/AS*Math.PI*2;
    for(let j=0;j<RS;j++){
      const r=R0*Math.pow(R1/R0,j/(RS-1));
      const x=Math.cos(a)*r,z=Math.sin(a)*r,y=height(x,z);
      const k=(i*RS+j)*3;P[k]=x;P[k+1]=y;P[k+2]=z;
      const e=3,sl=Math.abs(height(x+e,z)-height(x-e,z))+Math.abs(height(x,z+e)-height(x,z-e));
      const d=shoreDist(x,z);
      tmp.copy(grass).lerp(scree,smoothstep(.5,2.5,sl/(2*e))*.8);
      if(d<4&&d>-30)tmp.lerp(wet,smoothstep(4,-1,d));
      const snowLine=420+fbm(x/400,z/400,4)*220;
      const sn=smoothstep(snowLine,snowLine+90,y)*(1-smoothstep(1.2,2.8,sl/(2*e))*.55);
      tmp.lerp(rock,smoothstep(120,260,y)*.6).lerp(snow,sn);
      // scattered snow patches on the plain (mid-December)
      if(y<120&&d>6)tmp.lerp(snow,smoothstep(.6,.75,fbm(x*.004+40,z*.004,4))*.6);
      Col[k]=tmp.r;Col[k+1]=tmp.g;Col[k+2]=tmp.b;
    }
  }
  for(let i=0;i<AS;i++)for(let j=0;j<RS-1;j++){const a=i*RS+j,b=(i+1)*RS+j;idx.push(a,b,a+1,b,b+1,a+1);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(P,3));g.setAttribute('color',new T.BufferAttribute(Col,3));g.setIndex(idx);g.computeVertexNormals();
  // Everything below the water line is clipped, so the lake bed never leaks into the mirror pass.
  const below=[new T.Plane(new T.Vector3(0,1,0),.02)];
  const terrain=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.95,metalness:0,clippingPlanes:below}));
  terrain.name='terrain';terrain.receiveShadow=true;group.add(terrain);

  // ---- Water: the mirrored scene (rendered by app.js into tReflect) sampled in screen space ----
  const water=new T.Mesh(new T.PlaneGeometry(40000,40000),new T.ShaderMaterial({
    uniforms:{tReflect:{value:null},uRes:{value:new T.Vector2(1,1)},uTime:{value:0},uTint:{value:new T.Color('#eef1f6')}},
    vertexShader:/*glsl*/`varying vec3 vWorld;void main(){vec4 w=modelMatrix*vec4(position,1.);vWorld=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader:/*glsl*/`
      uniform sampler2D tReflect;uniform vec2 uRes;uniform float uTime;uniform vec3 uTint;varying vec3 vWorld;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),u.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),u.x),u.y);}
      void main(){
        vec3 V=normalize(cameraPosition-vWorld);
        float dist=length(vWorld.xz-cameraPosition.xz);
        vec2 p=vWorld.xz;
        // A faint breath of wind: drifting noise, strongest in the middle distance.
        vec2 rip=vec2(n(p*.9+vec2(uTime*.18,0.))-.5,n(p*.7+vec2(0.,uTime*.13)+7.)-.5)
                +.5*vec2(n(p*3.1-uTime*.3)-.5,n(p*2.7+uTime*.25+3.)-.5);
        float amp=.0035*smoothstep(1500.,6.,dist)*smoothstep(.8,8.,dist);
        vec2 suv=gl_FragCoord.xy/uRes+rip*amp*vec2(.35,1.);
        vec3 refl=texture2D(tReflect,clamp(suv,.001,.999)).rgb;
        float F=.02+.98*pow(1.-clamp(V.y,0.,1.),5.);
        float k=mix(.72,.93,smoothstep(.0,.6,F));
        vec3 body=vec3(.004,.008,.012);
        gl_FragColor=vec4(mix(body,refl*uTint,k),1.);
      }`
  }));
  water.rotation.x=-Math.PI/2;water.position.y=0;water.name='lake';group.add(water);

  // ---- Foreground: rounded shore rocks in the shallows ----
  const R=mulberry(5);
  const rockMat=new T.MeshStandardMaterial({color:'#4a4641',roughness:.9,clippingPlanes:below});
  const rocks=[[6.5,3.2,.45],[9.5,-5.2,.8],[13,6,.6]];
  for(const [fw,side,s] of rocks){
    const geo=new T.IcosahedronGeometry(1,5),p=geo.attributes.position;
    const ox=R()*100,oy=R()*100;
    for(let i=0;i<p.count;i++){const v=new T.Vector3().fromBufferAttribute(p,i);const k=1+(fbm(v.x*1.4+ox,v.z*1.4+v.y*.7+oy,4)-.5)*.55;v.multiplyScalar(k);v.y*=.62;p.setXYZ(i,v.x,v.y,v.z);}
    geo.computeVertexNormals();
    const m=new T.Mesh(geo,rockMat);m.scale.setScalar(s);
    const x=vx*fw+(-vz)*side,z=vz*fw+vx*side;
    m.position.set(x,height(x,z)+s*.12,z);m.rotation.y=R()*6;group.add(m);
  }

  // ---- A small tent glowing on the north shore ----
  const tent=new T.Group();tent.name='tent';
  const tx=SPIT.x-lx*1.5,tz=SPIT.z-lz*1.5;const ty=Math.max(height(tx,tz),.3);
  tent.position.set(tx,ty,tz);tent.rotation.y=Math.atan2(-tx,-tz)+.55; // door turned towards the camera
  const glowMat=new T.MeshStandardMaterial({color:'#ffb46b',emissive:'#ff9a45',emissiveIntensity:.16,roughness:.8,side:T.DoubleSide});
  const tri=new T.Shape();tri.moveTo(-.95,0);tri.lineTo(0,1.25);tri.lineTo(.95,0);tri.closePath();
  const prism=new T.ExtrudeGeometry(tri,{depth:2.1,bevelEnabled:false});prism.translate(0,0,-1.05);
  const shell=new T.Mesh(prism,glowMat);tent.add(shell);
  const door=new T.Mesh(new T.ShapeGeometry((()=>{const s=new T.Shape();s.moveTo(-.38,0);s.lineTo(0,.8);s.lineTo(.38,0);s.closePath();return s;})()),new T.MeshBasicMaterial({color:'#9a6438'}));door.position.set(0,.01,1.06);tent.add(door);
  for(const sx of [-1,1]){const guy=new T.Mesh(new T.CylinderGeometry(.008,.008,1.6),new T.MeshBasicMaterial({color:'#2a2622'}));guy.position.set(sx*.9,.55,1.4);guy.rotation.x=.9;tent.add(guy);}
  const lamp=new T.PointLight('#ffa65a',4,30,2);lamp.position.set(0,.8,1.8);tent.add(lamp);
  group.add(tent);

  const mirrored=[terrain,tent,...group.children.filter(o=>o.isMesh&&o.material===rockMat)];
  return{group,terrain,water,tent,mirrored,below};
}
