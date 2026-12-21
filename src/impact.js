import * as T from 'three'
import {sparks} from './atelier.js'
import {clamp} from './flight.js'
import {signatures} from './tactics.js'

// Open arcs around an empty centre. The effect never determines the hit,
// advances the game clock, or covers a shuttle that has not been struck yet.
export function makeImpact(scene){
 const geom=new T.BufferGeometry(),buf=new Float32Array(60*18)
 const pos=new T.BufferAttribute(buf,3).setUsage(T.DynamicDrawUsage)
 const colors=new T.BufferAttribute(new Float32Array(buf.length),3).setUsage(T.DynamicDrawUsage)
 geom.setAttribute('position',pos);geom.setAttribute('color',colors)
 const ink=new T.MeshBasicMaterial({color:0xffffff,vertexColors:true,transparent:true,side:T.DoubleSide,forceSinglePass:true,depthWrite:false,blending:T.AdditiveBlending})
 const mesh=new T.Mesh(geom,ink)
 mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=3;scene.add(mesh)
 const shade=new T.Color()
 let elapsed=1,power=0,kind=0,span=0
 function hide(){mesh.visible=false;elapsed=1}
 function fire(p,style,intensity=1,range=1){
   kind=style||0
   if(kind>=4||intensity<=0)return hide()
   power=clamp(intensity,.06,1);elapsed=0
   span=range*(.056+.14*power)
   mesh.position.copy(p);mesh.visible=true
   shade.setHex(sparks[kind])
 }
 function draw(dt,cam){
   if(!mesh.visible)return
   const u=(elapsed+=dt)/(.18+.085*power)
   if(u>=1)return hide()
   mesh.quaternion.copy(cam.quaternion)
   const arc=kind===1||kind===3
   let n=0
   function add(a,r,z,glint=0){
     colors.array[n]=shade.r+(1-shade.r)*glint
     colors.array[n+1]=shade.g+(1-shade.g)*glint
     colors.array[n+2]=shade.b+(1-shade.b)*glint
     buf[n++]=Math.cos(a)*r*span;buf[n++]=Math.sin(a)*r*span;buf[n++]=z*span
   }
   const count=[26,18,17,25][kind],expansion=1-(1-u)**2
   for(let i=0;i<count;i++){
     const f=i*.61803399%1,phase=i*2.39996+(kind===1?u*1.2:-u*.24)
     const r=.275+(.43+.84*f)*expansion,z=.26*Math.sin(i*14.17)*expansion
     const ang=phase+(kind===1?-.28:0),w=(kind===0?.022:kind===3?.034:.055)*(1.2-u)
     const len=(kind===0?.068:kind===2?.37:.225)*(1.2-u)*(.68+f*.55)
     const tip=ang+(kind===1?.41:0)
     add(ang-w,r,z,.18);add(ang+w,r,z,.46);add(tip,r+len,z+.015)
     if(kind===2){add(ang-w,r,z);add(ang+w,r,z);add(ang-.025,r-.088,z-.024)}
   }
   if(arc)for(let j=0;j<2;j++)for(let i=0;i<13;i++){
     const a=j*3.14159+i*.094+u*.77,r=(.4+.73*expansion),w=.058*Math.sin(i*.24)*(1-u)
     add(a,r,.05,.05);add(a+.099,r,.05,.02);add(a,r+w,.045,.36)
     add(a,r+w,.045,.36);add(a+.099,r,.05,.02);add(a+.099,r+w,.045,.3)
   }
   geom.setDrawRange(0,n/3);pos.needsUpdate=colors.needsUpdate=true
   ink.opacity=(.34+.61*power)*(1-u)**1.32
 }
 return {fire,draw,hide}
}

// Two tapered ribbons follow the actual curve, including drag and net stops.
// Sample the past only. Never draw a predicted path into the opponent's half.
export function makeWake(scene){
 const n=24,vertices=new Float32Array((n+1)*12),weights=[],indices=[]
 for(let strand=0;strand<2;strand++)for(let j=0;j<=n;j++){
   const k=2*(strand*(n+1)+j),w=(1-j/n)**1.45
   weights.push(w,w,w,w,w,w)
   if(j)indices.push(k-2,k-1,k,k,k-1,k+1)
 }
 const geo=new T.BufferGeometry(),pos=new T.BufferAttribute(vertices,3).setUsage(T.DynamicDrawUsage)
 geo.setIndex(indices);geo.setAttribute('position',pos)
 geo.setAttribute('color',new T.Float32BufferAttribute(weights,3))
 const ink=new T.MeshBasicMaterial({transparent:true,vertexColors:true,side:T.DoubleSide,forceSinglePass:true,depthWrite:false,blending:T.AdditiveBlending})
 const ribbon=new T.Mesh(geo,ink)
 scene.add(ribbon);ribbon.frustumCulled=false;ribbon.visible=false
 const along=new T.Vector3(),lateral=new T.Vector3(),up=new T.Vector3(),radial=new T.Vector3()
 return (m,cam,enabled)=>{
   ribbon.visible=!!(enabled&&m.special&&m.state==='flight'&&m.flight&&m.air<.56)
   if(!ribbon.visible)return
   const fast=m.special==='rush'
   ink.color.set(signatures[(m.actors?.[m.hitter]??(m.hitter?m.a:m.p)).player].color)
   ink.opacity=.86*clamp((.56-m.air)/.22)
   const trail=Math.min(m.air,fast?.067:.14)
   for(let j=0;j<=n;j++){
     const u=j/n,p=m.flight.at(m.air-u*trail)
     along.set(p.vx,p.vy,p.vz).normalize()
     lateral.set(-along.z,0,along.x).normalize()
     up.crossVectors(along,lateral)
     const angle=u*(fast?2.8:6.3)+m.air*(fast?11:19)
     radial.copy(lateral).multiplyScalar(Math.cos(angle)).addScaledVector(up,Math.sin(angle))
     for(let s=0;s<2;s++)for(let edge=0;edge<2;edge++){
       const r=(s?1:-1)*(.023+u*(fast?.042:.12)+edge*.038*(1-u))
       pos.setXYZ(2*(s*(n+1)+j)+edge,p.x+radial.x*r,p.y+radial.y*r,p.z+radial.z*r)
     }
   }
   pos.needsUpdate=true
 }
}
