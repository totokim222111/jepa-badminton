import {footwork} from './footwork.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Match,kit,side,attributes,move,stroke,actor} from '../src/game.js'
import {zone,line,duelOver,feed,predictWinner,recordHit,bestOf,guidance} from '../src/formats.js'
import {perspective} from '../src/sync.js'
import {step,fly} from '../src/flight.js'
const eq=assert.deepEqual,ok=assert.ok,make=(mode,options={})=>new Match({mode,first:0,seed:657,online:true,...options})
const point=(m,w,reason='界内落地')=>{ok(m.point(w,reason));m.next()}
const f=(x,z)=>({target:{x,z}})
test('F07-01..03 · direct placement, mirrored coordinates, stealing and orthogonal win',()=>{
 const m=make('zones')
 m.rally=1;m.flight=f(1,-1);point(m,0)
 m.rally=2;m.flight=f(3,2);point(m,1,'出界')
 eq(m.fmt.tiles,[-1,-1,-1,-1])
 m.rally=3;m.flight=f(0,-1.98);point(m,0)
 eq(m.fmt.tiles,[-1,0,-1,-1])
 m.rally=4;m.flight=f(-.2,1.98);point(m,1)
 eq(m.fmt.tiles,[-1,1,-1,-1]);eq(perspective(m,1).fmt.tiles,[-1,0,-1,-1])
 for(const i of [0,1]){
   eq(zone(i,{x:0,z:1.98}),1);eq(zone(i,{x:-side(i),z:1.981}),2)
   for(const [a,b] of [[0,1],[2,3],[0,2],[1,3],[0,3],[1,2]]){
     const c=[-1,-1,-1,-1];c[a]=c[b]=i
     eq(line(c,i),a+b!==3)
   }
 }
 m.rally=3;m.flight=f(.6,1);point(m,1);eq(m.state,'over');eq(m.result.reason,'连线胜利')
 const n=make('zones');n.score=[14,13];point(n,0);eq(n.state,'over')
})
test('F08-01/02 · third-attack interception, legal defense and overtime pairs',()=>{
 const m=make('duel')
 for(const [i,w] of [0,1,0,1,1,0,1,0,0,0].entries()){
   const a=feed(m);eq(m.server,1-i%2)
   if(i%2){eq(a.target.x,-m.prev.target.x);eq(a.target.z,-m.prev.target.z)}
   m.prev=a;m.rally=5;m.fmt.attacks=3;point(m,w)
   eq(m.state,i===9?'over':'ready')
 }
 eq(m.score,[6,4])
 for(const z of [false,true]){
   const t=make('duel');t.server=1;t.fmt.attacks=3;t.rally=6;t.hitter=1;t.state='flight'
   t.flight=fly({x:0,y:2,z:-3},{x:z?3:0,z:4},'clear')
   t.plan={c:{t:t.flight.end},x:0,z:4,ignore:true}
   for(let j=0;j<700&&t.state!=='point';j++)t.tick()
   eq(t.result.w,z?0:1);eq(t.fmt.attacks,3)
 }
 const v=make('duel');v.fmt.attacks=3;v.hitter=v.server=1;v.state='flight'
 v.flight=f(3,5);v.plan={c:{x:v.p.x,y:1,z:v.p.z-.53}};v.decision={kind:'drive',diff:.04};v.p.shot={back:false}
 v.resolve(0);eq(v.result.w,1);eq(v.fmt.attacks,3)
})
test('F09-01/02 F22-02/03 · deterministic weekly deliveries, best result and advice',()=>{
 for(const n of [0,1,2]){
   const a=make('week',{feed:n,week:2383}),b=make('week',{feed:n,week:2383,seed:66})
   for(let j=0;j<(n===2?8:5);j++){
     eq(feed(a),feed(b));eq(a.window,b.window);point(a,1);point(b,1)
   }
   eq(a.state,'over');eq(a.fmt.tries,n===2?8:5)
 }
 const obj={},a={completed:3,detail:[{shots:2,diff:30}]}
 bestOf(obj,'0',a,2)
 eq(bestOf(obj,'0',{...a,completed:2},2).n,3)
 eq(bestOf(obj,'0',{...a,detail:[{diff:31}]},2).cost,30)
 eq(bestOf(obj,'0',{...a,detail:[{diff:-21}]},2).cost,21)
 for(const [reason,late,n] of [['下网',false,0],['未能到位',false,1],['界内落地',true,2]]){
  eq(guidance({log:[{w:1,reason,late}]})[2],n)
 }
})
test('F11-01/02 · private prediction against second shot, refund, star and golden point',()=>{
 const m=make('predict',{first:1})
 for(const [j,z] of [2,3,0,4].entries()){
   if(m.server===1)m.call(0,1)
   eq(perspective(m,m.server).fmt.guess,0)
   if(z){
     m.rally=3;recordHit(m,m.server,'drop',f(0,z),{})
     eq(m.fmt.answer,z>3.35?2:1)
   }
   point(m,0)
 }
 eq(m.fmt.stars,[1,0]);eq(m.fmt.left,[1,2])
 m.rally=3;recordHit(m,m.server,'clear',f(3,6),{});eq(m.fmt.answer,0)
 eq(predictWinner([4,2],[0,1]),1);eq(predictWinner([4,2],[0,0]),0)
 eq(predictWinner([3,3],[0,0]),-1);eq(predictWinner([3,4],[1,1]),1)
})
test('F12-01/02 · completed transfers only, short/long thresholds and common result',()=>{
 for(const sequence of [[1,0,1],[0,1,0]]){
   const m=make('coop')
   for(const win of sequence){
     m.flight=f(0,1)
     for(let j=0;j<6;j++){
       eq(m.fmt.done,false)
       m.rally=3+j
       m.flight=f(0,win&&j===5?4.5:1.98)
       recordHit(m,j%2,'net',f(0,1),{})
     }
     eq(m.fmt.transfers,[3,3]);eq(m.fmt.done,!!win)
     point(m,1)
     eq(perspective(m,1).score,m.score)
   }
   eq(m.state,'over');eq(m.result.win,!!sequence[0]);eq(perspective(m,1).result.win,m.result.win)
 }
})
test('F14-01 F18-01 F22-01 · full BO3 using manual footwork and three shots, four quick formats',()=>{
 for(const mode of ['tour','standard','single']){
  for(const g of mode==='single'?[5,11,15,21]:[5]){
   const m=make(mode,{goal:g,online:false})
   for(let i=0;i<250000&&m.state!=='over';i++){
     if(i%6===0)m.keys=m.incoming&&m.air<.17?{}:footwork(m)
     if(m.state==='ready'&&m.server===0)m.press('long')
     if(m.incoming&&!m.decision&&m.eta<=.165){
       m.aim=m.state==='ready'?{x:-.34*m.side,y:0}:{x:m.a.x>0?-.68:.68,y:m.a.z<-3.8?.33:-.43}
       m.press(['attack','touch','long'][(m.round+m.rally)%3])
     }
     m.tick()
   }
   eq(m.state,'over');eq(Math.max(...m.games),mode==='single'?1:2)
   eq(m.opts.goal,mode==='single'?g:15);ok(m.stats.hits>0)
  }
 }
})
test('F14-04..07 F17 F22-02 · six lessons are winnable at default speed and controls',()=>{
 for(let feed=0;feed<6;feed++){
  const m=make('learn',{feed,online:false,week:2671})
  for(let n=0;n<20000&&m.state!=='over';n++){
    if(feed!==1&&feed!==4)m.keys=footwork(m)
    if(m.incoming&&!m.decision&&m.eta<.212&&m.eta>.16){
      if(feed===1)m.flip()
      m.press([['long','long','touch','touch','attack','attack'][m.round],'touch','drive','jump','dive','long'][feed])
    }
    if(feed===5&&m.state==='point'&&!m.switches[0])ok(m.swap(0))
    m.tick()
  }
  eq(m.state,'over');ok(m.result.win,'lesson '+feed+' score '+m.score)
 }
})

test('F09-01..02 · all three puzzles can be completed, including a missed change of direction',()=>{
 for(const feed of [0,1,2]){
   const m=make('week',{week:2972,feed,online:false})
   for(let k=0;k<25000&&m.state!=='over';k++){
    m.keys=footwork(m)
    if(m.incoming&&!m.decision&&m.eta<.192){
      m.aim={x:(m.rally>2?-1:1)*.71,y:0}
      m.press(m.rally<3?'long':'attack')
    }
    m.tick()
   }
   assert.equal(m.state,'over');ok(m.result.win,m.result.reason)
 }
})
