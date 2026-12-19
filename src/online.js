import {protocol} from './sync.js'
const location=globalThis.location||{protocol:'file:',hostname:''}
const base=location.protocol==='file:'?'ws://127.0.0.1:8243/play':location.origin.replace(/^http/,'ws')+'/play'
export const defaultServer=location.hostname.endsWith('github.io')||location.hostname.endsWith('.githack.com')?'':base
export function connect(mode,code,op,endpoint,callback,partner=false){
 const schema=location.protocol==='https:'?'wss:':'ws:'
 let url
 try{
   url=new URL(endpoint||defaultServer)
   if(!['ws:','wss:'].includes(url.protocol)||url.username||url.password||schema==='wss:'&&url.protocol!==schema)throw Error()
 }catch{callback({op:'error',error:'请输入可用的房间服务地址，HTTPS 页面需要 wss://'});return}
 let seq=0,attempt=0,ended=false,timer,game='',seat,active=false,action=op,socket,retries=0
 const auth=()=>{try{return sessionStorage.getItem(url.href+'/'+code)}catch{}}
 const send=(op,args={})=>{if(socket.readyState===1){socket.send(JSON.stringify({op,game,attempt,seq:++seq,...args}));return seq}}
 function dial(){
   if(ended)return
   const ws=socket=new WebSocket(url)
   const timeout=setTimeout(()=>{if(ws.readyState===0)ws.close()},5500)
   ws.onopen=()=>{
     clearTimeout(timeout);send(action,{version:protocol,code,mode,partner,token:auth()||seat?.token})
   }
   ws.onmessage=e=>{
     if(ended||socket!==ws)return
     let p;try{p=JSON.parse(e.data)}catch{return}
     if(!p||typeof p.op!=='string')return
     if(p.op==='ping'){send('pong',{t:p.t});send('heart');return}
     if(p.op==='seat'){
       seat=p;code=p.code;action='resume';retries=0
       try{sessionStorage.setItem(url.href+'/'+code,p.token)}catch{}
     }
     if(p.op==='frame'){attempt=p.state.attempt;game=p.game}
     if(p.op==='room'){active=p.stage==='play';game=p.game||''}
     if(['left','revoked','error'].includes(p.op)){
       if(p.op!=='error'||!seat||action==='resume'&&retries){ended=true;ws.close()}
     }
     if(ended&&seat&&p.op==='error')callback({op:'lost',error:p.error})
     else callback(p)
   }
   ws.onclose=()=>{
     clearTimeout(timeout)
     if(ended||ws!==socket)return
     active=false
     if(!seat||retries++>=36){callback({op:seat?'lost':'error',error:seat?'未恢复连接，请用原邀请重新进入':'未连接到房间服务，请先启动联机版或检查服务器地址'});return}
     callback({op:'retry'});timer=setTimeout(dial,900)
   }
 }
 dial()
 return {send,get active(){return active},get seat(){return seat},url:url.href,
   close(){ended=true;clearTimeout(timer);socket.close()}}
}
