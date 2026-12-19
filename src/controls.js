import {signatures} from './tactics.js'
// Slots never change identity. Rebinding updates the physical code, including
// every live prompt, without altering shot names or network messages.
export const slots={
 Mouse0:['long','长球'], Mouse2:['touch','短球'], Mouse1:['attack','进攻'],
 KeyJ:['long','高远 / 挑球'], KeyK:['touch','吊球 / 搓球'], Space:['attack','进攻'],
 KeyQ:['flip','追身换握'], KeyE:['jump','跳杀'], KeyR:['drive','平抽'],
 KeyF:['dive','挡救 / 鱼跃'], KeyG:['focus','绝技组合键'], KeyB:['swap','分间换拍'],
 KeyL:['attack','进攻备选'], KeyX:['drive','平抽备选'], KeyC:['dive','救球备选']
}
const ids=Object.keys(slots)
const reserved=['KeyW','KeyA','KeyS','KeyD','KeyH','KeyV','KeyU','KeyP']
const valid=(slot,k)=>Object.hasOwn(slots,slot)&&typeof k==='string'&&(
 slot.startsWith('Mouse')?/^Mouse[012]$/.test(k):/^(Key[A-Z]|Digit[0-9]|Space)$/.test(k)&&!reserved.includes(k))
export const codeFor=(opt,id)=>opt.binds[id]||id
export const label=(opt,id)=>codeFor(opt,id).replace(/^Key|^Digit/,'').replace('Space','空格')
 .replace('Mouse0','左键').replace('Mouse1','中键').replace('Mouse2','右键')
export const keyFor=(opt,k)=>ids.find(id=>codeFor(opt,id)===k)
export const actionFor=(opt,k)=>slots[keyFor(opt,k)]?.[0]
export function rebind(opt,id,k){
 if(!valid(id,k))return {ok:false}
 const other=keyFor(opt,k)
 if(other)opt.binds[other]=codeFor(opt,id)
 opt.binds[id]=k
 return {ok:true,swap:other&&other!==id?other:null}
}
export function restoreBindings(map){
 const opt={binds:{}}
 // Restore swaps and longer cycles as well as individual free keys.
 for(const id of ids)if(map?.[id])rebind(opt,id,map[id])
 return opt.binds
}
export function combo(action,modifier){
 if(modifier&&action==='long')return 'rush'
 if(modifier&&action==='touch')return 'veil'
 return action
}
export function movementHelp(b,plan){
 const dx=plan.x-b.x,dz=plan.z-b.z
 const axis=Math.max(.25,Math.hypot(dx,dz)*.34)
 return [dz < -axis?'W':dz>axis?'S':'',dx < -axis?'A':dx>axis?'D':''].filter(Boolean).join(' + ')
}
export function lessonKeys(o){
 if(o.touch)return ['跑位与回球','追身换握','平抽','跳杀','鱼跃','分间换拍']
 const k=id=>label(o,id)
 return ['手动跑位与回球',k('KeyQ')+' · 变握',k('KeyR')+' · 平抽',k('KeyE')+' · 跳杀',k('KeyF')+' · 鱼跃',k('KeyB')+' · 换拍']
}
export function keyPanel(o,bind,notice,btn,primary){
 const k=id=>label(o,id),skill=signatures[o.player??0]
 const group=(title,ids)=>'<div><h3>'+title+'</h3>'+ids.map(id=>
  '<button class="keyslot'+(bind===id?' listening':'')+'" data-op="bind-'+id+'"><span>'+slots[id][1]+'</span><kbd>'+
  (bind===id?'等待输入':k(id))+'</kbd></button>').join('')+'</div>'
 const message=bind?(slots[bind][1]+'　·　'+(bind.startsWith('Mouse')?'请按鼠标左、中或右键':'请按字母、数字或空格')+'　·　Esc 取消'):
   notice||'选择一项更换按键。若按键已占用，两项会互换。'
 return '<div class="keymsg" role="status">'+message+'</div><div class="keygrid">'+
   group('鼠标',['Mouse0','Mouse2','Mouse1'])+group('基础击球',['KeyJ','KeyK','Space'])+
   group('进阶动作',['KeyQ','KeyE','KeyR','KeyF','KeyG','KeyB'])+group('备选按键',['KeyL','KeyX','KeyC'])+
   '<aside><strong>'+skill.name+'　按住 '+k('KeyG')+'</strong><br>'+k('Mouse0')+'　强势线路<br>'+k('Mouse2')+'　轻放线路</aside></div>'+
   '<p>WASD 移动，Shift 冲刺。H 指南、V 提示、U 全屏、P 回放为保留键。</p>'+
   '<div class="keyactions">'+btn('defaults','恢复默认')+primary('options','完成')+'</div>'
}
export function controlsHelp(o,row,primary){
 const k=id=>'<kbd>'+label(o,id)+'</kbd>',skill=signatures[o.player??0]
 return '<p>镜头自动追球，鼠标只管落点。按球下方的方向提示用 WASD 跑动，靠近蓝圈后松键，角色会慢慢调整脚步。白圈变绿时点按击球。按住方向键位始终由你控制。点击左下角「松键微调」可切换自动跑位或纯手动。</p>'+
  row('<kbd>W A S D</kbd>　<kbd>Shift</kbd>','前后左右移动 · 加速追球')+
  row('<kbd>鼠标</kbd> 或 <kbd>方向键</kbd>','左右控线，上深下浅。红色会失分')+
  row(k('Mouse0')+' / '+k('KeyJ'),'长发球 · 高远 · 挑后场')+
  row(k('Mouse2')+' / '+k('KeyK'),'短发球 · 吊球 · 搓网前')+
  row(k('Mouse1')+' / '+k('Space')+' / '+k('KeyL'),'高球杀 · 中球抽 · 低球挑')+
  row(k('KeyQ')+' / '+k('KeyR')+' 或 '+k('KeyX'),'追身换握 / 平抽')+
  row(k('KeyE')+' / '+k('KeyF')+' 或 '+k('KeyC'),'提前跳杀 / 低球挡救或鱼跃')+
  '<div class="callout">'+skill.name+'　'+skill.detail+'。能量 100、体能至少 '+skill.stamina+'，按住 '+k('KeyG')+' 再按 '+k('Mouse0')+' 或 '+k('Mouse2')+'。来球必须够得着，出手失衡时保留能量。破解时，'+skill.counter+'。</div>'+
  '<p>每拍质量由触球和落点决定。高质量回球、充足体力会加快充能。快杀有短暂减速，先回中，看到方向再按 '+k('Mouse2')+' 挡球。</p>'+
  '<p>发球要落在亮起的对角区。过短、错区、下网或出界，对方得一分。最下方瞄向己方半场。压线有效。</p>'+
  '<p>小地图白点是你，橙点是对手。黄框是长球目标，青圈是短球目标，选招后只显示该招的目标。提前按住基础键蓄力，绿圈时'+(o.twoTap?'再按一次':'松开')+'。落点会受时机和体力影响。</p>'+
  '<p>跳杀和极限鱼跃需提前至少 180 毫秒，体力至少 25 / 30 点。跳杀条件不足时转普通进攻，近身低球用挡救。</p>'+
  row(k('KeyB')+' / <kbd>Enter</kbd>','间歇换拍 / 确认下一局')+
  row('<kbd>H</kbd> / <kbd>V</kbd>','操作指南 / 显示提示')+
  row('<kbd>Esc</kbd> / <kbd>U</kbd> / <kbd>P</kbd>','菜单 / 全屏 / 慢放')+primary('back','明白了')
}
