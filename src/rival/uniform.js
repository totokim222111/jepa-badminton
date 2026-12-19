import {C,clamp,smooth} from './mesh.js';
import {skin} from './features.js';
const kits=[
 [0xff4219,0xb40c17,0xffb029,0x17121e,0xff8b29],
 [0x1284ee,0x172361,0x34ffee,0x0b1731,0x00e2e1],
 [0x9849f3,0x35165e,0xf797ff,0x15102b,0xd987fa],
 [0x62d5c6,0x074655,0xa5fff1,0x0e1c2a,0x6fc8bd]
];
const chalk=0xf7f7f4;
const sin=Math.sin,cos=Math.cos;
function sample(profile,y){
  let i=1;
  while(i<profile.length-1&&profile[i][0]<y)i++;
  let a=profile[i-1],b=profile[i],t=clamp((y-a[0])/(b[0]-a[0]));
  return a.map((v,j)=>v+(b[j]-v)*t);
}
const band=n=>Array.from({length:n+1},(_,i)=>i/n);
export const shirts=[
 null,[0xf32e27,0x990f29,0xffca7a,0x121823,0xff6845],
 [0x21d7cb,0x00649d,0xbfeffe,0x0e1934,0x55cfff],
 [0xad70ff,0x4520af,0xff90db,0x1d163e,0xdb95ff],
 [0xf9a318,0xf24325,0xffed9f,0x201a2b,0xfda03b]]
export function uniform(ctx,index,suit=0){
  const {loft,strand,ball}=ctx;
  const [base,deep,main,dark,flame]=shirts[suit]||kits[index%4];const spark=[main,0x3deced,0xf98c58][Math.floor(index/4)]||main;
  const bone='torso';
  // Seam-to-seam contour from the split hem to the neckline.
  const profile=[
    [-.046,.186,.133,.009],[-.015,.196,.137,.008],[.025,.193,.14,0],
    [.087,.167,.125,0],[.147,.171,.126,.003],[.255,.174,.127,.008],
    [.31,.179,.128,.009],[.38,.195,.145,.018],[.432,.208,.148,.016],
    [.477,.221,.135,.011],[.512,.222,.112,.002],[.534,.208,.096,0],
    [.552,.16,.091,.001],[.57,.101,.077,.001],[.581,.068,.064,.003]
  ];
  function top(y,a){
    const [,w,d,o]=sample(profile,y),sa=sin(a),ca=cos(a);
    const wrinkle=(.003*sin(a*7+y*18)+.002*cos(15*a+sin(30*y))+.002*cos(10*a+14*y));
    const drape=sin(82*y+3*cos(a*3+11*y))*.004*(1-smooth(.04,.35,y));
    let z=d*ca+(drape+wrinkle)*ca+o;
    let x=(w+drape+wrinkle)*sa;
    let h=y+.006*sin(7*a+2)*smooth(.063,-.048,y)-.053*Math.pow(Math.max(0,ca),3)*smooth(.46,.581,y);
    return [x,h,z];
  }
  loft(bone,92,band(73),(r,a)=>{
    const y=.038+.543*r,f=cos(a),gx=sin(a),[x,h,z]=top(y,a);
    const rung=h-.097*Math.abs(gx+.13)+.015*gx;
    const pattern=.5+.5*cos(112*rung+.42*Math.sin(16*gx));
    const line=(gx+.93)*12.8-y*4.3;
    let c=C(deep).lerp(C(base),clamp(.28+1.03*r+.19*sin(a*3-y*16)));
    if(y<.37&&f>-.4){
      let d=clamp((.38-y)*2.7);
      c.lerp(C(dark),d*.88);
      c.lerp(C(flame),d*.52*smooth(.44,.85,pattern));
      if(line-Math.floor(line)>.69)c.lerp(C(deep),.18);
      if(rung>.215&&rung<.229)c.lerp(C(flame),.62);
    }
    if(y>.385)c.lerp(C(spark),.21*smooth(.5,.56,y));
    if(Math.abs(gx)>.9&&y<.4)c.lerp(C(dark),.83);
    if(r<.03)c.lerp(C(dark),.65);
    const fold=sin(82*y+3*cos(a*3+11*y)),shade=1+.12*fold*smooth(.32,0,y)+.06*sin(15*a+y*6);
    const raise=smooth(.306,.536,y)*smooth(-.022,-.171,x);
    const weights=raise>0?['torso','yoke',raise]:['torso','hips',smooth(.207,.046,y)*.83];
    const u=.5+.487*gx*(f>0?1:-1),v=.04+.91*r;
    const print=suit===2?[1-u,v]:suit===3?[v,1-u]:suit===4?[1-u,1-v]:[u,v];
    if(suit)c.lerp(C(base),.39);
    return [x,h,z,c.multiplyScalar(shade),weights,suit?print:undefined];
  });
  // Vary the collar depth anatomically and carry the material around to the nape.
  loft(bone,34,[-1,-.4,0,.24,.78,1],(t,a)=>{
    const [x,y,z]=top(.58,a);
    let w=1.13-.092*t;
    return [x*w,y+t*.010,z*w+.003,t<-.5?spark:dark];
  });
  loft(bone,36,[0,.40,1],(r,a)=>{
    const [x,y,z]=top(.579,a);
    return [x*(1.12-.44*r),y+.005-.012*r,z*(1.12-.44*r)+.003,dark];
  });
  loft(bone,20,[[.484,.056],[.542,.062],[.58,.061],[.625,.059],[.686,.058]],([y,w],a)=>
    [w*sin(a),y,w*cos(a)+.009,C(skin,.68+.19*smooth(.55,.64,y))]);
  for(const s of [-1,1]){
    // Raglan shoulder piping.
    strand(bone,spark,band(12).map(v=>{
      let a=s*(.85+v*.68),y=.573-.089*v;
      let [x,h,z]=top(y,a);return [x*1.018,h+.002,z*1.03];
    }),.0023,5);
    // Twill piping hidden partly in the vertical folds.
    for(const offset of [0,.049])strand(bone,offset?deep:spark,band(18).map(t=>{
      let a=s*(1.14+offset+.075*sin(t*3)),[x,h,z]=top(.04+t*.333,a);
      return [x*1.011,h,z*1.028];
    }),.0017,5);
    const k=s<0?'R':'L';
    loft('upper'+k,30,band(23),(v,a)=>{
      const y=.064-.26*v,g=Math.sin(a);
      const [,w]=sample([[-.2,.079],[-.165,.081],[-.125,.077],[-.08,.084],[-.012,.093],[.027,.074],[.05,.043],[.064,.012]],y);
      const rad=w+.002*cos(8*a+19*y)+.0022*cos(a*4+80*y);
      let c=C(base).lerp(C(deep),clamp(.15+.75*v+.17*sin(4*a+v*12)));
      if(v>.82)c=C(dark);
      if(v>.9&&v<.97)c=C(spark);
      if(v<.7&&g*s>.42&&sin(26*v+4*g)>.44)c.lerp(C(flame),.84);
      return [g*rad,y+.003*sin(4*a),cos(a)*rad*1.08,c,['upper'+k,'cap'+k,smooth(-.062,.064,y)*.38]];
    });
    // Flared shorts with pleated satin front and reflective side slit.
    loft('thigh'+k,40,band(27),(v,a)=>{
      const y=.03-.31*v,sa=sin(a),ca=cos(a);
      const [,w,d]=sample([[-.3,.099,.108],[-.24,.102,.111],[-.18,.107,.121],[-.08,.110,.122],[.016,.099,.116],[.07,.087,.11]],y);
      const rad=.005*sin(a*8+y*4)+.003*sin(a*4-y*13)+.0017*cos(113*y+3*a);
      const p=sa*s;let c=C(dark,.81+.25*sin(a*5-y*17));
      if(p>.8)c.lerp(C(deep),.6);
      if(p>.87&&p<.94)c=C(base);
      if(v>.922&&p>.13)c=C(base,.7);
      if(v>.966)c=C(0x10101a);
      return [sa*(w+rad),y+.011*sin(3*a+1.2)*v+.023*smooth(.84,1,p)*v,ca*(d+rad)+.006,c];
    });
  }
  loft('hips',40,band(18),(v,a)=>{
    const y=-.135+.214*v,w=.162+.029*sin(v*Math.PI),d=.111+.024*sin(v*Math.PI);
    return [w*sin(a),y,d*cos(a)-.004,v>.89?0x161620:dark];
  });
  // Stitched original wing mark on left breast and contrasting team patch.
  function insignia(points,c,w){
    strand(bone,c,points.map(([x,y])=>{
      let a=Math.asin(x/sample(profile,y)[1]);let p=top(y,a);p[2]+=.005;
      return p;
    }),w,6);
  }
  insignia([[.047,.435],[.065,.419],[.107,.447]],chalk,.004);
  insignia([[.061,.411],[.075,.411],[.105,.434]],spark,.0024);
  for(let i=0;i<3;i++)insignia([[-.10+i*.012,.408],[-.083+i*.012,.439]],i===1?spark:chalk,.004);
  // Narrow chevron racing stripe on the sternum.
  for(const s of [-1,1])insignia([[.038*s,.337],[.081*s,.362],[.135*s,.356]],chalk,.003);
  return {base,spark,dark,deep};
}

export function shoe({loft,ball,strand},s,{dark,base,spark}){
  const b=s<0?'shoeR':'shoeL';
  const upper=[[-.075,.013,.017],[-.062,.038,.050],[-.03,.049,.053],[.018,.052,.054],[.052,.051,.048],[.103,.059,.027],[.144,.062,.012],[.19,.047,.001],[.204,.018,-.009]];
  // Upper is lofted from the heel to toe. The last tilts over the outside edge.
  loft(b,26,band(35),(r,a)=>{
    const z=-.075+r*.279,[,w,h]=sample(upper,z),l=cos(a),g=sin(a);
    const cap=smooth(0,.055,r)*smooth(1,.925,r);
    const y=-.066+(h+.066)*(.33*(1-cap)+cap*Math.pow(.5+.5*l,.78));
    const x=w*g*cap-.013*s*r*r;
    let c=C(chalk);if(y<-.042)c=C(0xd9dfe7);
    if(r<.21||Math.abs(g)>.71&&cos(z*67-7*y)>.64)c=C(dark);
    if(r<.21&&r>.12)c=C(base);
    if(y>.014-.38*z&&r<.54)c=C(dark);
    return [x,y,z,c];
  },true);
  loft(b,50,[[-.098,0],[-.098,.924],[-.096,.991],[-.089,1.04],[-.086,1.03],[-.071,1.06],[-.061,1.05],[-.057,1],[-.053,.95],[-.053,0]],([y,q],a)=>{
    const r=.5+.5*cos(a),z=-.08+r*.290;
    const x=Math.sign(sin(a))*Math.pow(Math.abs(sin(a)),.58)*(.055+.024*r-.011*sin(r*6))*q-.014*s*r*r;
    return [x,y+.023*smooth(.82,1,r),z,y<-.086?0x6e4228:y<-.07?chalk:dark];
  });
  ball(b,0x87502b,-.004*s,-.091,.049,.05,.007,.108,12);
  for(const side of [-1,1]){
    const x=side*.054;
    strand(b,base,[[x,-.03,-.029],[x*1.04,-.018,.018],[x*1.02,-.04,.061],[x*1.1,-.012,.103]],.006,6);
    strand(b,spark,[[x*1.02,-.04,-.029],[x*1.08,-.049,.017],[x*1.09,-.05,.071]],.0028);
  }
  for(let i=0;i<5;i++){
    let z=.051+i*.014;
    for(const side of [-1,1])strand(b,chalk,[[-side*.027,.052-.4*(z-.046),z],[-.003,.051-.4*(z-.046),z+.009],[side*.026,.046-.4*(z-.046),z+.014]],.0028,5);
  }
}
