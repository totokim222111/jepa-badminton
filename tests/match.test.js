import {footwork} from './footwork.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {fly,step,height} from '../src/flight.js'
import {won,Match} from '../src/game.js'
import {Replay} from '../src/replay.js'
function rng(seed){return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)}
function tick(m,done,limit=15){
 for(let n=0;n<limit/step&&!done();n++)m.tick()
 assert.ok(done(),'timeout: '+m.state)
}
test('court, cap and deuce',()=>{
 assert.equal(height(0),1.524);assert.equal(height(-3.05),1.55)
 for(const goal of [5,11,21]){
   assert.ok(won(goal,goal-2,goal))
   assert.ok(!won(goal,goal-1,goal))
   assert.ok(!won(goal-1,goal-3,goal))
   const cap=goal===5?9:goal+9
   assert.ok(won(cap,cap-1,goal));assert.ok(!won(cap-1,cap-2,goal))
 }
})
test('service box follows server parity, serves across the diagonal',()=>{
 for(const server of [0,1])for(const odd of [0,1])for(const s of ['touch','long']){
   const m=new Match({},()=>{},rng(1147))
   m.server=server;m.score[server]=odd;m.ready()
   assert.equal(Math.sign(m.p.x),odd?-1:1)
   assert.equal(Math.sign(m.a.x),odd?1:-1)
   if(!server)m.press(s)
   tick(m,()=>!!m.flight)
   const f=m.flight
   assert.ok(f.frames[0].x*f.target.x<0&&!f.net)
   assert.ok(Math.abs(f.target.z)>=1.98&&Math.abs(f.target.z)<6.7)
   assert.ok(f.frames[0].y<=1.15)
 }
})
test('7000 shots: numerically stable even at the drag asymptote',()=>{
 const r=rng(908)
 for(let i=0;i<7000;i++){
   const kind=['lift','clear','drop','net','smash','drive'][i%6]
   const high=kind==='clear'||kind==='smash'
   const a={x:r()*5.3-2.65,z:.26+r()*6.44,y:high?1.94+r()*.85:.35+r()*1.6}
   const b={x:r()*5.3-2.65,z:-.4-r()*6.35}
   const f=fly(a,b,kind,r()*.82+.18)
   assert.ok(f.end>.01&&f.end<5)
   assert.ok(f.frames.every((v,j)=>isFinite(v.y)&&(!j||v.t>f.frames[j-1].t)))
   const end=f.at(f.end)
   if(f.net)assert.ok(Math.abs(end.z)<1e-6)
   else {assert.ok(Math.abs(end.y-.022)<.012);assert.ok(Math.abs(end.z-f.target.z)<1e-6)}
 }
})
test('smash is lower and faster, drag reduces horizontal speed',()=>{
 const a={x:0,z:4.2,y:2.7},b={x:1.7,z:-5.1}
 const f=fly(a,b,'smash'),c=fly(a,b,'clear')
 assert.ok(f.speed>c.speed&&f.end<c.end&&!f.net)
 assert.ok(Math.abs(f.at(f.end).vz)<Math.abs(f.at(0).vz)*.5)
})
test('no response, manual footwork, repeated scoring and real match termination',()=>{
 const m=new Match({assist:false},()=>{},rng(97))
 m.press('long');m.keys.KeyA=true
 tick(m,()=>m.state==='flight');const x=m.p.x
 tick(m,()=>m.air>=.3);assert.ok(m.p.x<x-.36)
 m.keys={}
 tick(m,()=>m.state==='point')
 assert.equal(m.score[0]+m.score[1],1)
})
test('training: charged impact and non-destructive replay',()=>{
 const film=new Replay()
 const m=new Match({level:0,mode:'drill'},()=>{},rng(41))
 tick(m,()=>{m.keys=footwork(m);return m.incoming&&m.eta<=.177})
 assert.ok(m.press('attack',1));assert.ok(!m.press('long'))
 for(let i=0;i<53;i++){m.tick();film.capture(m)}
 assert.equal(m.stats.smash,1)
 const before=JSON.stringify([m.score,m.p,m.a,m.time])
 film.play()
 while(!film.ended)film.step(.016,()=>{})
 assert.equal(before,JSON.stringify([m.score,m.p,m.a,m.time]))
})
test('play out complete seeded matches from love all, without score overrides',t=>{
 const data=[]
 for(let level=0;level<3;level++){
  for(let trial=0;trial<4;trial++){
   const r=rng(50+level+trial*400)
   let points=0,strokes=0
   const m=new Match({level,goal:5},e=>{if(e==='point')points++;if(e==='hit')strokes++},r)
   for(let n=0;n<190000&&m.state!=='over';n++){
     m.keys=footwork(m)
     if(m.state==='ready'&&!m.server||m.incoming&&!m.decision&&m.eta<=.182){
       m.aim=m.state==='ready'?{x:-m.side*.37,y:0}:{x:(m.a.x>0?-1:1)*.68,y:r()-.56}
       m.press(r()<.33?'long':r()<.56?'attack':'touch')
     }
     m.tick()
     assert.ok(Number.isFinite(m.ball.y))
   }
   assert.equal(m.state,'over')
   assert.equal(points,m.score[0]+m.score[1])
   assert.ok(strokes>=points)
   assert.equal(m.result.final,true)
   data.push({level,score:m.score,strokes})
  }
 }
 t.diagnostic(JSON.stringify(data))
})
