import {signatures} from './tactics.js'
import {players,rackets,specs} from './rules.js'
import {profiles,tired} from './endurance.js'
import {catalog,swatch,demos} from './atelier.js'
import {validSkin} from './interface.js'
const button=(op,title,cla='')=>'<button data-op="'+op+'" class="'+cla+'">'+title+'</button>'
const icon=s=>'<svg><use href="#'+s+'"/></svg>'
const be=(k,n,v)=>'<b>'+k+'</b><span>'+n+'</span>'+(v?'<small>'+v+'</small>':'')
function stage(name,action,athlete=true){
 const swap=athlete?button('scene-next','<b>'+demos[0].name+'</b> '+icon('next'),'pickDemo'):'<span>3D</span>'
 const scrub=athlete?'<div class="seekPose"><output>准备</output><input aria-label="击球前后毫秒，拖动定格" type="range" min="-400" max="1030" step="5" value="-400">'+button('scene-hit','触球')+'</div>':''
 return '<div class="bay"><div class="bay-top"><b>'+name+'</b>'+swap+'</div><div id="turntable"></div>'+scrub+'<div class="orbit">'+
   button('scene-reset',icon('focus')+'复位')+button('scene-spin',icon('orbit')+'旋转')+button('scene-play',icon('play')+action,'demo')+
   '</div><small>拖动旋转　·　滚轮缩放'+(athlete?'　·　拖动进度条定格':'')+'</small></div>'
}
const grid=(cls,list)=>'<div class="'+cls+'">'+list.join('')+'</div>'
const selected=ok=>ok?' selected':''
export function squad(o){
 const p=players[o.player],f=profiles[o.player],skill=signatures[o.player]
 const choices=players.map((v,i)=>button('player-'+i,'<i style="--paint:'+v.color+'"></i><b>'+v.name+'</b><small>'+v.style+'</small>','pro'+selected(o.player===i)))
 const bats=['main','reserve'].map((k,j)=>'<div class="slot"><h3>'+(j?'备用拍':'首发拍')+'</h3>'+grid('frames',rackets.map((r,i)=>button(k+'-'+i,r,selected(o[k]===i))))+'<small>'+specs[o[k]]+'</small></div>')
 return ['LINEUP','球员与装备','<div class="showroom">'+stage(p.name+'　/　'+rackets[o.main],'试挥')+'<div class="control">'+grid('pros',choices)+
  '<div class="traits"><p>'+p.info+'</p><div>'+be('+'+f.rest,'每分恢复')+'</div><div>'+be('+'+f.interval,'局间额外')+'</div><div>'+be(f.label,'体能特点')+'</div></div>'+
  '<div class="talent" style="--tone:'+skill.color+'"><b>'+skill.name+'　体能 ≥ '+skill.stamina+'</b>　'+skill.detail+'<br>破解　'+skill.counter+'</div>'+
  bats.join('')+button('wear',icon('cube')+'打开 3D 工坊','soft')+button('back','确认阵容 '+icon('next'),'primary')+'</div></div>']
}
export function workshop(o,d,tab,rec,room){
 const set=catalog[tab],current=d[tab]
 const tabs=grid('tabs',Object.entries(catalog).map(([k,c])=>button('tab-'+k,c.label,selected(tab===k))))
 const locked=!validSkin(d.skin,rec)
 const looks=set.names.map((n,i)=>{
   const have=tab!=='skin'||validSkin(i,rec)
   const note=!have?'免费领取':o[tab]===i?'已装备':'可试用'
   return button('look-'+i,'<i class="token '+tab+' v'+i+'" style="--tint:'+swatch(set.colors[i])+'">'+icon({suit:'shirt',skin:'bat',bird:'mark',fx:'spark'}[tab])+'</i><b>'+n+'</b><small>'+note+'</small>','item'+selected(i===current))
 })
 return ['CUSTOMIZE','3D 工坊','<div class="showroom">'+stage(set.names[current],({bird:'翻飞',fx:'试打',skin:'试挥',suit:'试挥'})[tab],tab==='suit')+
   '<div class="control">'+tabs+grid('variants',looks)+
   '<p>'+set.desc+'。'+(o.plain?'应用后将退出默认涂装模式。':'所有外观均不改变竞技属性。')+'</p>'+
   (room?'':button('try','带入训练馆试用','soft'))+
   button(locked?'acquire':'equip',locked?'免费领取「'+catalog.skin.names[d.skin]+'」':'应用整套搭配 '+icon('next'),'primary')+'</div></div>']
}
export function condition(e){
 return e<.25?'力竭':e<.45?'疲劳':e<.7?'消耗中':'充沛'
}
export function pointWork(b){
 const w=b.work
 if(w?.before==null)return ''
 const fmt=n=>n.toFixed(1)
 return '<div class="workrow">'+[[fmt(w.metres)+' m','跑动'],[w.turns+' 次','变向'],['−'+fmt(w.spent),'消耗'],['+'+fmt(w.rest),'恢复']].map(([x,y])=>'<span><b>'+x+'</b>'+y+'</span>').join('')+'</div>'
}
export function afterAction(m){
 const stats=m.log?.map(x=>x.work?.[0]).filter(w=>w?.before!=null)||[]
 if(!stats.length)return ''
 const sum=k=>stats.reduce((v,w)=>v+w[k],0)
 const graph=stats.map((w,i)=>'<i title="第 '+(i+1)+' 分 · 恢复前 '+Math.round(w.before*100)+'%" style="height:'+Math.max(3,w.before*100)+'%;background:'+tone(w.before)+'"></i>').join('')
 return '<div class="trend"><div>逐分体力　<small>恢复前</small><strong>'+Math.round(sum('metres'))+' m　'+sum('turns')+' 次变向</strong></div><div class="levels">'+graph+'</div></div>'
}
export const tone=e=>e<.25?'#ff6653':e<.45?'#ffb64c':e<.7?'#fae082':'#5debd1'
let last=''
export function staminaHud(m){
 const a=document.getElementById('energy'),b=m.p,e=b.energy,w=b.work,pc=Math.floor(e*100+1e-8),other=Math.round(m.a.energy*10)*10
 const stamp=[pc,other,Math.round(w?.spent),Math.round(w?.metres),w?.turns,Math.round(tired(e)*9.6)].join(':')
 if(last===stamp)return
 last=stamp
 const f=tired(e),delta=f>.33?'　移速 −'+Math.round(f*9.6)+'%':''
 a.style.setProperty('--condition',tone(e))
 a.querySelector('i').style.transform='scaleX('+e+')'
 a.querySelector('b').textContent=pc+'%'
 a.querySelector('strong').textContent=condition(e)+delta
 a.querySelector('em').textContent=(w?Math.round(w.metres)+' m　变向 '+w.turns+'　消耗 '+Math.round(w.spent):'')+'　·　对手约 '+other+'%'
}
export function breakdown(z){
 const w=z.work?.[0]
 if(!w)return ''
 const entries=[['跑动',w.travel],['变向',w.turn],['击球',w.stroke],['伸展',w.reach]]
 const detail=entries.filter(([,v])=>v>=.05).map(([k,v])=>k+' −'+v.toFixed(1))
 return '<div class="detail">'+[w.metres.toFixed(1)+' m',...detail,'<b>恢复 +'+w.rest.toFixed(1)+'</b>'].join('　')+'</div>'
}

export function pointReason(reason,w){
 const side=w===0?'对手':'我方'
 if(!/^(未能到位|界内落地|下网|未过网|出界|发球错区|发球过短|发球过长|发球超时)(　|$)/.test(reason))return reason
 return reason.replace(/^(未能到位|界内落地|下网|未过网|出界|发球错区|发球过短|发球过长|发球超时)/,s=>{
   if(s==='界内落地')return (w===0?'我方':'对手')+'击球落在界内'
   return side+s
 })
}
