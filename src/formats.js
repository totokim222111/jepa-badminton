import {side,won,edge,seedRng} from './rules.js'
export const challenge=['变线制胜','由守转攻','时机训练']
export const weekly=(ms=Date.now())=>Math.floor((ms+3*86400000)/604800000)
export function zone(i,v){return +(v.x*side(i)>=0)+(Math.abs(v.z)<=1.98?0:2)}
export function line(c,i){return [[0,1],[2,3],[0,2],[1,3]].some(([a,b])=>c[a]===i&&c[b]===i)}
export const duelOver=([a,b])=>a+b>=6&&(a+b)%2===0&&a!==b
export function predictWinner([a,b],[x,y]){
 if(a+b<6)return -1
 return x!==y?+(x<y):a===b?-1:+(a<b)
}
export function newFormat(){
 return {tiles:[-1,-1,-1,-1],stars:[0,0],left:[2,2],completed:0,tries:0,detail:[],last:'',saves:0}
}
export function prepare(m){
 const {fmt:t,opts:o}=m
 Object.assign(t,{calls:[0,0],transfers:[0,0],chain:0,change:false,prev:0,attacks:0,guess:0,answer:null,first:0,done:false})
 if(o.mode==='predict'&&m.server===0&&!o.online&&t.left[1]&&m.round<6)t.guess=m.random()<.5?1:2
 if(m.training||o.mode==='duel'){
   let seed=(o.week||1)*97+(o.feed||0)*801+(o.mode==='duel'?m.round>>1:m.round)
   m.random=seedRng(seed)
   m.server=o.mode==='duel'?1-((m.round+m.first)%2):1
 }
}
export function feed(m){
 const o=m.opts,s=side(m.server),a=m.random(),q=m.round
 let x=a*1.7-.85,d=5.62,kind='clear',c={x:0,y:2.43,z:s*4.2}
 if(o.mode==='learn'){
  if(o.feed===1){x=.22;kind='drive';c.y=1.65;d=5.6}
  else if(o.feed===2){kind='drive';c.y=1.52;d=5.6}
  else if(o.feed===4){kind='drop';d=.95;x=.08;c.z=-2.65}
  else if(!o.feed&&(q===2||q===3)){kind='drop';d=1.72}
 }else if(o.mode!=='duel'){
   if(o.feed===1&&o.mode==='week'||o.feed===2&&o.mode==='drill'){kind='smash';d=4.1;x=(a-.5)*2.25}
   else if(o.feed===1&&o.mode==='drill'||o.feed===2&&q%2){kind='drop';d=1.68}
   else if(o.mode==='week'&&o.feed===0)x=(q%2?1:-1)*(1.5+a*.55)
 }
 return {c,kind,target:{x:x*s,y:0,z:-s*d}}
}
export function recordHit(m,i,kind,f,decision){
 const {fmt:t,opts:o}=m
 if(o.mode==='predict'&&i===m.server&&m.rally===3){
   t.answer=f.net||edge(f)?0:Math.abs(f.target.z)<=3.35?1:2
 }
 if(o.mode==='duel'&&m.rally>0&&i!==m.server)t.attacks++
 if(o.mode==='coop'&&m.rally>=3){
   const d=Math.abs(m.flight.target.z),zone=d<=1.98?1:d>=4.5?2:0
   t.transfers[1-i]++;t.chain++
   if(zone&&t.prev&&zone!==t.prev)t.change=true
   t.prev=zone
   if(Math.min(...t.transfers)>=3&&t.change)t.done=true
 }
 if(i===0&&m.training){
   t.saves++
   const legal=!f.net&&!edge(f)
   if(o.mode==='learn'){
    const actions=['long','long','touch','touch','attack','attack']
    t.done=legal&&[decision.action===actions[m.round],decision.switched,kind==='drive'&&decision.action==='drive',kind==='jump',kind==='dive',true][o.feed]
   }
   if(o.mode==='week'&&o.feed===2)t.done=legal&&Math.abs(decision.diff)<=.064
   if(!t.first)t.first=Math.sign(f.target.x)
   t.lastHit={kind,diff:Math.round(decision.diff*1000),x:f.target.x,z:f.target.z}
 }
}
export function settle(m,w,reason){
 const {score:p,opts:o,fmt:t}=m,mode=o.mode
 let final=false,gameOver=false
 if(m.training){
   if(m.drill)return {w,reason,final:false,gameOver:false}
   const week=mode==='week',q=o.feed
   if(!week&&q===5){
     t.detail.push({ok:false,shots:0});t.tries++
     return {w:1,reason:'分间换到备用球拍',final:m.round>=4,gameOver:false}
   }
   const ok=week&&q!==2?w===0&&m.rally>=4&&m.rally<=6&&(q===1||['界内落地','未能到位'].includes(reason)&&t.first*m.flight.target.x<0):!!t.done
   t.completed+=+ok;t.tries++
   t.detail.push({ok,shots:Math.floor(m.rally/2),...t.lastHit})
   p[+!ok]++
   const n=week?(q===2?8:5):q?4:6,need=week?(q===2?6:3):q?3:4
   final=m.round>=n
   reason=(ok?'达成':'再试')+' · '+t.completed+'/'+need+'　训练 '+m.round+'/'+n
   w=final?+(t.completed<need):+!ok
   return {w,reason,final,gameOver:final}
 }
 if(mode==='zones'&&(reason==='界内落地'||reason==='未能到位')&&m.rally>1)t.tiles[zone(w,m.flight.target)]=w
 if(mode==='predict'&&t.guess&&m.round<=6){
   const j=1-m.server
   if(t.answer!==null){t.left[j]--;if(t.answer===t.guess)t.stars[j]++}
   t.last=t.answer===null?'未出第二拍 · 返还':(j?'对手':'你')+'猜'+(t.guess===1?'前':'后')+' · '+(t.answer===t.guess?'命中 +1 星':'未中')
   reason+='　'+t.last
 }
 if(mode==='coop'){w=+!t.done;reason=t.done?'配合成功':'配合中断'}
 p[w]++
 if(mode==='duel')final=duelOver(p)
 else if(mode==='coop')final=m.round===3
 else if(mode==='predict'){
   const winner=predictWinner(p,t.stars)
   final=winner>=0;if(final)w=winner
 }else{
   const linked=mode==='zones'&&line(t.tiles,w)
   if(linked)reason='连线胜利'
   gameOver=linked||won(p[w],p[1-w],o.goal)
   if(gameOver){
    m.games[w]++;m.history.push(p.slice())
    final=m.games[w]===m.need
    if(!final)m.ends^=1
   }else if(m.need===2&&m.history.length===2&&!m.mid&&p[w]===8){
    m.mid=true;m.ends^=1;reason+=' · 交换场区'
   }
   return {w,reason,final,gameOver}
 }
 if(mode==='duel'&&final||mode==='coop'&&final)w=+(p[1]>p[0])
 return {w,reason,final,gameOver:final}
}
export function bestOf(book,key,t,kind){
 const val={n:t.completed,cost:t.detail.reduce((s,d)=>s+(kind===2?Math.abs(d.diff??500):d.shots),0),detail:t.detail}
 const old=book[key]
 if(!old||val.n>old.n||val.n===old.n&&val.cost<old.cost)book[key]=val
 return book[key]
}
export function guidance(m){
 const lost=m.log.filter(x=>x.w===1).at(-1)
 const why=lost?.reason||''
 if(/到位|落地/.test(why)&&lost?.late)return ['晚了半拍，等绿圈刚亮就出手。','week',2]
 if(/到位|落地/.test(why))return ['回位偏慢，试试先挡网再反抽。','week',1]
 if(/发球错区/.test(why))return ['发球瞄准对角亮区，别越过中线。','week',0]
 if(/发球过短/.test(why))return ['发球瞄深一点，越过对方的前发球线。','week',0]
 if(/网/.test(why))return ['低球尽早到位，试试挑高过网。','week',0]
 if(/界/.test(why))return ['落点往界内收半步，再练长短变化。','week',0]
 return ['用相同起手把对方调向两角。','week',0]
}
