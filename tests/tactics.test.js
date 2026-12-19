import test from 'node:test'
import assert from 'node:assert/strict'
import {Match,kit,contactNow,inReach,seedRng} from '../src/game.js'
import {fly} from '../src/flight.js'
import {target,axis,fault,gradeShot,signatures,armed,rate,cutActive,slowTicks} from '../src/tactics.js'
import {frameShot} from '../src/cinematic.js'
import {perspective,Remote} from '../src/sync.js'
import {footwork} from './footwork.js'

const ticks=(m,n)=>{for(let j=0;j<n;j++)m.tick()}
function until(m,ok,input=()=>{}){
 for(let t=0;t<2500&&!ok();t++){input();m.tick()}
 assert.ok(ok(),'timeout '+[m.time,m.state,m.rally])
}
const room=(server=1,p=0)=>new Match({online:true,first:server,seed:533,kits:[kit(p),kit(3)]})
function start(m){
 m.press('long',0,m.server)
 until(m,()=>m.state==='flight')
}
function reach(m){
 const i=m.turn
 until(m,()=>m.eta<=.18,()=>{m.inputs[i]=footwork(m,i)})
 m.inputs[i]={}
}
test('Aim reaches both courts and runoff at every sensitivity and is monotone for every stroke',()=>{
 for(const k of [.6,.95,1,1.45,1.55])for(const a of ['long','touch','attack','rush','veil'])for(const serve of [true,false]){
   let prev=-10,last=-10
   for(let v=-100;v<=100;v++){
     const x=axis(v/100,k),t=target(a,{x,y:x},0,serve)
     assert.ok(t.x>prev&&t.z>last)
     prev=t.x;last=t.z
     if(v===-100)assert.ok(t.x<-3&&t.z<-7)
     if(v===100)assert.ok(t.x>3&&t.z>7)
     const other=target(a,{x,y:x},1,serve)
     assert.equal(t.x,-other.x);assert.equal(t.z,-other.z)
   }
 }
})
test('Line calls match the painted court, centreline and cork radius to a fraction of a millimetre',()=>{
 for(const i of [0,1])for(const sign of [1,-1]){
   const s=i?-1:1
   const call=(x,z)=>fault({x:x*s*sign,z:-z*s},i,true,sign)
   assert.equal(call(-2.603,6.713),'')
   assert.equal(call(.033,1.947),'')
   assert.equal(call(.0331,3),'发球错区')
   assert.equal(call(-2.6031,3),'出界')
   assert.equal(call(-1,6.7131),'出界')
   assert.equal(call(-1,1.9469),'发球过短')
 }
})
test('Serve faults award exactly one point to the receiver, both seats, even and odd courts',()=>{
 for(const i of [0,1])for(const odd of [0,1])for(const [x,y,reason] of [
   [.27,0,'发球错区'],[-.42,.46,'发球过短'],[-.99,0,'出界'],[-.35,-1,'出界'],[-.3,.97,'未过网']
 ]){
   const m=room(i);m.score[i]=odd;m.ready()
   m.aims[i]={x:x*m.side,y}
   m.press('touch',0,i)
   until(m,()=>m.state==='flight')
   assert.equal(m.fault,reason)
   assert.equal(m.actors[i].quality.total,0)
   assert.equal(m.actors[i].focus,0)
   until(m,()=>m.state==='point',()=>{assert.equal(m.press('touch',0,1-i),false)})
   assert.equal(m.result.reason,reason)
   assert.equal(m.score[i],odd);assert.equal(m.score[1-i],1)
   assert.equal(m.log.length,1)
   assert.equal(perspective(m,1-i).result.win,true)
   assert.equal(perspective(m,i).result.win,false)
   assert.equal(m.server,1-i)
 }
})
test('First landing matches the solved trajectory including same-side misses and exact zero range',()=>{
 const rand=seedRng(389)
 for(let j=0;j<1200;j++){
   const a={x:rand()*5-2.5,y:.38+rand()*2.3,z:.25+rand()*6}
   const b=j%10===0?{...a,y:0}:target('long',{x:rand()*2-1,y:rand()*2-1})
   const f=fly(a,b,['clear','drive','drop','smash','net','lift'][j%6],.85)
   const p=f.at(f.end)
   if(f.net){assert.ok(Math.abs(p.z)<1e-5);continue}
   assert.ok(Math.hypot(p.x-f.target.x,p.z-f.target.z)<1e-6)
   assert.ok(Math.abs(p.y-.022)<.001)
 }
})
test('An early tap plays one air swing, charges recovery once and queues no strikes on either side',()=>{
 for(const i of [0,1]){
   const m=room(1-i);start(m)
   const b=m.actors[i],energy=b.energy,steady=b.focus
   m.request('touch',0,i);m.tick()
   assert.equal(b.shot.kind,'miss');assert.ok(b.cool>.24&&b.cool<.31)
   const initial=b.energy
   for(let j=0;j<35;j++){
     m.request(j%2?'attack':'long',0,i);m.tick()
     assert.equal(m.requests.length,0)
   }
   assert.ok(b.energy<initial);assert.equal(m.decision,null)
   ticks(m,6)
   assert.ok(Math.abs(energy-b.energy-.024)<1e-8);assert.equal(b.cool,0)
   assert.equal(b.focus,steady);assert.equal(b.quality.total,0)
   assert.equal(m.window,.23)
   reach(m);m.request('long',0,i)
   until(m,()=>m.rally===2)
   assert.ok(b.quality.total>0);assert.ok(b.quality.gain>0)
   assert.equal(b.shot.kind,'clear')
 }
})
test('Stamina, clean contact and accurate placement matter independently for quality and charge',()=>{
 const x={x:2.32,z:-6.15},f={target:x},b={x:0,z:-3}
 const grade=(q=1,p=x,e=1,bad=false)=>gradeShot(q,p,f,b,e,bad)
 const a=grade(),late=grade(.5),wide=grade(1,{x:1.86,z:-6.15}),tired=grade(1,x,.2)
 assert.ok(a.total>late.total&&a.total>wide.total)
 assert.ok(a.gain>late.gain&&a.gain>wide.gain&&a.gain>tired.gain)
 assert.equal(grade(1,x,1,true).gain,0)
 for(let p=0;p<4;p++){
   const m=room(1,p);assert.equal(m.p.focus,0)
   m.p.focus=100;m.p.energy=(signatures[p].stamina-1)/100
   assert.equal(armed(m.p),false);start(m);reach(m);m.press('rush')
   assert.equal(m.decision.special,null)
 }
})
test('All four signatures and both routes are returnable, with a common camera and a safe return to first person',()=>{
 const outcomes=[]
 for(let p=0;p<4;p++)for(const mode of ['rush','veil']){
   const m=room(1,p);m.p.focus=100;m.ready();start(m);reach(m)
   m.aim={x:0,y:0};m.request(mode)
   until(m,()=>m.rally===2)
   assert.equal(m.special,mode);assert.equal(m.p.focus,0)
   assert.equal(m.p.quality.gain,0);assert.equal(m.slow,slowTicks)
   assert.ok(!m.flight.net&&cutActive(m))
   outcomes.push([m.flight.kind,Math.round(m.flight.ny*1000),Math.round(m.p.cool*1000)].join('/'))
   for(let n=0;n<6;n++){
     const views=[0,1].map(i=>{
       const v=new Remote(()=>{});v.apply(JSON.parse(JSON.stringify(perspective(m,i,true))))
       assert.ok(cutActive(v));assert.equal(rate(v),10)
       return frameShot(v)
     })
     for(const k of ['position','look'])for(let j=0;j<3;j++)
       assert.ok(Math.abs(views[0][k][j]-(j===1?1:-1)*views[1][k][j])<1e-7)
     ticks(m,10)
   }
   ticks(m,4);assert.ok(!cutActive(m)&&m.slow>0)
   reach(m);m.request('touch',0,1)
   until(m,()=>m.state==='point'||m.rally===3)
   assert.equal(m.rally,3);assert.ok(!m.flight.net)
 }
 assert.equal(new Set(outcomes).size,8)
})
test('An off-balance special retains the meter and never starts the shared cinematic',()=>{
 const m=room();m.p.focus=100;m.ready();start(m)
 until(m,()=>m.eta<-.105,()=>{m.inputs[0]=footwork(m)})
 const c=contactNow(m)
 assert.ok(c)
 m.p.x=c.x+1.07;m.p.z=c.z+.47;m.inputs[0]={}
 m.p.vx=m.p.vz=0
 assert.ok(m.press('rush'))
 until(m,()=>m.rally===2)
 assert.equal(m.special,null);assert.equal(m.p.focus,100);assert.equal(m.slow,0)
})

test('Online serve presentation · interpolate both wrists with the cork and wait for launch',()=>{
 for(const i of [0,1])for(const action of ['long','touch']){
  const m=room(i)
  assert.ok(m.press(action,0,i))
  ticks(m,5)
  for(const seat of [0,1]){
    const client=new Remote(()=>{})
    client.apply(perspective(m,seat,true))
    const shot=client.actors[client.server].shot
    const before=shot.time
    client.advance(.016)
    assert.ok(Math.abs(shot.time-before-.016)<1e-8)
    assert.equal(shot.back,action==='touch')
    ticks(m,10)
  }
  until(m,()=>m.state==='serve'&&m.elapsed>.215)
  const client=new Remote(()=>{})
  client.apply(perspective(m,0,true))
  client.advance(.042)
  assert.equal(client.state,'serve')
  assert.equal(client.actors[client.server].shot.time,0)
  assert.equal(client.rally,0)
 }
})
