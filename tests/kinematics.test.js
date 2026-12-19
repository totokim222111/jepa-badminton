import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Scene,Vector3,PerspectiveCamera,Line3} from 'three'
import {createRival} from '../src/rival.js'
import {createArms,presentedBall,restAxis} from '../src/arms.js'
import {divePose} from '../src/rules.js'
import {UP,THIGH} from '../src/rival/features.js'

const dt=1/144,V=(...args)=>new Vector3(...args)
function setup(){
 const scene=new Scene(),rival=createRival(scene),mesh=scene.children[0]
 const hand=mesh.getObjectByName('L · shuttle release')
 const rig=Object.fromEntries(mesh.skeleton.bones.map(b=>[b.name,b]))
 return {rival,mesh,hand,rig,scene}
}

test('2.3 · both remote service boxes use calibrated fingers and the feather edge',()=>{
 const {rival,hand,mesh}=setup(),v=V(),axis=restAxis.clone().multiply(V(-1,1,-1))
 for(const sign of [-1,1])for(const back of [false,true]){
  const b={x:sign*.49,z:-2.96},contact=V(b.x-.08,1.1,b.z+.73)
  for(let i=-1;i<34;i++){
    const t=.84+i*dt,ball=presentedBall(b,t,1,Math.max(0,i*dt))
    const shot=i<0?null:{kind:'serve',back,time:i*dt-.236,contact}
    rival.update({...b,t,dt,ready:i<0,reset:i<0,ball,shot})
    mesh.updateMatrixWorld(true)
    let min=Infinity
    for(let j=0;j<hand.geometry.attributes.position.count;j++){
      hand.getVertexPosition(j,v).applyMatrix4(hand.matrixWorld).sub(ball).multiplyScalar(1000)
      const h=v.dot(axis),r=v.addScaledVector(axis,-h).length()
      min=Math.min(min,Math.max(r-14-.31*Math.max(0,h-13),h-77.8,-h-13))
    }
    assert.ok(min>=0,'skirt clearance '+min+' mm at frame '+i)
    if(i<2)assert.ok(min<1,'pinch detached')
    if(i>=19)assert.ok(min>32,'late release')
  }
 }
})

function hinge(b,length){
 return V(0,-length*b.scale.y,0).applyQuaternion(b.quaternion).add(b.position)
}
test('2.3 · high backhand in front, at full stretch and behind the shoulder',()=>{
 const {scene,mesh,rig,rival}=setup()
 const camera=new PerspectiveCamera(78,16/9,.016,70),arms=createArms(scene,camera)
 const palm=scene.getObjectByName('R · bevel grip'),strings=scene.getObjectByName('String bed')
 camera.position.set(0,1.671,0)
 for(const p of [[1.16,2.34,.38],[1.21,2.56,.25],[1.19,2.57,-.21]]){
   const contact=V(...p),mirrored=V(-p[0],p[1],-p[2])
   let last
   for(let i=-55;i<=78;i++){
     const time=i*dt,shot={kind:'clear',manual:true,back:true,time,contact}
     const input={t:1+time,dt,shot,x:0,z:0,ball:contact,reset:i===-55}
     rival.update(input);arms.update({...input,shot:{...shot,contact:mirrored}})
     const elbow=hinge(rig.forearmR,UP)
     const head=V(0,.104,0).applyQuaternion(rig.head.quaternion).add(rig.head.position)
     for(const [a,b] of [[rig.upperR.position,elbow],[elbow,rig.bat.position]]){
       assert.ok(new Line3(a,b).closestPointToPoint(head,true,V()).distanceTo(head)>.15,'arm crosses face')
     }
     if(last){
       assert.ok(elbow.distanceTo(last.elbow)<.092,'elbow flip')
       assert.ok(palm.quaternion.angleTo(last.q)<.25,'grip roll')
       assert.ok(rig.bat.position.distanceTo(last.p)<.125)
     }
     assert.ok(rig.upperR.scale.y<1.015)
     last={elbow,p:rig.bat.position.clone(),q:palm.quaternion.clone()}
     if(!i){
       assert.ok(strings.getWorldPosition(V()).distanceTo(mirrored)<.001)
       assert.ok(mesh.userData.racketCenter.distanceTo(contact)<.001)
     }
   }
 }
})

test('2.3 · dive, plant, draw knee, push up, return to ready on front and oblique saves',()=>{
 const {mesh,hand,rig,rival}=setup(),v=V()
 for(const [x,y,z] of [[-.39,.34,1.48],[-.99,.21,1.38],[1.16,.32,1.18],[1.71,.21,.32],[0,.19,1.73]]){
   const contact=V(x,y,z)
   let anchor,knee,lowest=1,last
   for(let i=-55;i<=147;i++){
     const time=i*dt,d=divePose(time),shot={kind:'dive',manual:true,back:x>.13,time,contact}
     rival.update({t:time+1,dt,fall:d.fall,x:0,z:0,ball:contact,shot,reset:i===-55})
     const joints=[hinge(rig.shinL,THIGH),hinge(rig.shinR,THIGH),hinge(rig.forearmR,UP),hinge(rig.forearmL,UP)]
     if(last)joints.forEach((pt,j)=>assert.ok(pt.distanceTo(last[j])<.128,'joint '+j+' at '+time+' x='+x))
     last=joints
     if(i===0)assert.ok(mesh.userData.racketCenter.distanceTo(contact)<.001)
     if(d.brace===1){
       anchor??=mesh.userData.freeWrist.clone()
       assert.ok(anchor.distanceTo(mesh.userData.freeWrist)<.002,'wandering support')
       if(i===32){
         mesh.updateMatrixWorld(true)
         for(let j=0;j<hand.geometry.attributes.position.count;j++){
           hand.getVertexPosition(j,v).applyMatrix4(hand.matrixWorld)
           lowest=Math.min(lowest,v.y)
         }
       }
     }
     if(i===27)knee=rig.shoeR.position.clone()
     if(i===74)assert.ok(rig.shoeR.position.distanceTo(knee)>.34)
     if(i%10===0&&i>=0&&i<=120){
       mesh.updateMatrixWorld(true)
       for(let j=0;j<mesh.geometry.attributes.position.count;j++){
         mesh.getVertexPosition(j,v)
         assert.ok(v.y>=-.003,'floor at '+x+' t='+time+' '+mesh.skeleton.bones[mesh.geometry.attributes.skinIndex.getX(j)].name+' '+v.y)
       }
     }
   }
   assert.ok(lowest>=0&&lowest<.003,'palm '+lowest)
   assert.ok(rig.hips.position.y>.82&&divePose(1.02).fall<1e-6)
 }
})
