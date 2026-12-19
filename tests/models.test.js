import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene,PerspectiveCamera,Vector3} from 'three'
import {createRival} from '../src/rival.js'
import {createArms} from '../src/arms.js'
const mesh=s=>s.children.find(c=>c.isSkinnedMesh)
test('F10-02/03/04 · 4 athletes × 4 rackets × 3 finishes × 5 uniforms: finite heads, unchanged geometry, visibility and weights',()=>{
 const scene=new Scene(),r=createRival(scene)
 for(let i=0;i<4;i++){
  r.setKit(i)
  const g=mesh(scene).geometry
  for(let j=0;j<4;j++)for(let s=0;s<3;s++)for(let u=0;u<5;u++){
    r.setKit(i+4*s+12*j+48*u)
    const b=mesh(scene)
    assert.ok(b.visible&&!b.material.transparent&&b.material.opacity===1)
    const a=b.geometry.attributes
    for(const name of ['position','normal','color','uv','skinWeight'])assert.ok(a[name].array.every(Number.isFinite),'invalid '+name+' for '+[i,s,j])
    for(const name of ['position','skinWeight','skinIndex'])assert.deepEqual(a[name].array,g.attributes[name].array)
    assert.equal(scene.children.filter(c=>c.isSkinnedMesh).length,1)
  }
 }
})
test('F15-09 F17-08 · 11 strikes, 2 hands, both views. Sample motion and compare centres at the hit',()=>{
 const camera=new PerspectiveCamera(64,16/9,.016,70),scene=new Scene()
 const r=createRival(scene),arms=createArms(scene,camera),racket=scene.getObjectByName('String bed')
 const list=[['serve',1.10],['drive',1.32],['clear',2.56],['smash',2.34],['drop',2.17],['net',1.19],['block',.42],['kill',1.89],['jump',2.76],['dive',.47],['lift',.83]]
 let maxError=0
 for(const [kind,y] of list)for(const back of [true,false]){
  const c=new Vector3(back?-.35:.35,y,3-(kind==='dive'?1.5:.56)),op=new Vector3(-c.x,y,-c.z)
  for(let t=-36;t<=114;t++){
   const time=t*.01,fall=kind==='dive'?Math.max(0,Math.min(1,(time+.18)/.26,(1.02-time)/.55)):0
   const jump=kind==='jump'?.38*Math.max(0,1-((time-.015)/.195)**2):0
   const base={dt:.01,t:time+1,x:0,vx:0,vz:0,energy:1,gait:0,fall,jump}
   camera.position.set(0,1.671+jump*.45-fall*.89,3-.68*fall)
   arms.update({...base,skin:1,main:2,z:3,ball:c,shot:{kind,time,contact:c,back},reset:t===-36})
   r.update({...base,z:-3,ball:op,shot:{kind,time,contact:op,back}})
   scene.updateMatrixWorld(true)
   const near=racket.getWorldPosition(new Vector3()),far=mesh(scene).userData.racketCenter
   assert.ok(Number.isFinite(near.x+near.y+near.z+far.x+far.y+far.z))
   if(t===0){
    maxError=Math.max(maxError,near.distanceTo(c),far.distanceTo(op))
    assert.ok(near.distanceTo(c)<.001,kind+' near '+near.distanceTo(c))
    assert.ok(far.distanceTo(op)<.001,kind+' far '+far.distanceTo(op))
   }
  }
 }
 assert.ok(maxError<.001)
})
