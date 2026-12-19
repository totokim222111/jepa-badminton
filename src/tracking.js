import {clamp,mix} from './flight.js'

// Look at the actual shuttle, independent of the landing cursor. Ease most
// turns, then bound angular lag using this screen's two perspective angles.
// Radians, Three.js YXZ. The depth correction applies to the eye only.
export function trackBird(previous,eye,q,aspect,fov,dt,homeYaw=0){
 const {atan2,atan,tan,hypot,cos}=Math
 const half=tan(fov*Math.PI/360)
 const ease=k=>1-Math.exp(-dt*k)
 const dist=eye.z-q.z
 // Make room for the racket as the shuttle comes over the shoulder.
 // Keep a forward plane even if the player runs past the intercept.
 const retreat=.46*clamp((2.85-dist)/2.45)
 const lean=Math.max(.41-dist,mix(previous.lean,retreat,ease(12)))
 const dx=q.x-eye.x,dz=dist+lean,dy=q.y-eye.y
 const distance=hypot(dx,dz)
 const facing=-atan2(dx,dz)
 const k=ease(13+9*clamp(1-distance/4))
 const yawLimit=atan(half*aspect*.31)
 const yaw=clamp(mix(previous.yaw,mix(homeYaw,facing,.93),k),facing-yawLimit,facing+yawLimit)
 // After yaw the camera-space forward distance is a projection, not the
 // original Z distance. This matters near a sideline and on portrait screens.
 const elevation=atan2(dy,distance*cos(yaw-facing))
 const pitchLimit=atan(half*.33)
 const pitch=clamp(mix(previous.pitch,mix(-.08,elevation,.91),k),
     elevation-pitchLimit,elevation+pitchLimit)
 return {yaw,pitch,lean}
}

// Stretch the reaction time in entry-level solo play only. Positions and
// contacts still use the original fixed physics tick and shot trajectory.
export function responseRate(m,enabled){
 if(!enabled||m.opts.online||m.training||m.opts.level!==0||!m.incoming||
    m.decision||m.failed||m.fault||m.flight.net||m.slow||m.eta<-.05)return 1
 const fast=m.plan.c.t<.68
 return fast?.63:mix(.76,1,clamp((m.eta-.36)/.45))
}
