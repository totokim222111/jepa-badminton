import {footwork} from './footwork.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Lobby} from '../room.mjs'
import {kit} from '../src/game.js'
import {Remote,protocol} from '../src/sync.js'
const eq=assert.deepEqual,ok=assert.ok
function setup(start=true){
 const results=[],l=new Lobby(f=>results.push(f)),players=[]
 let now=500,code
 function attach(op='join',data={}){
  const c={inbox:[],send(p){this.inbox.push(structuredClone(p))},packet(op){return this.inbox.findLast(e=>e.op===op)}}
  l.receive(c,{code,op,version:protocol,...data},now)
  if(c.room)players[c.i]=c
  return c
 }
 const a=attach('create'),r=a.room
 code=r.code;r.first=0
 const send=(i,op,data={})=>l.receive(players[i],{op,revision:r.revision,seq:r.seats[i].seq+1,game:r.game,rally:r.m?.rally,attempt:r.m?.attempt,...data},now)
 function ready(i,k=kit()){send(i,'ready',{ready:true,kit:k})}
 function wait(dt,live=[0,1]){
   now+=dt
   for(const i of live)if(r.seats[i].live)send(i,'heart')
   l.tick(now)
 }
 const drop=i=>r.disconnect(i,now)
 const resume=i=>attach('resume',{token:r.seats[i].token})
 const pair=()=>{ready(0);ready(1);wait(3000)}
 if(start){attach();pair()}
 return {r,l,a,players,send,wait,attach,drop,resume,ready,results,pair,clock:()=>now}
}
test('F03-01..07 · two slots, revision barrier, cancellation, 30s reservation, expiry',()=>{
 const {a,attach,wait,ready,r,players,drop,resume,pair,send,results}=setup(false)
 ok(/^[A-Z2-9]{6}$/.test(r.code))
 ok(attach('join',{code:'000000'}).packet('error'));ok(attach('join',{version:-1}).packet('error'))
 const b=attach();eq(b.i,1);eq(attach().packet('error').error,'房间已满')
 ready(0);wait(3001);eq(r.status,'lobby')
 ready(1);eq(r.status,'countdown');wait(2999);eq(r.count,0)
 send(0,'kitChange');send(1,'ready',{ready:true,kit:kit(),revision:r.revision-1})
 eq(r.seats.map(s=>s.ready),[false,false]);wait(4000);eq(r.count,0)
 ready(1);ready(0);drop(1);eq(r.status,'lobby');wait(29999);ok(attach().packet('error'));resume(1)
 eq(r.seats.map(s=>s.ready),[false,false]);eq(r.count,0)
 pair();eq(r.count,1);eq(r.m.opts.goal,15);eq(r.m.need,2)
 const [u,v]=players.map(p=>p.packet('frame'))
 eq(u.game,v.game);eq([u.state.server,v.state.server],[0,1]);eq(u.state.score,v.state.score)
 eq(results,[])
 const z=setup(false),g=z.attach()
 z.send(0,'leave');eq(g.packet('left').op,'left');ok(z.attach().packet('error'));eq(z.results,[])
 const old=setup(false);old.wait(600001);ok(old.attach().packet('error'))
 const h=setup(false);h.attach();h.drop(1);h.wait(30000);eq(h.attach().i,1)
})
test('F04-01/03/04/05 · mirrored flight, input ownership, sequence, manual override, window',()=>{
 const {send,r,players,wait}=setup(),m=r.m
 send(1,'hit',{action:'touch',seq:10})
 eq(m.state,'ready')
 send(0,'hit',{action:'long',aim:{x:-.23,y:-.44}})
 send(0,'hit',{action:'long',seq:1})
 send(1,'hit',{action:'long',attempt:0})
 eq(r.invalid.map(e=>e.why),['seat','sequence','stale'])
 wait(245);eq(m.rally,1)
 const [a,b]=players.map(p=>p.packet('frame').state)
 eq(a.ball.x,-b.ball.x);eq(a.ball.z,-b.ball.z);eq(a.path[1].z,-b.path[1].z)
 eq(a.opts.assist,false);eq(b.window,.4);eq(m.speed,1)
 const c=new Remote(()=>30);c.apply(b)
 ok(Math.abs(c.flight.target.x+m.flight.target.x)<1e-7)
 const prev=m.a.x;send(1,'control',{keys:{KeyD:true,Tab:true}});send(0,'pause');send(0,'slow')
 wait(180);ok(m.a.x<prev);send(1,'release')
 while(m.eta>.2){send(1,'control',{keys:footwork(m,1)});wait(8)}
 send(1,'release')
 send(1,'hit',{action:'long',aim:{x:-.55,y:0}})
 wait(220);eq(m.rally,2)
 for(let i=0;i<500&&m.state==='flight';i++)wait(20)
 eq(m.score,[0,1]);eq(m.log.length,1)
 for(const [j,p] of players.entries()){
   const s=p.packet('frame').state
   eq(s.score[j?0:1],1);eq(s.result.win,!!j)
 }
})
test('F05-01/02/03 F16-07 · heartbeat, rollback before commit and resume after commit',()=>{
 const {r,send,wait,resume}=setup(),m=r.m
 m.score=[7,6];m.p.energy=.67;m.ready()
 send(0,'hit',{action:'long'});wait(2900,[1]);ok(!r.seats[0].used)
 wait(3099,[1]);eq(r.status,'play');wait(1,[1]);eq(r.status,'frozen')
 eq(m.p.energy,.67);eq(m.state,'ready');eq(m.score,[7,6]);eq(m.events.length,0);eq(m.server,0);eq(m.side,-1)
 resume(0);wait(2999);eq(r.status,'resume');wait(1);eq(r.status,'play');ok(r.seats[0].used)
 const x=setup(),n=x.r.m
 n.score=[9,9];n.point(1);x.drop(0);x.resume(0);x.wait(3000)
 eq(n.score,[9,10]);eq(n.log.length,1);n.next();eq(n.server,1);eq(n.side,1)
})
test('F05-04/05/06/12 · independent recovery, forfeiture, no result when both expire',()=>{
 for(const kind of ['single','second','both','recover']){
   const {r,results,wait,drop,resume}=setup()
   drop(0)
   if(kind==='single'){
     wait(30000);eq(results[0].w,1);resume(0);eq(r.status,'ended')
   }else if(kind==='second'){
     resume(0);wait(3000);drop(1);wait(29999);eq(results.length,0)
     resume(1);wait(3000);drop(0);wait(0);eq(results[0].w,1)
   }else{
     drop(1);wait(27000)
     if(kind==='recover')resume(0)
     wait(2999);eq(results.length,0);wait(1);eq(results[0].w,kind==='both'?-1:0)
   }
   eq(results.length,1)
 }
})
test('F05-07/08/09/10/11 · failure, final priority, rematch, token rotation',()=>{
 const {r,send,a,results,wait,resume,pair,players,clock}=setup()
 const old=r.game,token=r.seats[0].token
 resume(0);eq(a.room,null);ok(a.packet('revoked'));ok(r.seats[0].token!==token)
 r.input(a,{op:'leave'},clock());eq(r.status,'play')
 send(0,'leave');eq(results.length,1);eq(results[0].w,1)
 send(1,'again',{yes:true});eq(r.status,'ended')
 send(0,'again',{yes:true});eq(r.status,'lobby')
 pair();ok(r.game!==old);eq(r.first,1);eq(r.m.server,1);eq(r.m.games,[0,0])
 r.m.games=[1,1];r.m.score=[20,20];r.m.point(0)
 send(0,'leave');wait(1);r.finish(1,'late',clock())
 eq(results.length,2);eq(results[1].w,0);eq(results[1].score,[21,20])
 eq(players[0].packet('room').final,players[1].packet('room').final)
 const d=setup();d.r.m.score=[14,14];d.r.finish(-1,'服务故障 · 无结果',d.clock())
 for(const p of d.players)eq(p.packet('room').final.w,-1)
 ok(d.attach('create').room)
})
test('F18-07..09 F19-03..08 · interval clocks preserved, simultaneous blind lock-in',()=>{
 const {r,send,drop,resume,wait,players}=setup(),m=r.m
 m.history=[[16,14],[13,15]];m.games=[1,1];m.score=[7,7];m.p.energy=.43;m.point(0)
 for(let i=0;i<5;i++)wait(200)
 drop(0);const t=m.elapsed;resume(0);wait(3000)
 eq(m.elapsed,t);eq(m.ends,1);eq(m.score,[8,7]);ok(Math.abs(m.p.energy-.517730534142402)<1e-7)
 send(0,'swap');wait(40);eq(players[1].packet('frame').state.switches,[false])
 send(1,'swap');for(let i=0;i<11;i++)wait(200)
 eq(m.actors.map(b=>[b.main,b.swaps]),[[1,0],[1,0]])
 drop(1);resume(1);wait(3000);eq(m.a.main,1);eq(m.a.swaps,0);eq(m.ends,1)
 m.point(1);ok(!m.swap(0));ok(!m.swap(1));eq(m.ends,1)
 const z=setup();z.drop(0);z.resume(0);z.wait(3000)
 z.r.m.score=[14,13];z.r.m.point(0)
 z.send(0,'kitChange');z.send(0,'ready',{kit:kit(2),ready:true})
 eq(z.r.m.p.player,0);z.send(0,'confirm');z.send(1,'confirm');z.wait(30)
 z.drop(0);z.wait(29999);eq(z.r.status,'frozen');eq(z.r.m.games,[1,0])
})

test('F04-02 · ordered transport proxy, short RTT and 20 scores with jitter + retransmission',()=>{
 const {r,players,wait,send,clock}=setup()
 const m=r.m
 let seed=754,delayed=0,windup=0
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
 const trial=(count,weak)=>{
  const channels=players.map((p,i)=>{
   const client=new Remote((op,data)=>{inject('up',()=>send(i,op,{...data,rally:client.rally,attempt:client.attempt}));return ++seq})
   let seq=p.room.seats[i].seq,idx=0
   const up=[],down=[],scored=new Map()
   function inject(direction,fn){
    const q=direction==='up'?up:down
    const retry=weak===i&&rand()<.02
    if(retry)delayed++
    const t=clock()+(i===weak?75+(rand()-.5)*30:20)+(retry?150:0)
    q.push([Math.max(t,q.at(-1)?.[0]||0),fn])
   }
   p.ping=weak===i?150:40
   const prev=p.send
   p.send=pkt=>{
    prev.call(p,pkt)
    if(pkt.op!=='frame')return
    const copy=JSON.parse(JSON.stringify(pkt))
    inject('down',()=>{
     const s=copy.state;client.apply(s)
     if(s.state==='flight')ok(Number.isFinite(client.flight.end)&&client.flight.end>0)
     if(s.state==='point')scored.set(s.round,[i?s.score.slice().reverse():s.score,s.result.w^i])
    })
   }
   let request=''
   return {scored,stop(){p.send=prev},run(){
    for(const q of [up,down])while(q.length&&q[0][0]<=clock())q.shift()[1]()
    if(!client.p)return
    client.advance(.01)
    if(client.incoming&&client.rally===1&&client.eta>.25)client.send('control',{keys:footwork(client)})
    else if(client.incoming&&client.rally===1&&!client.decision)client.send('control',{keys:{}})
    const key=client.attempt+'.'+client.rally
    if(key===request)return
    if(client.state==='ready'&&client.server===0||client.incoming&&client.rally===1&&client.eta<.27&&client.eta>.05){
      request=key;client.press('long')
      if(client.predicted&&client.p.shot.time<0)windup++
    }
   }}
  })
  const start=m.round
  r.push(clock(),true)
  for(let k=0;k<48000&&(count?m.round<start+count:!m.history.length);k++){
    wait(10);for(const c of channels)c.run()
    if(m.result?.gameOver&&m.elapsed>.85){send(0,'confirm');send(1,'confirm')}
  }
  for(let k=0;k<65;k++){wait(10);for(const c of channels)c.run()}
  if(count)assert.equal(m.round,start+count)
  else assert.equal(m.history.length,1)
  for(const c of channels){
   c.stop()
   for(const p of m.log.slice(start))eq(c.scored.get(p.round),[p.score,p.w])
  }
 }
 trial(0,-1)
 while(m.state==='point'){wait(15);send(0,'confirm');send(1,'confirm')}
 trial(10,0);trial(10,1)
 ok(delayed>0);ok(windup>=30)
})

test('F05-07 · thrown simulation error has no winner and does not disable new rooms',()=>{
 const {r,wait,players,results,attach}=setup()
 r.m.score=[14,14]
 r.m.tick=()=>{throw new Error('injected simulation failure')}
 const prev=console.error;let caught=false
 try{
   console.error=e=>{caught=e.message==='injected simulation failure'}
   wait(50)
 }finally{console.error=prev}
 ok(caught);eq(results.length,1);eq(results[0].w,-1)
 for(const c of players)eq(c.packet('room').final.reason,'服务故障 · 无结果')
 ok(attach('create').room)
})
test('F10-04 F13-02 · unknown paint ids cannot enter the room and type is preserved',()=>{
 const x=setup(false);x.attach()
 x.ready(0,kit(1,3,3,1));eq(x.r.seats[0].ready,false)
 x.ready(0,{...kit(1,3,0),skin:99,suit:99});x.ready(1,kit(2,0,1,2,4));x.wait(3000)
 eq([x.r.m.p.suit,x.r.m.a.suit],[0,4])
 eq([x.r.m.p.player,x.r.m.p.main,x.r.m.p.skin,x.r.m.a.skin],[1,3,0,2])
})
test('F23-01 · concealed targets remain private on both courts',()=>{
 for(const i of [0,1]){
  const s=setup(),m=s.r.m
  m.server=i;m.ready()
  m.aims[i]={x:1,y:-1};s.send(i,'hit',{action:'long'});s.wait(30)
  const q=s.players[1-i].packet('frame').state
  eq(q.decision,null);eq(q.power,0);ok(!('aims' in q));ok(!('goal' in q.actors[1].shot))
  eq(s.players[i].packet('frame').state.decision.aim,{x:1,y:-1})
 }
})

test('2.2 · early release cancels a buffered hit and grip feedback stays on the correct seat',()=>{
 const {r,wait,players,send}=setup(),m=r.m
 send(0,'hit',{action:'long'});wait(248)
 send(1,'flip');wait(40)
 const events=players.map(p=>p.packet('frame').events)
 ok(!events[0].some(([name])=>name==='hint'))
 ok(events[1].some(([name,data])=>name==='hint'&&data.i===0&&data.text.includes('切换握法')))
 while(m.eta>.48)wait(12)
 send(1,'hit',{action:'veil'})
 eq(m.requests.length,1)
 send(1,'release')
 wait(160);eq(m.decision,null);eq(m.requests.length,0)
})

test('2.3 · skip the launch frame, decode a later trajectory and ignore the stale launch on both sides',()=>{
 const {send,players,wait,r}=setup()
 const viewers=players.map(p=>{
   const v=new Remote(()=>{})
   ok(v.apply(p.packet('frame').state))
   return v
 })
 send(0,'hit',{action:'long',aim:{x:-.23,y:-.44}})
 wait(245)
 const launches=players.map(p=>p.packet('frame').state)
 send(1,'control',{keys:{KeyA:true}})
 wait(55)
 for(const [j,p] of players.entries()){
   const later=p.packet('frame').state,viewer=viewers[j]
   ok(later.sequence>launches[j].sequence)
   eq(!!later.heldKeys.KeyA,j===1)
   ok(later.path&&later.path.length>=5)
   eq(viewer.apply({...later,path:undefined}),false)
   ok(viewer.apply(later))
   eq(viewer.apply(launches[j]),false)
   ok(viewer.flight)
   const ball=viewer.flight.at(r.m.air)
   ok(Math.abs(ball.x-(j?-1:1)*r.m.ball.x)<1e-6)
   ok(Math.abs(ball.z-(j?-1:1)*r.m.ball.z)<1e-6)
   viewer.advance(.015)
   ok(Number.isFinite(viewer.ball.y))
 }
})
