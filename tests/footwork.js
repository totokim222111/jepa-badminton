// Test driver only. Read the same blue target as the player and send held keys.
// Never change an actor's position, the trajectory, score or simulation time.
export function footwork(m,i=0) {
  if(m.state!=='flight')return {}
  const s=i?-1:1,b=m.actors[i],incoming=m.hitter!==i
  const x=(incoming?m.plan.x:0)*s, z=incoming?m.plan.z*s:3.6
  const dx=x-s*(b.x+.055*b.vx),dz=z-s*(b.z+.055*b.vz)
  return {KeyA:dx<-.15,KeyD:dx>.15,KeyW:dz<-.15,KeyS:dz>.15,
    ShiftLeft:Math.hypot(dx,dz)>1.3&&incoming&&m.eta<.78}
}
