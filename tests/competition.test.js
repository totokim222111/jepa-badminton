import test from 'node:test'
import assert from 'node:assert/strict'
import {Match,kit,attributes,stroke,hand,legalKit,move,cost,redirect,won,actor,target,side} from '../src/game.js'
import {newFormat,zone,line,duelOver,predictWinner,recordHit,settle,bestOf} from '../src/formats.js'
import {validSkin,acquire} from '../src/interface.js'
import {step,height} from '../src/flight.js'
import {perspective,Remote} from '../src/sync.js'
const eq=assert.deepEqual, ok=assert.ok, near=(a,b)=>ok(Math.abs(a-b)<1e-7,a+' != '+b)
const std=(more={})=>new Match({mode:'standard',online:true,first:0,seed:1042,...more})
function advance(m,f,n=3000){
 for(let j=0;j<n&&!f();j++)m.tick()
 ok(f(),'stuck '+m.state+' '+m.round)
}
function score(m,i){m.point(i,'界内落地');m.next()}
test('F01-01..09 · 285 reachable, 42 terminal, deuce at either end',()=>{
 const seen=new Set(),end=new Set()
 function visit(a,b){
  const k=a+','+b
  if(seen.has(k))return
  seen.add(k);ok(Math.max(a,b)<=21);ok(a!==21||b!==21)
  if(won(a,b)||won(b,a)){end.add(k);return}
  visit(a+1,b);visit(a,b+1)
 }
 visit(0,0);eq([seen.size,end.size],[285,42])
 for(const [g,c] of [[5,9],[11,20],[15,21],[21,30]]){ok(won(c,c-1,g));ok(!won(c-1,c-2,g))}
 const m=std()
 for(const [i,x] of [[0,-1],[0,1],[1,-1]]){score(m,i);eq(m.server,i);eq(m.side,x)}
 for(const [p,seq,z] of [[[14,13],'0',[15,13]],[[14,14],'00',[16,14]],[[14,14],'0100',[17,15]],[[19,19],'11',[19,21]],[[20,20],'0',[21,20]],[[20,20],'1',[20,21]]]){
  const b=std();b.score=p
  for(let j=0;j<seq.length;j++){
   ok(b.point(+seq[j]));eq(b.result.gameOver,j===seq.length-1);ok(!b.point(1))
   if(j<seq.length-1)b.next()
  }
  eq(b.score,z);eq(b.history,[z])
 }
 for(const [net,out,w] of [[true,false,1],[false,true,1],[false,false,0]]){
  const b=std();b.flight={net,target:{x:out?3:1,z:-4}};b.point();eq(b.result.w,w)
 }
})
test('F02-01 F10-01 F20-04/05 · deterministic across draw cadence, no cosmetic or hidden effects',()=>{
 function run(skin,hz){
   const m=std({level:1,bots:true,kits:[kit(2,1,2,skin),kit(1,0,3,2-skin)]})
   let debt=0
   for(let n=0;m.state!=='over'&&n<100000;n++){
    debt+=1/hz
    while(debt>=step){m.tick();debt-=step}

   }
   eq(m.state,'over');return [m.log,m.events]
 }
 eq(run(0,30),run(1,60));eq(run(1,60),run(2,90))
 const a=std({online:false}),b=std({online:false})
 a.press('long');b.press('long')
 for(let i=0;i<280;i++){a.aim={x:1,y:1};b.aim={x:-1,y:-1};a.tick();b.tick();eq(a.a,b.a)}
 for(let i=0;i<3;i++){const m=std({level:i});eq(m.window,.4);eq(m.speed,1)}
})
test('F02-02 F18-02..09 F19-03..08 · committed points, recovery, ends and two racket slots',()=>{
 const m=std()
 m.score=[14,13];m.p.energy=.4;m.a.energy=.87;m.point(0);ok(!m.point(0));eq(m.games,[1,0]);near(m.p.energy,.8328212259335213);near(m.a.energy,1)
 eq(m.pointTime,20);m.confirmBreak(0);m.tick();eq(m.state,'point')
 m.confirmBreak(1);m.tick();eq(m.server,0);eq(m.side,1);eq(m.score,[0,0]);eq(m.ends,1)
 for(let i=0;i<5;i++){m.point(0);ok(!m.point(0));m.next()}
 eq(m.log.filter(x=>x.set===2).length,5)
 m.score=[12,14];score(m,1);eq(m.games,[1,1]);eq(m.ends,0);eq(m.server,1)
 m.score=[7,7];m.p.energy=.43;ok(!m.swap(0));m.point(0);eq(m.ends,1);near(m.p.energy,.517730534142402)
 m.swap(0);m.swap(0);m.swap(1)
 eq(m.p.main,0);eq(m.a.main,0);eq(perspective(m,0).switches,[false])
 m.next();eq(m.a.main,1);eq(m.a.swaps,0);eq(m.p.swaps,1)
 m.point(1);eq(m.ends,1);ok(!m.swap(1));m.elapsed=3;ok(!m.swap(0));m.next()
 m.score=[20,20];score(m,0);eq(m.games,[2,1]);eq(m.state,'over')
 const z=std();for(let j=0;j<2;j++){z.score=[0,14];z.point(1);if(!j){z.swap(1);for(let k=0;k<2881;k++)z.tick();eq(z.a.swaps,1);eq(z.a.main,1)}else z.next()}
 eq(z.state,'over');eq(z.games,[0,2]);eq(z.server,1);eq(z.history.length,2)
})
test('F14-04..07 F15-01..09 F17-01..05 · height, reach, grip and special shot boundary table',()=>{
 const ball=(y,z=3,x=0)=>({x,y,z})
 const list=(action,a)=>a.map(y=>stroke(action,ball(y)))
 eq(list('long',[1.799,1.8]),['lift','clear'])
 eq(list('touch',[1.58,1.581]),['block','drop'])
 for(const k of ['attack','drive'])eq(list(k,[.829,.83,1.939,1.94]),['lift','drive','drive','smash'])
 for(const x of [0,2.4])for(const s of [1,-1]){
   eq(stroke('attack',ball(height(x)+.099,s,x)),'drive')
   eq(stroke('attack',ball(height(x)+.1,s,x)),'kill')
   eq(stroke('attack',ball(2.3,1.4*s,x)),'kill')
   eq(stroke('attack',ball(2.301,1.4*s,x)),'smash')
   eq(stroke('attack',ball(2.1,1.401*s,x)),'smash')
   eq(hand(.25*s,1,true),false);eq(hand(.251*s,1,true),s<0)
 }
 const jump=(y,z,ctx)=>stroke('jump',ball(y,z),{energy:25,eta:.18,...ctx})
 eq(jump(2.35,1.41),'jump')
 for(const args of [[2.349,1.41],[2.35,1.4],[2.35,1.41,{eta:.179}],[2.35,1.41,{energy:24}],[2.35,1.41,{fit:false}]])eq(jump(...args),'smash')
 const dive=(y,k)=>stroke('dive',ball(y),{eta:.18,energy:30,forward:true,depth:2,d:1.75,...k})
 for(const y of [.12,.65])eq(dive(y),'dive')
 for(const y of [.119,.651])eq(dive(y),null)
 for(const k of [{eta:.179},{energy:29},{depth:1.99},{forward:false},{d:1.751}])eq(dive(.4,k),null)
 eq(dive(.4,{d:1.31}),'block')
})
test('F16-01..07 F17-06/07 · sprint debit / no passive recharge / conservation',()=>{
 const b=actor(kit());b.z=3;b.energy=.8
 for(let i=0;i<288;i++)move(b,0,{}, {KeyD:true,ShiftLeft:true},false,step)
 near(b.work.metres,3.19)
 ok(b.work.travel>4&&b.work.travel<4.38);near(b.energy,.8-b.work.travel/100)
 const stopped=b.energy
 for(let i=0;i<60;i++)move(b,0,{x:b.x,z:b.z},{},true,step)
 near(b.energy,stopped)
 eq(['serve','net','block','lift','drop','clear','drive','kill','smash','jump','dive'].map(k=>cost[k]),[1,1.2,1.5,2.5,2.1,3.3,3.6,5.5,9,14,18])
 const m=std();m.p.energy=.78;m.point(0);near(m.p.energy,.85);m.point(0);near(m.p.energy,.85)
 for(const action of ['jump','dive','drive']){
  const m=std();m.state='flight';m.hitter=1;m.flight={end:1,frames:[],target:{z:-3},at:()=>({})}
  const c={x:m.p.x,y:action==='jump'?2.6:action==='dive'?.42:1.12,z:m.p.z-(action==='dive'?1.5:.5),t:.194}
  m.plan={c,x:m.p.x,z:m.p.z};ok(m.press(action,+(action==='drive')))
  const e=(action==='drive'?.944:action==='jump'?.86:.82);near(m.p.energy,e)
  m.p.x+=2;m.resolve(0);ok(m.failed);near(m.p.energy,e)
  if(action==='dive'){near(m.p.cool,.194+.12+.9)}
  m.rollback();near(m.p.energy,1);eq(m.state,'ready')
 }
})
test('F19-01/02 F10-04 F13-01/02 · paid sample does not alter kit',()=>{
 for(let p=0;p<4;p++)for(let r=0;r<4;r++){
   ok(legalKit(kit(p,r,(r+1)%4)));ok(!legalKit(kit(p,r,r)))
   for(const k in cost){
     const a=attributes(kit(p,r,0,0),k)
     eq(a,attributes(kit(p,r,0,1),k))
     ok(a.speed>=.96&&a.speed<=1.04);ok(a.spread>=.92&&a.spread<=1.08)
   }
 }
 const rec={items:[]};ok(!validSkin(1,rec));acquire(1,rec);acquire(1,rec);eq(rec.items,[1]);ok(!acquire(3,rec));ok(!validSkin(3,rec))
})
test('F23-01..04 · one late cut; no late input leak or duplicate debit',()=>{
 for(const t of [.081,.080,.079]){
  const d={kind:'drive',lane:0,aim:{x:0,y:0}},b={energy:.97}
  redirect(d,{x:1,y:0},t,b,true)
  eq(d.aim.x,t>.08?1:0)
  redirect(d,{x:-1,y:0},t,b,true)
  near(b.energy,t>.08?.95:.97);ok(d.aim.x>=0)
 }
})


test('F14-02/03 F23-04 · one input per tick, priorities and stale action isolation',()=>{
 const b=std()
 b.request('long');b.request('touch');b.request('touch');b.tick()
 eq(b.decision.action,'touch');near(b.p.energy,.99)
 const m=std();m.state='flight';m.hitter=1;m.flight={end:1,frames:[],target:{z:-3},at:()=>({})}
 m.plan={c:{x:m.p.x,y:2.51,z:m.p.z-.45,t:.203},x:m.p.x,z:m.p.z}
 for(const k of ['long','touch','attack','drive','jump','dive'])m.request(k)
 m.flush();eq(m.decision.kind,'jump');near(m.p.energy,.86)
 m.request('attack');m.flush();eq(m.decision.kind,'jump');near(m.p.energy,.86)
})
test('F14..17 · actual stamina, recovery and late lockout at both seats',()=>{
 for(const i of [0,1])for(const [action,kind,y,d,z,energy,remain] of [
  ['attack','kill',2,.52,1.2,40,34.5],['attack','smash',2,.52,2,40,31],['jump','jump',2.35,.63,2,25,11],
  ['dive','dive',.12,1.75,1,30,12],['dive','dive',.65,1.75,1,30,12],
  ['drive','drive',1.38,.7,2,0,0],['dive','block',.53,1,2,28,26.5]
 ]){
   const m=std(),s=side(i),b=m.actors[i]
   b.energy=energy/100;b.x=0;b.z=(z+d)*s
   m.hitter=1-i;m.state='flight';m.flight={end:1,frames:[],target:{z:-3},at:()=>({})}
   m.plan={c:{x:0,y,z:z*s,t:.18},x:b.x,z:b.z}
   ok(m.press(action,0,i));eq(m.decision.kind,kind);near(b.energy*100,remain)
   const shot=b.shot
   eq(perspective(m,i).actors[0].shot.kind,kind);eq(perspective(m,1-i).actors[1].shot.back,shot.back)
   if(kind==='dive'){
     m.decision=null;m.plan.c.y=1;b.cool=.001;ok(!m.press('long',0,i))
     b.cool=0;ok(m.press('long',0,i))
   }
 }
 const m=std();m.score=[14,12];m.p.energy=.4;m.a.energy=.87;m.point(0)
 near(m.result.recovered[0],.4928212259335213);near(m.result.recovered[1],.94);near(m.p.energy,.8328212259335213);near(m.a.energy,1)
})
test('F01 · both perspectives preserve final games, point events and timeout immunity',()=>{
 for(const [games,score,order,expected] of [[[0,1],[14,14],'0100',[1,1]],[[0,1],[19,19],'11',[0,2]],[[1,1],[20,20],'0',[2,1]],[[0,0],[20,20],'1',[0,1]]]){
   const m=std();m.games=games;m.score=score
   for(const v of order){
     m.point(Number(v));ok(!m.press('long',0,1));ok(!m.point(1))
     eq(perspective(m,0).score,perspective(m,1).score.reverse())
     if(!m.result.gameOver)m.next()
   }
   eq(m.games,expected);eq(m.result.final,expected.includes(2))
 }
})
