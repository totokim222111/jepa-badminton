// A manual turn works in a normal browser tab, even if OS rotation is locked.
// A subsequent physical turn wins. Only the world and match HUD are rotated.
export const viewport={turn:0,width:0,height:0,wide:null,dpr:1}
export function dimensions(w,h,turn){
 return turn?{width:h,height:w}:{width:w,height:h}
}
export function localAxes(x,y,turn){
 return turn>0?[y,-x]:turn<0?[-y,x]:[x,y]
}
export function layout(touch,requested=viewport.turn){
 const v=viewport,w=innerWidth,h=innerHeight,wide=w>h
 if(!w||!h)return null
 const prior=v.turn,manual=v.wide===wide
 const turn=touch&&v.wide===wide?requested:0
 const changed=v.wide!==null&&(v.wide!==wide||turn!==v.turn)
 const {width,height}=dimensions(w,h,turn)
 const dpr=devicePixelRatio||1
 if(width===v.width&&height===v.height&&v.turn===turn&&v.dpr===dpr&&wide===v.wide)return null
 const body=document.body
 if(turn)body.dataset.turn=turn>0?'right':'left'
 else delete body.dataset.turn
 Object.assign(v,{width,height,turn,wide,dpr})
 body.classList.toggle('tall',height>=width)
 body.classList.toggle('compact',width>height&&width<=740)
 body.classList.toggle('narrow',width<=370)
 body.classList.toggle('short',width>height&&height<=340)
 if(changed&&touch&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
   // A physical orientation change is animated by the device. On a manual
   // turn settle the new live projection about the centre of the screen.
   if(manual&&turn!==prior&&v.width!==v.height){
     const canvas=document.getElementById('court')
     if(canvas&&canvas.style.display==='block'){
       const centre='translate('+((w-width)/2)+'px,'+((h-height)/2)+'px) '
       const frame=(angle,scale)=>({transformOrigin:'center center',
         transform:centre+'rotate('+angle+'deg) scale('+scale+')'})
       canvas.getAnimations().filter(a=>a.id==='screen-turn').forEach(a=>a.cancel())
       canvas.animate([frame(turn*90+Math.sign(prior-turn)*9,1.14),frame(turn*90,1)],
         {id:'screen-turn',duration:210,easing:'cubic-bezier(.15,.8,.25,1)'})
     }
   }
   for(const el of document.querySelectorAll('#movePad,#aimPad,#strokes,#autoRun,#board,#top,#map')){
     el.animate([{opacity:.42,scale:'.91'},{opacity:1,scale:'1'}],
       {duration:210,easing:'cubic-bezier(.15,.8,.25,1)'})
   }
 }
 return {changed}
}

// A pixel budget caps both bandwidth and GPU memory on high-density tablets.
export function renderScale(mode,touch,w,h,dpr,load=1){
 const budget=(touch?[1050000,1900000,3000000]:[980000,1900000,3640000])[mode]
 const cap=touch?Math.min(dpr,[1.7,2.4,3][mode]):dpr*[.80,1,1.28][mode]
 const base=Math.min(cap,Math.sqrt(budget/(w*h)))
 return touch?Math.min(base,Math.max(1,base*load)):base
}

// Require sustained load. One shader compilation or rotation must never
// change quality. Recover on a separate, longer window to avoid oscillation.
export class FrameBudget{
 constructor(){this.reset()}
 reset(){this.scale=1;this.clear()}
 clear(){this.frames=this.slow=this.fast=this.stable=0}
 sample(ms){
   if(!Number.isFinite(ms)||ms<3||ms>250)return false
   this.frames++
   if(ms>24)this.slow++
   if(ms<19)this.fast++
   if(this.frames<36)return false
   let next=this.scale
   if(this.slow>=12){
     next=Math.max(.56,this.scale-(this.slow>26?.16:.09))
     this.stable=0
   }else if(this.fast>=33){
     if(++this.stable>=4){next=Math.min(1,this.scale+.06);this.stable=0}
   }else this.stable=0
   this.frames=this.slow=this.fast=0
   if(Math.abs(next-this.scale)<.001)return false
   this.scale=next
   return true
 }
}

// Preserve ordinary frame intervals, including steady 30 Hz devices. After
// a stall advance a bounded number of offline simulation ticks instead of
// spending the entire lost interval on one visible stride.
export class FramePacer{
 constructor(){this.ms=1000/60}
 step(ms){
   const limit=Math.min(60,Math.max(29,this.ms*1.65))
   this.ms+=(Math.min(ms,limit)-this.ms)*.13
   return Math.min(ms,limit)/1000
 }
}

// Follow normal strides exactly. Only absorb a correction larger than a
// running step. Gameplay, hit tests and server snapshots stay untouched.
export function displayedPose(last,b,dt){
 if(!last||b.shot&&Math.abs(b.shot.time)<.065)return b
 const x=b.x-last.x,z=b.z-last.z,d=Math.hypot(x,z)
 const step=Math.max(.018,Math.min(dt,.036)*7.4)
 if(d<=step)return b
 const k=Math.min(1,Math.max(step/d,1-Math.exp(-Math.min(dt,.03)*13)))
 return {...b,x:last.x+x*k,z:last.z+z*k}
}
