import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {Match,actor,kit,move,fineStep} from '../src/game.js'
import {fly,step} from '../src/flight.js'
import {trackBird,responseRate} from '../src/tracking.js'
import {preferTouch} from '../src/mobile.js'
import {Remote,perspective} from '../src/sync.js'
import {footwork} from './footwork.js'

test('Camera tracks high, fast and overrun returns on both orientations and narrow FOV',()=>{
 const start={x:2.2,y:2.45,z:-4.4}
 for(const type of ['clear','smash','drop','drive']){
   const f=fly(start,{x:-2.2,y:0,z:type==='drop'?1.1:6.4},type,1,0)
   for(const ratio of [390/844,844/390,16/9])for(const fov of [60,92])for(const hz of [20,60]){
     const cam=new PerspectiveCamera(fov,ratio,.02,100)
     let previous={yaw:.6,pitch:-.1,lean:0}
     for(let t=0;t<=f.end;t+=1/hz){
       const q=f.at(t),eye={x:1-t*.4,y:1.65,z:3.2}
       previous=trackBird(previous,eye,q,ratio,fov,1/hz)
       cam.position.set(eye.x,eye.y,eye.z+previous.lean)
       cam.rotation.set(previous.pitch,previous.yaw,0,'YXZ')
       cam.updateMatrixWorld()
       const p=new Vector3(q.x,q.y,q.z).project(cam)
       assert.ok(Math.abs(p.x)<.44&&Math.abs(p.y)<.35&&Math.abs(p.z)<1,
         JSON.stringify({type,ratio,fov,hz,t,p}))
     }
   }
 }
})

test('Beginner reaction time never changes a room, training, or an outgoing shot',()=>{
 const m={opts:{level:0},flight:{},incoming:true,eta:.3,plan:{c:{t:.56}}}
 assert.equal(responseRate(m,true),.63)
 assert.equal(responseRate(m,false),1)
 for(const patch of [{opts:{level:1}},{opts:{online:true,level:0}},{training:true},
   {incoming:false},{decision:{}},{flight:{net:true}},{slow:5},{failed:true}]){
   assert.equal(responseRate({...m,...patch},true),1)
 }
})

test('A fine step has limited range, eases to a stop, and always yields to manual input',()=>{
 const m={state:'flight',incoming:true,turn:0,air:.1,plan:{x:0,z:4,c:{t:3}},flight:{}}
 const b=actor(kit(0)),k={fine:true}
 b.x=-1.11;b.z=4
 const target=()=>fineStep(m,0,b,k)
 assert.equal(target(),null)
 b.x=-1.09
 for(const key of ['KeyW','KeyA','KeyS','KeyD','mx','mz','auto']){
   assert.equal(fineStep(m,0,b,{...k,[key]:true}),null)
 }
 for(const patch of [{failed:true},{frozen:true},{state:'point'},{flight:{net:true}},{fault:'出界'},
   {incoming:false,turn:2},{plan:{...m.plan,ignore:true}},{air:3},{air:.01}]){
   assert.equal(fineStep({...m,...patch},0,b,k),null)
 }
 assert.equal(fineStep(m,0,b,{}),null)
 assert.equal(fineStep(m,2,b,k),null)
 for(let n=0;n<350;n++){
   const old=b.x
   move(b,0,target()||b,k,true,step)
   assert.ok(b.x>=old&&b.x<=0&&Math.hypot(b.vx,b.vz)<=.780001)
   if(n===44)assert.ok(b.x<-.83&&b.x>-.95)
 }
 assert.equal(target(),null)
 assert.ok(Math.abs(b.x)<.036)
 assert.equal(b.vx,0)
 assert.equal(b.vz,0)
})

test('Server and local prediction agree on near steps and immediate key takeover at either end',()=>{
 for(const seat of [0,1,2,3]){
   const m=new Match({mode:'doubles',online:true,first:(seat&1)^1,seed:3})
   // A point on serve rotates the server to the opposite service box.
   if(seat>=2){m.point(m.server,'界内落地');m.next()}
   m.request('long',0,m.server)
   for(let n=0;n<300&&m.air<.18;n++)m.tick()
   assert.equal(m.turn,seat)
   const p=m.actors[seat],s=seat&1?-1:1
   p.x=m.plan.x-.6*s;p.z=m.plan.z
   const v=new Remote(()=>{})
   v.apply(perspective(m,seat,true))
   let x=v.p.x
   for(const keys of [{fine:true},{fine:true,KeyA:true}]){
     v.keys=m.inputs[seat]=keys
     // Stay inside the 160 ms prediction horizon with no new packet.
     for(let n=0;n<10;n++){m.tick();v.advance(step)}
     assert.ok(Math.abs(v.p.x-p.x*s)<1e-6)
     assert.ok(keys.KeyA?v.p.x<x:v.p.x>x)
     x=v.p.x
   }
 }
})

test('Releasing near the marker in 120 matched rallies improves returns without granting a hit',t=>{
 function play(seed,fine){
   const m=new Match({seed:101*seed,rival:(seed>>1)%4})
   m.request(seed%2?'long':'touch')
   let time=0,shot,pressed=false,released=false
   for(let n=0;n<2000;n++){
     if(m.incoming&&!m.flight.net){
       shot??=[m.lastKind,m.plan.x,m.plan.z,m.plan.c.t]
       time+=step/responseRate(m,true)
       if(time>.25){
         if(Math.hypot(m.plan.x-m.p.x,m.plan.z-m.p.z)<1.1)released=true
         m.keys={...(!released&&footwork(m)),fine}
         if(!pressed&&m.eta<=.18){m.request('long');pressed=true}
       }
     }
     m.tick()
     if(shot&&!m.incoming||m.state==='point')break
   }
   return {shot,hit:m.stats.hits}
 }
 let manual=0,fine=0
 for(let i=1;i<=120;i++){
   const a=play(i,false),b=play(i,true)
   assert.ok(a.shot)
   assert.deepEqual(a.shot,b.shot)
   manual+=a.hit;fine+=b.hit
 }
 t.diagnostic(JSON.stringify({manual,fine}))
 assert.ok(fine>manual&&fine<120)
})

test('Touch-capable laptops with a fine primary pointer keep mouse aiming',()=>{
 assert.equal(preferTouch(false,true,10),false)
 assert.equal(preferTouch(true,false,5),true)
 assert.equal(preferTouch(false,false,0),false)
 assert.equal(preferTouch(false,false,2),true)
})
