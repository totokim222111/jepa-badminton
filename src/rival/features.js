import {arm,leg,cranium} from './forms.js';
import {C,smooth,tau} from './mesh.js';
export const skin=0xc87950;

const sq=x=>x*x;
const exp=(x,y)=>Math.exp(-x*x-y*y);
export function head({shape,loft,strand,ball},index){
  const bone='head',black=[0x190f12,0x130f10,0x392623,0x201610][index];
  shape(bone,cranium,(x,y,z)=>{
    const u=Math.abs(x);
    let c=C(0xd38458);
    const lip=exp(u/.026,(y-1.494)/.012)*smooth(.105,.135,z);
    c.lerp(C(0x97443e),lip*.91);
    c.lerp(C(0x5e332f),.28*smooth(1.517,1.461,y)*smooth(.03,.11,z));
    c.lerp(C(0x742e24),.24*exp((u-.045)/.034,(y-1.535)/.025)*smooth(.082,.119,z));
    c.lerp(C(0x3f211c),.6*exp((u-.033)/.03,(y-1.575)/.012)*smooth(.08,.125,z));
    c.lerp(C(0x372527),.85*smooth(1.594,1.653,y));
    c.multiplyScalar(1-.26*exp(u/.043,(y-1.451)/.017)-.20*smooth(.071,.085,u));
    return [x*(1+[0,.025,-.016,-.025][index]),y-1.45,z-.045,c.multiplyScalar([1,.948,1.07,.986][index])];
  });
  for(const s of [-1,1]){
    let x=s*.0329;
    ball(bone,0xd5c4a6,x,.1237,.0768,.012,.012,.012,18);
    ball(bone,0x362116,x,.123,.0877,.006,.006,.0019,12);
    ball(bone,0x140e10,x,.123,.089,.0038,.0038,.001,10);
    ball(bone,0xffebe2,x-.0018,.1247,.0899,.001,.001,.0004,6);
    strand(bone,0x251619,[[s*.012,.133,.095,.001],[s*.024,.137,.094,.0032],[s*.036,.140,.091,.0031],[s*.044,.140,.086,.0024],[s*.056,.136,.078,.0003]]);
    strand(bone,0x4a261b,[[s*.020,.123,.089,.0006],[s*.029,.126,.090,.0011],[s*.036,.127,.089,.0012],[s*.045,.125,.085,.0007]]);

  }

  // Cropped sides with a swept, irregular crown.
  let seed=57575;const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const crown=(a,v)=>{
    const f=Math.cos(a),s=Math.sin(a);
    const hairline=.108+.055*f+.009*Math.sin(a*3-.6)+.009*s*s;
    const h=hairline+([.248,.239,.253,.244][index]-hairline)*Math.sin(v*1.57);
    const radius=Math.sqrt(Math.max(0,1-sq((h-.139)/.118)));
    const w=radius*(1+.012*Math.sin(a*16+v*2)+.012*Math.cos(a*30-v*3));
    return [.086*w*s+.011*v*v,h,.111*w*f-.004+.014*v];
  };
  loft(bone,52,Array.from({length:13},(_,i)=>i/12),(v,a)=>{
    const [x,y,z]=crown(a,v);
    return [x,y,z,C(black,1+random()*.66)];
  });
  if(index===3){
    for(let j=0;j<12;j++){
      const a=j*.52,rad=.016+.009*Math.sin(a*5)
      ball(bone,black,.017+rad*Math.cos(a),.178+.022*Math.sin(a),-.10,.025,.022,.034,11)
    }
  }
  if(index===1){
    loft(bone,48,[-1,-.78,-.3,.2,.8,1],(t,a)=>{
      const h=.132+.025*Math.cos(a)+.014*t;
      const width=.09*Math.sqrt(1-sq((h-.139)/.14));
      return [width*Math.sin(a),h,.112*Math.cos(a)-.004,t>.7?0x60e4f7:0x17243f];
    });
  }
  for(let i=0;i<124;i++){
    const a=random()*tau,v=random()*.82,frac=.22+random()*.28;
    const pts=Array.from({length:4},(_,k)=>{
      let j=k/3,p=crown(a-j*.32,Math.min(.99,v+j*frac));
      p[0]+=Math.sin(a)*j*.006+.019*j*j;
      p[1]+=j*j*(.003+.007*random());
      p[2]+=Math.cos(a)*j*.007-.012*j*j;
      return [...p,[.002,.008,.005,.0003][k]];
    });
    strand(bone,C(black,1.12+.88*random()),pts,.003,5);
  }
}
export const SHOULDER=.497,UP=.332,FORE=.298,THIGH=.45,SHIN=.444;
export function limbs({shape,ball,loft,strand},s){
  const key=s<0?'R':'L',up='upper'+key,lower='forearm'+key,thigh='thigh'+key,shin='shin'+key;
  shape(thigh,leg,(x,y,z)=>{
    const w=y>.46?(y-.46)/.403*THIGH:(y-.46)/.388*SHIN;
    const x0=y>.46?.13-(y-.46)*.118:.13+(.46-y)*.12;
    const z0=y>.46?-.01+(y-.46)*.114:-.01-(.46-y)*.132;
    const tan=C(0xcd805a).multiplyScalar(.98-.28*smooth(.57,.68,y)-.14*smooth(.07,.02,x));
    return [s*(x-x0)*1.04,w-THIGH,(z-z0)*1.02,tan,[thigh,shin,smooth(.52,.393,y)]];
  },s<0);
  shape(up,arm,(x,y,z)=>{
    const w=y>1.094?(y-1.094)/.219*UP:(y-1.094)/.235*FORE;
    const x0=y>1.094?.293-(y-1.094)*.47:.293+(1.094-y)*.364;
    const z0=y>1.094?-.006+(y-1.094)*.018:-.006+(1.094-y)*.309;
    const c=C(0xd0855d).multiplyScalar(1-.3*smooth(1.124,1.198,y));
    return [s*(x-x0),w-UP,z-z0,c,[up,lower,smooth(1.149,1.043,y)]];
  },s<0);
  // Continue the skin inside the sleeve and close the fold where the elbow bends.
  loft(up,18,[[-.082,.044],[-.143,.049],[-.193,.047],[-.224,.042],[-.245,.036]],([y,r],a)=>[s*.002+r*Math.sin(a),y,r*Math.cos(a),C(skin,.88)],true);
  if(s<0){
    const b='handR';
    loft('bridge',14,[[.018,.027],[0,.031],[-.022,.029],[-.046,.025],[-.076,.018]],
      ([y,r],a)=>[r*Math.sin(a),y,r*Math.cos(a),C(skin,1.07)],true);
    ball(b,skin,-.013,0,-.007,.031,.051,.032,12);
    for(let i=0;i<4;i++){
      const y=.034-i*.019;
      strand(b,C(0xd2875e,.99-i*.04),[[-.036,y,-.006],[-.032,y,.013],[-.016,y,.024],[.004,y-.003,.025],[.019,y-.008,.014],[.019,y-.012,.002,.006]],.010,8);
    }
    strand(b,0xd98d62,[[-.029,-.009,-.023,.016],[-.005,.009,-.026,.014],[.011,.019,-.024,.011],[.022,.019,-.009,.009],[.021,.003,.006,.007]]);
  }
  // Tendons, sweat cuff and ribbed socks cover the junctions at the wrists and ankles.
  for(const [bone,h,r,d,c] of [[lower,-UP-FORE+.033,s===1?.031:.037,s===1?.032:.039,s===-1?0xf2eee5:0x24212b],[shin,-THIGH-SHIN+.071,.043,.049,0xf2f4ed]]){
    const sock=bone===shin;
    loft(bone,24,[-1.02,-1,-.9,-.7,-.5,0,.42,.58,.65,.82,.91,1,1.02],(v,a)=>{
      const radial=(Math.abs(v)>1?.58:1)*(1+.022*Math.cos(a*10)+.024*Math.sin(v*24)+(sock?.065*v:0));
      return [Math.sin(a)*r*radial,h+v*(sock?.092:.032),Math.cos(a)*d*radial, sock&&v>.5&&v<.9?0x21202b:c];
    });
  }
}
