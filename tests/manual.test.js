import test from 'node:test'
import assert from 'node:assert/strict'
import {Match,kit,actor,move,inReach,contactNow,side,slowTicks,slowFactor,target} from '../src/game.js'
import {step} from '../src/flight.js'
import {perspective,Remote} from '../src/sync.js'
import {rebind,label,restoreBindings,slots,actionFor,combo,lessonKeys,keyPanel,controlsHelp} from '../src/controls.js'
import {footwork} from './footwork.js'
import {pointReason} from '../src/presentation.js'

function until(m,done,driver=()=>{},max=1800){
 for(let i=0;i<max&&!done();i++){driver();m.tick()}
 assert.ok(done(),m.state+' timeout, '+m.time)
}
function lesson(feed=0){
 const m=new Match({mode:'learn',feed,week:2671,seed:882,assist:true})
 until(m,()=>m.incoming)
 return m
}
function receive(m){
 until(m,()=>m.eta<.185,()=>{m.keys=footwork(m)})
 m.keys={}
}
test('2.2 · stale assist preferences cannot move a human before or after a return',()=>{
 const m=lesson(),from=[m.p.x,m.p.z]
 until(m,()=>m.eta<.165)
 assert.deepEqual([m.p.x,m.p.z],from)
 assert.equal(m.opts.assist,false)
 m.request('long')
 until(m,()=>m.state==='point')
 assert.equal(m.totals[0].hits,0)
 assert.deepEqual([m.p.x,m.p.z],from)
 assert.equal(m.p.work.metres,0)
 assert.equal(m.miss.i,0)
 for(const i of [0,1]){
   const game=new Match({online:true,first:i,assist:true})
   const initial=game.actors.map(b=>[b.x,b.z])
   game.press('long',0,i)
   until(game,()=>game.state==='point')
   assert.deepEqual(game.actors.map(b=>[b.x,b.z]),initial)
 }
})
test('2.2 · WASD mirrored on both ends, normalised diagonal, brake, and blocked boundary',()=>{
 for(const i of [0,1]){
   for(const [key,axis,sign] of [['KeyW','z',-1],['KeyS','z',1],['KeyA','x',-1],['KeyD','x',1]]){
     const b=actor(kit()),s=side(i)
     b.z=3.5*s
     const p=b[axis],walk=keys=>move(b,i,{x:2,z:4},keys,true,step)
     for(let j=0;j<58;j++)walk({[key]:true})
     const at=b[axis]
     assert.ok((at-p)*s*sign>1.18)
     for(let j=0;j<22;j++)walk({})
     assert.ok(Math.abs(b[axis]-at)<.25)
     assert.equal(Math.hypot(b.vx,b.vz),0)
     for(let j=0;j<160;j++)walk({[key]:true,ShiftLeft:true})
     assert.equal(Math.hypot(b.vx,b.vz),0)
   }
   const b=actor(kit());b.z=3.5*side(i)
   for(let j=0;j<60;j++)move(b,i,{}, {KeyD:true,KeyS:true},true,step)
   assert.ok(Math.abs(Math.hypot(b.vx,b.vz)-4.3)<.01)
 }
})
test('2.2 · outside the old strike radius and off the blue mark, still reach the real shuttle',()=>{
 const m=lesson()
 until(m,()=>m.eta<.17)
 const c=m.plan.c
 m.p.x=c.x+1.08;m.p.z=c.z+.43
 assert.ok(!inReach(m.p,c,0,false))
 assert.ok(inReach(m.p,c,0))
 const actual=contactNow(m)
 assert.deepEqual(actual,m.flight.at(actual.t))
 const feet=[m.p.x,m.p.z]
 m.request('long')
 until(m,()=>m.rally===2)
 assert.deepEqual([m.p.x,m.p.z],feet)
 assert.equal(m.stats.hits,1)
 assert.ok(!m.flight.net)
 assert.equal(m.p.work.metres,0)
})
test('2.2 · 100 ms input buffer is single-use and never survives the next point',()=>{
 const m=lesson()
 until(m,()=>m.eta<.49,()=>{m.keys=footwork(m)})
 m.keys={};m.request('long');m.request('long')
 m.tick()
 assert.equal(m.decision,null)
 assert.equal(m.requests.length,1)
 until(m,()=>m.rally===2)
 assert.equal(m.stats.hits,1)
 assert.equal(m.requests.length,0)
 const waiting=lesson();until(waiting,()=>waiting.eta<.465)
 waiting.request('long');waiting.point(1);waiting.next()
 assert.equal(waiting.requests.length,0)
 const early=lesson();early.request('long');early.tick()
 assert.equal(early.requests.length,0)
})
test('2.2 · late rescue samples the current trajectory, never a point in the past',()=>{
 const m=lesson()
 receive(m)
 until(m,()=>m.eta<-.085)
 const now=m.air,f=m.flight
 assert.ok(m.press('touch'))
 assert.ok(m.plan.c.t>now)
 assert.deepEqual(m.plan.c,f.at(m.plan.c.t))
 until(m,()=>m.rally===2)
 const expired=lesson()
 until(expired,()=>expired.eta<-.15)
 assert.equal(expired.press('touch'),false)
})
test('2.2 · rebind rejects reserved controls, swaps duplicate keys and both mouse buttons, restores prompts',()=>{
 const o={binds:{}}
 for(const key of ['KeyA','KeyW','KeyS','KeyD','KeyP','KeyU','KeyH','KeyV','Enter','Escape','Mouse1','ShiftLeft']){
   assert.equal(rebind(o,'KeyE',key).ok,false)
 }
 assert.deepEqual(o.binds,{})
 assert.equal(rebind(o,'Mouse0','Mouse2').swap,'Mouse2')
 assert.equal(rebind(o,'KeyR','KeyE').swap,'KeyE')
 rebind(o,'KeyG','KeyT');rebind(o,'KeyE','Digit4')
 const saved={binds:restoreBindings(JSON.parse(JSON.stringify(o.binds)))}
 assert.equal(actionFor(saved,'KeyG'),undefined)
 assert.equal(actionFor(saved,'KeyT'),'focus')
 assert.equal(actionFor(saved,'Mouse2'),'long')
 assert.equal(actionFor(saved,'Mouse0'),'touch')
 assert.equal(actionFor(saved,'Digit4'),'jump')
 assert.equal(actionFor(saved,'KeyE'),'drive')
 assert.equal(lessonKeys(saved)[3],'4 · 跳杀')
 assert.equal(lessonKeys(saved)[2],'E · 平抽')
 const labels=Object.keys(slots).map(id=>label(saved,id))
 assert.equal(new Set(labels).size,labels.length)
 assert.ok(controlsHelp(saved,(a,b)=>a+b,()=>'' ).includes('<kbd>T</kbd>'))
 assert.ok(keyPanel(saved,'','',()=>'',()=>'').includes('右键　强势线路'))
 for(const [normal,special] of [['long','rush'],['touch','veil'],['drive','drive']]){
   assert.equal(combo(normal,false),normal);assert.equal(combo(normal,true),special)
 }
})
test('2.2 · focus is spent once at impact, no spend on a whiff or serve, variable charge per return',()=>{
 for(const special of ['rush','veil']){
   const m=lesson()
   m.p.focus=100;m.p.player=2
   receive(m)
   m.request(special);m.request('touch');m.tick()
   assert.equal(m.p.focus,100);assert.equal(m.decision.special,special)
   assert.equal(m.slow,0)
   until(m,()=>m.rally===2)
   assert.equal(m.special,special);assert.equal(m.p.focus,0)
   assert.equal(m.events.at(-1).kind,special==='rush'?'smash':'drop')
   assert.equal(m.slow,slowTicks)
   const time=m.time,frame=m.frame
   for(let j=0;j<slowTicks;j++)m.tick()
   assert.equal(m.slow,0);assert.equal(m.frame-frame,slowTicks/slowFactor)
   assert.ok(Math.abs(m.time-time-step*slowTicks/slowFactor)<1e-8)
   const elapsed=m.defense?3:1;for(let j=0;j<elapsed;j++)m.tick()
   assert.equal(m.frame-frame,slowTicks/slowFactor+1)
   const miss=lesson();miss.p.focus=100
   until(miss,()=>miss.eta<.18);miss.request(special)
   until(miss,()=>miss.failed)
   assert.equal(miss.p.focus,100);assert.equal(miss.slow,0)
   const s=new Match({first:0})
   assert.equal(s.p.focus,0);s.p.focus=100
   assert.ok(!s.press(special))
   assert.equal(s.p.focus,100)
   for(let j=0;j<4;j++){
     const n=lesson();n.p.focus=j*25;receive(n)
     assert.ok(n.press(special))
     until(n,()=>n.rally===2)
     assert.ok(n.p.focus>j*25&&n.p.focus<=100)
     assert.equal(n.p.focus,j*25+n.p.quality.gain)
     assert.equal(n.special,null);assert.equal(n.slow,0)
     assert.equal(n.events.at(-1).kind,special==='rush'?'clear':'drop')
   }
 }
})
test('2.2 · both network seats charge and trigger identical slow time, a rollback restores the meter',()=>{
 for(const i of [0,1]){
   const m=new Match({online:true,first:1-i,seed:111})
   m.actors[i].focus=100;m.ready()
   m.press('long',0,1-i)
   until(m,()=>m.state==='flight')
   until(m,()=>m.eta<.215,()=>{m.inputs[i]=footwork(m,i)})
   m.inputs[i]={}
   m.request('rush',0,i)
   until(m,()=>m.rally===2)
   const views=[0,1].map(j=>new Remote(()=>{}))
   for(const [j,r] of views.entries()){
      r.apply(JSON.parse(JSON.stringify(perspective(m,j,true))))
      assert.equal(r.special,'rush')
      assert.equal(r.slow,slowTicks)
      assert.equal(r.actors[i^j].focus,0)
      assert.equal(r.hitter,i^j)
      const air=r.air
      r.advance(.025)
      assert.ok(Math.abs(r.air-air-.025/slowFactor)<.0001)
   }
   assert.ok(Math.abs(views[0].ball.x+views[1].ball.x)<1e-7)
   m.rollback()
   assert.equal(m.slow,0);assert.equal(m.special,null)
   assert.equal(m.actors[i].focus,100)
 }
})
test('2.2 · mouse axes follow local court on both ends for long, short and attack',()=>{
 for(const i of [0,1])for(const kind of ['long','touch','attack']){
   const a=target(kind,{x:-.74,y:-.74},i),b=target(kind,{x:.74,y:.74},i)
   assert.ok(a.x*side(i)<0&&b.x*side(i)>0)
   assert.ok(Math.abs(a.z)>Math.abs(b.z))
   assert.ok(a.z*side(i)<0&&b.z*side(i)<0)
 }
})

test('2.2 · feedback distinguishes the winner, the player at fault and other rules',()=>{
 assert.equal(pointReason('未能到位',0),'对手未能到位')
 assert.equal(pointReason('出界',1),'我方出界')
 assert.equal(pointReason('界内落地',1),'对手击球落在界内')
 assert.equal(pointReason('下网　·　交换场区',0),'对手下网　·　交换场区')
 assert.equal(pointReason('达成 · 3/4',1),'达成 · 3/4')
})
test('2.2 · the special shots keep physics, predicted aims and distinct shot shapes',()=>{
 function shot(action){
   const m=lesson()
   m.p.player=2;m.p.focus=100
   receive(m)
   m.aim={x:-.58,y:.06}
   assert.ok(m.press(action))
   const prediction=m.aimFor(m.decision.action)
   until(m,()=>m.rally===2)
   assert.equal(m.flight.net,false)
   assert.ok(Math.hypot(m.flight.target.x-prediction.x,m.flight.target.z-prediction.z)<.12)
   assert.ok(m.flight.ny>1.55)
   return m.flight
 }
 const hard=shot('rush'),soft=shot('veil')
 assert.ok(hard.speed>shot('attack').speed)
 assert.ok(Math.abs(soft.target.z)<Math.abs(shot('touch').target.z))
 assert.ok(hard.speed>soft.speed*2)
})

test('2.2 · prediction stars can win the match without changing who scored the last point',()=>{
 const m=new Match({online:true,mode:'predict',first:0})
 m.fmt.stars=[1,0]
 for(const w of [1,1,1,0,0,1]){
   m.point(w,'下网')
   if(!m.result.final)m.next()
 }
 assert.equal(m.result.w,0)
 assert.equal(m.log.at(-1).w,1)
 for(const i of [0,1]){
   const r=perspective(m,i).result
   assert.equal(r.pointWinner,1-i)
   assert.equal(pointReason(r.reason,r.pointWinner),i?'对手下网':'我方下网')
 }
})
