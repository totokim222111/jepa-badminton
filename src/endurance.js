import {clamp} from './flight.js'
// All costs below are in points out of 100. Only the simulation changes energy.
// Fast recovery is paired with a smaller interval gain. Same input for both seats.
export const profiles=[
 {rest:7,interval:34,label:'稳定续航'},
 {rest:7.5,interval:30,label:'短歇回气'},
 {rest:6.5,interval:39,label:'局间蓄力'},
 {rest:7.2,interval:33,label:'相持回稳'}]
export const cost={serve:1,net:1.2,block:1.5,lift:2.5,drop:2.1,clear:3.3,drive:3.6,kill:5.5,smash:9,jump:14,dive:18}
export const tired=energy=>clamp((.94-(energy??1))/.86)
export const profile=b=>profiles[b.player]??profiles[0]
export const load=()=>({metres:0,travel:0,turn:0,stroke:0,reach:0,spent:0,rest:0,turns:0})
export function debit(b,type,amount){
 const points=Math.min(b.energy*100,Math.max(0,amount))
 b.energy=Math.max(0,b.energy-points/100)
 if(b.work){b.work[type]+=points;b.work.spent+=points}
}
export function motionCost(b,dx,dz,dt,sprint){
 const dist=Math.hypot(dx,dz),speed=dist/dt
 const track=b.work
 if(!track)return
 track.metres+=dist
 debit(b,'travel',dist*(.46+.19*clamp(speed/4.3)+(sprint?.72:0)))
 // Retain the last fast heading during a short braking phase. Angle accumulates
 // over small steps too. A wall, stationary key hold or slow shuffle costs no turn.
 b.coast=(b.coast||0)+dt
 if(speed<1.18)return
 const x=dx/dist,z=dz/dist
 if(b.heading&&b.coast<.265){
   const h=b.heading,dot=clamp(x*h.x+z*h.z,-1,1)
   const rad=Math.acos(dot)
   if(rad>Math.PI*.285){
     const speedFactor=clamp(h.peak/4.3)
     debit(b,'turn',(.38+rad*.59)*speedFactor)
     track.turns++
     b.heading=null
   }else if(rad<.12)h.peak=Math.max(h.peak,speed)
 }
 if(!b.heading||b.coast>=.265)b.heading={x,z,peak:speed}
 b.coast=0
}
export function recover(b,interval){
 const w=b.work,p=profile(b)
 w.before=b.energy
 // Breathing room under pressure, capped so that conserving energy still pays.
 const catchUp=11*clamp((.57-b.energy)/.57)**1.3
 b.energy=clamp(b.energy+(p.rest+catchUp)/100)
 const afterPoint=b.energy
 if(interval)b.energy=clamp(b.energy+p.interval/100)
 w.rest=(b.energy-w.before)*100
 return afterPoint
}
export function stretchCost(dr,r,kind){
 if(kind==='dive')return 0
 const t=clamp((dr/r-.74)/.26)
 return t*t*4.6
}
export function fitness(energy){
 const f=tired(energy)
 return {move:1-.096*f,accel:1-.135*f,speed:1-.065*f,spread:1+.14*f,recover:1+.12*f}
}
