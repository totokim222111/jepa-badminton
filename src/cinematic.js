import * as T from 'three'
import {mix,clamp} from './flight.js'
import {cutActive,localPose,signatures,slowTicks,cutEnd} from './tactics.js'
import {createRival} from './rival.js'
import {artIndex} from './atelier.js'

// Same orbit relative to the hitter in both local coordinate systems.
// This affects only the view. The court axes never change during an input.
export function frameShot(m,motion=1){
 const s=m.hitter&1?-1:1,hero=m.actors?.[m.hitter]??(m.hitter?m.a:m.p),c=m.flight.frames[0]
 const u=clamp((slowTicks-m.slow)/(slowTicks-cutEnd)),slide=motion*(.5-.5*Math.cos(Math.PI*u))
 const x=hero.x*s,aimX=mix(x,c.x*s,.44),off=c.x*s>.65?-1:1
 return {hero,c,u,position:[s*(aimX+off*(2.87-.57*slide)),1.63+.67*slide,hero.z+s*(3.29+.68*slide)],
    look:[aimX*s,1.22+.26*clamp(c.y-1.5),hero.z-s*.89],fov:43+4*slide}
}
export function cinematic(scene,marker,print){
 const local=new T.Group()
 local.rotation.y=Math.PI;scene.add(local)
 const player=createRival(local,print)
 const charge=[0,1,2].map(()=>marker(.977,1,0x9be9ff,.9,92))
 const sigil=marker(.965,1,0xfaffff,.72,76)
 const shade=marker(0,.48,0x04181b,.38)
 shade.scale.set(1.31,.62,1)
 let previous=false
 return (m,opt,camera,dt,reset)=>{
   // Keep the returner's sightline uninterrupted during the slow-motion cue.
   const cut=cutActive(m)&&opt.cinema!==false&&!m.incoming,fx=cut&&opt.fx!==4
   local.visible=shade.visible=cut;sigil.visible=fx
   for(const ring of charge)ring.visible=fx
   // Build a changed uniform before the rally, not at the first smash.
   if(reset||cut)player.setKit(artIndex(m.p,opt.plain))
   if(!cut){previous=false;return false}
   player.update({...localPose(m.p,m.ball),t:m.time,dt,reset:reset||!previous})
   previous=true;shade.position.set(m.p.x,.009,m.p.z)
   const {position,look,fov,hero,c,u}=frameShot(m,opt.motion)
   camera.position.set(...position)
   // Keep the travelling cork in the shot even on a narrow screen.
   const follow=camera.aspect<1?.86:.62
   camera.lookAt(mix(look[0],m.ball.x,follow),mix(look[1],m.ball.y,follow),mix(look[2],m.ball.z,follow))
   camera.fov=fov+(camera.aspect<1.25?13:0)
   if(fx){
     const tone=signatures[hero.player].color
     sigil.material.color.set(tone);sigil.quaternion.copy(camera.quaternion)
     sigil.position.set(c.x,c.y,c.z);sigil.scale.setScalar(.14+u*.85)
     sigil.material.opacity=.88*(1-u)**1.8
     charge.forEach((ring,j)=>{
       const f=(u+.30*j)%1
       ring.position.set(hero.x,.02+.002*j,hero.z)
       ring.scale.setScalar(.42+f*1.22)
       ring.material.color.set(tone)
       ring.material.opacity=.88*(1-f)**1.6
     })
   }
   return true
 }
}
