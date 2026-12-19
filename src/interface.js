import {pairKits} from './doubles.js'
import {players,rackets,modes} from './rules.js'
import {challenge} from './formats.js'
import {keyPanel,label,lessonKeys} from './controls.js'
import {defaultServer} from './online.js'
export const names=['入门','进阶','大师']
export const desc={doubles:'5 分局 · 两人一队，可用电脑补齐空位',standard:'15 分 · 三局两胜，20 平下一分决胜',zones:'在同一行或列打出两个直接落地得分，可夺取格子',duel:'六球攻守互换，进攻者须在三拍内得分',predict:'六次发球，预测发球方第二拍的落点，星多者胜',coop:'各传三拍并完成一次长短变化，三轮赢两轮'}
import {catalog} from './atelier.js'
export const safe=v=>String(v??'').replace(/[<>"'&]/g,'')
export function validSkin(n,rec){return n===0||[1,2].includes(n)&&rec.items.includes(n)}
export function acquire(n,rec){
 if(!Number.isInteger(n)||n<1||n>2)return false
 if(!rec.items.includes(n))rec.items.push(n)
 return true
}
export function extra(p,ctx){
 const {opt,rec,game:m,btn,row,choose,primary,toggle,range,room,i,preview,week,endpoint,code,bind,net,err}=ctx
 const all=Object.keys(desc),lessons=lessonKeys(opt),k=id=>label(opt,id)
 const stages=()=>all.filter(k=>k==='doubles'||!room.seats.slice(2).some(s=>s.live&&!s.bot||s.reserved)).map(k=>choose('type-'+k,modes[k],desc[k],k===room.mode)).join('')
 if(p==='acquire')return ['PREVIEW','领取涂装','<p>'+catalog.skin.names[preview]+'　免费保存到本机，随时可切换。</p>'+primary('acceptSkin','确认入库')+btn('back','取消')]
 if(p==='doubles'){
   const [, ,mate,op]=pairKits({player:opt.player},{player:opt.rival},opt.partner)
   const player=j=>players[j].name
   return ['DOUBLES   /   2V2','双打对决',
    '<div class="lineups"><div><small>我方</small><b>'+player(opt.player)+' ＋ '+player(mate.player)+'</b></div><i>VS</i><div><small>'+names[opt.level]+' · AI</small><b>'+player(opt.rival)+' ＋ '+player(op.player)+'</b></div></div>'+
    '<h3>选择搭档</h3><div class="mates">'+players.map((v,j)=>[opt.player,opt.rival].includes(j)?'':choose('mate-'+j,v.name,v.style,j===mate.player)).join('')+'</div>'+
    '<p>白点是你，青点是搭档。对角接发，之后谁更近谁接，另一人补位。靠近来球也能主动截击。</p>'+
    primary('mode-doubles','开始双打 · '+opt.goal+' 分局')+btn('online','邀请好友 · 联机双打')]
 }
 if(p==='more')return ['COMPETITION','更多比赛',choose('tour','巡回挑战','四站 · 每站三局两胜')+all.filter(k=>k!=='standard').map(k=>choose('mode-'+k,modes[k],desc[k])).join('')+'<p>特殊玩法独立计分。也可在好友房选择同一规则。</p>']
 if(p==='week')return ['WEEKLY','每周战术题',
  row('第 '+week+' 周　·　V2',btn('lastweek','上一周','')+btn('thisweek','本周',''))+
  challenge.map((n,j)=>{
    const v=rec.book[[week,j,0].join('-')]
    return choose('week-'+j,n,['五组，压一侧再打另一侧，赢三组','挡杀后两拍内得分，五组三胜','八球六次在理想带合法回球'][j]+(v?'　最佳 '+v.n:''))
  }).join('')+'<p>已首通 '+rec.stamps.length+' 题　·　完成三题、六题分别获得专属涂装。成绩保存在本机。</p>'+btn('wear','去试穿')]
 if(p==='learn')return ['GET STARTED','分步上手',lessons.map((s,j)=>choose('learn-'+j,s,opt.touch?[
  '看蓝圈跑位，六球中成功四球','来球贴身时点吊球，自动换握轻挡','中路点平抽',
  '退到蓝圈，提前点跳杀','原地等低球，提前点鱼跃','死球时点换拍'][j]:[
  '跟蓝圈移动，六球中成功四球','追身球先按 '+k('KeyQ')+'，再轻挡','中路球按 '+k('KeyR'),
  '退到蓝圈，提前至少 180 毫秒按 '+k('KeyE'),'原地等待低球，提前按 '+k('KeyF'),'死球按 '+k('KeyB')+' 申请换拍'][j])).join('')+primary('standard','跳过教学 · 标准赛')]
 if(p==='keys')return ['KEY BINDINGS','键鼠设置',keyPanel(opt,bind,ctx.notice,btn,primary)]
 if(p==='online'){
  const notice=location.protocol==='file:'||!defaultServer?'<p>单机版可连接独立房间服。局域网请从联机启动器给出的同一地址进入。公网请填部署后的 WSS 地址。</p>':''
  return ['ONLINE MATCH','好友对战',notice+
    '<h3>房间服务</h3><input id="server" maxlength="255" placeholder="wss://你的域名/play" value="'+safe(endpoint)+'">'+
    '<div id="hint2">'+safe(err)+'</div>'+'<div class="roomTypes">'+primary('createPairs','创建双打房')+btn('create','创建单打房')+'</div>'+
    '<div class="join"><input id="code" maxlength="6" aria-label="六位房码" placeholder="输入六位房码" value="'+safe(code)+'">'+primary('join','加入房间')+'</div>'+btn('joinPartner','加入双打 · 优先与房主同队')+btn('kit','选择球员与装备')]
 }
 if(p==='lobby'&&room){
   const both=room.seats.every(b=>b.live),ready=room.seats[i].ready
   const pairs=room.mode==='doubles',filled=room.seats.some(s=>s.bot)
   return ['FRIEND MATCH',pairs?'双打房间':'双人房间',
    '<div class="code">'+room.code+'</div>'+btn('copy','复制邀请链接')+
    (pairs?[0,2,1,3]:[0,1]).map(j=>{
      const s=room.seats[j]
      return row((pairs?((j&1)?'B 队':'A 队')+'　':'')+(j===i?'你':s.bot?'电脑':(j^i)===2?'队友':'对手')+(j?'':' · 房主'),s.live?s.ready?'✓ 已准备':'在线':s.reserved?'等待重连':'等待加入')
    }).join('')+
    (pairs&&i===0&&(filled||!both&&room.seats.filter(s=>s.live).length>=2)?btn('fill',filled?'移除电脑 · 等待好友':'电脑补齐空位'):'')+
    '<p>'+modes[room.mode]+'　'+desc[room.mode]+'<br>退赛判负 · 每局可重连一次，限 30 秒</p>'+
    (i===0?btn('rules','更换赛制'):'')+(!ready?btn('kit',players[opt.player].name+' · '+rackets[opt.main]+' / '+rackets[opt.reserve]):'')+
    (both?primary('ready',ready?'取消准备':'准备'):'')+btn('leave','离开房间')]
 }
 if(p==='rules'&&room)return ['RULES','房间赛制',stages()+btn('lobby','返回房间')]
 if(p==='retire')return ['MATCH LIVE','确认退出本场？','<p>比赛不会暂停。确认后判整场负。</p>'+primary('resume','继续对局')+btn('quit','确认退赛')]
 if(p==='trainingEnd'){
   const t=m.fmt,o=m.opts
   return ['PRACTICE',m.result.win?'练习达成':'再来一次',row(o.mode==='week'?challenge[o.feed]:lessons[o.feed],t.completed+' / '+t.tries)+
    t.detail.map((d,j)=>row('第 '+(j+1)+' 球　'+(d.ok?'达成':'未达成'),d.kind?('时差 '+d.diff+' ms　落点 '+d.x.toFixed(1)+' / '+Math.abs(d.z).toFixed(1)):'未触球')).join('')+
    primary('reset','原题重试')+btn('blind','关提示再练')+btn('home','返回主菜单')]
 }
 return null
}
