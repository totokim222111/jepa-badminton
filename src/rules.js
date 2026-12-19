import {clamp,height} from './flight.js'
import {outside,aimWidth} from './tactics.js'
export {slowTicks,slowFactor} from './tactics.js'
import {debit,motionCost,load,tired,fitness,cost} from './endurance.js'
export {cost}
export const players=[
 {name:'林澈',style:'拉吊',info:'高远、吊球偏差 −8% · 收拍 −4%',color:'#61dfb9'},
 {name:'陆川',style:'控网',info:'搓挡偏差 −8% · 收拍 −6%',color:'#74cfff'},
 {name:'韩朔',style:'强攻',info:'杀球上限 +2% · 杀球收拍 +7%',color:'#ff9674'},
 {name:'许遥',style:'防反',info:'抽挡收拍 −7% · 抽挡偏差 −5%',color:'#cdc3ff'}]
export const rackets=['均衡','疾风','重锋','细弦']
export const specs=['标准挥重 · 全面稳定','抽扑收拍 −5% · 高远与杀球速度 −3%','杀球速度 +3% · 抽扑收拍 +5%','搓吊挡偏差 −6% · 平抽速度 −3%']
// Impact-relative clock shared by simulation, projection and studio.
// Rig offsets never grant the player any free movement.
export function divePose(t){
 const ease=(a,b)=>{const k=clamp((t-a)/(b-a));return k*k*(3-2*k)}
 const enter=ease(-.205,.075),compress=ease(.048,.18)*(1-ease(.189,.39))
 const brace=ease(-.07,.094)*(1-ease(.385,.625)),knee=ease(.218,.522)
 const stand=ease(.442,1.02),push=ease(.223,.64)
 return {fall:enter*(1-.27*push-.73*stand),brace,knee,stand,compress,
   prone:enter*(1-.48*push-.52*stand),slide:ease(-.184,.23)*(1-ease(.355,.94))}
}
export const shots={serve:'发球',clear:'高远',lift:'挑球',drop:'吊球',net:'搓球',drive:'平抽',smash:'杀球',jump:'跳杀',kill:'扑网',dive:'鱼跃',block:'挡救',miss:'挥空'}
const recovery={miss:185,serve:200,net:180,block:260,lift:240,drop:250,clear:300,drive:150,kill:220,smash:320,jump:520,dive:1020}
export const caps={5:9,11:20,15:21,21:30}
export const won=(x,y,g=15)=>x>=g&&(x-y>=2||x>=caps[g])
export const modes={single:'快速对战',doubles:'双打对决',standard:'标准比赛',tour:'巡回挑战',drill:'专项训练',zones:'空当争夺',duel:'攻守轮换',predict:'隐藏意图',coop:'双人接力',week:'每周战术题',learn:'新手课堂'}
export const legalKit=k=>!!k&&[k.player,k.main,k.reserve].every(n=>Number.isInteger(n)&&n>=0&&n<4)&&k.main!==k.reserve
export const finishId=(v,max=4)=>Number.isInteger(v)&&v>=0&&v<=max?v:0
export const kit=(player=0,main=0,reserve=1,skin=0,suit=0)=>({player,main,reserve,skin:finishId(skin,2),suit:finishId(suit)})
export function attributes({player:p,main:r,energy},k){
 const f=fitness(energy)
 const heavy=k==='jump'||k==='smash',touch=k==='net'||k==='block',flat=k==='drive',fast=flat||k==='kill'
 let speed=0,spread=0,delay=0
 if(p===0&&(k==='clear'||k==='drop')){spread-=8;delay-=4}
 if(p===1&&touch){spread-=8;delay-=6}
 if(p===2&&heavy){speed+=2;delay+=7}
 if(p===3&&(flat||k==='block')){delay-=7;spread-=5}
 if(r===1){if(fast)delay-=5;if(heavy||k==='clear')speed-=3}
 if(r===2){if(heavy)speed+=3;if(fast)delay+=5}
 if(r===3){if(touch||k==='drop')spread-=6;if(flat)speed-=3}
 return {speed:f.speed*(1+clamp(speed,-4,4)/100),spread:f.spread*(1+clamp(spread,-8,8)/100),recovery:recovery[k]*f.recover*(1+clamp(delay,-7,7)/100)}
}
export const hand=(x,y,flip=false)=>(Math.abs(x)<=.25?(y<1.8)!==flip:x<0)
export const reach=y=>y>2.6?.89:y>2.1?1.04:1.31
// The last step is the reach of the racket, never a translation of the player.
// Keep a smaller envelope for an overhead than for a waist-height return.
export const handReach=y=>y>2.64?1.12:y>2.1?1.26:1.46
export function inReach(b,c,i,manual=true){
 const ahead=(b.z-c.z)*side(i)
 return ahead>=(manual?-.30:-.12)&&ahead<=(manual?1.42:1.22)&&
   Math.hypot(b.x-c.x,b.z-c.z)<=(manual?handReach:reach)(c.y)
}
export const lateWindow=.145
// Find an actual point on the descending trajectory near the planned intercept.
// Both the HUD and the authoritative simulation use this same test. No rewind.
export function contactNow(m,i=0,lag=0){
 const b=m.actors[i],f=m.flight,c=m.plan.c,s=side(i)
 if(f.net||m.air>=f.end-.012||m.eta < -lateWindow-lag)return null
 const first=m.air+.012
 const primary=c.t>=first?c:f.at(first)
 const legal=v=>v.t<f.end&&v.z*s>=.12&&v.y>=.23&&v.y<=2.64
 if(legal(primary)&&inReach(b,primary,i))return primary
 let best=null,rank=Infinity
 for(const v of f.frames){
   if(v.t>c.t+.24||v.t>m.air+m.window)break
   if(v.t<first||v.t<c.t-.13||!legal(v)||!inReach(b,v,i))continue
   const err=Math.abs(v.t-c.t)+.10*Math.abs((b.z-v.z)*s-.54)
   if(err<rank){rank=err;best=v}
 }
 return best||(legal(primary)?primary:null)
}
export function stroke(action,{x=0,y,z,vx=0,vy=0,vz=0},ctx={}){
 const {eta=0,energy=0,d=0,forward=true,depth=0,fit=true}=ctx
 if(action==='dive'){
  if(d>1.31||!fit)return forward&&d>1.31&&d<=1.75&&y>=.12&&y<=.65&&depth>=2&&energy>=30&&eta>=.18?'dive':null
  if(y<=1.58)return 'block'
  return null
 }
 if(action==='jump'&&y>=2.35&&y<=2.98&&Math.abs(z)>1.4&&energy>=25&&eta>=.18&&fit&&forward)return 'jump'
 if(action==='drive'&&y>=.83&&y<1.94)return 'drive'
 if(action==='long')return y>=1.8?'clear':'lift'
 if(action==='touch')return y>1.58?'drop':Math.hypot(vx,vy,vz)>=12||Math.abs(z)>1.98?'block':'net'
 if(Math.abs(z)<=1.4&&y>=height(x)+.1&&y<=2.3)return 'kill'
 return y>=1.94?'smash':y>=.83?'drive':'lift'
}
export function redirect(d,aim,eta,b,enable){
 if(d.locked||eta<=.08||!d.kind){d.locked=true;return}
 const width=aimWidth
 const k=d.lane,edge=.864/width
 let x=aim.x
 if((k===0&&Math.abs(x)>edge)||(k===1&&x<edge)||(k===-1&&x>-edge)){
  if(enable&&!d.changed&&b.energy>=.02&& !['kill','dive','serve'].includes(d.kind) &&
    (k===0?Math.abs(x)>edge+.15/width:k*x<edge-.15/width)){
   d.changed=true;d.lane=lane(x);debit(b,'stroke',2)
  }else x=k===0?clamp(x,-edge,edge):k*edge
 }
 d.aim={...aim,x}
}
export const lane=x=>Math.abs(x)<=.864/aimWidth?0:Math.sign(x)
export const baseType=k=>({kill:'smash',jump:'smash',block:'net',dive:'net'})[k]||k
export const maxVel={clear:58,lift:36,drive:43,smash:68,kill:32,jump:74,drop:25,net:10,block:15,dive:16}
export const side=i=>i&1?-1:1
export const edge=(f,pairs=false)=>outside(f.target,pairs)
export const seedRng=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
export function resetActor(b,x,z){
 return Object.assign(b,{x,z,vx:0,vz:0,jump:0,shot:null,cool:0,rushed:false,gait:0,split:0,fall:0,stepCount:0,heading:null,coast:0,work:load()})
}
export function actor(k){
 return resetActor({...k,energy:1,focus:0,quality:null,swaps:1},0,0)
}
export function newStats(){return {hits:0,perfect:0,smash:0,speed:0,best:0,errors:0}}
export function chooseContact(f,b,i,wait=0){
 const s=side(i),fit=fitness(b.energy),v=4.3*fit.move,accel=13*fit.accel
 let best,min=Infinity,low
 for(const c of f.frames){
   if(c.t<f.crossing||c.t>=f.end||s*c.z<.24||c.y<.12||c.y>2.64||c.vy>.8)continue
   const high=c.y>1.95,dx=(c.x-b.x)*s
   const x=clamp(c.x-s*(high?.28:dx<-.33?-.34:.34),-2.9,2.9)
   const z=s*clamp(s*c.z+(high?.50:.72),.64,7.14)
   const dist=Math.hypot(b.x-x,b.z-z)
   const available=Math.max(0,c.t-wait)
   const can=available<v/accel?.5*accel*available**2:v*(available-v/(2*accel))
   const penalty=1.7*Math.max(0,dist-can-.29)+.28*Math.abs(c.y-2.53)+.05*dist+.1*c.t
   if(c.y>=.23&&penalty<min){best={c,x,z};min=penalty}
   if(c.y<=.65&&!low)low={c,x,z}
 }
 return best||low||{c:f.at(Math.max(0,f.end-.055)),x:f.target.x,z:s*Math.min(7,Math.abs(f.target.z)+.7)}
}
// The blue marker is a stance slightly behind the interception, leaving
// space for the racket. Running to the ground impact would take us past it.
// In projected snapshots only the local seat (0) is ever predicted.
export function fineStep(m,i,b,keys,air=m.air){
 if(!keys.fine||keys.auto||keys.mx||keys.mz||keys.KeyW||keys.KeyA||keys.KeyS||keys.KeyD||
    m.state!=='flight'||(i===0?!m.incoming:m.turn!==i)||m.fault||m.failed||m.flight.net||
    !m.plan||m.plan.ignore||m.frozen||air<.058||air>=m.plan.c.t||b.fall||b.jump||
    b.shot?.kind==='dive'||b.shot?.kind==='miss')return null
 const {x,z}=m.plan
 const d=Math.hypot(x-b.x,z-b.z)
 if(d>1.1||d<=.035)return null
 return {x,z,fine:true}
}
export function move(b,i,goal,keys,manual,dt){
 const s=side(i)
 const mx=keys.mx||(+!!keys.KeyD-+!!keys.KeyA),mz=keys.mz||(+!!keys.KeyS-+!!keys.KeyW)
 const sprint=(mx||mz)&&(keys.ShiftLeft||keys.ShiftRight)&&b.energy>=.1
 const f=tired(b.energy),cap=(sprint?5.6:4.3)*(1-.096*f)
 const dx=goal.x-b.x,dz=goal.z-b.z
 const d=Math.hypot(dx,dz)
 // Ease the last few centimetres. Keep manual braking, inertia and costs.
 const limit=goal.fine?Math.min(.78,(d-.03)*5):cap
 const rate=Math.min(limit,Math.sqrt(2*16*d),d*10)/Math.max(d,.001)
 let vx=dx*rate,vz=dz*rate
 if(mx||mz||manual&&!goal.fine){const v=s*cap/Math.max(1,Math.hypot(mx,mz));vx=mx*v;vz=mz*v}
 const lock=b.shot&&(b.shot.kind==='dive'||(b.shot.kind==='jump'&&b.shot.time>=-.145&&b.shot.time<.21)||(b.shot.time>=0&&b.shot.time<.07))
 // A player already at the shuttle plants the racket foot for contact.
 // A deliberate move away cannot spoil a stroke already planted.
 const plant=manual&&b.shot&&b.shot.time<0&&b.shot.time>=-.24&&
    b.shot.kind!=='dive'&&b.shot.contact&&inReach(b,b.shot.contact,i)&&
    (b.shot.contact.x-b.x)*vx+(b.shot.contact.z+s*.56-b.z)*vz<=0
 if(goal.stop||lock||plant)vx=vz=0
 const braking=b.vx*(vx-b.vx)+b.vz*(vz-b.vz)<0
 // A short plant on key-up and a decisive push-off when changing directions.
 const accel=manual?(plant?44:braking?(mx||mz?27:40):20):(braking?16:13)
 const k=Math.min(1,accel*(1-.135*f)*dt/Math.max(.0001,Math.hypot(vx-b.vx,vz-b.vz)))
 b.vx+=(vx-b.vx)*k;b.vz+=(vz-b.vz)*k
 if(lock&&b.shot.kind==='dive'){b.vx=0;b.vz=0}
 const x0=b.x,z0=b.z
 b.x=clamp(b.x+dt*b.vx,-3.19,3.19)
 b.z=s*clamp(s*(b.z+dt*b.vz),.58,7.42)
 if(manual){
   if(Math.abs(b.x)>=3.19)b.vx=0
   if(Math.abs(b.z)<=.58||Math.abs(b.z)>=7.42)b.vz=0
 }
 const speed=Math.hypot(b.x-x0,b.z-z0)/dt
 if(!goal.stop)motionCost(b,b.x-x0,b.z-z0,dt,sprint&&!lock)
 b.gait+=speed*dt/(.77+speed*.064)
 if(b.gait>=1){b.gait--;b.stepCount++;return speed}
 return 0
}
