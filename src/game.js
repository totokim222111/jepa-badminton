import {team,partner,pairKits,nextServer,servicePositions,receiverFor,canIntercept,cover,avoidPartner} from './doubles.js'
import {debit,stretchCost,recover,tired} from './endurance.js'
import {fly,clamp,step} from './flight.js'
import {players,shots,side,actor,resetActor,kit,legalKit,attributes,stroke,redirect,lane,hand,reach,cost,maxVel,baseType,edge,newStats,chooseContact,fineStep,move,seedRng} from './rules.js'
import {newFormat,prepare,recordHit,settle,feed} from './formats.js'
import {divePose,inReach,contactNow,lateWindow,slowTicks,slowFactor} from './rules.js'
import {target,fault,armed,specialAction,gradeShot,defenseTicks} from './tactics.js'
export {target}
export * from './rules.js'
const {abs,hypot}=Math
const priority=['rush','veil','dive','jump','drive','attack','touch','long']
const dist=(a,b)=>hypot(a.x-b.x,a.z-b.z)
export class Match{
 constructor(opts={},emit=()=>{},random){
   this.opts={level:0,goal:5,mode:'single',feed:0,seed:Math.floor(Math.random()*2**32),...opts,assist:false}
   const o=this.opts
   this.random=random||seedRng(o.seed);this.emit=emit
   this.need=['standard','tour'].includes(o.mode)?2:1
   if(this.need===2||o.mode==='zones')o.goal=15
   this.drill=o.mode==='drill';this.training=['drill','week','learn'].includes(o.mode)
   this.speed=this.training?.8:1
   this.first=o.first??(this.need===2||o.online?+(this.random()<.5):0)
   this.server=this.first;this.time=0;this.round=0;this.score=[0,0];this.games=[0,0];this.history=[];this.ends=0;this.mid=false
   this.doubles=o.mode==='doubles'
   this.right=[0,1]
   const initial=[0,1].map(i=>legalKit(o.kits?.[i])?o.kits[i]:kit(i?(o.rival??o.level):0))
   const lineup=this.doubles?pairKits(...initial,o.partner):initial
   this.actors=lineup.map((k,i)=>actor(legalKit(o.kits?.[i])?o.kits[i]:k))
   ;[this.p,this.a]=this.actors;this.ai=players[this.a.player]
   this.aims=this.actors.map(()=>({x:0,y:0}));this.inputs=this.actors.map(()=>({}))
   this.totals=this.actors.map(newStats);this.stats=this.totals[0]
   this.fmt=newFormat();this.log=[];this.events=[];this.attempt=0;this.frame=0;this.ready()
 }
 get keys(){return this.inputs[0]} set keys(v){this.inputs[0]=v}
 get aim(){return this.aims[0]} set aim(v){this.aims[0]=v}
 get eta(){return this.plan?this.plan.c.t-this.air:10}
 get incoming(){return this.state==='flight'&&this.turn===0&&!this.fault}
 get power(){return this.decision?clamp((this.time-this.decision.pressed)/.32):0}
 get window(){return this.state==='flight'&&this.actors[this.turn].rushed?.23:.40}
 get pointTime(){return this.opts.mode==='learn'&&this.opts.feed===5?3:this.result?.final?1.45:this.result?.gameOver?20:this.drill?.82:this.training&&!(this.opts.mode==='learn'&&this.opts.feed===5)?1.35:3}
 get turn(){return this.state==='ready'||this.state==='serve'?this.server:this.doubles?this.receiver:1-this.hitter}
 get lockout(){return this.opts.mode==='predict'&&this.round<6&&this.elapsed<3}
 bot(i){return this.opts.bots||this.opts.computers?.includes(i)||(!this.opts.online&&i!==0)}
 service(i){const b=this.actors[i];return {x:b.x+side(i)*.08,y:1.1,z:b.z-side(i)*.73}}
 ready(retry=false){
   this.cue=this.slow=this.defense=0;this.special=null;this.fault='';this.lastKind=null;this.receivable=false;this.miss=null
   this.requests=[];this.attempt++;this.state='ready';this.elapsed=this.air=this.rally=this.charge=0
   this.plan=this.flight=this.decision=this.result=null;this.failed=false
   this.switches=this.actors.map(()=>false);this.confirm=this.switches.slice();this.flips=this.switches.slice()
   this.aiAt=null;this.fmt.lastHit=null;this.late=false;this.passed=false
   if(!retry)this.roundSeed=this.random()*4294967296>>>0
   this.random=seedRng(this.roundSeed);prepare(this)
   this.side=this.score[team(this.server)]%2?-1:1
   const positions=this.doubles?servicePositions(this):null
   for(let i=0;i<this.actors.length;i++){
     const own=this.server===i,s=side(i),b=this.actors[i]
     if(positions)resetActor(b,...positions[i])
     else resetActor(b,this.training||this.opts.mode==='duel'?0:s*this.side*(own?.49:.93),s*(own?2.96:3.65))
     if(this.training||this.opts.mode==='duel')b.energy=1
     if(own&&!this.training&&this.opts.mode!=='duel')this.aims[i]={x:-this.side*.37,y:0}
   }
   if(this.opts.mode==='learn'&&this.opts.feed===4)this.p.z=2.25
   this.hitter=this.server;this.ball=this.service(this.server)
   this.feeding=this.training||this.opts.mode==='duel'
   if(this.feeding){
     const d=this.delivery=feed(this),s=side(this.server),b=this.actors[this.server]
     b.x=d.c.x-s*.28;b.z=d.c.z+s*.50
     this.ball=this.toss(0)
   }
   this.checkpoint=structuredClone({actors:this.actors,totals:this.totals,fmt:this.fmt,event:this.events.length})
   this.emit('ready',this.server)
 }
 toss(t){
   const {c}=this.delivery,b=this.actors[this.server]
   const p=clamp((t-.21)/.65)
   return {x:b.x+(c.x-b.x)*p,y:1.25+(c.y-1.25)*p+1.97*p*(1-p),z:c.z}
 }
 rollback(){
   if(!['flight','ready','serve'].includes(this.state))return
   const c=structuredClone(this.checkpoint)
   this.actors=c.actors;[this.p,this.a]=c.actors;this.fmt=c.fmt;this.totals=c.totals;this.stats=c.totals[0];this.events.length=c.event
   this.ready(true)
 }
 swap(i){
   if(this.state!=='point'||this.result.final&&!(this.opts.mode==='learn'&&this.opts.feed===5)||this.elapsed>=this.pointTime||this.confirm[i]||(!this.result.gameOver&&!this.actors[i].swaps))return false
   this.switches[i]=!this.switches[i];return true
 }
 confirmBreak(i){
   if(!this.training&&this.state==='point'&&this.result.gameOver&&!this.result.final)this.confirm[i]=true
 }
 call(i,v){
   if(this.opts.mode==='predict'&&this.state==='ready'&&this.lockout&&i!==this.server&&this.fmt.left[i]>0&&[0,1,2].includes(v))this.fmt.guess=v
 }
 flip(i=0){
   if(this.state!=='flight'||this.turn!==i||this.eta<=.08)return
   this.flips[i]=!this.flips[i]
   if(this.decision)this.grip(i,this.decision,this.plan.c)
   this.hint(i,this.flips[i]?'切换握法 · 追身球':'自动选面')
 }
 hint(i,text){if(!this.bot(i))this.emit('hint',{i,text})}
 aimFor(action,serve=false){return target(this.decision?.special||action,this.decision?.aim||this.aim,0,serve,this.side,this.decision?.kind)}
 grip(i,d,c){
   const b=this.actors[i],s=side(i),dx=(c.x-b.x)*s
   d.switched=this.flips[i]&&abs(dx)<=.25
   b.shot.back=hand(dx,c.y,d.switched)
 }
 whiff(i=0,why='空挥'){
   const b=this.actors[i],s=side(i)
   if(this.state!=='flight'||b.cool>0||this.bot(i)||this.turn===i&&this.decision||this.fault||this.flight.net)return false
   const dx=(this.ball.x-b.x)*s,back=dx<-.06
   const c={x:b.x+s*(back?-.35:.49),y:clamp(this.ball.y,.82,1.82),z:b.z-s*.74}
   this.wind(i,'miss',c,.085)
   b.shot.back=back
   // Pay for the initial stroke, then the active recovery in simulation time.
   debit(b,'stroke',1.2)
   b.shot.recovering=1.2;b.rushed=true
   b.quality={contact:0,placement:0,total:0,gain:0,miss:true}
   this.hint(i,why+' · 空挥收拍')
   return true
 }
 request(action,charge=0,i=0,lag=0,reject=()=>{}){
   if(!priority.includes(action)){reject('action');return}
   if(this.turn!==i&&canIntercept(this,i)&&!this.requests.length){
     this.receiver=i
     const v=this.plan.c,s=side(i)
     this.plan.x=v.x-s*.16;this.plan.z=s*clamp(s*v.z+.60,.64,7.14)
   }
   if(this.turn!==i||this.requests.some(a=>a.action===action)){reject('duplicate');return}
   if(this.state==='flight'&&(this.actors[i].cool>0||this.decision||this.failed)){
     reject('recovery');return
   }
   const buffer=this.state==='flight'&&!this.actors[i].rushed&&this.eta>this.window&&this.eta<=this.window+.10
   this.requests.push({action,charge,i,lag,reject,buffer})
 }
 flush(){
   if(!this.requests.length||this.eta>this.window&&this.requests.every(r=>r.buffer))return
   const list=this.requests.splice(0).sort((a,b)=>priority.indexOf(a.action)-priority.indexOf(b.action))
   let done=false
   for(const r of list){
     if(done){r.reject('simultaneous');continue}
     done=this.press(r.action,r.charge,r.i,r.lag)
     if(!done)r.reject('window')
   }
   if(!done&&list.length)this.whiff(list[0].i,this.eta>this.window?'太早':this.eta<0?'太迟':'未触球')
 }
 press(action,charge=0,i=0,lag=0){
   if(!priority.includes(action)||this.turn!==i)return false
   const b=this.actors[i],s=side(i)
   const manual=!this.bot(i)
   let special=null
   if(action==='rush'||action==='veil'){
     if(this.state!=='flight'||this.hitter===i)return false
     if(armed(b))special=action
     else this.hint(i,b.focus<100?'能量未满 · 普通回球':'体能不足 · 普通回球')
     action=special?specialAction(b.player,special):action==='veil'?'touch':'long'
   }
   if(this.state==='ready'&&this.server===i&&!this.lockout&&!this.training&&this.opts.mode!=='duel'){
     if(['jump','drive','dive'].includes(action))return false
     this.state='serve';this.elapsed=0
     this.decision={action,kind:'serve',aim:{...this.aims[i]},pressed:this.time,diff:0}
     this.wind(i,'serve',this.service(i),.236)
     b.shot.back=action==='touch';debit(b,'stroke',cost.serve)
     return true
   }
   if(this.state!=='flight'||this.hitter===i||this.decision||this.failed||this.fault)return false
   if(b.cool>0){this.hint(i,'收拍中 · 稍后再出手');return false}
   let c=this.plan.c,eta=c.t-this.air
   if(eta>this.window+1e-6){this.hint(i,'出手太早 · 等球靠近');return false}
   if(eta<-(manual?lateWindow:.085)-lag||this.air>=this.flight.end-.012||this.flight.net){
     this.hint(i,'错过击球点');return false
   }
   if(manual&&action!=='dive'){
     c=contactNow(this,i,lag)
     if(!c){this.hint(i,'球已过低');return false}
     eta=c.t-this.air
   }
   if(eta<.012){c=this.flight.at(this.air+.012);eta=.012}
   if(action==='jump'&&eta>=.18&&b.energy>=.25){
     const peak=this.flight.frames.find(v=>v.y<=2.96&&v.y>=2.35&&v.t>=this.air+.18&&v.t<=c.t&&v.vy<=0&&v.z*s>1.4&&dist(v,b)<.79)
     if(peak)c=peak
   }
   if(action==='dive'&&dist(c,b)>1.31&&c.y>.65){
     c=this.flight.frames.find(v=>v.t>=c.t&&v.y<=.65&&v.y>=.12&&v.z*s>0&&dist(v,b)<=1.75)||c
   }
   eta=c.t-this.air
   const distance=dist(b,c),forward=s*(b.z-c.z)
   if(c.y<.12||s*c.z<=0||c.y>2.98)return false
   const ctx={eta:eta+lag,energy:b.energy*100,forward:forward>0,d:distance,depth:abs(b.z),fit:inReach(b,c,i,manual)}
   let kind=stroke(action,c,ctx)
   if(special==='rush'&&b.player===3&&c.y>=.72)kind=c.y>2.1?'clear':'drive'
   if(special==='rush'&&b.player===1&&c.y>=1.94)kind='clear'
   // A soft stroke directed deep from below the tape has to be lifted.
   if(action==='touch'&&['net','block'].includes(kind)&&
     Math.abs(target(special||action,this.aims[i],i,false,this.side,kind).z)>3.7)kind='lift'
   if(!kind||kind!=='dive'&&c.y<.23||c.y>2.64&&kind!=='jump'){
     this.hint(i,action==='dive'?'鱼跃需前方低球、提前量和体力':'超出触及范围')
     return false
   }
   if(action==='jump'&&kind!=='jump')this.hint(i,'跳杀条件不足 · 改用'+shots[kind])
   const aim={...this.aims[i]},diff=(manual?Math.min(this.eta,eta):eta)+lag-Math.min(.165,c.t*.59)
   const boost=charge>=.999&&b.energy*100>=cost[kind]+2?1:0
   this.plan.c=c;this.decision={action,kind,special,pressed:this.time,diff,aim,lane:lane(aim.x),boost,locked:eta<=.08}
   this.wind(i,kind,c,eta);this.grip(i,this.decision,c)
   debit(b,'stroke',cost[kind]+2*boost)
   return true
 }
 wind(i,kind,c,delay){
   const b=this.actors[i]
   b.shot={kind,time:-delay,contact:{x:c.x,y:c.y,z:c.z},back:false,sounded:false,manual:!this.bot(i)}
   b.cool=delay+attributes(b,kind).recovery/1000
 }
 launch(i,c,kind,goal,q,serve=false,feeding=false){
   const {opts:o,decision:d}=this,b=this.actors[i]
   const special=this.special=d?.special||null
   const skill=special?b.player:-1,mark={...goal}
   if(special){
     b.focus=0;this.slow=slowTicks
     if(skill===0)b.energy=clamp(b.energy+.03)
     if(skill===2){debit(b,'stroke',4);b.cool+=.10}
     if(skill===3)b.cool*=.66
   }
   const attr=attributes(b,kind),boost=d?.boost||0
   const power=serve?.85:special==='rush'?(skill===2?1.00:skill===3?.99:skill===1?.93:.96):clamp(.78+.22*q+.04*boost-.045*tired(b.energy),0,1.04)
   const velocity=skill===2&&kind==='smash'?72:maxVel[kind]||58
   const budget=serve?Infinity:Math.min(velocity,velocity*(special==='rush'?1:.94)*power*attr.speed)
   let risk=0
   if(!serve&&!feeding){
     const accuracy=[.2,.28,.81,.51][skill]??1
     const a=this.random()*Math.PI*2,r=(.016+.34*(1-q)**1.25)*attr.spread*Math.sqrt(this.random())*accuracy
     goal.x+=side(i)*r*Math.cos(a);goal.z+=side(i)*r*Math.sin(a)
     // A lower tape margin drives the smash faster or cuts the soft shot
     // tighter, without a speed multiplier applied to an airborne shuttle.
     if(special==='rush'&&['smash','kill','drive'].includes(kind))risk=skill===2?.022:skill===3?.043:.025
     else if(special==='veil')risk=skill===1?.111:skill===2?.074:.054
     else if(q<.73&&!special)risk=(.73-q)*this.random()*1.9
   }
   const path=kind==='clear'&&skill===0?'punch':kind==='clear'&&[1,3].includes(skill)?'push':baseType(kind)
   const params=[c,goal,path,power,risk,budget]
   const f=fly(...params),speed=Math.round(f.speed*3.6)
   this.lastKind=serve?'serve':kind
   if(this.doubles&&!serve)this.receiver=receiverFor(this,f,i)
   const j=this.doubles?this.receiver:1-i
   this.fault=f.net?'':fault(f.target,i,serve,this.side,this.doubles)
   // An ordinary wide shot can still be intercepted. A faulty service or
   // a shuttle falling back on the hitter's own side cannot be returned.
   const invalid=f.net||!!this.fault
   if(!serve&&this.fault==='出界')this.fault=''
   let quality=null
   if(!feeding){
     quality=gradeShot(q,mark,f,this.actors[j],b.energy,invalid,serve,special)
     quality.gain=Math.min(100-b.focus,quality.gain)
     b.focus+=quality.gain;b.quality=quality
   }
   this.rally++
   if(feeding&&o.mode==='duel')this.rally=0
   const stat=this.totals[i]
   for(const z of this.totals)z.best=Math.max(z.best,this.rally)
   if(!serve&&!feeding){
    stat.hits++;stat.perfect+=+(quality.total>=86);stat.smash+=+['smash','jump'].includes(kind);stat.speed=Math.max(stat.speed,speed)
   }
   if(!feeding)recordHit(this,i,kind,f,d)
   this.params=params;this.flight=f;this.ball=f.at(0);this.air=0;this.hitter=i;this.state='flight';this.elapsed=0
   this.delay=this.bot(j)?[.22,.155,.105][o.level]+this.random()*[.07,.065,.06][o.level]:.058
   if(this.doubles&&this.bot(j))this.delay*=serve?.54:.80
   // A telegraphed overhead allows an earlier split step. Counter players
   // read the wind-up sooner, but still cover the actual distance on foot.
   if(this.bot(j)&&['jump','smash'].includes(kind))this.delay=Math.max(.068,this.delay-(this.actors[j].player===3?.048:.024))
   // On a short serve, plan for the actual receiving split step. A bot
   // cannot intercept as early as a player who is already moving.
   const shortServe=serve&&kind==='net'&&this.bot(j)
   this.plan=chooseContact(f,this.actors[j],j,shortServe?this.delay+.035:.058)
   this.plan.hold=shortServe
   if(feeding&&o.mode==='learn'&&o.feed===4)this.plan.c=f.frames.find(v=>v.t>f.crossing&&v.y<=.52)||this.plan.c
   this.receivable=false;this.actors[j].rushed=this.actors[j].shot?.kind==='miss'&&this.actors[j].cool>0
   if(!this.bot(j)){
     const s=side(j),v=this.plan.c
     this.plan.x=clamp(v.x-s*.16,-2.9,2.9)
     this.plan.z=s*clamp(s*v.z+.60,.64,7.14)
     if(feeding&&o.mode==='learn'&&o.feed===4){this.plan.x=0;this.plan.z=2.25}
   }
   this.plan.ignore=!!this.fault||f.net||edge(f,this.doubles);this.failed=false;this.passed=false
   this.defense=!this.fault&&!f.net?defenseTicks(kind,this.plan.c.t):0
   this.aiAt=Math.max(this.delay,this.plan.c.t-(.125+this.random()*.17))
   this.flips.fill(false)
   if(!this.actors[j].jump&&!this.actors[j].fall)this.actors[j].split=.09
   this.events.push({tick:this.frame,attempt:this.attempt,i,kind:serve?'serve':kind,special,quality,q,speed,goal:f.target,contact:{x:c.x,y:c.y,z:c.z},energy:b.energy,main:b.main,back:b.shot?.back,diff:d?.diff,changed:!!d?.changed})
   if(!feeding)this.emit('hit',{side:i,fatigue:tired(b.energy),kind:serve?'serve':kind,special,denied:d?.denied,quality,q,speed,c,boost,back:b.shot?.back,early:d?.diff>.064,diff:d?.diff,changed:d?.changed})
   this.decision=null
 }
 resolve(i){
   const d=this.decision
   if(!d||this.failed)return
   const c=this.plan.c,b=this.actors[i],dr=dist(b,c),ahead=(b.z-c.z)*side(i)
   const dive=d.kind==='dive',r=dive?1.75:reach(c.y)
   if(dive?dr>r||ahead<-.12:!inReach(b,c,i,!this.bot(i))){
     this.failed=true;b.shot.missed=true
     b.quality={contact:0,placement:0,total:0,gain:0,miss:true}
     this.hint(i,'距离不足 · 提前跑位')
     return
   }
   debit(b,'reach',stretchCost(dr,r,d.kind))
   if(this.opts.mode==='duel'&&this.fmt.attacks===3&&this.hitter===this.server){
     this.emit('hit',{side:i,kind:d.kind,c,q:.65,speed:0,back:b.shot.back,diff:d.diff})
     this.point(this.server,'三拍防守成功');return
   }
   const timing=clamp(1-Math.max(0,abs(d.diff)-.064)*(d.diff>0?3.5:5))
   const q=clamp(.5*timing+.3*clamp((1-dr/r)/.3)+.2*clamp(1-hypot(b.vx,b.vz)/5.6))
   if(d.special&&(q<.5||b.energy<.06)){
     d.special=null;d.denied=true
     this.hint(i,'出手失衡 · 保留能量')
   }
   const g=target(d.special||d.action,d.aim,i,false,this.side,d.kind)
   this.launch(i,c,d.kind,g,q)
 }

 decide(i){
   const c=this.plan?.c,{opts:o,actors,random:r}=this,b=actors[i],opp=actors[this.doubles?i^1:1-i]
   const s=side(i),l=o.level
   let action='long',aim={x:r()*.9-.45,y:r()*.85-.55}
   if(this.state==='ready'){
     if(r()<.5)action='touch'
     aim={x:-this.side*(.13+r()*.54),y:action==='touch'?r()*.16-.055:r()*.39-.34}
     if(this.doubles&&action==='long')aim.y=Math.max(-.12,aim.y)
   }else if(o.mode==='coop'){
     action=this.fmt.prev===2?'touch':'long';aim={x:0,y:.12}
   }else if(this.drill){
     action=o.feed===1?'touch':o.feed===2?'attack':'long'
   }else{
     const tight=dist(c,b)>1.04
     const history=this.events.slice(-12).filter(e=>e.i===i).slice(-3)
     const trend=history.reduce((n,e)=>n+Math.sign(e.goal.x),0)
     const away=-Math.sign(s*(opp.x+.14*opp.vx)+r()-.5)||1
     const shallow=abs(opp.z)>3.8,flat=c.y<1.94
     const plan=o.fixed?0:b.player
     if(c.y<.66&&dist(c,b)>1.31&&this.eta>=.18&&b.energy>=.3)action='dive'
     else if(c.y>1.68&&abs(c.z)<1.4)action='attack'
     else if(!tight&&c.y>=1.94&&r()<([.15,.32,.52][l]+(plan===2?.015:0)+(this.rally>9?.25:0)))action=c.y>=2.35&&this.eta>=.18&&b.energy>.3&&r()<.5?'jump':'attack'
     else if(flat&&c.y>=.9&&r()<(plan===3?.34:.39))action='drive'
     else if((shallow||r()<(plan===1?.48:.36))&&r()<.70)action='touch'
     if(r()<[.16,.09,.04][l]){aim={x:r()-.5,y:r()};action='long'}
     else {
      const dir=abs(trend)===3?-s*Math.sign(trend):away
      aim={x:dir*(.36+l*.11+r()*.38),y:action==='touch'?.22+r()*.32:-.76+r()*.84}
     }
     // A habitual centre clear leaves the attacker time for a steep angled reply.
     if(this.rally>=6&&c.y>1.96&&!tight){
       const last=this.events.slice(-6).filter(e=>e.i!==i)
       if(last.length===3&&last.every(e=>Math.abs(e.goal.x)<.84&&Math.abs(e.goal.z)>4.2)){
         action=r()<.74?'attack':'touch'
         aim={x:away*(.88+.12*r()),y:action==='attack'?-.93+1.83*r():.74+.24*r()}
       }
     }
   }
   if(b.energy<.29&&action==='attack'&&c?.y>1.95&&abs(c.z)>2&&r()<.52)action=abs(opp.z)>3.5?'touch':'long'
   if(this.state==='flight'){
     // Aim within a tactical margin. The same dispersion and fault rules apply.
     aim.x=this.doubles?clamp(aim.x*.88,-.855,.855):clamp(aim.x*.736,-.737,.737)
     aim.y=clamp(aim.y*.57,-.55,.46)
     if(armed(b)&&!this.training&&o.mode!=='coop'&&dist(c,b)<1.06&&
        (b.player!==2||c.y>1.94)){
       const openNet=b.player===2&&abs(opp.z)>4.65||b.player===3&&abs(opp.z)>3.78
       action=action==='touch'||openNet?'veil':'rush'
       if(b.player===3&&action==='rush')aim.x=Math.sign(aim.x||1)*Math.max(.635,Math.abs(aim.x))
       if(b.player===0){
         aim.x=Math.sign(aim.x||1)*Math.max(.665,Math.abs(aim.x))
         if(action==='rush')aim.y=-.44
       }
     }
   }
   this.aims[i]=aim
   this.press(action,0,i)
 }
 point(winner,why){
   if(this.state!=='flight'&&this.state!=='ready')return false
   const f=this.flight,net=!!f?.net,out=!!f&&!net&&(!!this.fault||edge(f,this.doubles))
   const last=this.hitter,mode=this.opts.mode
   const receiver=this.turn
   let w=winner??(net||out?1-team(last):team(last))
   if(net||out)this.totals[last].errors++
   this.requests=[];this.round++
   const r=settle(this,w,why||this.fault||(net?'下网':out?'出界':this.failed?'未能到位':'界内落地'))
   // Stars can decide a prediction match against the winner of its last rally.
   const pointWinner=mode==='predict'?w:r.w
   const extra=r.gameOver&&!r.final&&!this.training
   for(let i=0;i<this.actors.length;i++){
     const b=this.actors[i]
     if(!r.recovered)r.recovered=[]
     r.recovered.push(recover(b,extra))
     if(this.bot(i)){
       this.confirm[i]=true
       if(!this.opts.fixed&&(b.swaps||extra)&&b.reserve===1&&this.events.slice(-8).filter(e=>e.i!==i&&e.kind==='drive').length>=2)this.switches[i]=true
     }
   }
   this.log.push({seed:this.roundSeed,version:2,set:this.history.length+1-+(r.gameOver&&!this.training&&this.history.length>0),round:this.round,attempt:this.attempt,score:this.score.slice(),w:pointWinner,reason:r.reason,late:this.late,energy:this.actors.map(b=>b.energy),work:this.actors.map(b=>({...b.work})),rackets:this.actors.map(b=>b.main),tick:this.frame})
   if(!net&&!out&&!why&&!this.bot(receiver))this.miss={i:receiver,text:this.failed?'挥空 · 击球时离球太远':this.receivable?'已到位 · 错过出手时机':'没到位 · 提前向蓝圈移动'}
   this.result={...r,net,out,pointWinner,win:r.w===0}
   this.server=this.doubles?nextServer(this,r.w):mode==='predict'?1-this.server:this.training?1:r.w
   this.state='point';this.elapsed=0;this.plan=null;this.decision=null
   if(f&&!why)this.emit(net?'net':'land',this.ball)
   this.emit('point',this.result)
   return true
 }
 next(){
   if(this.state!=='point')return
   if(this.opts.mode==='learn'&&this.opts.feed===5){
     const ok=this.switches[0]
     this.fmt.detail.at(-1).ok=ok
     this.fmt.completed+=+ok
     this.score[+!ok]++
     if(this.result.final)this.result.win=this.fmt.completed>=3
   }
   if(this.result.final){this.state='over';this.emit('over',this.result);return}
   for(const [i,b] of this.actors.entries()){
     if(this.switches[i]){
       ;[b.main,b.reserve]=[b.reserve,b.main];b.swaps=0
     }
     if(this.result.gameOver||this.training)b.swaps=1
   }
   if(this.result.gameOver){this.score=[0,0];this.mid=false}
   this.ready()
 }
 run(i){
   const b=this.actors[i],s=side(i),k=this.inputs[i]
   if(this.state!=='flight'&&this.state!=='point')return
   const ai=this.bot(i)||k.auto===true&&!(k.mx||k.mz||k.KeyA||k.KeyD||k.KeyW||k.KeyS)
   let goal={x:b.x,z:b.z,stop:this.state==='point'}
   if(ai&&!goal.stop){
     const chase=i===this.turn
     if(chase&&this.air>=this.delay&&this.plan&&(!this.plan.ignore||this.decision)){
       goal.x=this.plan.x;goal.z=this.plan.z
     }else if(this.doubles)goal=cover(this,i)
     else if(!chase&&this.flight){
       goal.x=this.flight.target.x*.16
       goal.z=s*(abs(this.flight.target.z)<2.1?2.81:3.56)
     }else if(!chase||this.bot(i)&&!this.plan.hold){goal.x=0;goal.z=s*3.46}
     if(this.doubles)goal=avoidPartner(this,i,goal)
   }
   if(!ai&&k.fine)goal=fineStep(this,i,b,k)||goal
   const mag=move(b,i,goal,k,!ai,step)
   if(mag)this.emit('step',{i,b:{x:b.x,z:b.z},mag})
 }
 tick(){
   if(this.state==='over')return
   // Both seats consume the same slow-motion and fast-defense clocks in
   // fixed steps. Commands arriving between simulated frames stay queued.
   if(this.cue>0){this.cue--;return}
   if(this.slow>0){if(--this.slow%slowFactor)return}
   else if(this.defense>0&&--this.defense%3)return
   this.flush()
   this.frame++;this.time+=step;this.elapsed+=step
   for(let i=0;i<this.actors.length;i++){
     const b=this.actors[i],a=b.shot
     b.cool=Math.max(0,b.cool-step);b.split=Math.max(0,b.split-step)
     if(a){
       a.time+=step
       if(a.recovering>0&&this.state==='flight'){
         const cost=Math.min(a.recovering,step*1.2/.26)
         debit(b,'stroke',cost);a.recovering-=cost
       }
       if(!a.sounded&&a.time>=-(['jump','smash'].includes(a.kind)?.105:.064)){
         for(const [j,split] of this.actors.entries())if(team(i)!==team(j)&&!split.jump&&!split.fall)split.split=.155
         a.sounded=true;this.emit('swing',{i,s:{kind:a.kind}})
       }
       b.jump=a.kind==='jump'?.38*clamp(1-((a.time-.015)/.195)**2):0
       if(a.kind==='dive')b.fall=divePose(a.time).fall
       if((a.kind==='jump'&&a.time>=.21||a.kind==='dive'&&a.time>=.12)&&!a.landed){
         a.landed=true;this.emit('step',{i,b:{x:b.x},mag:6,fall:a.kind==='dive'})
       }
       if(a.time>(a.kind==='dive'?1.02:a.kind==='miss'?.25:.6)){b.shot=null;b.jump=b.fall=0}
     }
     this.run(i)
   }
   const o=this.opts,t=this.fmt
   if(this.state==='ready'){
     if(this.training||o.mode==='duel'){
       const a=this.delivery
       this.ball=this.toss(this.elapsed)
       if(this.elapsed>.48&&!this.actors[this.server].shot)this.wind(this.server,a.kind,a.c,.86-this.elapsed)
       if(this.elapsed>.86){
         this.feeding=false;this.launch(this.server,a.c,a.kind,a.target,.95,false,true)
         this.emit('hit',{kind:a.kind,side:this.server,feeding:true,c:a.c,speed:Math.round(this.flight.speed*3.6),q:.95})
       }
     }else if(this.bot(this.server)&&this.elapsed>(o.mode==='predict'?3.38:1.04))this.decide(this.server)
     else if(o.online&&this.elapsed>=12+(o.mode==='predict'&&this.round<6?3:0))this.point(1-team(this.server),'发球超时')
   }else if(this.state==='serve'){
     const i=this.server,d=this.decision
     if(this.actors[i].shot.time>=0)this.launch(i,this.service(i),d.action==='touch'?'net':'lift',target(d.action,d.aim,i,true,this.side),.97,true)
   }else if(this.state==='flight'){
     this.air+=step
     const f=this.flight,i=this.turn
     this.ball=f.at(Math.min(this.air,f.end))
     if(!this.fault&&!this.bot(i)&&!this.decision&&this.eta<=this.window&&!this.receivable){
       const c=contactNow(this,i)
       this.receivable=!!c&&this.actors[i].cool<=0&&inReach(this.actors[i],c,i)
     }
     if(!this.passed&&this.air>=this.plan.c.t-.048&&f.speed>=22&&dist(this.ball,this.actors[i])<1.55){
       this.emit('pass',{i,x:this.ball.x,speed:f.speed});this.passed=true
     }
     if(this.air>=f.end){
       if(o.mode==='duel'&&t.attacks===3&&this.hitter===this.server&&!edge(f)&&!f.net)this.point(this.server,'三拍防守成功')
       else this.point()
       return
     }
     if(this.bot(i)&&!this.decision&&!this.plan.ignore&&this.air>=this.aiAt&&this.eta>-.05){
       this.decide(i);this.aiAt+=.055
     }
     if(this.decision)redirect(this.decision,this.aims[i],this.eta,this.actors[i],Array.isArray(o.feint)?o.feint[i]:o.feint)
     if(this.eta<=0&&this.decision)this.resolve(i)
     else if(this.eta < -lateWindow&&!i&&!this.decision&&this.receivable)this.late=true
     if(o.mode==='coop'&&(t.done||this.rally>=13))this.point(+!t.done,'接力')
     if(o.mode==='duel'&&this.state==='flight'&&t.attacks===3&&this.hitter===this.server&&!this.flight.net&&!edge(this.flight)&&this.air>=this.flight.crossing)this.point(this.server,'三拍防守成功')
     if((o.mode==='learn'||o.mode==='week'&&o.feed===2)&&this.rally===2&&this.air>=this.flight.crossing)this.point(+!t.done,'练习')
     if(o.mode==='week'&&o.feed!==2&&this.rally>=7&&this.hitter===1)this.point(1,'未能在三拍内得分')
   }else if(this.state==='point'){
     const u=this.elapsed,c=this.flight?.at(this.flight.end)
     if(c&&this.flight.net)this.ball={...c,y:Math.max(.022,c.y-6*u*u),z:side(this.hitter)*(.048+.26*Math.min(.47,u))}
     else if(c){
       const d=.028*(1-Math.exp(-14*u))
       this.ball={...c,x:c.x+c.vx*d,z:c.z+c.vz*d,y:.023+abs(Math.sin(15*u))*.126*Math.exp(-6*u)}
     }
     if(this.elapsed+1e-9>=this.pointTime||this.result.gameOver&&!this.result.final&&this.confirm.every(Boolean))this.next()
   }
 }
}
