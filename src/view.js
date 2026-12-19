import * as T from 'three'
import {VRButton} from 'three/examples/jsm/webxr/VRButton.js'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {createRival} from './rival.js'
import {createArms,restAxis,presentedBall} from './arms.js'
import {venue} from './venue.js'
import {threads,artIndex} from './atelier.js'
import {makeImpact,makeWake} from './impact.js'
import wing from './art/wing.png'
import arena from './arena.png'
import {mix,clamp} from './flight.js'
import {rate,localPose} from './tactics.js'
import {FrameBudget,renderScale,viewport,displayedPose} from './screen.js'
import {trackBird} from './tracking.js'
import {cinematic} from './cinematic.js'

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const {PI,sin,abs,cos,atan2,hypot}=Math
const up=V(0,1,0)
const finish=(v,plain)=>!plain&&(v===1||v===2)?v:0
let cloth
export function fabric(){
  return cloth??=new T.TextureLoader().loadAsync(wing).then(t=>{t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t},()=>null)
}
export function makeBird(scene){
  const obj=new T.Group(),head=new T.Group();obj.add(head);scene.add(obj)
  const white=new T.MeshStandardMaterial({color:0xfffefa,emissive:0x686966,side:T.DoubleSide})
  function cyl(t,b,h,y,col){
    const part=new T.Mesh(new T.CylinderGeometry(t,b,h,24),col?new T.MeshStandardMaterial({color:col}):white)
    part.position.y=y;head.add(part);return part.material
  }
  head.add(new T.Mesh(new T.SphereGeometry(.013,24,16,0,2*PI,Math.PI/2,PI/2),white))
  cyl(.0132,.013,.0135,.0066)
  const ring=cyl(.0138,.0138,.0047,.0106,0x17342f)
  const lace=cyl(.0202,.0194,.00145,.037,0xfafafa),cord=cyl(.0175,.0168,.00145,.029,0xfafafa)
  const seam=cyl(.01385,.01385,.00054,.0118,0xfffada)
  seam.metalness=.22
  let shade=-1
  function paint(id=0){
    if(id===shade)return
    id=threads[id]?id:0;shade=id
    ring.color.setHex(threads[id]);ring.roughness=.39
    for(const m of [lace,cord])m.color.setHex(id?threads[id]:0xfdfdfa).lerp(white.color,id?.35:0)
  }
  const parts=[]
  for(let i=0;i<16;i++){
    const a=i*PI/8
    const pin=new T.CylinderGeometry(.00036,.00071,.065,5)
    pin.rotateZ(-.319);pin.translate(.021,.044,0);pin.rotateY(a);parts.push(pin)
    const vane=new T.PlaneGeometry(1,1,4,8)
    const p=vane.attributes.position
    for(let j=0;j<p.count;j++){
      const u=p.getX(j)*2,v=p.getY(j)+.5
      const w=.0075*Math.sqrt(clamp((v+.042)*5))*Math.sqrt(clamp((1.04-v)*9))*u
      p.setXYZ(j,.0186+.0135*v-.0013*u*u+w*.4,.0375+.040*v-.0018*u*u,w)
    }
    vane.computeVertexNormals();vane.rotateY(a);parts.push(vane)
  }
  head.add(new T.Mesh(mergeGeometries(parts),white))
  return {obj,head,paint}
}
function shuttle(scene){
  const {obj,head,paint}=makeBird(scene)
  let axis=V(0,1,.26).normalize(),angle=0
  const trace=new T.BufferGeometry(),data=new Float32Array(22*3),colors=[]
  const idx=[]
  for(let i=0;i<=10;i++){
    if(i)idx.push(2*i-2,2*i-1,i*2,2*i,2*i-1,2*i+1)
    const k=(1-i*.1)**2
    colors.push(.7*k,.86*k,k,.7*k,.86*k,k)
  }
  trace.setIndex(idx);trace.setAttribute('position',new T.BufferAttribute(data,3))
  trace.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const streak=new T.Mesh(trace,new T.MeshBasicMaterial({vertexColors:true,blending:T.AdditiveBlending,depthWrite:false,transparent:true,side:T.DoubleSide}))
  const cyberColors=new Float32Array(22*3),classicColors=new Float32Array(colors)
  for(let i=0;i<=10;i++){const k=(1-i*.1)**2;cyberColors.set([1.0*k,.18*k,.65*k,.0*k,.95*k,1.0*k],i*6)}
  window.__applyCyberTrail=on=>{trace.setAttribute('color',new T.Float32BufferAttribute(on?cyberColors:classicColors,3))}
  streak.frustumCulled=false;scene.add(streak)
  const accent=makeWake(scene)
  return (m,cam,q,dt,fx,id,special)=>{
    accent(m,cam,special)
    paint(id)
    const d=cam.position.distanceTo(q)
    obj.visible=d>.114
    obj.scale.setScalar(1+clamp((d-1)/7)*(m.state==='flight'?1.65:.88))
    const flying=m.state==='flight'
    const v=V(q.vx,q.vy,q.vz)
    const presenting=(m.state==='ready'&&!m.feeding)||m.state==='serve'
    const dest=flying?v.clone().negate().normalize():m.state==='point'?V(.3,.05,1).normalize():V(.15,1,.31).normalize()
    if(presenting)dest.copy(restAxis).multiply(V(m.server&1?-1:1,1,m.server&1?-1:1))
    if(presenting||flying&&m.air<.063)axis.copy(dest)
    axis.lerp(dest,1-Math.exp(-dt*40)).normalize()
    obj.quaternion.setFromUnitVectors(up,axis)
    angle=presenting?0:angle+dt*(flying?49:1);head.rotation.y=angle
    obj.position.copy(q)
    streak.visible=!!(fx&&flying&&m.flight&&d>.65)
    if(!streak.visible)return
    const lateral=V().subVectors(cam.position,q).cross(v).normalize().multiplyScalar((window.__cyberMode?.062:.021)*obj.scale.x)
    for(let i=0;i<=10;i++){
      const p=m.flight.at(Math.max(0,m.air-.0019*i))
      for(let j=0;j<2;j++){
        const w=(j?1:-1)*(1-i*.1)
        trace.attributes.position.setXYZ(2*i+j,p.x+w*lateral.x,p.y+w*lateral.y,p.z+w*lateral.z)
      }
    }
    streak.material.opacity=window.__cyberMode?clamp(v.length()*.014,.28,.78):clamp(v.length()*.004,.045,.145)
    trace.attributes.position.needsUpdate=true
  }
}
export async function createView(canvas){
 const [tex,print]=await Promise.all([new T.TextureLoader().loadAsync(arena),fabric()])
 const compact=document.body.classList.contains('touch')
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(78,1,.016,70)
 renderer.xr.enabled=true
 const xrRig=new T.Group();xrRig.add(camera);scene.add(xrRig)
 const stereoCam=new T.StereoCamera();stereoCam.eyeSep=0.064
 const vrCtrl=renderer.xr.getController(0);xrRig.add(vrCtrl)
 window.__applyCyberScene=on=>{scene.background=new T.Color(on?0x09041a:0x071122)}
 try{const vb=VRButton.createButton(renderer);vb.style.bottom='14px';vb.style.left='auto';vb.style.right='16px';vb.style.zIndex='9998';document.body.appendChild(vb)}catch{}
 scene.background=new T.Color(0x071122)
 const ambient=new T.HemisphereLight(0xe4f2ff,0x93c7b9,1.09);scene.add(ambient)
 const key=new T.DirectionalLight(0xfff4e9,2.31);key.position.set(-6,11,3)
 key.target.position.set(0,0,-3.6);scene.add(key,key.target);key.castShadow=true
 Object.assign(key.shadow.camera,{near:1,far:28,top:5,bottom:-5,left:-5,right:5})
 key.shadow.mapSize.set(1024,1024);key.shadow.bias=-.00055;key.shadow.normalBias=.014;key.shadow.radius=3
 renderer.shadowMap.type=T.PCFSoftShadowMap
 const fill=new T.DirectionalLight(0xb8e6ff,2.32);fill.position.set(4,2,-7);scene.add(fill)
 function marker(inner,outer,tint,opacity,segments=56){
   const mesh=new T.Mesh(new T.RingGeometry(inner,outer,segments),new T.MeshBasicMaterial({
     color:tint,transparent:true,opacity,depthWrite:false,side:T.DoubleSide}))
   mesh.rotation.x=-PI/2;scene.add(mesh);return mesh
 }
 const sight=marker(.264,.332,0xe4ff53,.98,4),soft=marker(.24,.32,0x5bf4ff,.98)
 sight.rotation.z=PI/4
 const stand=marker(.57,.61,0x86ebff,.84),pad=marker(0,.57,0x59caff,.19)
 const hands=new T.Group()
 scene.add(hands)
 const shadows=venue(scene,tex,compact),rival=createRival(scene,print,compact),arms=createArms(hands,camera),bird=shuttle(scene)
 const third=cinematic(scene,marker,print)
 // These two skinned meshes are built only on the first doubles match.
 let pair
 function pairView(){
   const ally=new T.Group(),other=new T.Group()
   ally.rotation.y=PI;scene.add(ally,other)
   const teammate=createRival(ally,print,compact),second=createRival(other,print,compact)
   const ring=marker(.345,.393,0x45ffea,.92),shadow=marker(0,.46,0x001c26,.31),far=marker(0,.46,0x001c26,.31)
   for(const obj of [shadow,far])obj.scale.set(1.25,.61,1)
   return (m,opt,t,dt,reset,q,prep,cut)=>{
     const active=m.actors?.length===4
     ally.visible=other.visible=shadow.visible=far.visible=active;ring.visible=active&&!cut
     if(!active)return
     const [, ,mate,op]=m.actors
     teammate.setKit(artIndex(mate,opt.plain));second.setKit(artIndex(op,opt.plain))
     teammate.update({...localPose(mate,q),dt,t,reset,ready:prep&&m.server===2})
     second.update({...op,dt,t,reset,ready:prep&&m.server===3,ball:q,contact:op.shot?.contact})
     shadow.position.set(mate.x,.008,mate.z);far.position.set(op.x,.008,op.z)
     ring.position.set(mate.x,.019,mate.z)
     // Fade the near player's body when it is between the camera and the shuttle.
     const dx=mate.x-camera.position.x,dz=mate.z-camera.position.z
     const bx=q.x-camera.position.x,bz=q.z-camera.position.z
     const along=clamp((dx*bx+dz*bz)/Math.max(.001,bx*bx+bz*bz))
     const gap=hypot(dx-bx*along,dz-bz*along)
     const opacity=cut||prep&&m.server===2?1:Math.min(clamp((hypot(dx,dz)-.43)/.67),.23+.77*clamp((gap-.19)/.61))
     ally.traverse(obj=>{
       if(!obj.isMesh)return
       const mat=obj.material
       if(compact)mat.forceSinglePass=true
       if(mat.transparent!==(opacity<1)){mat.transparent=opacity<1;mat.depthWrite=opacity>=1;mat.needsUpdate=true}
       mat.opacity=opacity
     })
   }
 }
 const zone=new T.Mesh(new T.PlaneGeometry(2.59,4.74),new T.MeshBasicMaterial({color:0x98ffaf,transparent:true,opacity:.17,depthWrite:false}))
 zone.rotation.x=-PI/2;scene.add(zone)
 const mark=marker(.071,.096,0xffda64,1),centre=marker(0,.024,0xffffff,1)
 let previousCut=false
 const stadium=scene.getObjectByName('End change')
 const ground=new T.Mesh(new T.PlaneGeometry(11,20),new T.ShadowMaterial({opacity:.3,transparent:true,depthWrite:false}))
 ground.rotation.x=-PI/2;ground.receiveShadow=true;ground.position.set(0,.003,0);scene.add(ground)
 let lean=0,pitch=0,yaw=0,bob=0,kick=0,roll=0,travel=0,fov=78,duck=0
 const burst=makeImpact(scene)
 let pending=null,ring=0
 function impact(d){
    if(d.feeding)return
    const hot=({jump:1,kill:.76,smash:.89,drive:.59,clear:.44,dive:.54})[d.kind]||.22
    const punch=hot*d.q*(1-.19*(d.fatigue||0))
    if(!d.side){kick=d.special?Math.max(.55,punch):punch;ring=punch}
    pending={d,punch}
 }
 const budget=new FrameBudget()
 let mode=-1,touch=false,w=0,h=0,scale=0
 function fit(){
   const width=viewport.width||innerWidth,height=viewport.height||innerHeight
   const factor=renderScale(mode,touch,width,height,devicePixelRatio,budget.scale)
   if(w===width&&h===height&&scale===factor)return
   w=width;h=height;scale=factor
   renderer.setDrawingBufferSize(w,h,factor)
   camera.aspect=w/h;camera.updateProjectionMatrix()
 }
 function resize(value){
   const mobile=document.body.classList.contains('touch')
   if(mobile!==touch||mode!==value)budget.reset()
   else budget.clear()
   touch=mobile;mode=value;fit()
   // The contact shadows remain at all levels. Keep the second full
   // skinned geometry pass for the highest mobile preset.
   const shadows=mode>=(touch?2:1)
   renderer.shadowMap.enabled=ground.visible=shadows
 }
 function adjust(interval){
   if(touch&&budget.sample(interval))fit()
 }
 const project=p=>{
   const v=V().copy(p).project(camera)
   return {x:(1+v.x)*w/2,y:(1-v.y)*h/2,visible:v.z<1&&v.z>0}
 }
 let lastPose=null,lastAttempt=0,exposure=1
 function draw(m,opt,elapsed,reset=false){
   const wall=Math.min(.06,elapsed),dt=wall/rate(m),t=m.time
   if(touch&&m.opts?.online&&m.state==='flight'&&!m.special&&!reset){
     const actors=m.actors.map((b,i)=>displayedPose(lastAttempt===m.attempt?lastPose?.[i]:null,b,dt))
     lastPose=actors.map(({x,z})=>({x,z}))
     lastAttempt=m.attempt
     m=Object.assign(Object.create(m),{actors,p:actors[0],a:actors[1]})
   }else lastPose=null
   const b=m.p,a=m.a
   const prep=m.state==='ready'&&!m.feeding,serve=m.state==='serve'
   stadium.rotation.y=(m.ends||0)*PI
   const go=m.state==='flight'
   rival.setKit(artIndex(a,opt.plain))
   if(reset){kick=bob=roll=duck=travel=0;burst.hide();pending=null;ring=0}
   const ease=k=>reset?1:1-Math.exp(-dt*k)
   const motion=opt.motion
   const speed=hypot(b.vx,b.vz)
   travel+=speed*dt*3.28
   bob=mix(bob,sin(travel)*Math.min(.027,speed*.006)*motion,ease(20))
   const crouch=m.incoming?clamp((1.44-m.plan.c.y)*.46)*clamp(1.3-m.eta*3):0
   duck=mix(duck,crouch,ease(13))
   const fall=(b.fall||0)
   const eye=1.671+b.jump*(.3+motion*.18)+bob+.008*sin(t*2.26)-duck*(1-fall)-fall*.89-(b.split||0)*.21*motion
   const doubles=m.actors?.length===4
   const q=prep||serve?presentedBall(doubles?m.actors[m.server]:m.server?a:b,t,m.server&1,prep?0:m.elapsed):m.ball
   const homeYaw=doubles?atan2(b.x,b.z+3.3):atan2(b.x-a.x,b.z-a.z)
   const x=b.x+.012*sin(travel*.5)*motion,z=b.z-.68*fall
   if(go||serve||prep&&!!m.server){
     const follow=trackBird({yaw,pitch,lean},{x,y:eye,z},q,camera.aspect,fov,reset?1:dt,homeYaw)
     if(serve&&!m.server&&touch){
       const k=ease(19)
       yaw=mix(yaw,follow.yaw,k);pitch=mix(pitch,follow.pitch,k);lean=mix(lean,follow.lean,k)
     }else{
       yaw=follow.yaw;pitch=follow.pitch;lean=follow.lean
     }
   }else{
     lean=mix(lean,0,ease(8))
     yaw=mix(yaw,prep?homeYaw*.38:homeYaw,ease(9))
     pitch=mix(pitch,prep?-.23:-.176,ease(9))
   }
   camera.position.set(x,eye,z+lean)
   kick*=Math.exp(-dt*14);ring*=Math.exp(-dt*23)
   roll=mix(roll,-b.vx*.0047*motion,ease(9))
   camera.rotation.set(pitch+(kick*.048+ring*.012)*motion,yaw,roll+kick*.013*motion+fall*.076*motion,'YXZ')
   fov=mix(fov,Math.min(98,opt.fov+motion*(speed*.24+kick*1.7)+(camera.aspect<1.25?5:0)),ease(16))
   camera.fov=fov
   const cut=third(m,opt,camera,dt,reset)
   hands.visible=!cut
   camera.updateProjectionMatrix();camera.updateMatrixWorld()
   rival.update({...a,dt,t,reset,ready:prep&&m.server===1,ball:q,contact:a.shot?.contact})
   if(doubles&&!pair)pair=pairView()
   if(pair)pair(m,opt,t,dt,reset,q,prep,cut)
   const power=m.decision?clamp(.63+m.power*.37):m.charge||0
   const shot=b.shot&&go&&m.hitter===0&&m.air===0?{...b.shot,time:0}:b.shot
   if(!cut)arms.update({...b,skin:finish(b.skin,opt.plain),suit:opt.plain?0:b.suit,shot,lean,reset:reset||previousCut,dt,t,ball:q,ready:prep&&!m.server,power,handed:1,aimX:m.aim.x})
   const deep=!m.shortAim&&m.aimTarget,short=m.shortAim?m.aimTarget:m.shortTarget
   previousCut=cut
   sight.visible=!!deep&&!cut;soft.visible=!!short&&!cut
   sight.material.color.setHex(m.aimFault?0xff5c51:0xe4ff53)
   soft.material.color.setHex((m.shortAim?m.aimFault:m.shortFault)?0xff5c51:0x5bf4ff)
   zone.visible=!!m.serviceSide
   if(zone.visible){
     zone.scale.set(doubles?3.05/2.59:1,doubles?4/4.74:1,1)
     zone.position.set(m.serviceSide*(doubles?1.525:1.295),.011,doubles?-3.96:-4.33)
   }
   mark.visible=centre.visible=!!(m.state==='point'&&m.flight&&!m.flight.net)
   if(mark.visible){
     const spot=m.flight.target
     mark.position.set(spot.x,.023,spot.z);centre.position.copy(mark.position)
     mark.material.color.setHex(m.result?.out?0xff5c51:0xe4ff53)
   }
   if(deep)sight.position.set(deep.x,.015,deep.z)
   if(short)soft.position.set(short.x,.015,short.z)
   stand.visible=pad.visible=!!(go&&!cut&&opt.help&&m.incoming&&!m.flight.net&&!m.failed)
   if(stand.visible){
     stand.position.set(m.plan.x,.016,m.plan.z)
     pad.position.copy(stand.position)
   }
   shadows(a,q);bird(m,camera,q,dt,opt.trail,opt.plain?0:opt.bird,opt.fx!==4&&opt.trail)
   if(pending){
      const {d,punch}=pending
      if((d.special||punch>.12&&(opt.motion>0||opt.fx>0))&&opt.fx!==4)
        burst.fire(d.c,d.special?(d.special==='rush'?3:2):opt.plain?0:opt.fx,
          d.special?(motion>0?1:.66):punch*(d.side?.68:1),(d.side?1.52:.61)*(d.special&&motion>0?1.55:1))
      pending=null
   }
   burst.draw(wall,camera)
   // Hide the dead-ball reset between points, never an active exchange.
   const fade=touch&&motion>0&&m.state==='point'&&m.pointTime&&!m.result?.final
     ?clamp((m.pointTime-m.elapsed)/.17,.08,1):1
   exposure=fade<1?fade:Math.min(1,exposure+wall*7)
   if(!touch||reset&&m.attempt===1&&m.elapsed===0)exposure=1
   const alpha=exposure<1?String(exposure):''
   if(canvas.style.opacity!==alpha)canvas.style.opacity=alpha
   if(window.__vrStereo&&!renderer.xr.isPresenting){
     stereoCam.aspect=0.5;stereoCam.update(camera)
     const sz=renderer.getSize(new T.Vector2()),hw=Math.floor(sz.x/2)
     renderer.setScissorTest(true)
     renderer.setScissor(0,0,hw,sz.y);renderer.setViewport(0,0,hw,sz.y);renderer.render(scene,stereoCam.cameraL)
     renderer.setScissor(hw,0,sz.x-hw,sz.y);renderer.setViewport(hw,0,sz.x-hw,sz.y);renderer.render(scene,stereoCam.cameraR)
     renderer.setScissorTest(false);renderer.setViewport(0,0,sz.x,sz.y)
   }else{
     if(renderer.xr.isPresenting){xrRig.position.set(x,0,z)}
     renderer.render(scene,camera)
   }
   return project(q)
 }
 const pan=c=>clamp(V().copy(c).sub(camera.position).normalize().dot(V(1,0,0).applyQuaternion(camera.quaternion)),-1,1)
 return {resize,adjust,draw,impact,project,renderer,pan,...(__TEST__?{scene,camera}:{})}
}
