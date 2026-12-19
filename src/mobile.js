import {viewport,localAxes} from './screen.js'
import {clamp} from './flight.js'
import {armed} from './tactics.js'
import {canIntercept} from './doubles.js'

export function stickVector(x,y,dead=.12){
 const d=Math.hypot(x,y)
 if(d<=dead)return {x:0,y:0}
 const r=clamp((d-dead)/(1-dead))/d
 return {x:x*r,y:y*r}
}
export function spot(v,pairs){
 // Stretch diagonals to reach the four corners with a circular thumb pad.
 const gain=Math.hypot(v.x,v.y)/(Math.max(Math.abs(v.x),Math.abs(v.y))||1)
 return {x:v.x*gain,y:v.y*gain,spot:true,pairs}
}
// A touchscreen laptop can report many touch points while the primary
// pointer is a mouse. Prefer the primary pointer over screen dimensions.
export const preferTouch=(coarse,fine,points)=>coarse||(!fine&&points>0)
export const detectTouch=()=>preferTouch(matchMedia('(pointer: coarse)').matches,
 matchMedia('(pointer: fine)').matches,navigator.maxTouchPoints)

export function touchControls(opt,current,canPlay,submit,save,toast){
 const find=id=>document.getElementById(id)
 const auto=find('autoRun'),pad=find('touchPad')
 const buttons=[...pad.querySelectorAll('[data-hit]')],ultimate=buttons.at(-1)
 const pads=[find('aimPad'),find('movePad')]
 let queued=null,mark='',manual=false
 const ids=new Map()
 const active=()=>opt.touch&&canPlay()
 const write=(el,v)=>{if(el.textContent!==v)el.textContent=v}
 function mode(){
   document.body.classList.toggle('touch',opt.touch)
   auto.setAttribute('aria-pressed',String(opt.autoRun))
   const m=current()
   if(m)m.keys.auto=!!(opt.touch&&opt.autoRun)
 }
 function shift(el,x=0,y=0){
   el.firstElementChild.style.transform='translate('+x*80+'%,'+y*80+'%)'
 }
 function stop(el){
   const m=current()
   ids.delete(el);el.classList.remove('down')
   if(el===pads[1]){
     shift(el);manual=false
     if(m){m.keys.mx=m.keys.mz=0;m.keys.ShiftLeft=false}
     auto.classList.remove('override')
   }
 }
 function reorient(){
   // Old touch coordinates are invalid in the new layout. A shot already
   // prepared and the chosen target belong to the rally, not the finger.
   for(const [el,id] of ids){
     if(el.hasPointerCapture(id))el.releasePointerCapture(id)
     stop(el)
   }
 }
 function release(){
   queued=null
   reorient()
   if(!current()?.aim.spot)shift(pads[0])
 }
 function steer(el,e){
   const r=el.getBoundingClientRect(),m=current()
   const [x,y]=localAxes(e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2,viewport.turn)
   const v=stickVector(x/(.35*r.width),y/(.35*r.height))
   shift(el,v.x,v.y)
   if(el===pads[0]){
     m.aim=spot(v,m.opts.mode==='doubles')
   }else{
     m.keys.mx=v.x;m.keys.mz=v.y
     m.keys.ShiftLeft=Math.hypot(v.x,v.y)>.91
     manual=!!(v.x||v.y)
     auto.classList.toggle('override',manual&&opt.autoRun)
   }
 }
 function hit(action){
   const m=current()
   if(m.state==='point'||m.state==='serve'||m.lockout)return
   if(m.state==='ready'){
     if(!m.server&&!m.feeding&&action!=='rush')submit(action==='touch'?'touch':'long')
     return
   }
   if(m.decision||m.predicted||m.failed||m.flight?.net||m.fault)return
   if(!m.incoming&&!canIntercept(m,0))return
   if(action==='rush'){
     if(!armed(m.p)){toast(m.p.focus<100?'能量未满':'体能不足',.5);return}
     if(m.aim.spot&&m.aim.y>.38)action='veil'
   }
   if(m.opts.mode==='learn'){
     if(m.opts.feed===1&&action==='touch'&&!(m.flipped??m.flips?.[0]))m.flip(0)
     if(action==='attack')action=({2:'drive',3:'jump',4:'dive'})[m.opts.feed]||action
   }
   // One deliberate tap can prepare the next stroke. Never carry a queued
   // command across a flight, a pause, a reconnect or a different receiver.
   if(m.incoming&&m.eta>.24){
     queued={action,rally:m.rally,attempt:m.attempt}
   }else if(m.p.cool<=0){
     queued=null;submit(action)
   }
 }
 for(const el of [...pads,...buttons]){
   el.addEventListener('pointerdown',e=>{
     e.preventDefault()
     if(!active()||ids.has(el)||e.button!==0)return
     el.setPointerCapture(e.pointerId);ids.set(el,e.pointerId)
     el.classList.add('down')
     if(el.dataset.hit)hit(el.dataset.hit)
     else steer(el,e)
   })
   if(!el.dataset.hit)el.addEventListener('pointermove',e=>{
     if(ids.get(el)===e.pointerId&&active())steer(el,e)
   })
   for(const name of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(name,e=>{
     if(ids.get(el)===e.pointerId)stop(el)
   })
 }
 pad.addEventListener('contextmenu',e=>e.preventDefault())
 auto.addEventListener('click',()=>{
   if(!active())return
   opt.autoRun=!opt.autoRun;mode();save()
   toast(opt.autoRun?'自动跑位 · 推杆接管':'手动跑位',.65)
 })
 function tick(m){
   if(!opt.touch)return
   m.keys.auto=opt.autoRun
   const q=queued
   if(!q)return
   if(!m.incoming||m.failed||m.decision||m.predicted||m.attempt!==q.attempt||m.rally!==q.rally){queued=null;return}
   const lead=m.opts.online?clamp((m.rtt||0)/2000,0,.085):0
   if(m.eta<=(['jump','dive'].includes(q.action)?.225:.175)+lead&&m.p.cool<=0){
      queued=null;submit(q.action)
   }
 }
 function render(m,open){
   if(!opt.touch)return
   const stamp=m.attempt+'-'+(m.state==='ready'?'ready':m.state==='serve'?'serve':'flight')
   if(stamp!==mark){
     if(!ids.has(pads[0])&&(!m.aim.spot||m.state==='ready')){
       shift(pads[0])
       if(m.state==='ready'&&m.aim.spot)m.aim={x:m.server?0:-m.side*.37,y:0}
     }
     mark=stamp
   }
   const serving=m.state==='ready'&&!m.server&&!m.feeding
   const lesson=m.opts.mode==='learn'?m.opts.feed:-1
   const labels=serving?['长发','短发','发球']:['高远','吊球',({2:'平抽',3:'跳杀',4:'鱼跃'})[lesson]||'进攻']
   buttons.slice(0,3).forEach((b,j)=>write(b.lastElementChild,labels[j]))
   const ready=armed(m.p)
   write(ultimate.lastElementChild,ready?'就绪':m.p.focus===100?'体力低':m.p.focus+'%')
   ultimate.classList.toggle('charged',ready)
   if(ultimate.dataset.focus!==String(m.p.focus)){
     ultimate.dataset.focus=m.p.focus
     ultimate.style.setProperty('--power',m.p.focus*3.6+'deg')
   }
   pad.classList.toggle('available',!!(open||serving))
   pad.classList.toggle('rest',m.state==='point')
   for(const el of buttons)el.classList.toggle('queued',!!queued&&(el.dataset.hit===queued.action||queued.action==='veil'&&el===ultimate))
   return queued?.action
 }
 mode()
 return {mode,tick,render,release,reorient,get queued(){return queued?.action},get manual(){return manual}}
}
