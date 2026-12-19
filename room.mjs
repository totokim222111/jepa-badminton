import {team,canIntercept} from './src/doubles.js'
import {Match,legalKit,kit} from './src/game.js'
import {protocol,perspective,eventFor,review} from './src/sync.js'
import {step,clamp} from './src/flight.js'
import {randomBytes,randomInt} from 'node:crypto'
const modes=['standard','zones','duel','predict','coop','doubles']
const id=()=>randomBytes(16).toString('hex')
const modesafe=mode=>modes.includes(mode)?mode:'standard'
const seat=()=>({token:id(),kit:kit(),ready:false,last:0,live:false,until:0,used:false,seq:0,held:null})
const axes=['KeyA','KeyS','KeyD','KeyW','ShiftLeft','ShiftRight']
const out=(c,op,p={})=>c?.send({op,...p})
export const sendError=(c,error)=>out(c,'error',{error})
export class Lobby{
 constructor(onResult=()=>{}){this.rooms=new Map();this.onResult=onResult}
 receive(c,p,now=Date.now()){
   if(!p||typeof p!=='object'||Array.isArray(p)||typeof p.op!=='string')return
   if(p.op==='pong'){
     if(c.stamp&&c.stamp===p.t){
       // Median guards a single blocked event loop or retransmission.
       c.samples=[...(c.samples||[]).slice(-4),clamp(now-c.stamp,0,500)]
       c.ping=c.samples.slice().sort((a,b)=>a-b)[(c.samples.length-1)>>1]
       c.stamp=0
     }
     return
   }
   if(c.room)return c.room.input(c,p,now)
   if(p.version!==protocol)return sendError(c,'版本不一致，请所有人从同一个 2.4 房间地址打开')
   let room=this.rooms.get(p.code)
   if(p.op==='create'){
     let code
     do{code=Array.from({length:6},()=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[randomInt(32)]).join('')}while(this.rooms.has(code))
     room=new Room(code,now,p.mode,this.onResult);this.rooms.set(code,room)
     return room.attach(c,0,now)
   }
   if(!room||room.dead)return sendError(c,'房码无效或已过期')
   const i=room.seats.findIndex(s=>s.token===p.token)
   if(i>=0){
     const s=room.seats[i]
     if(s.until&&now>=s.until)room.tick(now)
     if(room.dead||room.seats[i]!==s)return sendError(c,'席位已过期')
     return room.attach(c,i,now)
   }
   if(p.op==='resume')return sendError(c,'无法恢复原席位，连接凭证失效或服务已重启')
   if(p.op!=='join')return
   if(room.status!=='lobby')return sendError(c,'比赛已开始')
   if(now>=room.expiry&&room.seats.some(s=>!s.live))return sendError(c,'邀请已过期')
   const order=p.partner?[2,1,3]:[1,2,3]
   const next=order.find(j=>room.seats[j]&&!room.seats[j].live&&!room.seats[j].until)
   if(next===undefined)return sendError(c,'房间已满')
   room.attach(c,next,now)
 }
 tick(now=Date.now()){
   for(const [code,r] of this.rooms){
     try{r.tick(now)}catch(e){console.error(e);r.finish(-1,'服务故障 · 无结果',now)}
     if(r.dead)this.rooms.delete(code)
   }
 }
}
export class Room {
 constructor(code,now,mode,onResult){
   this.invalid=[];this.revision=0;this.code=code;this.status='lobby';this.mode=modesafe(mode);this.seats=Array.from({length:this.mode==='doubles'?4:2},seat)
   this.expiry=now+600000;this.last=now;this.debt=0;this.nextSend=0;this.onResult=onResult;this.again=this.seats.map(()=>false)
   this.count=0;this.until=0;this.nextHeart=0;this.first=randomInt(2)
 }
 attach(c,i,now){
   const b=this.seats[i],old=b.c
   if(old){old.room=null;out(old,'revoked');old.close?.()}
   b.c=c;c.room=this;c.i=i;b.live=true;b.seq=0;b.last=now;b.until=0;b.token=id()
   out(c,'seat',{i,code:this.code,token:b.token})
   if(this.status==='frozen'&&this.seats.every(b=>b.live)){
     this.status='resume';this.until=now+3000;this.last=now
   }
   if(this.m)this.push(now,true);this.info(now)
 }
 info(now){
   for(const s of this.seats)out(s.c,'room',{code:this.code,stage:this.status,first:this.first,mode:this.mode,game:this.game,revision:this.revision,
    left:Math.max(0,(this.status==='frozen'?Math.max(...this.seats.map(b=>b.until)):this.until)-now),
    seats:this.seats.map(a=>({live:a.live,ready:a.ready,used:a.used,bot:!!a.bot,reserved:!!a.until})),again:this.again,final:this.final})
 }
 reset(now){
   this.revision++;this.status='lobby';this.m=null;this.until=0;this.final=null;this.game=null;this.again=this.seats.map(()=>false)
   for(const b of this.seats){b.ready=!!b.bot;b.used=false;b.held=null}
   this.info(now)
 }
 leave(c,now){
   const i=c.i
   if(this.m?.result?.final&&this.status!=='ended')return this.complete(now)
   if(this.status==='play'||this.status==='frozen'||this.status==='resume')return this.finish(1-team(i),'主动退赛',now)
   if(i===0){
     for(const s of this.seats){out(s.c,'left');if(s.c)s.c.room=null}
     this.dead=true;return
   }
   c.room=null;out(c,'left');this.seats[i]=seat();this.expiry=now+600000;this.reset(now)
 }
 input(c,p,now){
   const m=this.m,i=c.i,b=this.seats[i]
   if(this.dead||b.c!==c||!b.live)return
   b.last=now
   if(p.op==='heart')return
   if(p.op==='leave')return this.leave(c,now)
   if(this.status==='ended'){
     if(p.op==='again'&&p.game===this.game){
       if(!p.yes){this.reset(now);return}
       if(!this.again.some(Boolean))this.until=now+30000
       this.again[i]=true
       if(this.again.every((v,j)=>v||this.seats[j].bot)){this.first^=1;this.reset(now)}
       else this.info(now)
     }
     return
   }
   if(['lobby','countdown'].includes(this.status)){
     if(p.op==='mode'&&!i){
       const mode=modesafe(p.mode)
       if(mode!=='doubles'&&this.seats.slice(2).some(s=>s.live&&!s.bot||s.until))return
       if(mode!=='doubles'){
         this.seats.length=2
         if(this.seats[1].bot)this.seats[1]=seat()
       }else if(this.seats.length===2)this.seats.push(seat(),seat())
       this.mode=mode;this.reset(now);return
     }
     if(p.op==='fill'&&!i&&this.mode==='doubles'){
       if(this.seats.some(s=>s.bot)){
         this.seats=this.seats.map(s=>s.bot?seat():s)
       }else if(this.seats.filter(s=>s.live).length>=2){
         this.seats.forEach((s,j)=>{
           if(!s.live&&!s.until)Object.assign(s,{bot:true,live:true,kit:kit(j,j,j?0:1,0,j)})
         })
       }
       this.reset(now);return
     }
     if(p.op==='kitChange'){this.reset(now);return}
     if(p.op==='ready'){
       if(p.revision!==this.revision)return
       if(p.ready&&(!legalKit(p.kit)||!this.seats.every(s=>s.live)))return sendError(c,'等待选手到齐并选择两支不同型号的球拍')
       if(p.ready)b.kit=kit(p.kit.player,p.kit.main,p.kit.reserve,p.kit.skin,p.kit.suit)
       b.feint=!!p.feint;b.ready=!!p.ready
       if(this.seats.every(b=>b.ready&&b.live)){
         if(this.status!=='countdown'){this.status='countdown';this.until=now+3000}
       }else{this.status='lobby';this.until=0}
       this.info(now)
     }
     return
   }
   const reject=why=>{
     this.invalid.push({i,tick:m?.frame,why})
     if(this.invalid.length>50)this.invalid.shift()
   }
   if(!m||this.status!=='play')return
   if(!Number.isSafeInteger(p.seq)||p.seq<=b.seq)return reject('sequence')
   if(p.game!==this.game||p.attempt!==m.attempt)return reject('stale')
   if(p.op==='hit'&&i!==m.turn&&!canIntercept(m,i))return reject('seat')
   b.seq=p.seq
   if(p.op==='control'||p.op==='hit'){
     if(Number.isFinite(p.aim?.x)&&Number.isFinite(p.aim?.y))m.aims[i]={x:clamp(p.aim.x,-1,1),y:clamp(p.aim.y,-1,1),...(p.aim.spot===true?{spot:true,pairs:m.doubles}:{})}
     if(p.op==='control'){
       const keys=m.inputs[i]=Object.fromEntries(axes.map(k=>[k,!!p.keys?.[k]]))
       if(p.keys?.auto===true)keys.auto=true
       else if(p.keys?.fine===true)keys.fine=true
       for(const axis of ['mx','mz'])if(Number.isFinite(p.keys?.[axis]))keys[axis]=clamp(p.keys[axis],-1,1)
     }
   }
   if(p.op==='swap'){m.swap(i);this.nextSend=0}
   if(p.op==='confirm')m.confirmBreak(i)
   if(p.op==='call')m.call(i,p.v)
   if(p.op==='flip')m.flip(i)
   if(p.op==='release'){
     b.held=null;m.inputs[i]={}
     m.requests=m.requests.filter(r=>r.i!==i||!r.buffer)
     return
   }
   if(p.op==='cancelHold'){b.held=null;return}
   if(p.rally!==m.rally)return reject('rally')
   if(p.op==='whiff'){
     b.held=null
     if(i===m.hitter&&m.whiff(i,'未到接球回合'))this.nextSend=0
     return
   }
   if(p.op==='hold'&&m.actors[i].cool<=0&&m.state==='flight'&&m.turn===i&&m.eta>m.window&&!b.held&&['long','touch','attack'].includes(p.action))b.held={action:p.action,time:m.time}
   if(p.op==='hit'){
     // Only round trips measured by this socket can relax a late press.
     // Never award a point, change a flight or rewind a grounded shuttle here.
     const lag=Math.min(.10,(c.ping||0)/2000)
     const charge=b.held?.action===p.action&&m.time-b.held.time>=.38?1:0
     b.held=null;m.request(p.action,charge,i,lag,reject)
     this.nextSend=0
   }
 }
 begin(now){
   this.game=id();this.final=null;this.count++;this.status='play';this.until=0
   this.queue=[];this.debt=0;this.last=now;this.nextSend=0;this.oldPath=null
   this.m=new Match({online:true,mode:this.mode,level:this.mode==='doubles'?1:0,computers:this.seats.flatMap((s,j)=>s.bot?[j]:[]),first:this.first,feint:this.seats.map(s=>s.feint),kits:this.seats.map(b=>b.kit)},(name,p)=>{
     if(name==='hit'&&p.special){
       // Schedule the orbit after a brief shared impact hold. A fast seat
       // waits for the slower seat's receipt instead of cutting on arrival.
       const rtt=Math.max(...this.seats.map(s=>s.c?.ping||0))
       this.m.cue=Math.ceil(clamp(.028+rtt/2000,.035,.146)/step)
     }
     if(name==='hint'){this.nextSend=0}
     this.queue.push([name,p])
     if(name==='hit'||name==='ready'){
       for(const b of this.seats)b.held=null
       this.nextSend=0
     }
     if(name==='point')this.nextSend=0
     if(name==='point'&&p.gameOver&&!p.final)for(const b of this.seats)b.used=false
   })
   this.info(now);this.push(now,true)
 }
 push(now,full=false){
   const m=this.m
   if(!m)return
   const sequence=this.sequence=(this.sequence??0)+1
   for(const [i,b] of this.seats.entries()){
     if(!b.c||!b.live)continue
     // Each flight snapshot is independently decodable after a skipped
     // launch frame. Only the six trajectory parameters go over the wire.
     const state=perspective(m,i,full||m.state==='flight'||b.needPath||m.flight!==this.oldPath)
     state.heldKeys=m.inputs[i]
     if(this.final||this.status==='ended')state.log=review(m,i)
     state.ack=b.seq
     state.sequence=sequence
     state.sent=now
     state.rtt=b.c.ping||0
     state.buffered=m.requests.some(r=>r.i===i&&r.buffer)
     state.frozen=this.status==='frozen'||this.status==='resume'
     if(i===1&&this.mode==='predict'&&state.result)state.result.reason=state.result.reason.replace(/你猜|对手猜/,t=>t==='你猜'?'对手猜':'你猜')
     b.needPath=out(b.c,'frame',{game:this.game,state,events:this.queue.filter(([n,v])=>n!=='over'&&(n!=='hint'||v.i===i)).map(e=>e[0]==='hint'?['hint',{i:0,text:e[1].text}]:eventFor(e,i,this.mode==='coop'))})===false
   }
   this.queue=[];this.nextSend=now+(m.state==='flight'||m.state==='serve'?22:40);this.oldPath=m.flight
 }
 complete(now){
   const m=this.m
   this.finish(this.mode==='coop'?m.result.win?'both':'none':m.result.w,'正常结束',now)
 }
 finish(w,reason,now){
   if(this.final)return
   this.final={w,reason,game:this.game,score:this.m?.score,history:this.m?.history}
   if(this.m)this.push(now,true)
   this.status='ended';this.expiry=now+600000;this.until=0
   this.onResult?.(this.final,this.m,this.invalid)
   this.info(now)
 }
 disconnect(i,now){
   const b=this.seats[i]
   if(!b.live)return
   b.live=false;b.c=null;b.ready=false;b.held=null
   if(this.status==='ended')return
   b.until=now+30000
   if(!this.m){
     this.revision++;this.status='lobby';this.until=0;for(const s of this.seats)s.ready=!!s.bot
   }else{
     if(b.used)b.until=now
     b.used=true
     if(this.status!=='frozen'){
       if(this.m.state==='point'&&this.m.result.final){this.complete(now);return}
       this.status='frozen';this.m.rollback();this.m.inputs=this.seats.map(()=>({}));this.debt=0
       this.push(now,true)
     }
   }
   this.info(now)
 }
 tick(now){
   if(this.dead)return
   if(now>=this.nextHeart){
    for(const b of this.seats)if(b.c&&b.live){b.c.stamp=now;out(b.c,'ping',{t:now})}
    this.nextHeart=now+2000
   }
   for(const [i,b] of this.seats.entries()){
     if(b.live&&!b.bot&&now-b.last>=6000)this.disconnect(i,now)
   }
   if(this.status==='ended'){
     if(this.until&&now>=this.until)this.reset(now)
     if(now>=this.expiry){this.dead=true;for(const s of this.seats)out(s.c,'left')}
     return
   }
   const overdue=this.seats.map(s=>!s.live&&s.until&&s.until<=now)
   if(!this.m){
     if(overdue[0]||this.seats.some(s=>!s.live)&&now>=this.expiry){for(const s of this.seats)out(s.c,'left');this.dead=true;return}
     if(overdue.some(Boolean)){
       this.seats=this.seats.map((s,i)=>overdue[i]?seat():s)
       this.expiry=now+600000;this.reset(now)
     }
     if(this.status==='countdown'&&now>=this.until)this.begin(now)
     return
   }
   if(this.status==='frozen'){
     const absent=t=>this.seats.some((s,i)=>team(i)===t&&!s.live)
     const lost=t=>overdue.some((v,i)=>v&&team(i)===t)
     if(lost(0)&&lost(1))this.finish(-1,'双方掉线 · 无结果',now)
     else for(const t of [0,1])if(lost(t)&&!absent(1-t))this.finish(1-t,'掉线判负',now)
     return
   }
   if(this.status==='resume'){
     if(now<this.until)return
     this.last=now;this.status='play';this.info(now);this.push(now,true)
   }
   this.debt+=Math.min(.3,(now-this.last)/1000);this.last=now
   while(this.debt>=step&&this.m.state!=='over'){
     const m=this.m
     m.tick();this.debt-=step
   }
   if((this.nextSend<=now&&this.m.requests.every(r=>r.buffer))||this.m.state==='over')this.push(now)
   if(this.m.state==='over')this.complete(now)
 }
}
