import {sculpt} from './arms/skin.js'
import {pinch,padOffset} from './arms.js'
import {divePose,handReach} from './rules.js'
import * as T from 'three';
import {builder,clamp,smooth,V} from './rival/mesh.js';
import {uniform,shoe} from './rival/uniform.js';
import {head,limbs,SHOULDER,UP,FORE,THIGH,SHIN} from './rival/features.js';
import {racket,sweet} from './rival/racket.js';

const Y=V(0,1,0),DOWN=V(0,-1,0);
const palmLength=.075, armLength=UP+FORE+palmLength-.004;
const Q=(pitch=0,yaw=0,roll=0)=>new T.Quaternion().setFromEuler(new T.Euler(pitch,yaw,roll,'YXZ'));
const sin=Math.sin,PI=Math.PI;
const offset=(origin,x,y,z,q)=>V(x,y,z).applyQuaternion(q).add(origin);
const mix=(a,b,w)=>a+(b-a)*w;
const span=(t,a,b,c,d)=>smooth(a,b,t)*(1-smooth(c,d,t));
const from=o=>V(o.x,o.y,o.z);

function build(scene,kit,print,compact){
  const suit=Math.floor(kit/48);kit%=48;
  const ctx=builder(compact),pal=uniform(ctx,kit%12,suit);
  head(ctx,kit%4);
  for(let s of [-1,1]){limbs(ctx,s);shoe(ctx,s,pal)}
  racket(ctx,{...pal,base:[0x152136,0x117594,0x7e3029,0x69598e][Math.floor(kit/12)]});
  const built=ctx.finish(scene);
  if(print&&suit){
    const mat=built.mesh.material;mat.map=print
    mat.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
        'if(vMapUv.y>0.01) diffuseColor.rgb*=mix(vec3(0.084),vec3(1.06),texture2D(map,vMapUv).rgb);')
    }
    mat.customProgramCacheKey=()=>'weave-1'
  }
  return built;
}
function pose(o,p,q,rest=0,scale=1){
  o.quaternion.copy(q);
  o.position.copy(p);
  o.scale.set(1,scale,1);
  if(rest)o.position.addScaledVector(Y.clone().applyQuaternion(q),rest*scale);
}
// Two links sharing a stable bend plane. A small longitudinal correction handles the
// upper edge of the reach envelope without detaching a wrist or a sleeve.
function solve(rig,a,b,p,end,pole,l1,l2,dt,leg=false,yaw=0){
  const d=end.clone().sub(p),len=Math.max(d.length(),.02);
  d.normalize();
  const f=Math.max(1,len/(l1+l2-.0006)),u=l1*f,v=l2*f;
  const along=clamp((u*u-v*v+len*len)/(2*len),0,u);
  pole.addScaledVector(d,-pole.dot(d));
  if(pole.lengthSq()<.0001)pole.set(1,0,0);
  // The elbow/knee travels on the circle where the two link spheres meet.
  // Rotate within that circle to keep the skin clear of the court.
  const mid=p.clone().addScaledVector(d,along),radius=Math.sqrt(Math.max(0,u*u-along*along))
  pole.normalize()
  // Near a straight arm the projected pole can invert between samples.
  // Transport the bend plane around the line between the two endpoints.
  const cache=rig[b].userData
  const old=dt!=null&&cache.bend?projectToPlane(cache.bend.clone(),d):null
  if(old){
    const delta=Math.atan2(d.dot(V().crossVectors(old,pole)),old.dot(pole))
    const limit=dt*(leg?15:19)
    if(Math.abs(delta)>limit)pole.copy(old).applyAxisAngle(d,Math.sign(delta)*limit)
  }
  const floor=leg?.080:.060
  if(mid.y+pole.y*radius<floor&&radius>.00001){
    const lift=Y.clone().addScaledVector(d,-d.y)
    const slope=lift.length()
    if(slope>.00001){
      lift.normalize()
      const lateral=V().crossVectors(lift,d)
      if(lateral.dot(old||pole)<0)lateral.negate()
      const amount=clamp((floor-mid.y)/(radius*slope),-1,1)
      pole.copy(lift).multiplyScalar(amount).addScaledVector(lateral,Math.sqrt(1-amount*amount))
    }
  }
  cache.bend=pole.clone()
  mid.addScaledVector(pole,radius);
  function turn(delta){
    const q=new T.Quaternion().setFromUnitVectors(DOWN,delta.normalize());
    return leg?q.multiply(Q(0,yaw,0)):q;
  }
  let qa=turn(mid.clone().sub(p)),qb=turn(end.clone().sub(mid));
  pose(rig[a],p,qa,0,f);pose(rig[b],mid,qb,l1,f);
  return qb;
}
function projectToPlane(v,n){
  v.addScaledVector(n,-v.dot(n));
  if(v.lengthSq()<1e-7){
    v.set(1,0,0);
    v.addScaledVector(n,-v.dot(n));
  }
  return v.normalize();
}
function racketFrame(axis,forward){
  const z=projectToPlane(forward,axis),x=V().crossVectors(axis,z);
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,axis,z));
}
function reach(shoulder,point,ideal,extension){
  const delta=point.clone().sub(shoulder),d=delta.length(),n=delta.normalize();
  const minCos=clamp((d*d+sweet*sweet-armLength*armLength)/(2*Math.max(.001,d)*sweet),-1,1);
  const a=ideal.normalize();
  // The racket has length too. Folding the elbow until the fist sits at
  // the shoulder is the other (invalid) inverse-kinematics solution.
  const minArm=Math.min(extension,d+sweet-.01)
  const maxCos=clamp((d*d+sweet*sweet-minArm*minArm)/(2*Math.max(.001,d)*sweet),-1,1)
  const limit=clamp(a.dot(n),minCos,maxCos)
  if(Math.abs(a.dot(n)-limit)>1e-6){
    const tangent=projectToPlane(a.clone(),n);
    a.copy(n).multiplyScalar(limit).addScaledVector(tangent,Math.sqrt(1-limit*limit));
  }
  return [point.clone().addScaledVector(a,-sweet),a];
}
// Cubic interpolation preserves non-zero racket velocity through impact.
function curves(t,frames){
  let j=1;while(j<frames.length-1&&t>frames[j][0])j++;
  const [a,p]=frames[j-1],[b,q]=frames[j];
  const [u,r]=frames[Math.max(j-2,0)],[v,s]=frames[Math.min(j+1,frames.length-1)];
  const w=clamp((t-a)/(b-a)),w2=w*w,w3=w2*w;
  return p.clone().multiplyScalar(2*w3-3*w2+1).addScaledVector(q,-2*w3+3*w2)
    .addScaledVector(q.clone().sub(r),(w3-2*w2+w)*(b-a)/(b-u))
    .addScaledVector(s.clone().sub(p),(w3-w2)*(b-a)/(v-a));
}
function strikePlan(shoulder,neutral,embedded,aim,t,high,soft,serve,reverse,kind){
  const hand=(x,y,z)=>shoulder.clone().add(V(x,y,z));
  const dir=reverse?1:-1;
  let ideal=high?V(-.07,1,kind==='smash'?.23:-.10):
    serve?(reverse?V(.91,-.28,.35):V(.57,-.39,.65)):
    kind==='dive'?V(.79,-.36,.44):kind==='net'?V(.91*dir,.29,.41):
    kind==='kill'?V(.49*dir,.66,.27):
    V(soft?.83*dir:.87*dir,clamp((aim.y-shoulder.y)*1.24,-.93,.83),soft?-.072:.24);
  const extension=kind==='dive'?.678:kind==='net'?.64:soft?.55:high?.59:.49
  let [hit,shaft]=reach(shoulder,aim,ideal,extension);
  let handKeys,batKeys;
  if(serve&&reverse){
    const set=hit.clone().add(V(.042,.095,-.087))
    const draw=hit.clone().add(V(.024,.026,-.12))
    const push=hit.clone().add(V(.015,.036,.072))
    handKeys=[[-.236,neutral],[-.117,set],[-.054,draw],[0,hit],[.065,push],[.12,push],[.32,neutral]]
    batKeys=[[-.236,embedded],[-.115,V(.81,-.51,.12)],[-.054,V(.86,-.46,0)],[0,shaft],[.059,V(.73,-.25,.60)],[.32,embedded]]
  }else if(kind==='kill'||kind==='drive'||kind==='block'){
    const snap=kind==='kill',cushion=kind==='block'
    const before=hit.clone().add(V(.12*dir,snap?.07:.015,-.13))
    const end=hit.clone().add(V(-.12*dir,snap?-.17:.035,cushion?-.09:.072))
    handKeys=[[-.29,neutral],[-.108,before],[-.039,before.clone().lerp(hit,.46)],[0,hit],[.067,end],[.26,neutral]]
    batKeys=[[-.29,embedded],[-.089,shaft.clone().add(V(.23*dir,.22,-.66)).normalize()],[0,shaft],[.055,shaft.clone().add(V(-.26*dir,snap?-.56:.07,cushion?-.15:.45)).normalize()],[.26,embedded]]
  }else if(high&&reverse){
    const load=hand(.18,.044,.327),coil=hand(.322,.226,.247)
    const lift=hit.clone().lerp(coil,.57)
    lift.y+=.056
    const rebound=hit.clone().add(V(.015,kind==='drop'?-.053:-.094,.083))
    handKeys=[[-.39,neutral],[-.232,load],[-.131,coil],[-.056,lift],[0,hit],
      [.066,rebound],[.173,hand(.321,.015,.43)],[.38,neutral]]
    batKeys=[[-.39,embedded],[-.232,V(-.46,.693,.54)],[-.131,V(-.72,-.42,.47)],
      [-.056,V(-.394,.16,.84)],[0,shaft],[.06,V(.44,.64,.43)],[.175,V(.55,.29,.56)],[.38,embedded]]
  }else if(high){
    const steep=kind==='smash',slice=kind==='drop'
    const out=steep?.063:slice?.098:.083
    handKeys=[[-.40,neutral],[-.22,hand(-.29,.27,-.17)],[-.13,hand(-.24,.37,-.21)],
      [-.055,hit.clone().lerp(hand(-.11,.58,-.15),.72)],[0,hit],
      [out,hand(.15,steep?.065:slice?.21:.31,.56)],[.185,hand(slice?.18:.44,steep?-.36:-.14,.36)],[.32,hand(.28,steep?-.46:-.31,.27)],[.52,neutral]];
    batKeys=[[-.40,embedded],[-.22,V(.04,.81,-.56)],[-.13,V(.43,-.36,-.81)],
      [-.056,V(.12,.44,-.91)],[0,shaft],[out,V(slice?.54:.36,steep?-.34:slice?.04:.34,.90)],[.153,V(.75,steep?-.63:-.29,.34)],
      [.25,V(.34,-.91,-.17)],[.34,V(-.30,-.51,.73)],[.52,embedded]];
  }else{
    let back=hand(-.38,-.27,-.05),finish=hand(.40,-.13,.39);
    if(serve){back=hand(-.34,-.31,-.21);finish=hand(.31,.22,.42)}
    else if(reverse){back=hand(.35,-.18,.31);finish=hand(.06,-.05,.57)}
    else if(soft){back=hand(-.19,-.39,.27);finish=hand(.02,-.10,.60)}
    if(kind==='net'||kind==='dive'){
      const dive=kind==='dive'
      back=hit.clone().add(V(dir*.048,dive?.19:.055,dive?-.24:-.11))
      finish=hit.clone().add(V(-dir*.058,dive?.015:.045,dive?-.08:.016))
    }
    const before=hit.clone().lerp(back,soft?.47:.55);
    before.z-=soft?.044:.14;
    const after=hit.clone().lerp(finish,.62);after.y+=kind==='lift'?.18:.035;
    handKeys=[[-.40,neutral],[-.18,back],[-.074,before],[0,hit],[.080,after],[.19,finish],[.46,neutral]];
    batKeys=[[-.40,embedded],[-.17,serve?V(-.62,-.48,-.52):soft?V(dir,-.29,.23):V(dir*.92,.21,-.21)],
      [-.079,shaft.clone().add(V(.12*dir,-.29,-.57)).normalize()],[0,shaft],
      [.074,kind==='net'?shaft.clone().add(V(.11,.05,.06)):soft?V(dir*.50,.20,.84):V(dir*.25,.38,.91)],[.169,kind==='net'?shaft:V(-dir*.59,.66,.42)],[.46,embedded]];
  }
  return [curves(t,handKeys),curves(t,batKeys).normalize()];
}

export function createRival(scene,print=null,compact=false){
  let kit=0,{mesh,rig}=build(scene,kit,print,compact),last=null;
  const left=sculpt(false,new T.MeshStandardMaterial({roughness:.59,vertexColors:true}))
  const seam=V(-.012,-.139,.009),holdQ=Q(0,PI,0).multiply(pinch)
  const edge=padOffset.clone().multiply(V(-1,1,-1)).add(seam.clone().applyQuaternion(holdQ))
  mesh.add(left)
  const legs=[{},{}],center=V();
  let previousShot=null,previousTime=1,backhand=false,onset=-.40;
  let old=V(0,0,100),phase=0,speed=0,heading=0,tilt=0,smoothedX=0,smoothedZ=0;
  function setKit(index){
    const next=((Math.floor(+index||0)%240)+240)%240;
    if(next===kit)return;
    kit=next;
    const v=build(scene,kit,print,compact);
    for(const key of Object.keys(rig)){
      const a=rig[key],b=v.rig[key];b.position.copy(a.position);b.quaternion.copy(a.quaternion);b.scale.copy(a.scale);
    }
    scene.remove(mesh);mesh.geometry.dispose();mesh.material.dispose();mesh.skeleton.dispose();
    mesh=v.mesh;rig=v.rig;mesh.add(left);
    mesh.userData.racketCenter=center;
  }
  mesh.userData.racketCenter=center;
  function update(s){
    const t=s.t||0,dt=clamp(s.dt??1/60,0,.06),shot=s.shot||null;
    const kind=shot?.kind==='jump'?'smash':shot?.kind||'',contact=shot?.contact||s.contact;
    const phaseTime=shot?.time??1;
    // On the simulation tick launching a new trajectory the shuttle is still
    // exactly at contact, even if the tick crossed the nominal event by a few ms.
    const onStringBed=phaseTime>=0&&phaseTime<.008&&contact&&s.ball&&
      Math.hypot(s.ball.x-contact.x,s.ball.y-contact.y,s.ball.z-contact.z)<.00001;
    const sec=onStringBed?0:phaseTime;
    const x=s.x??0,z=s.z??-3,jump=Math.max(0,s.jump||0),vx=s.vx||0,vz=s.vz||0;
    const reset=s.reset||Math.hypot(x-old.x,z-old.z)>.85 || (last!==null&&t<last-.05);
    const smoothV=reset?1:1-Math.exp(-dt*14);
    smoothedX=mix(smoothedX,vx,smoothV);smoothedZ=mix(smoothedZ,vz,smoothV);
    speed=mix(speed,Math.hypot(vx,vz),smoothV);
    const high=!!contact&&kind!=='kill'&&(contact.y>2.04||(['clear','drop','smash'].includes(kind)&&contact.y>1.72));
    const leap=shot?.kind==='jump'
    const soft=['lift','net','block','dive'].includes(kind),serve=kind==='serve';
    // An input or network update may reveal a stroke halfway through its
    // wind-up. Ease in from the actual stance without delaying contact.
    const changed=shot?.kind!==previousShot?.kind||sec<previousTime-.016||
      (contact&&previousShot?.contact&&Math.hypot(contact.x-previousShot.contact.x,contact.z-previousShot.contact.z)>.01);
    if(changed||reset)onset=reset?-.40:sec;
    const gather=sec>=0||onset<-.365||onset>=0?1:smooth(onset,Math.min(-.001,onset+.104,onset*.32),sec);
    const weight=gather*span(sec,-.40,-.13,.085,.42),impact=gather*span(sec,-.17,-.025,.045,.24);
    const direction=contact?clamp((contact.x-x)*1.55,-1,1):0;
    const low=contact&&!high&&!serve?clamp((1.6-contact.y)/1.25):0;
    const lunge=weight*clamp(low+.41*(soft?1:0)),moving=smooth(.08,2.1,speed);
    const air=smooth(.004,.19,jump);
    const sprint=clamp(speed/6),turn=clamp(Math.atan2(-x,Math.max(2,5-z)),-.54,.54);
    const target=turn-.135+clamp(smoothedX*.066,-.32,.32);
    heading=mix(heading,target,reset?1:1-Math.exp(-dt*10));
    const feel=1-(s.energy??1);
    const prep=high?gather*span(sec,-.40,-.165,-.075,.009):0;
    const load=leap?gather*span(sec,-.36,-.235,-.185,-.117):0
    const land=leap?span(sec,.168,.254,.279,.49):0
    const exchange=leap?smooth(-.117,.09,sec):0
    const carry=leap?span(sec,-.205,-.102,.231,.422):0
    const follow=span(sec,-.024,.099,.18,.43);
    const highHit=high?impact:0, swing=high?.69:soft?.26:.43;
    // Pick one swing side at preparation. A moving player may cross the shuttle's
    // X coordinate during the stroke; this must not flip the wrist mid-swing.
    if(changed||reset||sec<-.385)backhand=!!contact&&contact.x>x+.13+smoothedX*clamp(-sec,0,.12)*.54;
    previousShot=shot;previousTime=sec;
    const reverse=shot?.back??backhand;
    const dive=kind==='dive'?divePose(sec):null
    const fall=dive?.fall??s.fall??0
    const diveYaw=dive?Math.atan2(contact.x-x,Math.max(.15,contact.z-z)):0
    const runway=Q(0,diveYaw,0),along=(dx,y,dz)=>offset(V(x,0,z),dx,y,dz,runway)
    const split=Math.sin(PI*clamp((s.split||0)/.15));
    const thumb=high&&reverse
    // Stay side-on through a stretched overhead backhand. An early chest
    // opening carries the straightening upper arm through the face.
    const reachTurn=thumb?smooth(.24,1.1,contact.x-x):0
    const shoulderTurn=thumb?gather*span(sec,-.36,-.105,.094,.345):0
    const twist=thumb?(.96+1.17*reachTurn)*shoulderTurn+.17*prep-.14*follow:high?-.81*prep+.24*highHit+.65*follow:
      serve?(reverse?-.09*weight:-.52*weight+.88*follow):(reverse?.69:-.48)*weight*smooth(.046,-.14,sec)+(reverse?-.42:.42)*follow;
    const yaw=mix(heading+twist,diveYaw+.105,fall)
    const hipYaw=mix(heading+twist*.46+.15*lunge+
      (high?(reverse?1:-1)*(.184*prep-.246*gather*span(sec,-.131,-.026,.052,.28)):0),diveYaw,fall);
    let pitch=.24+.095*sprint+.086*feel-.245*highHit-.43*prep+.37*lunge+.27*follow*swing;
    pitch=mix(pitch+.163*load+.232*land,1.374+.064*(dive?.compress||0),dive?.prone??fall)
    const roll=(clamp(-smoothedX*.026,-.17,.17)-.32*highHit-direction*lunge*.23
      -(high?.14*direction*impact:0))*(1-fall)-.063*fall;
    const chestQ=Q(pitch,yaw,roll),hipQ=Q(0,hipYaw,0);
    const v=speed>.15?V(smoothedX,0,smoothedZ).normalize():V();
    if(!reset)phase=(phase+dt*clamp(1.35+speed*.34,1.35,4.7))%1;
    const step=smooth(.015,.16,speed),cycle=phase*PI*2;
    const stance=.253+.096*split+.041*(1-moving)+.084*lunge-.109*air;
    const pelvis=V(x,jump+.855+.012*sin(t*3.8)+step*(.029*sin(cycle*2)-.039)-.18*lunge+.097*highHit+.015*air-.038*feel,z);
    pelvis.x+=.026*sin(cycle)*moving+direction*(.104*lunge+.088*highHit);
    pelvis.y=mix(pelvis.y-.065*split-.089*load-.128*land,.236-.058*(dive?.compress||0),fall)
    pelvis.z+=.147*lunge+.072*highHit+.095*land
    if(dive){
      const base=along(.022,0,.203+.272*dive.slide)
      pelvis.x=mix(pelvis.x,base.x,fall)
      pelvis.z=mix(pelvis.z,base.z,fall)
    }
    if(serve&&!reverse)pelvis.z+=.087*(follow-weight*.65)
    if(contact){
      // Move the mass into a wide stretch before lifting the clavicle.
      // This is an animation offset only. It never steers the player.
      const sideReach=clamp((Math.hypot(contact.x-x,contact.z-z)-.58)/.77)
      const reach=sideReach*impact*(1-fall)
      pelvis.x+=.209*direction*reach
      pelvis.z+=.218*clamp((contact.z-z)*1.3,-1,1)*reach
    }
    // At the edge of the manual reach envelope use a longer step and a
    // toe rise. The torso supplies the last centimetres, not a longer arm.
    let rise=0
    if(contact&&impact&&!shot?.missed&&!serve&&Math.hypot(contact.x-x,contact.z-z)<=handReach(contact.y)+.005){
      const ray=from(contact).sub(offset(pelvis,-.188,SHOULDER,.003,chestQ))
      const extra=clamp(ray.length()-armLength-sweet-(high?.074:.054),0,.39)*impact
      ray.normalize().multiplyScalar(extra)
      rise=Math.max(0,ray.y)
      pelvis.add(ray)
    }
    const feet=[];
    for(let j=0;j<2;j++){
      let side=j===0?-1:1,foot=legs[j];
      const p=(phase+.5*j)%1,legHeading=hipYaw+side*(.32-.16*step);
      const support=.45-.11*sprint;
      const swingPhase=clamp((p-support)/(1-support)),lift=sin(PI*swingPhase);
      const lateral=clamp(Math.abs(smoothedX)/4);
      const home=offset(V(x,0,z),side*(stance-.124*lateral),0,-(.058+.089*lateral)*side,hipQ);
      const target=home.clone().addScaledVector(v,(support*.5+.026)*speed/(1.35+.34*speed));
      if(!foot.at||reset||p<foot.phase){
        foot.at=foot.at&&!reset?foot.at.clone():home.clone();
        foot.from=foot.at.clone();
      }
      if(p<=support)foot.from=foot.at.clone();
      else foot.at.copy(foot.from).lerp(target,smooth(0,1,swingPhase));
      if(step<.99)foot.at.lerp(home,(1-step)*(1-Math.exp(-dt*12)));
      foot.phase=p;
      const fp=home.clone().lerp(foot.at,step);
      fp.y=jump+.097+.101*lift*step+.026*split*(1-moving);
      let lead=side===-1;
      if(lunge>0){
        const goal=V(x+direction*(lead?.34:-.19)+side*.165,jump+.098,z+(lead?.54:-.334));
        // The dive pushes off the rear leg rather than planting a full lunge.
        fp.lerp(goal,lunge*(kind==='dive'?.23:1));
      }
      if(carry>0||air>0){
        // The racket leg drives up from behind and swings through. The
        // non-racket shoe comes down first and accepts the initial load.
        const tuck=air*(lead?.041+.107*exchange:.038+.107*(1-exchange))+
          (lead?.054*span(sec,.106,.191,.218,.268):0)
        const ahead=side*(.229-.501*exchange)
        const trail=V(x+side*(.208+.048*land),jump+.097+tuck,z+ahead)
        fp.lerp(trail,Math.max(carry,air))
      }
      if(dive){
        // Peel the toes off the floor. Draw the racket knee under the hip
        // while the opposite leg is still trailing, then set the other foot.
        const fold=lead?dive.knee:smooth(.416,.729,sec)
        const tuck=Math.sin(PI*fold)
        const shoe=along(.186*side,.106+.121*span(sec,-.139,-.007,.142,.309)+.107*tuck,
          -.444+.126*dive.slide+fold*(lead?.622:.173))
        fp.lerp(shoe,span(sec,-.18,.058,lead?.702:.773,1.015))
      }
      let hip=offset(pelvis,side*.099,0,0,hipQ);
      if(rise>0)fp.y+=rise
      const delta=fp.clone().sub(hip),horizontal=Math.hypot(delta.x,delta.z);
      const allowed=Math.max(.197,Math.sqrt(Math.max(0,(THIGH+SHIN-.015)**2-delta.y**2)));
      if(horizontal>allowed){
        fp.x=hip.x+delta.x*allowed/horizontal;fp.z=hip.z+delta.z*allowed/horizontal;
      }
      // Keep the loaded foot fixed in court space. A change of stance first
      // unloads the sole, then swings it into place before the next plant.
      if(reset||!foot.last){
        foot.last=fp.clone();foot.planted=false;foot.clearance=0;foot.heading=legHeading;
      }
      const dx=fp.x-foot.last.x,dz=fp.z-foot.last.z,dist=Math.hypot(dx,dz);
      const grounded=fp.y<.112&&jump<.002&&fall<.12;
      if(foot.planted&&grounded&&dist<.073&&hip.distanceTo(foot.last)<THIGH+SHIN-.001){
        fp.x=foot.last.x;fp.z=foot.last.z;
      }else{
        const turnRate=smooth(.1,1.75,speed)
        const d=Math.min(dist,dt*(5.6+6.4*turnRate));
        if(d<dist){fp.x=foot.last.x+dx*d/dist;fp.z=foot.last.z+dz*d/dist}
        const kick=jump>0||fall>.12?0:smooth(.22,3.3,d/Math.max(.0001,dt));
        foot.clearance=Math.max(foot.clearance-dt*.78,kick*.067);
        foot.planted=grounded&&foot.clearance<.009&&d<.018;
        foot.heading=mix(foot.heading,legHeading,1-Math.exp(-dt*28));
      }
      fp.y=Math.max(fp.y,.097+foot.clearance);
      foot.last.copy(fp);
      const toe=clamp(.21*lift*step+rise*1.12+.48*air*(lead?.35:1)+.25*lunge*(lead?0:1)+.24*sin(PI*fall));
      fp.y+=.161*sin(toe);
      feet.push({side,fp,legHeading:foot.heading,toe});
    }
    pose(rig.hips,pelvis,hipQ);pose(rig.torso,pelvis,chestQ);
    for(const {side,fp,legHeading,toe} of feet){
      const k=side<0?'R':'L',hip=offset(pelvis,side*.099,0,0,hipQ);
      const pole=V(.4*side,-.78*fall,1).applyQuaternion(hipQ);
      solve(rig,'thigh'+k,'shin'+k,hip,fp,pole,THIGH,SHIN,reset?null:dt,true,legHeading);
      pose(rig['shoe'+k],fp,Q(toe,legHeading,0));
    }
    const headPos=offset(pelvis,0,.615,.029,chestQ);
    const focus=s.ball&&Number.isFinite(s.ball.y)?from(s.ball):V(0,1.6,4);
    const gaze=focus.sub(headPos);
    const wantedYaw=clamp(Math.atan2(gaze.x,Math.max(.065,gaze.z)),yaw-.92,yaw+.92);
    const wantedPitch=clamp(-Math.atan2(gaze.y,Math.max(.14,Math.hypot(gaze.x,gaze.z))),-.76,.58);
    const look=Q(wantedPitch*.86+pitch*.08,wantedYaw,roll*.28);
    if(reset)rig.head.quaternion.copy(look);else rig.head.quaternion.slerp(look,1-Math.exp(-dt*17));
    rig.head.position.copy(headPos);
    const lead=offset(pelvis,-.188,SHOULDER,.003,chestQ);
    const off=offset(pelvis,.188,SHOULDER,.003,chestQ);
    // Elevating the clavicle lifts the jersey yoke and the hitting shoulder together.
    const elevation=V();
    if(contact&&impact>0){
      const delta=from(contact).sub(lead),extra=delta.length()-armLength-sweet;
      if(extra>-.04)elevation.copy(delta).normalize().multiplyScalar(clamp(extra+.018,0,high?.091:.068)*impact);
    }
    lead.add(elevation);
    pose(rig.yoke,pelvis.clone().add(elevation),chestQ);
    const idle=offset(pelvis,-.282,.278-.078*feel+(.028+.009*feel)*sin(3.17*t)+.085*sin(cycle)*moving,.516-.065*sin(cycle)*moving,hipQ);
    const shaft0=V(.12+.068*sin(t*2.1),.89,.39+.06*sin(cycle)*moving).applyQuaternion(hipQ).normalize();
    if(dive){
      // During the push-up the racket stays beyond the supporting shoulders.
      // Do not aim for the standing guard while the chest is still horizontal.
      idle.lerp(along(-.327,.226,1.329),fall)
      shaft0.lerp(V(-.54,.26,.78).applyQuaternion(runway),fall).normalize()
    }
    let hand=idle,axis=shaft0;
    if(shot&&contact){
      const aim=from(contact),delta=aim.clone().sub(lead);
      // Outside the game's legal reach, show the attempt without stretching to
      // the missed shuttle. The envelope matches the rally solver in game.js.
      const allowed=kind==='dive'?1.75:shot.manual?handReach(contact.y):contact.y>2.6?.89:contact.y>2.1?1.04:1.31;
      const out=Math.max(Math.hypot(contact.x-x,contact.z-z)-allowed,contact.z-z-(kind==='dive'?1.75:shot.manual?1.42:1.22),z-contact.z-(shot.manual?.30:.12));
      if((out>0||shot.missed)&&delta.length()>armLength+sweet){
        const reachLimit=armLength+sweet;
        const f=shot.missed?1:smooth(0,.13,out);
        aim.lerp(lead.clone().addScaledVector(delta.normalize(),reachLimit),f);
      }
      [hand,axis]=strikePlan(lead,idle,shaft0,aim,sec,high,soft,serve,reverse,kind);
      if(gather<1){
        hand.lerp(idle,1-gather);
        axis.lerp(shaft0,1-gather).normalize();
      }
    }
    const towards=hand.clone().sub(lead);
    if(!contact||Math.abs(sec)>.000001){
      const max=armLength+.004*impact;
      if(towards.length()>max)hand.copy(lead).addScaledVector(towards.normalize(),max);
    }
    if(dive){
      // Keep the far edge of the oval above the floor on the backswing.
      // For a low contact adjust shaft pitch around the hand, not arm length.
      const minY=(.139-hand.y)/sweet
      if(axis.y<minY&&Math.abs(sec)>.00001){
        const flat=V(axis.x,0,axis.z).normalize()
        axis.copy(flat).multiplyScalar(Math.sqrt(Math.max(0,1-minY*minY)))
        axis.y=clamp(minY,-1,1)
      }
    }
    const palmDir=hand.clone().sub(lead).normalize();
    const wrist=hand.clone().addScaledVector(palmDir,-palmLength);
    const leading=high?gather*span(sec,-.17,-.088,-.052,.025):0
    const bend=thumb?V(.75,-.64+.87*prep+.55*leading,.77+.21*leading+.25*impact):
      V(reverse&&!soft?.64:-.74,-.81+.88*prep+.36*leading,
      -.56-.8*impact+1.25*leading).applyQuaternion(hipQ);
    solve(rig,'upperR','forearmR',lead,wrist,bend,UP,FORE,reset?null:dt);
    const facing=V(.12*sin(t*1.6)*(1-weight),serve?.18:0,1).applyQuaternion(Q(0,heading*.5,0));
    let batQ=racketFrame(axis,facing);
    if(!reset){
      // Transport the racket face around the swing arc, even when the shaft points
      // directly at the camera. Both sides of the string bed are playable.
      const lastQ=rig.bat.quaternion,oldAxis=Y.clone().applyQuaternion(lastQ);
      const arc=new T.Quaternion().setFromUnitVectors(oldAxis,axis).multiply(lastQ);
      const reversed=batQ.clone().multiply(Q(0,PI,0));
      if(reversed.angleTo(arc)<batQ.angleTo(arc))batQ=reversed;
      batQ=arc.rotateTowards(batQ,dt*21);
    }
    pose(rig.bat,hand,batQ);
    pose(rig.handR,hand,batQ);
    pose(rig.bridge,wrist,new T.Quaternion().setFromUnitVectors(DOWN,palmDir));
    center.copy(hand).addScaledVector(axis,sweet);
    const offIdle=offset(pelvis,.401,.238+.048*sin(t*3.4)+.118*sin(cycle+PI)*moving,.368+.09*sin(cycle)*moving,hipQ);
    let offMark=offIdle;
    const hold=s.ready?1:serve?1-smooth(-.213,-.027,sec):0
    if(high){
      offMark.lerp(off.clone().add(V(.125,.491,.327)),prep);
      offMark.lerp(off.clone().add(V(.224,-.419,.119)),Math.max(highHit,follow));
    }else if(s.ready||serve){
      if(serve)offMark.lerp(off.clone().add(V(.36,-.215,reverse?.342:-.19)),weight)
      if(hold&&s.ball)offMark.lerp(from(s.ball).add(edge),hold)
    }else if(weight){
      offMark.lerp(off.clone().add(V(.46-.12*lunge,-.17,-.18-.126*lunge)),weight);
    }
    const plant=dive?.brace||0
    if(dive){
      offMark.lerp(along(.32,.27,1.014),fall)
      offMark.lerp(along(.34,.0346,1.096),plant)
    }
    const spare=offMark.clone().sub(off)
    if(spare.length()>UP+FORE-.001)offMark.copy(off).addScaledVector(spare.normalize(),UP+FORE-.001)
    pose(rig.capR,lead,chestQ);pose(rig.capL,off,chestQ);
    const ql=solve(rig,'upperL','forearmL',off,offMark,V(.66,-1,-.81),UP,FORE,reset?null:dt);
    // Identical vertex and pad calibration at both ends of the court.
    left.quaternion.copy(ql).multiply(Q(PI,0,0))
    if(hold)left.quaternion.slerp(holdQ,hold)
    if(dive)left.quaternion.slerp(runway.multiply(Q(PI/2,0,0)).multiply(Q(0,PI,0)),smooth(.22,.87,fall))
    left.position.copy(offMark).sub(seam.clone().applyQuaternion(left.quaternion))
    left.morphTargetInfluences[0]=hold?.86*smooth(.068,.82,1-hold):.68+.32*plant
    mesh.userData.freeWrist=offMark
    old.set(x,0,z);last=t;
  }
  update({t:0,x:0,z:-3});
  return {update,setKit};
}
