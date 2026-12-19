import clip from './art/sea-breeze.mp4'
import poster from './art/cover.jpg'

// The menu is the only place that decodes video. The match and replays
// keep their own render clock and never wait on media playback.
export function opening(menu,opt,audio,save){
 const video=menu.querySelector('video'),toggle=menu.querySelector('#movieMotion')
 const watch=menu.querySelector('#watch'),icon=toggle.querySelector('use')
 const reduce=matchMedia('(prefers-reduced-motion: reduce)')
 const overlay=document.getElementById('overlay')
 let full=false
 video.poster=poster;video.muted=true;video.src=clip
 const allowed=()=>opt.backgroundMotion??!reduce.matches
 const restore=()=>audio.volumes(opt.sfx,opt.music,opt.crowd,opt.cue)
 function sync(){
   const moving=allowed()
   toggle.setAttribute('aria-label',toggle.title=moving?'暂停背景动画':'播放背景动画')
   icon.setAttribute('href',moving?'#stop':'#play')
   if(menu.hidden||document.hidden||!overlay.hidden||(!moving&&!full))video.pause()
   else video.play().catch(()=>{ if(full&&video.paused)exit() })
 }
 function exit(){
   if(!full)return
   full=false;video.muted=true
   menu.classList.remove('screening');restore();sync()
   watch.focus({preventScroll:true})
 }
 toggle.onclick=()=>{opt.backgroundMotion=!allowed();save();sync()}
 watch.onclick=e=>{
   e.stopPropagation();full=true
   menu.classList.add('screening')
   video.currentTime=0;video.muted=false
   video.volume=Math.max(0,Math.min(1,opt.music))
   audio.volumes(0,0,0,0);sync()
 }
 video.addEventListener('click',exit)
 video.addEventListener('error',()=>{exit();watch.hidden=toggle.hidden=true})
 window.addEventListener('keydown',e=>{
   if(!full)return
   if(e.code==='Escape'||e.code==='Enter'||e.code==='Space')exit()
   e.preventDefault();e.stopImmediatePropagation()
 },true)
 const changes=new MutationObserver(()=>{if(menu.hidden||!overlay.hidden)exit();sync()})
 for(const node of [menu,overlay])changes.observe(node,{attributes:true,attributeFilter:['hidden']})
 reduce.addEventListener('change',sync)
 document.addEventListener('visibilitychange',sync)
 sync()
}
