import test from 'node:test'
import assert from 'node:assert/strict'
import {Match,kit,inReach,contactNow,side} from '../src/game.js'
import {team,canIntercept} from '../src/doubles.js'
import {fault,target} from '../src/tactics.js'
import {perspective,Remote,eventFor,protocol} from '../src/sync.js'
import {stickVector,spot} from '../src/mobile.js'
import {Replay} from '../src/replay.js'
import {Lobby} from '../room.mjs'

function until(m,p,n=3000){
 while(n-->0&&!p())m.tick()
 assert.ok(p(),m.state+' / '+m.rally)
}
const pair=()=>new Match({mode:'doubles',online:true,first:0,seed:13})
test('Doubles service follows the serving score and preserves the other pair’s courts',()=>{
 const m=pair()
 for(const [server,receiver,w] of [[0,1,0],[0,3,1],[3,0,1],[3,2,0],[2,3,1],[1,0,0],[0,1,0]]){
   assert.equal(m.server,server)
   assert.equal(m.receiver,receiver)
   assert.equal(Math.sign(m.actors[server].x),-Math.sign(m.actors[receiver].x))
   assert.equal(Math.sign(m.actors[server].x)*side(server),m.score[team(server)]%2?-1:1)
   assert.ok(m.point(w,'测试'))
   assert.ok(!m.point(w,'重复'))
   m.next()
 }
})
test('Doubles lines include the alley on rallies and exclude the rear strip on serve',()=>{
 for(const i of [0,1,2,3]){
   const s=side(i),p={x:-s*3.05,z:-s*6.52}
   assert.equal(fault(p,i,false,1,true),'')
   assert.equal(fault(p,i,false,1),'出界')
   assert.equal(fault(p,i,true,1,true),'发球过长')
   assert.equal(fault({...p,z:-s*5.973},i,true,1,true),'')
   assert.equal(fault({...p,z:-s*1.94},i,true,1,true),'发球过短')
   assert.equal(fault({...p,z:-s*3},i,true,-1,true),'发球错区')
 }
})
test('Only diagonal receiver returns the serve, a reachable later ball can be intercepted once',()=>{
 const m=pair()
 assert.equal(m.press('long',0,2),false)
 m.press('long')
 until(m,()=>m.state==='flight')
 m.inputs.forEach(k=>k.auto=true)
 until(m,()=>m.eta<.19)
 Object.assign(m.actors[3],{x:m.a.x,z:m.a.z})
 assert.equal(canIntercept(m,3),false)
 m.request('long',0,3)
 assert.equal(m.requests.length,0)
 m.press('long',0,1)
 until(m,()=>m.rally===2)
 until(m,()=>m.eta<.18)
 const j=m.turn,i=j^2
 Object.assign(m.actors[i],{x:m.plan.x,z:m.plan.z})
 assert.ok(canIntercept(m,i))
 m.request('attack',0,i)
 m.request('long',0,j)
 assert.equal(m.requests.length,1)
 assert.equal(m.turn,i)
 until(m,()=>m.rally===3)
 assert.equal(m.hitter,i)
 assert.equal(m.totals[i].hits,1)
 assert.equal(m.totals[j].hits,0)
})
test('All four players can serve, score and spend energy without double contact or double counting',()=>{
 const servers=new Set(),players=new Set()
 for(let n=1;n<=12;n++){
   const m=new Match({mode:'doubles',bots:true,first:n%2,level:n%3,seed:47*n})
   until(m,()=>m.state==='over',150000)
   assert.equal(m.actors.length,4)
   assert.equal(m.round,m.score[0]+m.score[1])
   assert.ok(m.log.every(e=>e.w===0||e.w===1))
   assert.ok(m.actors.every(b=>b.energy>=0&&b.energy<=1&&b.focus>=0&&b.focus<=100))
   let prev
   for(const e of m.events){
     if(e.kind==='serve')servers.add(e.i)
     else players.add(e.i)
     if(prev?.attempt===e.attempt)assert.notEqual(team(prev.i),team(e.i))
     prev=e
   }
 }
 assert.equal(servers.size,4);assert.equal(players.size,4)
})
test('Four perspectives preserve partner identity, score, service, replay, and individual recovery',()=>{
 const m=pair()
 m.point(1,'test');m.next()
 assert.equal(m.server,3)
 m.press('long',0,3)
 const film=new Replay()
 until(m,()=>m.state==='flight');film.capture(m)
 assert.equal(film.clip()[0].actors.length,4)
 const prev=m.actors[2].x
 for(let i=0;i<4;i++){
   const r=new Remote(()=>{})
   const q=perspective(m,i,true)
   r.apply(q)
   assert.equal(r.server,3^i)
   assert.equal(r.p.x,m.actors[i].x*side(i))
   assert.equal(r.actors[2].z,m.actors[2^i].z*side(i))
   assert.equal(r.incoming,m.turn===i)
   assert.ok(!('work' in q.actors[2]))
   assert.equal(r.score[0],team(i))
   r.advance(.065)
   r.actors.forEach((b,k)=>assert.ok(b.z*side(k)>0))
   assert.equal(r.flight.target.x,m.flight.target.x*side(i))
 }
 m.actors[2].x+=.1
 assert.equal(film.clip()[0].actors[2].x,prev)
 until(m,()=>m.state==='point')
 for(let i=0;i<4;i++){
   const q=perspective(m,i)
   const p=eventFor(['point',m.result],i)[1]
   assert.equal(p.win,team(i)===m.result.w)
   assert.equal(q.result.win,p.win)
   assert.equal(q.result.recovered[0],m.result.recovered[i])
 }
})
test('Touch vectors have a dead zone, cover corners and stay in the active service box',()=>{
 assert.deepEqual(stickVector(.07,.02),{x:0,y:0})
 for(const x of [-1,0,1])for(const y of [-1,0,1])for(const pairs of [true,false]){
   const v=stickVector(2*x,2*y),a=spot(v,pairs)
   assert.ok(Math.hypot(v.x,v.y)<=1+1e-9)
   assert.ok(Math.abs(x-a.x)<1e-6&&Math.abs(y-a.y)<1e-6)
   for(let i=0;i<4;i++)for(const parity of [-1,1]){
     for(const action of ['touch','long','attack']){
       const p=target(action,a,i,true,parity)
       assert.equal(fault(p,i,true,parity,pairs),'')
       assert.equal(fault(target(action,a,i),i,false,parity,pairs),'')
     }
   }
 }
})
test('Auto runs only when enabled, yields to manual input and never swings on its own',()=>{
 for(const mode of ['single','doubles']){
   const m=new Match({mode,seed:53,first:1,online:true})
   m.press('long',0,1)
   until(m,()=>m.incoming)
   const x=m.p.x
   m.keys={auto:true,mx:-1}
   for(let i=0;i<32;i++)m.tick()
   assert.ok(m.p.x<x-.25)
   m.keys={auto:true}
   until(m,()=>m.eta<.15)
   assert.ok(inReach(m.p,contactNow(m),0))
   until(m,()=>m.state==='point')
   assert.equal(m.stats.hits,0)
   assert.equal(m.score[1],1)
 }
})

function room(){
 const l=new Lobby(),users=[]
 let now=100,code
 function attach(op,data){
   const c={send:p=>{if(p.op!=='room')c[p.op]=p}}
   l.receive(c,{op,version:protocol,code,mode:'doubles',...data},now)
   if(c.room)users[c.i]=c
   return c
 }
 const host=attach('create'),r=host.room
 code=r.code;r.first=0
 function send(i,op,p={}){
   l.receive(users[i],{op,game:r.game,revision:r.revision,attempt:r.m?.attempt,seq:r.seats[i].seq+1,rally:r.m?.rally,...p},now)
 }
 function step(dt){
   now+=dt
   for(const c of users)if(c?.room&&r.seats[c.i]?.live)send(c.i,'heart')
   l.tick(now)
 }
 function ready(){
   for(const c of users)if(c?.room)send(c.i,'ready',{ready:true,kit:kit(c.i)})
   step(3000);assert.equal(r.status,'play')
 }
 return {r,users,send,attach,step,ready,now:()=>now}
}
test('Four-client room rejects wrong seat, reconnects, rolls back, settles by team and rematches',()=>{
 const {r,users,send,attach,step,ready,now}=room()
 for(let i=1;i<4;i++)assert.equal(attach('join').i,i)
 assert.ok(attach('join').error)
 send(0,'mode',{mode:'standard'});assert.equal(r.mode,'doubles')
 ready()
 send(2,'hit',{action:'touch'});assert.equal(r.invalid.at(-1).why,'seat')
 send(0,'hit',{action:'long'})
 step(260)
 assert.equal(r.m.rally,1)
 for(const c of users){
   const q=c.frame.state
   assert.equal(q.hitter,c.i)
   assert.equal(q.actors.length,4)
   assert.equal(q.receiver,c.i^1)
 }
 const token=users[2].seat.token
 r.disconnect(2,now());assert.equal(r.status,'frozen')
 assert.equal(r.m.rally,0)
 assert.equal(attach('resume',{token}).i,2)
 step(3000)
 assert.equal(r.status,'play')
 send(3,'control',{keys:{fine:true}})
 assert.equal(r.m.inputs[3].fine,true)
 send(3,'control',{keys:{mx:999,mz:-111,auto:true,fine:true}})
 assert.ok(!r.m.inputs[3].fine)
 assert.equal(r.m.inputs[3].mx,1);assert.equal(r.m.inputs[3].mz,-1)
 send(3,'leave')
 assert.equal(r.final.w,0)
 for(const c of users)send(c.i,'again',{yes:true})
 assert.equal(r.status,'lobby')
})
test('Two friends can join the same side, add AI, remove AI and finish by disconnect',()=>{
 const {r,send,attach,step,ready,now}=room()
 assert.equal(attach('join',{partner:true}).i,2)
 send(0,'fill');assert.ok(r.seats[1].bot&&r.seats[3].bot)
 send(0,'fill');assert.ok(r.seats.every(s=>!s.bot))
 send(0,'fill');ready()
 for(let i=0;i<13;i++)step(500)
 assert.equal(r.status,'play')
 assert.ok(r.m.bot(1)&&r.m.bot(3))
 r.disconnect(2,now());step(30001)
 assert.equal(r.final.w,1)
})
