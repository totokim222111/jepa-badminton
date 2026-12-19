import {chooseContact,inReach,side,kit} from './rules.js'
import {clamp} from './flight.js'

// Seats 0 + 2 and 1 + 3 are partners. The lower bit is always the team.
export const team=i=>i&1
export const partner=i=>i^2
export function pairKits(me,opponent,preferred){
 const free=[0,1,2,3].filter(n=>n!==me.player&&n!==opponent.player)
 const mate=free.includes(preferred)?preferred:free[0]
 const rival=free.find(n=>n!==mate)
 return [me,opponent,kit(mate,1,3,0,2),kit(rival,2,0,0,3)]
}

// right records service courts, not the actual position during a rally.
export function nextServer(m,winner){
 if(team(m.server)===winner)m.right[winner]^=2
 return m.right[winner]^((m.score[winner]&1)*2)
}
export function servicePositions(m){
 const other=team(m.server)^1
 m.receiver=m.right[other]^(m.side<0?2:0)
 return m.actors.map((_,i)=>{
   const front=i===m.server||i===m.receiver
   const sign=side(i)
   return [sign*m.side*(front?(i===m.server?.58:1.05):-1.29),
     sign*(front?(i===m.server?2.85:2.57):4.57)]
 })
}

// Compare the time and footwork to a reachable intercept, then stick with
// that assignment. Only an explicit, reachable human intercept can change it.
export function receiverFor(m,flight,hitter){
 const first=team(hitter)^1
 function effort(i){
   const b=m.actors[i],p=chooseContact(flight,b,i,.058)
   const d=Math.hypot(p.x-b.x,p.z-b.z)
   const late=Math.max(0,d-.65-Math.max(0,p.c.t-.20)*4.3)
   return d+1.7*late+b.cool*2+(1-b.energy)*.38+(m.bot(i)?.24:0)
 }
 return effort(first)<=effort(first+2)?first:first+2
}
export function canIntercept(m,i){
 return m.opts.mode==='doubles'&&m.state==='flight'&&m.rally>1&&m.receiver===partner(i)&&
   !m.failed&&!m.fault&&!m.decision&&!m.flight.net&&m.actors[i].cool<=0&&
   m.eta<=m.window&&m.eta>=0&&inReach(m.actors[i],m.plan.c,i)
}

export function cover(m,i){
 const s=side(i),mate=m.actors[partner(i)],self=m.actors[i]
 const incoming=team(i)!==team(m.hitter)
 const lane=(self.x<mate.x?-1:1)
 const offset=clamp(m.flight.target.x*.20,-.54,.54)
 if(incoming){
   const p=m.plan
   if(i===m.receiver)return self
   // Cover the space the receiver is leaving, staying clear of the run-up.
   return {x:(p.x>0?-1:1)*1.29,z:s*(Math.abs(p.z)<3.05?4.32:2.55)}
 }
 if(['smash','kill','jump','drop','net','serve'].includes(m.lastKind)){
   const front=Math.abs(self.z)<Math.abs(mate.z)
   return {x:offset+lane*(front?.74:1.05),z:s*(front?1.91:4.52)}
 }
 return {x:lane*1.41+offset,z:s*3.57}
}

// A soft separation force before integration keeps idle partners out of
// the striking lane. Manual movement always takes priority.
export function avoidPartner(m,i,goal){
 const b=m.actors[i],mate=m.actors[partner(i)]
 const dx=b.x-mate.x,dz=b.z-mate.z,d=Math.hypot(dx,dz)
 if(d>1.24||m.turn===i)return goal
 const force=(1.24-d)*1.9
 return {x:clamp(goal.x+force*(d>.05?dx/d:i<2?-1:1),-2.9,2.9),
    z:side(i)*clamp(Math.abs(goal.z+force*dz/Math.max(d,.05)),.7,6.85)}
}
