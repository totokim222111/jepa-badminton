// SI units. Parameterise by horizontal travel u, so even a 100 m/s
// smash has equally precise samples at the tape and at the baseline.
// With drag acceleration -k|v|v the slope derivative simplifies to -g/v_h².
export const clamp=(a,min=0,max=1)=>Math.min(max,Math.max(min,a))
export const mix=(a,b,t)=>a+(b-a)*t
export const height=x=>1.524+.026*(x/3.05)**2
export const step=1/144
const k=.192,g=9.81
function advance(L,n,y,v,s,bake) {
  const d=L/n
  let t=0
  for(let i=1;i<=n;i++){
    const h=s-.5*d*g/(v*v), r=k*Math.sqrt(1+h*h)
    const m=v*(1-r*d*.5)
    y+=d*h; v-=m*d*r; s-=d*g/(m*m); t+=d/m
    if(!bake&&(!(v>0)||!isFinite(s)))return -Infinity
    if(bake)bake(d*i,t,y,v,s)
    else if(y<-1)return y
  }
  return y
}
// Constrain the ball to a target using the low or high arc. Fast shots
// may be blocked by the tape; when possible the player increases the loft.
// A misdirected shot can fall on this side. There is no net crossing
// to solve in that case. Keep a finite vertical flight even at zero range.
function ownSide(a,b,kind){
 const dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz)
 const end=.25+Math.sqrt(d*.086)+.09*a.y,vy=(.022-a.y)/end+g*end/2
 const at=t=>{
   t=clamp(t,0,end)
   const u=t/end,v=u*(1.32-.32*u),k=(1.32-.64*u)/end
   return {x:a.x+dx*v,y:a.y+t*(vy-g*t/2),z:a.z+dz*v,t,vx:dx*k,vy:vy-g*t,vz:dz*k}
 }
 const frames=Array.from({length:73},(_,j)=>at(end*j/72))
 return {at,frames,speed:Math.hypot(vy,d*1.32/end),net:false,crossing:end,end,target:b,kind,ny:0}
}
export function fly(start,target,kind,power=1,risk=0,budget=Infinity) {
  if(start.z*target.z>=0)return ownSide(start,target,kind)
  const dx=target.x-start.x,dz=target.z-start.z,D=Math.hypot(dx,dz)
  const X=dx/D,Z=dz/D,S=-start.z/Z,N=Math.max(60,Math.ceil(D*14))
  const high=kind==='lift'||kind==='clear',soft=kind==='net'||kind==='drop'
  let slope=high? Math.min((kind==='lift'?1.92:1.55)-power*.39, Math.max(.47,2.57-D*.134)) : kind==='punch'?.115:kind==='push'?.19:soft?.03:-.35
  const cap=Math.min(budget,kind==='smash'?46+power*56:kind==='drive'?22+power*23:high?86:45)
  const tape=height(start.x+S*X)+.033
  let velocity,ny
  // Only the top speed matters when testing the range limit. In the
  // slope search stop as soon as the velocity bracket proves which side
  // of the tape the final launch is on. Do the complete solve for the
  // chosen shot so the flight samples and collision clock stay identical.
  const maxV=p=>cap/Math.sqrt(1+p*p)
  const reaches=p=>advance(D,N,start.y,maxV(p),p)>=.02195
  const atTape=(v,p)=>advance(S,Math.ceil(N*S/D),start.y,v,p)
  function clears(p,minimum) {
    let a=.6,b=maxV(p)
    if(atTape(b,p)<minimum||!reaches(p))return false
    for(let i=0;i<19;i++){
      const v=(a+b)*.5
      const short=advance(D,N,start.y,v,p)<.022
      if(short)a=v;else b=v
      if(i>=2&&i%2===0){
        if(short&&atTape(a,p)>=minimum)return true
        if(!short&&atTape(b,p)<minimum)return false
      }
    }
    return atTape(b,p)>=minimum
  }
  function solve(p) {
    let a=.6,b=cap/Math.sqrt(1+p*p)
    for(let i=0;i<19;i++){
      const v=(a+b)*.5
      if(advance(D,N,start.y,v,p)<.022)a=v;else b=v
    }
    velocity=b
    ny=advance(S,Math.ceil(N*S/D),start.y,velocity,p)
    return advance(D,N,start.y,velocity,p)
  }
  const gap=(high?.65:soft?.125:kind==='smash'?.105:.155)+(1-power)*.32-risk
  let ground=solve(slope)
  // Too steep an angle can put the target beyond the asymptote at any
  // permitted speed. Search a feasible arc before solving for net height.
  const mid=clamp(.72-D*.029,.28,.69)
  if(ground<.02195&&slope>mid){
    let lo=mid,hi=slope
    for(let i=0;i<10;i++){
      const p=(lo+hi)/2
      if(reaches(p))lo=p;else hi=p
    }
    slope=lo;ground=solve(slope)
  }
  if(ground<.02195||ny<tape+gap){
    let a=slope,b=Math.max(slope+.02,Math.min(2.7,(tape+gap-start.y)/S+.96,Math.max(mid,2.8-.153*D)))
    while(b>mid&&!reaches(b))b=Math.max(mid,b-.08)
    if(!reaches(b)) {
      // Back off an unreachable target along the same line.
      if(D>S+.44)return fly(start,{x:target.x-X*.34,z:target.z-Z*.34},kind,power,risk,budget)
      velocity=cap;slope=mid;solve(mid)
    }
    for(let i=0;i<12;i++){
      const h=(a+b)*.5
      if(!clears(h,tape+gap))a=h;else b=h
    }
    slope=b;solve(slope)
  }
  if(!Number.isFinite(velocity))throw Error("Non-finite launch")
  const speed=velocity*Math.sqrt(1+slope*slope)
  const frames=[]
  const add=(u,t,y,v,s)=>frames.push({x:start.x+u*X,y,z:start.z+u*Z,t,vx:v*X,vy:v*s,vz:v*Z})
  add(0,0,start.y,velocity,slope)
  advance(D,N,start.y,velocity,slope,add)
  let edge=frames.findIndex(q=>q.z*start.z<=0)
  if(edge<1)edge=N
  const a=frames[edge-1],b=frames[edge]
  const crossing=mix(a.t,b.t,-a.z/(b.z-a.z))
  const net=ny<tape
  const end=net?crossing:frames[N].t
  function at(t){
    if(t<=0)return frames[0]
    if(t>=frames[N].t)return frames[N]
    let l=0,r=N
    while(r-l>1){let i=l+r>>1;if(frames[i].t<t)l=i;else r=i}
    const a=frames[l],b=frames[r],u=(t-a.t)/(b.t-a.t)
    return {t,x:mix(a.x,b.x,u),y:mix(a.y,b.y,u),z:mix(a.z,b.z,u),
      vx:mix(a.vx,b.vx,u),vy:mix(a.vy,b.vy,u),vz:mix(a.vz,b.vz,u)}
  }
  return {at,frames,speed,net,crossing,end,target,kind,ny}
}
