// Equatorial <-> local horizon maths. World axes: +x east, +y up, -z north.
const D2R=Math.PI/180;
export const SITE={lat:30.72,lon:90.6,name:'高原湖泊（约北纬30.7°，东经90.6°）'};
export const GEMINID_RADIANT={ra:112.3,dec:32.5};

export function julian(date){return date.getTime()/86400000+2440587.5;}
// Local sidereal time in radians.
export function lst(date,lonDeg=SITE.lon){
  const d=julian(date)-2451545.0;
  let g=18.697374558+24.06570982441908*d;
  g=((g%24)+24)%24;
  return(((g+lonDeg/15)%24+24)%24)/24*Math.PI*2;
}
// 3x3 row-major matrix taking an equatorial unit vector (x: RA 0h, y: RA 6h, z: NCP) to world.
export function eqToWorld(date,latDeg=SITE.lat,lonDeg=SITE.lon){
  const t=lst(date,lonDeg),phi=latDeg*D2R,c=Math.cos(t),s=Math.sin(t),cp=Math.cos(phi),sp=Math.sin(phi);
  // Rz(-LST): hour-angle frame (x' to meridian, y' to east, z' to pole).
  const R=[c,s,0,-s,c,0,0,0,1];
  // columns: x' -> (0,cos phi, sin phi), y' -> (1,0,0), z' -> (0, sin phi, -cos phi)
  const L=[0,1,0, cp,0,sp, sp,0,-cp];
  const m=new Array(9).fill(0);
  for(let i=0;i<3;i++)for(let j=0;j<3;j++)for(let k=0;k<3;k++)m[i*3+j]+=L[i*3+k]*R[k*3+j];
  return m;
}
export function eqVec(raDeg,decDeg){const a=raDeg*D2R,d=decDeg*D2R;return[Math.cos(d)*Math.cos(a),Math.cos(d)*Math.sin(a),Math.sin(d)];}
export function apply(m,v){return[m[0]*v[0]+m[1]*v[1]+m[2]*v[2],m[3]*v[0]+m[4]*v[1]+m[5]*v[2],m[6]*v[0]+m[7]*v[1]+m[8]*v[2]];}
export function altAz(w){return{alt:Math.asin(w[1])/D2R,az:((Math.atan2(w[0],-w[2])/D2R)+360)%360};}
