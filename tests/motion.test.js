import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene,PerspectiveCamera,Vector3} from 'three'
import {createArms,presentedBall,restAxis} from '../src/arms.js'
import {createRival} from '../src/rival.js'

const v=(...args)=>new Vector3(...args),dt=1/144
const list=[['serve',1.1],['drive',1.32],['clear',2.56],['smash',2.34],['drop',2.17],['net',1.19],['block',.42],['kill',1.89],['jump',2.76],['dive',.47],['lift',.83]]
function setup(){
 const scene=new Scene(),camera=new PerspectiveCamera(78,16/9,.016,70)
 const arms=createArms(scene,camera)
 const r=scene.getObjectByName('R · bevel grip'),l=scene.getObjectByName('L · shuttle release')
 const [forearm,free]=scene.children.filter(o=>o.children[0]?.name==='Forearm')
 return {arms,camera,r,l,forearm,free,bat:scene.getObjectByName('String bed')}
}
function wrist(hand,forearm,axis){
 const w=axis.applyQuaternion(hand.quaternion)
 const f=v(0,0,1).applyQuaternion(forearm.quaternion)
 return w.angleTo(f)*180/Math.PI
}
test('Both service boxes · held cork, feather clearance, finger release, mirrored presentation and contact',()=>{
 const {arms,camera,l,free,bat}=setup()
 const pt=v()
 for(const sign of [-1,1])for(const back of [false,true]){
   const b={x:sign*.49,z:2.96},contact=v(b.x+.08,1.10,b.z-.73)
   camera.position.set(b.x,1.671,b.z)
   camera.rotation.set(-.19,sign*.131,0,'YXZ')
   for(let i=-1;i<=34;i++){
     const elapsed=Math.max(0,i*dt),t=.81+elapsed
     const time=i===34?0:elapsed-.236
     const q=presentedBall(b,t,0,i===34?.236:elapsed)
     const opposite=presentedBall({x:-b.x,z:-b.z},t,1,i===34?.236:elapsed)
     assert.ok(q.distanceTo(opposite.multiply(v(-1,1,-1)))<1e-8)
     arms.update({t,dt,ready:i<0,ball:q,reset:i<0,shot:i<0?null:{kind:'serve',time,contact,back}})
     if(i===34){
       assert.equal(l.visible,false)
       assert.ok(q.distanceTo(contact)<1e-8&&bat.getWorldPosition(pt).distanceTo(q)<.001)
     }
     if(!l.visible)continue
     l.updateMatrixWorld(true)
     assert.ok(wrist(l,free,v(0,-1,.079))<18.35)
     let closest=Infinity
     // Conservative solid skirt including the central void, in millimetres.
     for(let j=0;j<l.geometry.attributes.position.count;j++){
       l.getVertexPosition(j,pt).applyMatrix4(l.matrixWorld).sub(q).multiplyScalar(1000)
       const h=pt.dot(restAxis),rad=pt.addScaledVector(restAxis,-h).length()
       const gap=Math.max(rad-14-.31*Math.max(0,h-13),h-77.8,-h-13)
       closest=Math.min(closest,gap)
     }
     assert.ok(closest>=0,'finger inside shuttle '+closest+' at '+time)
     if(i<=1)assert.ok(closest<1,'floating shuttle')
     if(time>-.13)assert.ok(closest>45,'hand did not withdraw')
   }
 }
})
test('11 strokes, both grips · wrist seam, handle axis and elbow remain connected',()=>{
 const {arms,camera,r,forearm,bat}=setup()
 const seam=v(.039,-.015,.059),q=v()
 for(const [kind,y] of list)for(const back of [true,false]){
   const contact=v(back?-.35:.35,y,3-(kind==='dive'?1.5:.56))
   for(let i=-48;i<=75;i++){
     const time=i*dt
     camera.position.set(0,1.671,3)
     camera.rotation.set(.12*Math.sin(time*7),back?.32:-.32,.03,'YXZ')
     arms.update({t:time+1,dt,reset:i===-48,ball:contact,shot:{kind,time,back,contact}})
     assert.ok(wrist(r,forearm,v(.391,-.21,.897))<18.35)
     assert.ok(q.copy(seam).applyQuaternion(r.quaternion).add(r.position).distanceTo(forearm.position)<1e-6)
     assert.ok(q.set(0,1,0).applyQuaternion(r.quaternion).angleTo(v(0,1,0).applyQuaternion(bat.parent.quaternion))<1e-6)
     if(i===0)assert.ok(bat.getWorldPosition(q).distanceTo(contact)<.001)
     if(i%10===0)assert.ok(forearm.children[0].geometry.attributes.position.array.every(Number.isFinite))
   }
 }
})
test('Third-person full reach · continuous take-back, leg exchange, loading and landing',()=>{
 const scene=new Scene(),r=createRival(scene)
 const model=scene.children.find(o=>o.isSkinnedMesh)
 const bones=Object.fromEntries(model.skeleton.bones.map(n=>[n.name,n]))
 for(const [kind,y] of list)for(const back of [false,true])for(const wide of [false,true]){
   const x=kind==='serve'?.08:wide?.80:.35
   const z=kind==='serve'?.73:kind==='dive'?1.5:wide?(y>2.64?.77:y>2.1?.97:1.20):.56
   const contact=v(back?x:-x,y,-3+z)
   let prev,peak=0,landing,forward,behind
   for(let i=-55;i<=90;i++){
     const time=i*dt,fall=kind==='dive'?Math.max(0,Math.min(1,(time+.18)/.26,(1.02-time)/.55)):0
     const jump=kind==='jump'?.38*Math.max(0,1-((time-.015)/.195)**2):0
     r.update({t:time+1,dt,x:0,z:-3,jump,fall,shot:{time,contact,kind,back,manual:true},ball:contact,reset:i===-55})
     const {bat,upperR,shoeR,shoeL,hips}=bones
     peak=Math.max(peak,upperR.scale.y)
     if(prev)assert.ok(prev.distanceTo(bat.position)<.18,kind+' snapped at '+time)
     prev=bat.position.clone()
     if(i===0)assert.ok(model.userData.racketCenter.distanceTo(contact)<.001)
     if(i===-17)behind=shoeR.position.z<shoeL.position.z
     if(i===19)forward=shoeR.position.z>shoeL.position.z
     if(i===39)landing=hips.position.y
   }
   assert.ok(peak<1.015,kind+' stretch '+peak)
   if(kind==='jump')assert.ok(behind&&forward&&landing<.8&&bones.hips.position.y>.81)
 }
})
