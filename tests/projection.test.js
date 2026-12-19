import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Match} from '../src/game.js'
import {step} from '../src/flight.js'
import {Remote,perspective} from '../src/sync.js'
import {frameShot} from '../src/cinematic.js'
import {cutActive,slowTicks,cutEnd} from '../src/tactics.js'
const near=(a,b,t=1e-6)=>assert.ok(Math.abs(a-b)<t,a+' vs '+b)
const packet=(m,seat,sequence=1,ms=0,rtt=0)=>({
 ...perspective(m,seat,true),sequence,sent:ms,rtt,ack:0
})
function rally(){
 const m=new Match({online:true,first:0,seed:523})
 m.press('long',0,0)
 while(m.state!=='flight')m.tick()
 return m
}
test('2.3 · immediate local WASD, brake and court bounds without energy or score prediction',()=>{
 for(const seat of [0,1]){
   const m=rally(),view=new Remote(()=>{})
   // Let the service foot finish its intentional 70 ms plant.
   for(let j=0;j<12;j++)m.tick()
   const s=packet(m,seat)
   const before=structuredClone(s)
   view.apply(s,0)
   view.keys={KeyD:true,ShiftLeft:true}
   const x=view.p.x
   view.advance(1/60)
   assert.ok(view.p.x>x)
   view.advance(.035)
   view.keys={}
   view.advance(.05)
   near(view.p.vx,0)
   assert.deepEqual(s,before)
   assert.equal(view.p.energy,s.actors[0].energy)
   assert.deepEqual(view.score,s.score)
   view.advance(5)
   const stopped=view.time
   view.advance(1)
   assert.equal(view.time,stopped)
   const next=packet(m,seat,2,180)
   next.actors[0].x=3.18
   view.keys={KeyD:true}
   view.apply(next,180);view.advance(.15)
   assert.equal(view.p.x,3.19)
   assert.equal(view.p.vx,0)
   assert.equal(view.apply(s,400),false)
 }
})
test('2.3 · matching cut phase, mirrored camera, stale tick refusal and return to first person at asymmetric RTT',()=>{
 const m=rally()
 m.slow=slowTicks;m.special='rush';m.cue=18;m.defense=0
 const a=new Remote(()=>{}),b=new Remote(()=>{})
 a.apply(packet(m,0,1,0,30),5015)
 b.apply(packet(m,1,1,0,180),2090)
 assert.ok(!cutActive(a)&&!cutActive(b))
 a.advance(.119);b.advance(.044)
 assert.ok(cutActive(a)&&cutActive(b))
 near(a.slow,b.slow)
 for(const [x,y] of [[frameShot(a).position,frameShot(b).position],[frameShot(a).look,frameShot(b).look]]){
   near(x[0],-y[0]);near(x[1],y[1]);near(x[2],-y[2])
 }
 m.cue=0;m.slow=cutEnd+18
 const first=packet(m,1,2,440,180)
 assert.ok(a.apply(packet(m,0,2,440,30),5455))
 assert.ok(b.apply(first,2530))
 assert.ok(!b.apply(first,2535))
 a.advance(.12);b.advance(.045)
 assert.ok(!cutActive(a)&&!cutActive(b))
 near(a.slow,b.slow);near(a.ball.z,-b.ball.z)
 m.rollback()
 const reset=packet(m,1,3,620,180)
 reset.frozen=true;b.apply(reset,2710)
 const t=b.time;b.advance(.11)
 assert.equal(b.time,t)
 assert.ok(!b.predicted&&!b.flight&&!b.cue)
})
test('2.3 · queued packet catches up with the flight and does not rewind through the net',()=>{
 const m=rally(),v=new Remote(()=>{})
 const initial=packet(m,0,1,0,50)
 v.apply(initial,1025)
 v.advance(.101)
 const before=v.air
 for(let j=0;j<5;j++)m.tick()
 const delayed=packet(m,0,2,step*5000,50)
 v.apply(delayed,1126)
 assert.ok(v.air>=before-1e-8)
 near(v.air,.126,.001)
 const frozen=packet(m,0,3,step*5000,50)
 frozen.frozen=true;v.apply(frozen,1128)
 v.advance(5)
 near(v.air,m.air)
})

test('2.3 · replay only unacknowledged changes of direction, drop them on release or freeze',()=>{
 const m=rally()
 for(let j=0;j<20;j++)m.tick()
 let seq=0
 const v=new Remote(()=>++seq)
 const next=(id,ack=0,frozen=false)=>({...packet(m,1,id,id*30,200),ack,heldKeys:{},frozen})
 const first=next(1)
 v.apply(first,130)
 const x=v.p.x
 v.send('control',{keys:{KeyD:true}})
 v.send('control',{keys:{KeyA:true}})
 v.pendingMoves[0].at=30
 v.pendingMoves[1].at=150
 v.keys={KeyA:true}
 const frame=next(2)
 v.apply(frame,160)
 assert.ok(v.p.x>x)
 assert.equal(v.p.energy,frame.actors[0].energy)
 assert.equal(v.pendingMoves.length,2)
 v.apply(next(3,1),190)
 assert.equal(v.pendingMoves.length,1)
 v.apply(next(4,2),220)
 assert.equal(v.pendingMoves.length,0)
 v.send('control',{keys:{KeyW:true}})
 v.send('release')
 assert.equal(v.pendingMoves.length,0)
 v.send('control',{keys:{KeyS:true}})
 v.apply(next(5,3,true),250)
 assert.equal(v.pendingMoves.length,0)
 near(v.p.x,x)
})
