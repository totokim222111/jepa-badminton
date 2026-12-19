import {footwork} from './footwork.js'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {Match} from '../src/game.js'
import {Remote, perspective} from '../src/sync.js'
import {createRival} from '../src/rival.js'

// These are live training feeds with fixed starting positions, not a set of
// isolated joint keyframes. The two observers consume the same server ticks.
const scenarios=[
 ['kill',0,'attack',.21,.88],['jump',3,'jump'],['drive',1,'drive'],
 ['dive',4,'dive'],['miss',0,'long',-1.85,5.8],['net',0,'touch',-1.4,1.8]
]
function capture([name,feed,action,x,z]){
 const m=new Match({mode:'learn',feed,rival:1,seed:41})
 if(x!=null)Object.assign(m.delivery.target,{x,z})
 if(name==='kill')m.p.z=1.6
 if(name==='net')m.delivery.kind='drop'
 if(name==='miss'){m.opts.assist=false;m.inputs[0]={KeyD:true}}
 const frames=[]
 let at
 while(m.frame<740&&m.attempt===1){
   if(!['miss','dive','drive'].includes(name))m.keys=footwork(m)
   if(m.incoming&&!m.decision&&m.eta<.215&&m.eta>.16){
     if(name==='drive')m.flip()
     m.press(action)
   }
   m.tick()
   if(at===undefined&&(m.failed||m.rally===2))at=m.frame
   if(m.time>.6)frames.push([perspective(m,0,true),perspective(m,1,true)])
   if(m.frame>=at+172)break
 }
 assert.ok(at,name)
 assert.equal(m.events.length,name==='miss'?1:2)
 if(name!=='miss')assert.equal(m.events[1].kind,name)
 return frames.filter(([x])=>x.frame>=at-64)
}
test('F17-08 · paired views preserve strike, recovery and loaded foot position at 36, 72 and 144 fps',()=>{
 const scene=new Scene(),r=createRival(scene)
 const shoes=scene.children.find(x=>x.isSkinnedMesh).skeleton.bones.filter(x=>x.name.startsWith('shoe'))
 assert.equal(shoes.length,2)
 for(const scenario of scenarios){
  const frames=capture(scenario),name=scenario[0]
  for(const stride of [4,2,1]){
    const viewer=new Remote(()=>{})
    let old=[],anchors=[],maxStep=0,maxSlip=0
    for(let i=0;i<frames.length;i+=stride){
      const [near,far]=frames[i]
      viewer.apply(structuredClone(far))
      const a=near.actors[0],b=viewer.a
      assert.deepEqual([a.shot?.kind,a.shot?.back,a.shot?.missed,a.shot?.time,a.fall,a.jump,near.rally],
        [b.shot?.kind,b.shot?.back,b.shot?.missed,b.shot?.time,b.fall,b.jump,viewer.rally])
      r.update({...b,dt:stride/144,t:viewer.time,ball:viewer.ball,reset:i===0})
      for(const [j,shoe] of shoes.entries()){
        const p=shoe.position
        if(old[j])maxStep=Math.max(maxStep,old[j].distanceTo(p))
        if(p.y>.099)anchors[j]=null
        else{
          anchors[j]??=p.clone()
          maxSlip=Math.max(maxSlip,Math.hypot(anchors[j].x-p.x,anchors[j].z-p.z))
        }
        old[j]=p.clone()
      }
    }
    assert.ok(maxStep<.38,name+' jumps '+maxStep+' m at stride '+stride)
    assert.ok(maxSlip<=.03,name+' slides '+maxSlip+' m at stride '+stride)
    assert.equal(viewer.a.fall+viewer.a.jump,0)
  }
 }
})
