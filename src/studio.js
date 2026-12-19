import * as T from 'three'
import {divePose} from './rules.js'
import {builder} from './rival/mesh.js'
import {racket} from './rival/racket.js'
import {createRival} from './rival.js'
import {presentedBall,restAxis} from './arms.js'
import {makeBird,fabric} from './view.js'
import {makeImpact} from './impact.js'
import {clamp} from './flight.js'
import {artIndex,dyes,demos} from './atelier.js'

const V=(x,y,z)=>new T.Vector3(x,y,z)
let instance=null,rev=0
export function detach(){
 rev++
 instance?.stop()
}
export async function mount(slot,tab,opt,sound){
 const serial=++rev
 const cloth=await fabric()
 if(serial!==rev||!slot?.isConnected)return
 try{
   instance??=createStudio(cloth)
   instance.open(slot,tab,opt,sound)
 }catch(err){slot.textContent='无法打开 3D 预览，请开启 WebGL 2。';console.error(err)}
}
export function command(action){instance?.run(action)}

function createStudio(cloth){
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'})
 const canvas=renderer.domElement,scene=new T.Scene(),camera=new T.PerspectiveCamera(36,1,.006,22)
 canvas.tabIndex=0;canvas.setAttribute('aria-label','3D 预览，拖动旋转，滚轮缩放。方向键旋转，加减键缩放')
 const team=new T.Group(),bat=new T.Group(),shuttles=new T.Group(),pod=new T.Group()
 scene.add(team,bat,shuttles,pod)
 const athlete=createRival(team,cloth),bird=makeBird(shuttles),fx=makeImpact(scene)
 scene.add(new T.HemisphereLight(0xf5fbff,0xb0bccd,1.12))
 for(const [x,y,z,c,k] of [[-3,5,4,0xfff1de,2.52],[4,1,2,0xbfd6ff,1.32],[2,3,-3,0x73deff,3.45],[-2,1,-3,0xff7664,1.28]]){
    const light=new T.DirectionalLight(c,k);light.position.set(x,y,z);scene.add(light)
 }
 const floor=new T.Mesh(new T.CylinderGeometry(.92,.93,.045,96),new T.MeshStandardMaterial({color:0x1d2e40,roughness:.34,metalness:.35}))
 floor.position.y=-.022;pod.add(floor)
 for(const r of [.79,.915]){
    const ring=new T.Mesh(new T.TorusGeometry(r,r>.9?.006:.002,5,96),new T.MeshBasicMaterial({color:r>.9?0x65b1be:0x677683}))
    ring.rotation.x=Math.PI/2;ring.position.y=.003;pod.add(ring)
 }
 const shadow=new T.Mesh(new T.CircleGeometry(.52,40),new T.MeshBasicMaterial({color:0x030c19,transparent:true,opacity:.56}))
 shadow.rotation.x=-Math.PI/2;shadow.scale.y=.45;shadow.position.y=.005;pod.add(shadow)
 let mode,look,sfx,id=0,spin=false,yaw,pitch,zoom,pointer,lastX,lastY,rad,centre=V(0,0,0),clock=0,action=-1,prev=0,batKey=-1,contacted=false
 let demo=0,paused=false,seek,timeLabel
 function setupBat(){
   const index=look.main*4+look.skin
   if(index===batKey)return
   batKey=index
   for(const mesh of [...bat.children]){
     bat.remove(mesh);mesh.skeleton.dispose();mesh.geometry.dispose();mesh.material.dispose()
   }
   const geo=builder()
   racket(geo,{base:[0x29467d,0x119ba6,0x9e312b,0x8a55aa][look.main],spark:dyes[look.skin]})
   const {mesh}=geo.finish(bat)
   mesh.position.y=-.25
 }
 function home(){
   yaw=mode==='suit'?.44:mode==='skin'?.56:-.25;pitch=mode==='suit'?.02:.094;zoom=1
 }
 function stop(){cancelAnimationFrame(id);id=0;pointer=null;canvas.remove();fx.hide()}
 function open(slot,tab,opt,hit){
    const same=mode===tab
    stop()
    mode=tab;look={...opt};sfx=hit
    if(!same){home();spin=false}
    action=-1;demo=0;centre.z=0;shuttles.position.set(0,0,0)
    team.visible=pod.visible=mode==='suit'
    bat.visible=mode==='skin'||mode==='fx'
    shuttles.visible=mode==='bird'||mode==='fx'
    athlete.setKit(artIndex(look))
    if(bat.visible)setupBat()
    bird.paint(look.bird)
    rad=mode==='suit'?3.74:mode==='skin'?1.35:mode==='fx'?1.31:.172
    centre.set(0,mode==='suit'?.91:mode==='fx'?.068:0,0)
    paused=false
    seek=slot.parentElement.querySelector('.seekPose input')
    timeLabel=slot.parentElement.querySelector('.seekPose output')
    if(seek)seek.oninput=()=>poseAt(Number(seek.value))
    slot.replaceChildren(canvas)
    prev=performance.now()
    if(mode==='fx')action=0
    frame(prev)
 }
 function poseAt(ms){
   paused=true;spin=false;contacted=true;action=.54+ms/1000;fx.hide()
 }
 function run(a){
   if(a==='hit'&&mode==='suit')poseAt(0)
   if(a==='next'&&mode==='suit'){
     demo=(demo+1)%demos.length
     canvas.closest('.bay').querySelector('.pickDemo b').textContent=demos[demo].name
     a='play'
   }
   if(a==='play'){paused=false;action=0;contacted=false;spin=false;fx.hide()}
   if(a==='spin')spin=!spin
   if(a==='reset'){paused=false;home();action=-1;spin=false;fx.hide()}
   if(a==='in'||a==='out')zoom=clamp(zoom*(a==='in'?1.22:1/1.22),.77,2.7)
 }
 function frame(now){
    if(!canvas.isConnected){stop();return}
    const dt=clamp((now-prev)/1000,0,.06);prev=now;if(!paused)clock+=dt
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(1.65,devicePixelRatio)
    if(!w||!h){id=requestAnimationFrame(frame);return}
    const W=Math.round(w*dpr),H=Math.round(h*dpr)
    if(canvas.width!==W||canvas.height!==H){renderer.setSize(W,H,false);camera.aspect=w/h;camera.updateProjectionMatrix()}
    if(spin)yaw+=dt*.67
    const demoShot=demos[demo],model=mode==='suit'
    if(action>=0&&!paused){
       if(action===0)contacted=false
       action+=dt*(model?.65:1)
       if(action>(model?1.73:1.45))action=-1
    }
    const u=action<0?-1:action-.54,swing=u>=-.40&&u<.63,arc=swing?Math.sin(Math.PI*clamp((u+.36)/.99)):0
    const overhead=['jump','clear','smash','drop'].includes(demoShot.kind)
    const adjust=model&&overhead?clamp((u+.54)/.32)*clamp((.7-u)/.44):0
    if(model&&seek){
      const ms=Math.round(u*200)*5
      seek.value=clamp(ms,-400,1030)
      timeLabel.value=action<0?'准备':ms===0?'触球':(ms>0?'+':'')+ms+' ms'
    }
    const floorReach=model&&demoShot.kind==='dive'?clamp((u+.37)/.26)*clamp((1.05-u)/.40):0
    // Extend the platform toward the planted palm throughout a dive.
    const platform=model&&demoShot.kind==='dive'?1:0
    pod.scale.set(1+platform*.27,1,1+platform*.47)
    pod.position.z=platform*.32
    shadow.position.z=platform*(-.21+.34*floorReach)
    shadow.scale.y=.45+.29*floorReach
    const dist=(rad+adjust*1.28+floorReach*.93)*Math.max(1,(mode==='bird'?.94:.69)/camera.aspect)/zoom
    if(model)centre.set(demoShot.back?adjust*.32:0,.91+adjust*.38-floorReach*.24,floorReach*.52)
    const angle=demoShot.kind==='clear'&&demoShot.back&&model?yaw-.94*adjust:yaw
    camera.position.setFromSphericalCoords(dist,Math.PI/2-pitch,angle).add(centre);camera.lookAt(centre)
    if(model){
       const {x,y,z,kind,back,rise}=demoShot,contact=V(x,y,z)
       const dive=kind==='dive',jump=kind==='jump'?.38*clamp(1-((u-.015)/.195)**2):0
       const fall=dive?divePose(u).fall:0
       const serve=kind==='serve',ready=serve&&u<-.236
       const shot=u>=(serve?-.236:-.4)&&u<(dive?1.02:.6)?{kind,contact,time:u,back:!!back,manual:true}:null
       shuttles.visible=u>-.41&&u<.28
       bird.obj.position.set(0,0,0)
       const travel=u<=0?-u*6:Math.log1p(u*11)*1.35
       shuttles.position.copy(contact).add(V(.04*travel,(u<0?.42:rise)*travel-2.7*u*u,travel))
       shuttles.quaternion.setFromUnitVectors(V(0,1,0),V(0,u<0?.42:-rise,u<0?1:-1).normalize())
       if(serve&&u<=0){
         shuttles.visible=action>=0
         shuttles.position.copy(presentedBall({x:0,z:0},clock,1,Math.max(0,u+.236)))
         shuttles.quaternion.setFromUnitVectors(V(0,1,0),restAxis.clone().multiply(V(-1,1,-1)))
       }
       athlete.update({dt,t:clock,x:0,z:0,jump,fall,energy:1,ready:ready&&action>=0,reset:paused,ball:shuttles.visible?shuttles.position:V(-.48,1.5,2),shot,vx:0,vz:0})
       if(u>=0&&!contacted)fx.fire(contact,look.fx,kind==='jump'?1:.62,1.1)
    }
    if(bat.visible){
      bat.rotation.set(-.07+.53*arc,-.08+.64*arc,(mode==='skin'?-.31:-.45)+.31*arc)
      bat.position.set(mode==='fx'?-.025:0,.015*Math.sin(clock*1.7),0)
    }
    if(mode==='bird'){
      shuttles.rotation.set(-.36,.43*clock+(action>=0?action*6:0),-.75)
      bird.obj.position.set(0,-.032,0)
      shuttles.position.y=.0018*Math.sin(clock*1.8)+arc*.004
    }
    if(mode==='fx'){
      shuttles.rotation.set(.66,0,-.85);bird.obj.position.set(0,0,0)
      const c=bat.localToWorld(V(0,.207,.003))
      const t=u===-1?.15:Math.min(1,Math.abs(u)*1.7)
      shuttles.position.copy(c).add(V(t*.47,0,t))
      if(u>=0&&!contacted){
        contacted=true;fx.fire(c,look.fx,1,1.29);sfx()
      }
    }else if(u>=0&&!contacted){contacted=true;if(mode!=='bird')sfx()}
    fx.draw(dt,camera)
    renderer.render(scene,camera)
    id=requestAnimationFrame(frame)
 }
 canvas.onpointerdown=e=>{pointer=e.pointerId;lastX=e.clientX;lastY=e.clientY;canvas.setPointerCapture(pointer);spin=false}
 canvas.onpointermove=e=>{
    if(pointer!==e.pointerId)return
    yaw-=(e.clientX-lastX)*.012;pitch=clamp(pitch+(e.clientY-lastY)*.008,-.66,1.2)
    lastX=e.clientX;lastY=e.clientY
 }
 canvas.onpointercancel=canvas.onlostpointercapture=canvas.onpointerup=()=>pointer=null
 canvas.onwheel=e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.001),.77,2.7)}
 canvas.onkeydown=e=>{
   if(e.key==='ArrowLeft')yaw+=.28
   else if(e.key==='ArrowRight')yaw-=.28
   else if(e.key==='ArrowUp')pitch=clamp(pitch+.15,-.66,1.2)
   else if(e.key==='ArrowDown')pitch=clamp(pitch-.15,-.66,1.2)
   else if(e.key==='+'||e.key==='=')run('in')
   else if(e.key==='-')run('out')
   else if(e.key==='Enter'||e.code==='Space')run('play')
   else return
   e.preventDefault()
 }
 return {open,stop,run}
}
