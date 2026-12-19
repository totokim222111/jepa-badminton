import {fly,clamp,step} from './flight.js'
import {players,side,hand,stroke,lateWindow,inReach,contactNow,fineStep,move,divePose} from './rules.js'
import {target,slowFactor,cutActive,specialAction,armed} from './tactics.js'
import {team,canIntercept} from './doubles.js'
export const protocol=6
function vec(v,s){
 if(!v)return null
 const p={x:s*v.x,y:v.y,z:s*v.z}
 if(v.vx!==undefined)Object.assign(p,{vx:v.vx*s,vy:v.vy,vz:v.vz*s})
 if(v.t!==undefined)p.t=v.t
 return p
}
const approx=v=>Math.round(v*10)/10
function ownRecovery(p,i){
 return p.recovered?{recovered:p.recovered.map((_,j)=>j?approx(p.recovered[j^i]):p.recovered[i])}:{}
}
export function perspective(m,i,full=false){
 const s=side(i),t=team(i),pair=a=>[a[t],a[1-t]],seats=a=>a.map((_,j)=>a[j^i])
 const actors=seats(m.actors).map(b=>({...b,...vec(b,s),shot:b.shot?{...b.shot,contact:vec(b.shot.contact,s)}:null}))
 const {state,round,elapsed,frame,attempt,time,air,rally,side:parity,ends,need,failed}=m
 const {guess,answer,left,stars,tiles,transfers,chain,change,attacks,last}=m.fmt
 const own=m.state==='serve'?m.server===i:m.turn===i,coop=m.opts.mode==='coop'
 for(const a of actors){delete a.coast;delete a.heading}
 for(const b of actors.slice(1)){delete b.work;b.energy=approx(b.energy)}
 const response={
   time,frame,state,round,attempt,elapsed,air,rally,side:parity,ends:ends^t,feeding:m.feeding,need,failed,server:m.server^i,hitter:m.hitter^i,receiver:m.doubles?m.receiver^i:undefined,
   cue:m.cue,slow:m.slow,special:m.special,defense:m.defense,fault:m.fault,lastKind:m.lastKind,miss:m.miss?.i===i?{i:0,text:m.miss.text}:null,
   opts:{mode:m.opts.mode,assist:false,online:true,goal:m.opts.goal,level:0},
   ball:vec(m.ball,s),actors,score:coop?m.score.slice():pair(m.score),games:pair(m.games),history:m.history.map(pair),stats:m.totals[i],
   pointTime:m.pointTime,lockout:m.lockout,switches:[m.switches[i]],confirm:seats(m.confirm),
   fmt:{left:pair(left),stars:pair(stars),tiles:tiles.map(v=>v<0?v:v^i),guess:m.server!==i?guess:0,transfers:pair(transfers),chain,change,attacks,last},
   plan:m.plan?{c:vec(m.plan.c,s),x:s*m.plan.x,z:s*m.plan.z,ignore:m.plan.ignore}:null,
   result:m.result?{...m.result,...ownRecovery(m.result,i),pointWinner:coop?m.result.pointWinner:m.result.pointWinner^t,w:coop?m.result.w:m.result.w^t,win:coop?m.result.win:m.result.w===t}:null,
   decision:own?m.decision:null,flipped:m.flips[i],power:own?m.power:0,window:own?m.window:.4
 }
 if(m.state==='over')response.log=review(m,i)
 if(full&&m.flight){
  // JSON turns Infinity into null, which a velocity clamp interprets as zero.
  // Omit the unbounded serve cap so both clients use fly's default.
  const [c,t,kind,power,risk,cap]=m.params
  response.path=[vec(c,s),vec(t,s),kind,power,risk]
  if(Number.isFinite(cap))response.path.push(cap)
 }
 return response
}
export function review(m,i){
 const t=team(i),pair=a=>[a[t],a[1-t]]
 return m.log.map(x=>({set:x.set,round:x.round,w:x.w^t,reason:t?x.reason.replace(/你猜|对手猜/,t=>t==='你猜'?'对手猜':'你猜'):x.reason,score:pair(x.score),rackets:x.rackets.map((_,j)=>x.rackets[j^i]),energy:x.energy.map((_,j)=>j?approx(x.energy[j^i]):x.energy[i]),work:x.work?[x.work[i]]:null,late:!i&&x.late}))
}
export function eventFor([name,p],i,coop=false){
 const s=side(i)
 if(name==='hit')return [name,{...p,side:p.side^i,c:vec(p.c,s),fatigue:p.side!==i&&p.fatigue!=null?approx(p.fatigue):p.fatigue}]
 if(name==='ready')return [name,p^i]
 if(coop&&name==='point')return [name,{...p,...ownRecovery(p,i)}]
 if(name==='point'||name==='over')return [name,{...p,...ownRecovery(p,i),pointWinner:p.pointWinner^team(i),w:p.w^team(i),win:p.w===team(i)}]
 if(name==='land'||name==='net')return [name,vec(p,s)]
 if(name==='step')return [name,{...p,i:p.i^i,b:{x:p.b.x*s}}]
 if(name==='pass')return [name,{...p,i:p.i^i,x:p.x*s}]
 if(name==='swing')return [name,{...p,i:p.i^i}]
 return [name,p]
}
export class Remote {
 constructor(send){
   this.pendingMoves=[]
   this.send=(op,meta)=>{
     const seq=send(op,meta)
     if(seq&&op==='control'){
       this.pendingMoves.push({seq,at:performance.now(),keys:{...meta.keys}})
       if(this.pendingMoves.length>18)this.pendingMoves.shift()
     }
     if(op==='release')this.pendingMoves.length=0
     return seq
   }
   this.keys={};this.aim={x:0,y:0};this.charge=0;this.speed=1;this.frame=-1;this.log=[]
   this.age=0;this.sequence=-1;this.offset=Infinity;this.rtt=0
 }
 apply(data,now=performance.now()){
   // Multiple snapshots can share a game tick during a signature cut.
   // A new attempt can also roll the simulation back to the last serve.
   if(data.sequence!=null&&data.sequence<=this.sequence)return false
   if(data.attempt<this.attempt||data.attempt===this.attempt&&data.frame<this.frame)return false
   const restart=data.attempt!==this.attempt||data.frozen||this.frozen
   if(restart&&data.state==='ready'&&data.server===0)this.aim={x:-data.side*.37,y:0}
   const v=this.predicted
   if(v&&(restart||v.rally!==data.rally||data.ack>=v.seq&&!data.buffered||data.decision||data.failed||data.state==='point'))this.predicted=null

   const old=this.actors,continuing=!restart&&this.state==='flight'&&data.state==='flight'
   const same=continuing&&this.rally===data.rally
   const newFlight=restart||!this.flight||data.rally!==this.rally||data.hitter!==this.hitter
   if(data.state==='flight'&&newFlight&&!data.path)return false
   if(restart)this.pendingMoves.length=0
   else this.pendingMoves=this.pendingMoves.filter(x=>x.seq>data.ack)
   if(data.path&&newFlight){
     const [from,to,kind,power,risk,cap]=data.path
     this.flight=fly(from,to,kind,power,risk,cap??Infinity)
   }else if(data.state==='ready'||data.state==='serve')this.flight=null
   let lead=0
   if(Number.isFinite(data.sent)){
     // The offset between clocks need not be known. Subtract the shortest
     // observed transit time to isolate additional queueing on a late packet.
     const half=clamp(data.rtt*.5,0,110)
     const sample=now-data.sent-half
     if(restart||!Number.isFinite(this.offset))this.offset=sample
     this.offset=Math.min(sample,this.offset+.25)
     lead=clamp((now-data.sent-this.offset)*.001,0,.145)
     if(same&&this.presented!=null)lead=Math.max(lead,clamp((this.presented-data.sent)/1000,0,.16))
     this.presented=data.sent
   }
   // Keep the immutable wire snapshot available for comparison and replay.
   Object.assign(this,data)
   this.actors=data.actors.map(b=>({...b,shot:b.shot?{...b.shot}:null}))
   if(this.predicted)this.actors[0].shot={...v.shot,time:Math.min(-.024,v.shot.time+Math.max(0,data.time-v.at))}
   ;[this.p,this.a]=this.actors;this.ai=players[this.a.player];this.age=0
   if(lead&&!data.frozen)this.project(lead)
   if(data.state==='flight'&&data.heldKeys&&this.pendingMoves.length&&
     !this.keys.auto&&!this.slow&&!this.defense&&!this.cue&&!this.decision&&!this.predicted&&!data.frozen){
     // Reapply unacknowledged input edges on the authoritative pose. Using
     // the latest direction for the whole RTT would overshoot a reversal.
     const shadow={...data.actors[0],work:null,shot:data.actors[0].shot?{...data.actors[0].shot}:null}
     const horizon=lead+clamp(data.rtt*.0005,0,.115)
     let keys=data.heldKeys,elapsed=0
     const replayUntil=end=>{
       while(elapsed<end-1e-7){
         const delta=Math.min(step,end-elapsed)
         if(shadow.shot)shadow.shot.time+=delta
         const target=fineStep(this,0,shadow,keys,data.air+elapsed)
         move(shadow,0,target||shadow,keys,true,delta)
         elapsed+=delta
       }
     }
     for(const change of this.pendingMoves){
       replayUntil(clamp(horizon-(now-change.at)*.001,0,horizon))
       keys=change.keys
     }
     replayUntil(horizon)
     const {x,z,vx,vz}=shadow
     Object.assign(this.p,{x,z,vx,vz})
   }
   if(continuing&&!cutActive(this)&&!this.cue){
     for(let j=0;j<this.actors.length;j++){
       const b=this.actors[j],a=old[j],distance=Math.hypot(a.x-b.x,a.z-b.z)
       if(distance>.46||b.shot&&Math.abs(b.shot.time)<.055)continue
       // Correct small prediction errors over several displays, never across
       // a serve/reset or while the camera is anchored to a contact.
       const keep=(j?.24:.56)*(1-distance/.46)
       b.x+=(a.x-b.x)*keep;b.z+=(a.z-b.z)*keep
     }
   }
   return true
 }
 advance(dt){
   if(this.frozen||this.age>=.16)return
   const duration=clamp(dt,0,.16-this.age)
   this.age+=duration;this.project(duration)
 }
 project(seconds){
   if(this.presented!=null)this.presented+=seconds*1000
   // Consume the exact remaining portion of each slow phase. Even if the
   // next packet is late, both cameras leave the cut at the same server time.
   if(this.cue>0){
     const hold=Math.min(seconds,this.cue*step)
     this.cue=hold>=this.cue*step?0:this.cue-hold/step
     seconds-=hold
   }
   let dt=0
   for(const [key,ratio] of [['slow',slowFactor],['defense',3]]){
     if(!(this[key]>0))continue
     const used=Math.min(seconds,this[key]*step)
     this[key]=used>=this[key]*step?0:this[key]-used/step
     dt+=used/ratio;seconds-=used
   }
   dt+=seconds
   if(this.state==='over'||dt<=0)return
   this.time+=dt;this.elapsed+=dt
   if(this.predicted&&this.p.shot)this.p.shot.time=Math.min(-.024,this.p.shot.time+dt)
   if(this.state==='serve'){
     // Only the launch packet can advance the stroke past impact.
     const shot=this.actors[this.server].shot
     if(shot?.kind==='serve')shot.time=Math.min(0,this.elapsed-.236)
     return
   }
   if(this.state!=='flight'||!this.flight)return
   this.air=Math.min(this.flight.end,this.air+dt)
   this.ball=this.flight.at(this.air)
   for(const [index,b] of this.actors.entries()){
     const a=b.shot
     if(a&&!(b===this.p&&this.predicted)){
       const waiting=a.time<0&&!a.missed&&a.kind!=='miss'
       a.time=waiting?Math.min(-.001,a.time+dt):a.time+dt
       if(a.kind==='dive')b.fall=divePose(a.time).fall
       if(a.kind==='jump')b.jump=.38*clamp(1-((a.time-.015)/.195)**2)
     }
     if(b===this.p&&!cutActive(this)&&!this.keys.auto){
       // Run the same acceleration, key-up brake and boundaries. Never debit
       // energy or award stats for predicted steps. No input moves the opponent.
       const shadow={...b,work:null}
       for(let left=dt;left>1e-7;left-=step){
         const target=fineStep(this,0,shadow,this.keys,this.air-left)
         move(shadow,0,target||shadow,this.keys,true,Math.min(step,left))
       }
       b.x=shadow.x;b.z=shadow.z;b.vx=shadow.vx;b.vz=shadow.vz
     }else{
       b.x=clamp(b.x+b.vx*dt,-3.19,3.19)
       const s=side(index)
       b.z=s*clamp((b.z+b.vz*dt)*s,.58,7.42)
     }
   }
 }
 get incoming(){return this.state==='flight'&&(this.receiver??1-this.hitter)===0&&!this.fault}
 get eta(){return this.plan?this.plan.c.t-this.air:10}
 aimFor(action,serve){return target(this.decision?.special||action,this.decision?.aim||this.aim,0,serve,this.side,this.decision?.kind)}
 press(action){
   if(this.predicted||this.decision)return
   const serve=this.state==='ready'&&!this.server&&!this.lockout
   if(!this.incoming&&canIntercept(this,0)){this.send('hit',{action,aim:this.aim});return}
   if(!serve&&(!this.incoming||this.failed||this.p.cool>0))return
   if(serve&&!['long','touch','attack'].includes(action))return
   const c=serve?{x:this.p.x+.08,y:1.1,z:this.p.z-.73}:action==='dive'?this.plan.c:contactNow(this)
   if(!c||!serve&&(this.eta>this.window+.1||this.eta < -lateWindow)){this.send('hit',{action,aim:this.aim});return false}
   const dx=c.x-this.p.x,dz=this.p.z-c.z,d=Math.hypot(dx,dz)
   const normal=['rush','veil'].includes(action)?armed(this.p)?specialAction(this.p.player,action):action==='veil'?'touch':'long':action
   const kind=serve?'serve':stroke(normal,c,{eta:this.eta,energy:this.p.energy*100,d,depth:this.p.z,forward:dz>0,fit:inReach(this.p,c,0)})
   const seq=this.send('hit',{action,aim:this.aim})
   if(!kind||!seq||this.p.cool>0)return
   // Visual wind-up only. No speculative impact, scoring, stamina or audio.
   const shot={kind,manual:true,contact:c,time:serve?-.236:-Math.max(.06,this.eta),back:serve?action==='touch':hand(dx,c.y,this.flipped)}
   this.p.shot={...shot};this.predicted={seq,at:this.time,rally:this.rally,attempt:this.attempt,shot}
 }
 flip(){this.send('flip')}
 swap(){this.send('swap')}
 confirmBreak(){this.send('confirm')}
 call(_,v){this.send('call',{v})}
}
