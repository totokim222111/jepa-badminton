import {handReach} from './rules.js'
import * as T from 'three';
import {cuffs} from './atelier.js'
import {makePlayer} from './arms/skin.js';
import {makeRacket,HEAD} from './arms/racket.js';

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z), Q=()=>new T.Quaternion();
const {sin,cos,min,max,abs}=Math;
const {smoothstep:step,clamp,lerp}=T.MathUtils;
const reach=HEAD*.001;
const UP=V(0,1,0);
function orientation(shaft,hint){
  const Y=shaft.clone().normalize();
  const X=V().crossVectors(Y,hint);
  if(X.lengthSq()<.00005)X.crossVectors(Y,V(.65,.2,.75));
  X.normalize();
  const Z=V().crossVectors(X,Y);
  return Q().setFromRotationMatrix(new T.Matrix4().makeBasis(X,Y,Z));
}
function pose(p,axis,normal){
  return {p,q:orientation(axis,normal)};
}
function blend(a,b,t){
  return {p:a.p.clone().lerp(b.p,t),q:a.q.clone().slerp(b.q,t)};
}
// Pose measured against the bevel-grip mesh (wrist seam to proximal ring).
// Transport roll through shaft singularities instead of twisting palm and
// handle independently. The face can strike on either side of the strings.
const gripRoll=Q().setFromAxisAngle(UP,-Math.atan2(.391,.897))
export const restAxis=V(.17,1,.17).normalize()
// Millimetre calibration of the two finger pads to the outside of the skirt.
// Ball coordinates always denote the centre of the cork's hemispherical base.
export const pinch=Q().set(-.55276,-.5793,-.13565,.5835).normalize()
export const padOffset=V(-.0176,.07759,.02047)
export function presentedBall(b,t,server,elapsed){
  const s=server?-1:1,drop=clamp((elapsed-.032)/.204,0,1)**2
  return V(b.x+s*(.02+.06*drop),lerp(1.421+.008*sin(t*2.26),1.10,drop),b.z-s*(.62+.11*drop))
}
// Hermite centreline with unwrapped wrist roll. Wrist and head share a shaft.
function sample(keys,t){
  let j=keys.findIndex(k=>t<k[0]);
  if(j===-1)return keys[keys.length-1][1];
  if(j===0)return keys[0][1];
  const [ta,a]=keys[j-1],[tb,b]=keys[j];
  const [t0,before]=keys[max(0,j-2)], [t3,after]=keys[min(keys.length-1,j+1)];
  const span=tb-ta,u=(t-ta)/span,v=1-u;
  const m0=b.p.clone().sub(before.p).multiplyScalar(span/(tb-t0));
  const m1=after.p.clone().sub(a.p).multiplyScalar(span/(t3-ta));
  const p=a.p.clone().lerp(b.p,u*u*(3-2*u)).addScaledVector(m0,u*v*v).addScaledVector(m1,-u*u*v);
  const q=a.q.clone().slerp(b.q,u);
  return {p,q};
}
export function createArms(scene,camera){
  const racket=makeRacket(), body=makePlayer(scene);
  scene.add(racket);
  const origin=new T.Vector3(),view=Q();
  let palm=null;
  const fromEye=(x,y,z)=>V(x,y,z).applyQuaternion(view);
  const rel=(p)=>V(p.x,p.y,p.z).sub(origin);
  const prep=(ready,t,energy,vx,vz,power,aim)=>{
    const bounce=.008*sin(2.75*t)+.0028*sin(t*8.5)+(1-energy)*(.013*sin(t*5.1)-.046);
    const travel=clamp(.16*Math.hypot(vx,vz),0,1);
    const shift=.008*sin(1.65*t)+.011*sin(t*10)*travel-.004*vx;
    const aspect=clamp(camera.aspect/1.5,.58,1);
    if(ready){
      const grip=fromEye(.277*aspect+shift+.023*power,-.239+bounce+.021*power,-.479+.027*power);
      return pose(grip,fromEye(-.159+.10*power,.935,-.054),fromEye(-.58+.12*aim,.18,1));
    }
    const grip=fromEye(.286*aspect+shift+.06*power,-.228+bounce-.019*travel+.068*power,-.487+.036*power);
    return pose(grip,
      fromEye(-.101+.22*power+.049*sin(t*1.95)+.066*aim,.822+.046*cos(t*1.8),-.205+.071*power),
      fromEye(-.54,.19,.91));
  };
  function motion(shot,idle,serve,power,aim,style,lean=0){
    const t=shot.time,kind=shot.kind==='jump'?'smash':shot.kind;
    const contact=rel(shot.contact);
    const {high,low,back}=style;
    // The match may reject an unreachable return after the wind-up begins.
    // Preserve the swing on a miss without ever extending it across the court.
    const limit=kind==='dive'?1.78:shot.manual?handReach(shot.contact.y):shot.contact.y>2.60?.91:shot.contact.y>2.10?1.060:1.33;
    contact.z+=lean;
    const d=Math.hypot(contact.x,contact.z);
    if(d>limit){contact.x*=limit/d;contact.z*=limit/d;}
    if(contact.z>(shot.manual?.30:.134))contact.z=.134-.61*step(contact.z,.134,.68);
    contact.z-=lean;
    contact.y=clamp(contact.y,-1.30,1.31);
    const serveShot=kind==='serve';

    const touch=kind==='net'||kind==='drop'||kind==='block'||kind==='dive';
    const speed=kind==='smash'?1.15:touch?.81:1;
    if(kind==='miss'||shot.missed)contact.x+=back?.23:-.23;
    // Once the strings have met the shuttle, follow the player through the
    // recovery. Camera recoil or a lateral step must not rotate the wrist back.
    if(t>0){
      if(!style.follow)style.follow={offset:contact.clone(),aim};
      else {contact.copy(style.follow.offset);aim=style.follow.aim;}
    }
    const sign=back?-1:1;
    // Contact is a constraint, not an approximate endpoint.  Rotate around the hand,
    // then offset the grip by exactly the distance to the centre of the frame.
    let axis;
    if(high){
      axis=V(clamp(contact.x*.73-.17,-.62,.47),.89,clamp(contact.z*.38+.04,-.47,.13));
    } else if(serveShot){
      axis=back?V(-.78,-.42,-.38):V(-.48,-.34,-.65);
    }else{
      const slope=clamp(contact.y+.18,-.65,.6);
      axis=V(back?clamp(contact.x-.26,-.82,-.42):clamp(contact.x-.17+.21*step(contact.x,.18,.43),-.33,.83),
        slope*1.26+(low?-.11:.09),-.29);
      const turn=step(abs(axis.y),.07,.24);
      if(!back)axis.x=lerp(max(axis.x,.235),axis.x,turn);
    }
    axis.normalize();
    const face=V(-aim*.22,high?(kind==='smash'?.36:kind==='clear'?-.32:.06):low?-.56:-.13,1);
    const grip=contact.clone().addScaledVector(axis,-reach);
    const hit=pose(grip,axis,face);
    let keys;
    if(serveShot&&back){
      // A compact thumb push with a short take-back. The free hand stays
      // above the face as the racket comes underneath the shuttle.
      const set=pose(grip.clone().add(V(-.06,.095,.072)),V(-.81,-.51,-.12),V(.13,-.19,1))
      const draw=pose(grip.clone().add(V(-.044,.031,.115)),V(-.85,-.48,.018),V(.12,-.21,1))
      const push=pose(grip.clone().add(V(-.022,.033,-.09)),V(-.73,-.25,-.6),V(.12,-.24,1))
      keys=[[-.236,serve],[-.122,set],[-.057,draw],[0,hit],[.064,push],[.131,push],[.32,idle]]
    }else if(kind==='kill'||kind==='drive'||kind==='block'||kind==='dive'){
      const tap=kind==='kill',block=kind==='block'||kind==='dive'
      const ready=pose(grip.clone().add(V(.07*sign,tap?.044:-.025,.14)),axis.clone().add(V(.19*sign,.18,.72)),V(-sign*.34,-.18,1))
      const send=pose(grip.clone().add(V(-.095*sign,tap?-.13:.032,block?.074:-.068)),axis.clone().add(V(-sign*.25,tap?-.61:.13,block?.09:-.5)),V(-sign*.12,tap?.51:-.27,1))
      const close=kind==='dive'?.81:block?.31:tap?.24:.19
      keys=[[-.27,idle],[-.084,ready],[0,hit],[block?.088:.046,send],[close,idle]]
    }else if(high&&back){
      // Thumb grip, elbow first. The head trails the hand and rebounds
      // after forearm supination instead of wrapping across the body.
      const load=pose(V(.037,-.106,-.394),V(.52,.69,-.50),V(-.28,.32,1))
      const coil=pose(V(-.184,.046,-.373),V(.55,-.20,-.82),V(.76,.29,.51))
      const lead=pose(grip.clone().lerp(coil.p,.54),V(.013,.45,-.89),V(.76,.26,.62))
      const rebound=pose(grip.clone().add(V(.045,-.069,-.077)),V(-.54,.49,-.70),V(.19,.71,.61))
      const guard=pose(V(-.097,-.119,-.52),V(-.63,.19,-.56),V(.36,.43,.62))
      keys=[[-.38,idle],[-.224,load],[-.121,coil],[-.048,lead],[0,hit],[.06,rebound],[.167,guard],[.39,idle]]
    }else if(high){
      const take=pose(V(.45,.035,-.131), V(.31,.75,.62),V(-.75,-.45,.24));
      const load=pose(V(.37,.255,.034),V(.38,.14,.96),V(-.52,-.81,.24));
      const snap=pose(grip.clone().add(V(.098,-.093,.19)),V(.25,.92,.36),V(-.58,-.4,.95));
      const chop=kind==='drop',steep=kind==='smash'
      const follow=pose(grip.clone().add(V(-.101*sign,steep?-.22:chop?-.084:-.057,-.105)),
        V(-sign*(chop?.55:.33),steep?-.14:chop?.24:.49,-.89),V(-.1,steep?.88:.47,.54));
      const cross=pose(V(chop?.14:-.044,steep?-.186:chop?.012:-.04,-.47),
        V(-.76,steep?-.66:chop?-.21:-.05,-.48),V(.15,.65,.68));
      const finish=pose(V(chop?.245:.085,steep?-.34:-.243,-.41),V(-.36,-.7,-.52),V(.7,.25,.83));
      keys=[[-.35,idle],[-.21,take],[-.099,load],[-.028/speed,snap],[0,hit],
        [.035/speed,follow],[.113/speed,cross],[.224,finish],[.415,idle]];
    } else {
      const standby=serveShot?serve:idle;
      const wind=serveShot?
        pose(V(.42,-.275,-.255),V(.405,-.52,.23),V(.39,-.3,.83)):
        pose(V(.296+.168*sign,-.14+(low?-.098:.05),-.382),V(sign*.93,low?-.46:.55,-.15),V(-.49*sign,-.48,.89));
      const hook=pose(
        grip.clone().add(V(serveShot?.13:sign*.046,low?.02:-.03,.117)),
        axis.clone().add(V(serveShot?.59:sign*.23,low?-.18:.165,.58)),
        V(-.32*sign,-.4,1));
      const turn=serveShot?V(-.48,.48,-.49):V(axis.x*.69-.095,axis.y+.40,-.59);
      const forward=pose(grip.clone().add(V(-.058*sign,low?.089:.025,-.049)),turn,V(-.15*sign,-.31,1));
      const end=serveShot?
        pose(V(.031,-.087,-.461),V(-.286,.87,.122),V(-.1,-.4,1)):
        pose(V(.216-.074*sign,-.147,-.553),V(-.31*sign,.62,-.71),V(-.3*sign,-.12,1));
      keys=[[-.35,standby],[-.213,standby],[-.105,wind],[-.035/speed,hook],[0,hit],
        [.042/speed,forward],[.132,end],[.34,idle],[.54,idle]];
    }
    const path=sample(keys,t)
    // In a fast net exchange recover to the outside guard, keeping central vision open.
    if(t>.058&&kind!=='dive'&&!serveShot){
      const room=step(t,.058,.18)*(1-step(t,.24,.39))
      const follow=pose(fromEye(.303,-.245,-.49),fromEye(.04,.66,-.28),fromEye(-.38,.05,.93))
      return blend(path,follow,room*(high?.46:.93))
    }
    return path;
  }
  let tint=-1
  function surface(skin=0,main=0,suit=0){
    const k=skin*4+main+suit*32;if(tint===k)return;tint=k
    for(const part of [body.right.bone.children[1],body.left.bone.children[1],...racket.children.slice(0,2)]){
      const col=part.geometry.attributes.color,src=part.userData.orig||=col.array.slice()
      const dye=new T.Color([0xd4ff17,0x31ddeb,0xff8041][skin]||0xd4ff17),edge=new T.Color([0x152136,0x117594,0x7e3029,0x69598e][main]||0x152136)
      const cuff=suit&&part.name==='Woven compression cuff'?new T.Color(cuffs[suit]):null
      for(let j=0;j<col.count;j++){
        const [r,g,b]=src.subarray(j*3,j*3+3)
        if(cuff&&g<.15){const v=.27+.53*Math.min(1,g*16);col.setXYZ(j,cuff.r*v,cuff.g*v,cuff.b*v)}
        else if(g>.44&&b<.18)col.setXYZ(j,dye.r*g,dye.g*g,dye.b*g)
        else if(part.name==='Carbon frame'&&b>r&&r<.05&&main)col.setXYZ(j,edge.r*.57+r,edge.g*.57+g,edge.b*.57+b)
        else col.setXYZ(j,r,g,b)
      }
      col.needsUpdate=true
    }
  }
  let last=null,start=null,clock=-1,previousKind='',first=0,style;
  function update(s){
    const {shot,ball,ready,t=0,power=0,energy=1,vx=0,vz=0,aimX=0}=s;
    surface(s.skin,s.main,s.suit)
    camera.getWorldPosition(origin);camera.getWorldQuaternion(view);
    if(s.reset){palm=null;last=start=null;previousKind='';clock=-1;}
    const idle=prep(false,t,energy,vx,vz,power,aimX);
    const serve=prep(true,t,energy,vx,vz,power,aimX);
    let grip=ready?serve:idle,load=.44-.26*power;
    const h=shot?shot.time:1;
    if(shot&&shot.contact){
      if(shot.kind!==previousKind||h<clock-.006){
        first=h;start=last;
        const c=rel(shot.contact),kind=shot.kind;
        style={
          high:kind==='jump'||kind==='smash'||kind==='clear'||(kind==='drop'&&c.y>.27),
          low:kind==='lift'||kind==='net'||kind==='serve'||c.y<-.22,
          back:shot.back??(c.x+vx*clamp(h,-.13,0)<-.1)
        };
      }
      if(shot.back!==undefined)style.back=shot.back
      grip=motion(shot,idle,serve,power,aimX,style,s.lean);
      if(start&&h<0&&first<-.01&&first>-.32){
        grip=blend(start,grip,step(h,first,min(first+.075,0)));
      }
      load*=1-step(h,-.19,-.026)*(1-step(h,.06,.25));
    }
    previousKind=shot?shot.kind:'';clock=h;last=grip;
    racket.position.copy(grip.p).add(origin);
    racket.quaternion.copy(grip.q);
    // Keep the elbow below the sightline during cross-body follow-through.
    // With an overhead backhand a world-fixed elbow could pass through the eye.
    // Only the elbow guide moves here. The grip and racket stay on the strike.
    const height=step(grip.p.y,-.25,.32)
    const across=style?.back&&shot?step(h,-.27,-.055)*(1-step(h,.06,.23)):0
    const rightElbow=fromEye(.32+.009*vx+.066*height-.19*across,
      -.46+.153*height+(style?.high?.15:-.08)*across-.15*(s.fall||0),-.096-.12*height-.15*across).add(origin)
    const axis=UP.clone().applyQuaternion(grip.q);
    const cue=rightElbow.clone().sub(racket.position).normalize()
    // As the forearm rises through the stroke the elbow comes forward.
    // Bias the bend plane outwards near full extension (shaft parallel to arm).
    const folded=step(-axis.dot(cue),.54,.96)
    cue.addScaledVector(fromEye(.58,.27,.15),folded).normalize()
    let knuckles=orientation(axis,cue).multiply(gripRoll)
    if(palm){
      const oldAxis=UP.clone().applyQuaternion(palm)
      const align=Q().setFromUnitVectors(oldAxis,axis).multiply(palm)
      const freedom=1-Math.abs(axis.dot(cue))
      const rate=across>0?14:19
      knuckles=align.rotateTowards(knuckles,(s.dt??1/60)*rate*step(freedom,.012,.18))
    }
    palm=knuckles
    const shoulder=fromEye(.211,-.275,.065).add(origin)
    body.right.update(racket.position,knuckles,rightElbow,load,shoulder)
    // The free hand releases the shuttle, tracks high incoming shots, then clears the hitting arc.
    const release=shot?.kind==='serve';
    const overhead=shot&&shot.contact&&style.high;
    const leadIn=step(h,first,first+.068)*(1-step(first,-.16,-.086));
    const point=overhead?leadIn*step(h,-.34,-.21)*(1-step(h,-.139,-.021)):0;
    const hold=ready&&!shot?1:release?1-step(h,-.213,-.027):0;
    const support=s.fall||0
    const active=hold>.001||point>.001||support>.01;
    body.left.hand.visible=body.left.bone.visible=active;
    if(active){
      const home=fromEye(-.37,-.62,-.345)
      const hand=hold?pinch.clone():orientation(point?fromEye(.29,.87,-.48):V(.41,-.67,-.75),fromEye(.23,.05,1))
      let pos=fromEye(-.227,.103,-.505).lerp(home,1-point).add(origin)
      let open=.68
      if(hold){
        const away=1-hold
        pos=(ball?V().copy(ball):origin.clone().add(V(.02,-.25,-.62))).add(padOffset)
        // First separate from the feather edge, then open the curled fingers.
        pos.add(V(-.364*away,.20*away-.48*away**2,.205*away))
        open=.86*step(away,.068,.82)
      }
      if(support>0){
        pos=home.add(origin).lerp(V(-.31,.16-origin.y,-.38).add(origin),support)
        open=.68+.32*support
      }
      const elbow=V(-.361,-.527,-.10).add(origin);
      if(point)elbow.y+=point*.27;
      body.left.update(pos,hand,elbow,open,fromEye(-.21,-.27,.06).add(origin));
    }
  }
  return {update};
}
