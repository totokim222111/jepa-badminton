import {clamp} from './flight.js'

// Chalk edges in venue.js, including the 13 mm radius of the cork.
export const court={wide:2.59,doubles:3.05,service:5.96,deep:6.7,short:1.96,centre:.02,cork:.013}
const {wide,deep,short,centre,cork}=court
export const outside=(p,pairs=false)=>Math.abs(p.x)>(pairs?court.doubles:wide)+cork+1e-9||Math.abs(p.z)>deep+cork+1e-9
export function fault(p,i,serve,parity,pairs=false){
 const s=i&1?-1:1
 if(p.z*s>=0)return '未过网'
 if(outside(p,pairs))return '出界'
 if(serve&&pairs&&Math.abs(p.z)>court.service+cork+1e-9)return '发球过长'
 if(serve&&p.x*s*parity>centre+cork+1e-9)return '发球错区'
 if(serve&&Math.abs(p.z)<short-cork-1e-9)return '发球过短'
 return ''
}
export function margin(p,pairs=false){
 const d=Math.min((pairs?court.doubles:wide)+cork-Math.abs(p.x),deep+cork-Math.abs(p.z))
 return (d<-.000000001?'出界 ':'界内 ')+Math.round(Math.abs(d)*100)+' cm'
}
export function axis(value,sensitivity=1){
 const v=clamp(value,-1,1)
 // Keep both edges reachable even on the gentlest setting.
 return v*(1+(clamp(sensitivity,.6,1.45)-1)*(1-v*v))
}
export const aimWidth=3.34
export function target(action,aim,i=0,serve=false,parity=1,kind=''){
 const s=i&1?-1:1,x=clamp(aim.x,-1,1),y=clamp(aim.y,-1,1)
 // The touch stick specifies a court position independent of stroke type.
 // Its serve range is confined to the active diagonal box.
 if(aim.spot){
   const width=aim.pairs?2.86:2.41
   const depth=serve?(aim.pairs?3.96:4.28)-y*(aim.pairs?1.75:2.08):3.55-y*2.96
   const offset=serve? -parity*width*.5+x*(width*.5-.13):x*width
   return {x:s*offset,y:0,z:-s*depth}
 }
 const soft=action==='touch'||['block','dive','net','drop'].includes(kind)
 const mid=serve?(soft?2.52:5.54):action==='veil'?1.32:soft?1.8:kind==='kill'?2.85:action==='long'||kind==='lift'||kind==='clear'?5.38:4.48
 // The two strokes have different neutral depths. Both cover all lines.
 // The bottom strip crosses the net onto the player's own side.
 const z=y<0?mid+(7.62-mid)*(-y)*(.72-.28*y):y<=.86?mid*(1-y/.86):-7.62*(y-.86)/.14
 return {x:s*x*aimWidth,y:0,z:-s*(Math.abs(z)<.001?-.001:z)}
}
export const signatures=[
 {name:'流星换线',color:'#65ffba',detail:'平高或快吊，精准落点并回体 3 点',counter:'先守中场，看弧线再进退',stamina:18},
 {name:'贴网飞燕',color:'#53dfff',detail:'推后场或贴网轻搓，网前落点更紧',counter:'向前截击，挑高压回底线',stamina:18},
 {name:'雷霆重杀',color:'#ffa755',detail:'重杀或劈吊，收拍慢且额外耗体 4 点',counter:'提前回中，右键挡向空当',stamina:28},
 {name:'借力回锋',color:'#c6a0ff',detail:'快速反抽或卸力挡网，收拍加快',counter:'高远拉开，避免连续平抽',stamina:16}
]
export const specialAction=(id,mode)=>mode==='veil'?'touch':['long','drive','attack','drive'][id]
export const armed=b=>b.focus>=100&&b.energy*100>=signatures[b.player].stamina
export function gradeShot(q,mark,f,opponent,stamina,invalid,serve=false,special=false){
 const contact=Math.round(100*clamp(q)),p=f.target
 const miss=Math.hypot(mark.x-p.x,mark.z-p.z)
 const precision=clamp(1-miss/.55)
 const stretch=clamp(Math.hypot(p.x-opponent.x,p.z-opponent.z)/3.6)
 const length=clamp(Math.abs(Math.abs(p.z)-(serve?4.33:3.35))/(serve?2.08:2.78))
 const line=clamp(Math.abs(p.x)/2.41)
 const placement=invalid?0:Math.round(100*(.46*precision+.25*stretch+.29*Math.max(line,length)))
 const total=invalid?0:Math.round(.56*contact+.44*placement)
 const gain=invalid||special?0:Math.round((serve? .25:1)*(4+26*(total/100)**1.6)*(.72+.28*clamp(stamina)))
 return {total,contact,placement,gain}
}
// Fixed clocks on both seats. The camera only cuts for the first 2/3 of
// a signature. The rest returns to first person before normal play resumes.
export const slowTicks=90,slowFactor=10,cutEnd=27
export const cutActive=m=>!(m.cue>0)&&m.slow>cutEnd&&m.state==='flight'&&!!m.special
export const rate=m=>m.slow>0?slowFactor:m.defense>0?3:1
export function defenseTicks(kind,t){
 if(!['jump','kill','drive','smash'].includes(kind)||t>=.42||t<=0)return 0
 // One simulation tick per three wall ticks for the first part of a fast shot.
 // Keep the actual last third at normal speed if possible.
 return 3*Math.ceil(144*Math.min((.42-t)/2,t*.77,.153))
}
export const reflect=v=>v?{...v,x:-v.x,z:-v.z,...(v.vx==null?{}:{vx:-v.vx,vz:-v.vz})}:null
export function localPose(b,ball){
 const shot=b.shot?{...b.shot,contact:reflect(b.shot.contact)}:null
 return {...reflect(b),shot,ball:reflect(ball),contact:shot?.contact}
}
