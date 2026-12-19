import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Scene,Vector3} from 'three'
import {motionCost,profiles,tired,fitness,stretchCost,recover,cost} from '../src/endurance.js'
import {actor,attributes,kit,Match,move} from '../src/game.js'
import {step} from '../src/flight.js'
import {eventFor,perspective,review,Remote} from '../src/sync.js'
import {artIndex,catalog,demos} from '../src/atelier.js'
import {makeImpact} from '../src/impact.js'
import {createRival} from '../src/rival.js'
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' vs '+b)
const race=(p={})=>new Match({seed:236,first:0,mode:'single',level:1,goal:5,...p})

test('21A · identical metres, speed and heading versus sprint, reversal and slow stop',()=>{
 const run=(sign=1,sprint=false,wait=0,n=50)=>{
  const b=actor(kit())
  for(let i=0;i<n;i++)motionCost(b,.04,0,.01,sprint)
  for(let i=0;i<wait;i++)motionCost(b,0,0,.01,sprint)
  for(let i=0;i<n;i++)motionCost(b,.04*sign,0,.01,sprint)
  return b.work
 }
 const base=run(),turn=run(-1),dash=run(1,true)
 near(base.metres,4);near(turn.travel,base.travel);near(run(1,false,0,100).spent,2*base.spent)
 near(dash.spent-base.spent,4*.72);near(turn.turn,(.38+.59*Math.PI)*4/4.3)
 assert.equal(turn.turns,1);near(run(-1,false,32).spent,base.spent)
})
test('21B · wall pressing and post-point braking do not spend stamina for either seat',()=>{
 for(let i=0;i<2;i++){
   const b=actor(kit());b.x=i?-3.19:3.19;b.z=i?-3:3
   for(let k=0;k<150;k++)move(b,i,{}, {KeyD:true,ShiftLeft:true},true,step)
   move(b,i,{stop:true},{},true,step);near(b.energy,1);near(b.work.metres,0)
 }
})
test('21C · profile rest, catch-up and interval are bounded and distinct',()=>{
 const rests=[7,7.5,6.5,7.2],extras=[34,30,39,33]
 for(const i of profiles.keys()){
   const b=actor(kit(i));b.energy=.58
   near(recover(b,true),.58+rests[i]/100);near(b.energy,Math.min(1,.58+(rests[i]+extras[i])/100))
   b.energy=0;near(recover(b,false),(rests[i]+11)/100)
   b.energy=.97;near(recover(b,false),1);near(b.work.rest,3)
 }
})
test('21D · tiredness always trims pace, speed cap, precision and recovery without disabling normal shots',()=>{
 near(tired(1),0);near(tired(0),1)
 for(let p=0;p<4;p++)for(let r=0;r<4;r++)for(const kind of Object.keys(cost)){
   const sample=e=>attributes({...kit(p,r),energy:e},kind)
   const a=sample(1),b=sample(.5),c=sample(0)
   assert.ok(c.speed<b.speed&&b.speed<a.speed&&c.spread>b.spread&&b.spread>a.spread)
   near(c.speed/a.speed,.935);near(c.recovery/a.recovery,1.12);near(c.spread/a.spread,1.14)
 }
 near(fitness(0).accel,.865);near(fitness(0).move,.904)
})
test('21E · reach is billed on contact only, no double debit on dive, miss or rollback',()=>{
 near(stretchCost(.74,1,'lift'),0);near(stretchCost(1,1,'net'),4.6);near(stretchCost(1.75,1.75,'dive'),0)
 for(const miss of [false,true]){
   const m=race(),b=m.p;b.z=2.72;b.x=.99
   m.hitter=1;m.state='flight';m.flight={end:1,frames:[],target:{z:-3},at:()=>({})}
   m.plan={c:{x:0,y:1.18,z:2,t:.18},x:b.x,z:b.z}
   assert.ok(m.press('drive'));near(b.work.reach,0)
   if(miss)b.x+=.4
   m.resolve(0)
   if(miss)near(b.work.reach,0);else assert.ok(b.work.reach>1.6&&b.work.reach<=4.6)
   near(b.work.spent,b.work.stroke+b.work.reach)
   m.rollback();near(m.p.energy,1);near(m.p.work.spent,0)
 }
})
test('21F · each player sees own bill and rounded rival energy even on point and end packets',()=>{
 const m=race({online:true})
 m.p.energy=.398;m.a.energy=.654;m.point(1)
 for(let i=0;i<2;i++){
   const b=m.actors[i],p=perspective(m,i),a=m.actors[1-i]
   near(p.actors[0].energy,b.energy);near(p.actors[1].energy,Math.round(a.energy*10)/10)
   assert.equal(p.actors[1].work,undefined)
   near(eventFor(['point',m.result],i)[1].recovered[0],b.energy)
   near(p.result.recovered[1],Math.round(a.energy*10)/10)
   const shared=eventFor(['point',m.result],i,true)[1]
   assert.equal(shared.win,m.result.win);near(shared.recovered[0],b.energy)
   assert.deepEqual(review(m,i)[0].work,[b.work])
 }
})
test('21G · all 240 equipment ids unique, matched seeds give identical shuttle paths and stamina',()=>{
 const ids=new Set()
 for(let p=0;p<4;p++)for(let r=0;r<4;r++)for(let skin=0;skin<3;skin++)for(let suit=0;suit<5;suit++){
   const o=kit(p,r,(r+1)%4,skin,suit);ids.add(artIndex(o))
   assert.equal(artIndex(o,true),artIndex({...o,skin:0,suit:0}))
 }
 assert.equal(ids.size,240)
 const boot=(suit,skin)=>{
  const m=race({bots:true,kits:[kit(0,1,2,skin,suit),kit(2,2,1,skin,suit)]})
  while(m.state!=='over'&&m.time<400)m.tick()
  assert.equal(m.state,'over')
  return [m.events,m.score,m.log]
 }
 const baseline=boot(0,0)
 for(let i=1;i<5;i++)assert.deepEqual(boot(i,1+(i%2)),baseline)
})
test('21H · preview pose meets each shuttle and impact types expire or stay off',()=>{
 const sc=new Scene(),r=createRival(sc),v=new PerspectiveCamera()
 const m=sc.children.find(c=>c.isSkinnedMesh)
 for(const d of demos){
   const c=new Vector3(d.x,d.y,d.z)
   r.update({dt:.016,t:0,x:0,z:0,shot:{...d,contact:c,time:0},jump:d.kind==='jump'?.38:0,fall:d.kind==='dive'?.69:0,ball:c})
   sc.updateMatrixWorld(true)
   assert.ok(c.distanceTo(m.userData.racketCenter)<.001,d.kind)
 }
 const fx=makeImpact(sc),obj=sc.children.at(-1)
 for(let i=0;i<catalog.fx.names.length;i++){
    fx.fire(new Vector3(),i);fx.draw(.06,v)
    assert.equal(obj.visible,i!==4)
    assert.ok(obj.geometry.attributes.position.array.every(Number.isFinite))
    assert.ok(obj.geometry.drawRange.count<=obj.geometry.attributes.position.count)
    fx.draw(.24,v);assert.equal(obj.visible,false)
 }
})
test('21I · on-wire JSON keeps both serves finite in both views, including legacy null caps',()=>{
 for(const first of [0,1])for(const action of ['touch','long']){
   const m=race({online:true,first})
   assert.ok(m.press(action,0,first))
   while(m.state==='serve')m.tick()
   for(const seat of [0,1])for(const legacy of [false,true]){
     const r=new Remote(()=>1),packet=JSON.parse(JSON.stringify(perspective(m,seat,true)))
     assert.equal(packet.path.length,5)
     if(legacy)packet.path.push(null)
     r.apply(packet)
     near(r.flight.end,m.flight.end);near(r.flight.speed,m.flight.speed)
     r.advance(.021)
     near(r.eta,m.eta-.021);near(r.ball.z,m.flight.at(m.air+.021).z*(seat?-1:1))
     assert.equal(r.incoming,seat!==first)
   }
 }
})
