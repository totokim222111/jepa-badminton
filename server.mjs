import {createServer} from 'node:http'
import {readFile,appendFile,mkdir} from 'node:fs/promises'
import {networkInterfaces} from 'node:os'
import {spawn} from 'node:child_process'
import {WebSocketServer} from 'ws'
import {Lobby} from './room.mjs'
const port=Number(process.env.PORT|| (process.argv.includes('--qa')?8240:8243))
const qa=process.argv.includes('--qa')
const types={html:'text/html; charset=utf-8',js:'text/javascript',css:'text/css',ttf:'font/ttf',png:'image/png',jpg:'image/jpeg',webp:'image/webp',mp4:'video/mp4',mp3:'audio/mpeg',wav:'audio/wav',ogg:'audio/ogg',wasm:'application/wasm',glb:'model/gltf-binary',txt:'text/plain'}
const server=createServer(async(req,res)=>{
 const pathname=req.url.split('?')[0]
 if(req.method!=='GET'||!/^\/[a-z0-9_.\/-]*$/i.test(pathname)||pathname.includes('..'))return res.writeHead(404).end()
 if(pathname==='/health')return res.writeHead(200).end('ok')
 if(pathname==='/classic')return res.writeHead(302,{Location:'/classic/'}).end()
 const file=pathname.endsWith('/')?pathname+'index.html':pathname
 if(qa&&file!=='/index.html')return res.writeHead(404).end()
 try{
  const page=await readFile(new URL(qa?'.cache/test.html':'dist'+file,import.meta.url))
  res.writeHead(200,{'Content-Type':types[file.split('.').pop()]||'application/octet-stream','Cache-Control':'no-store','Referrer-Policy':'no-referrer'}).end(page)
 }catch{res.writeHead(404).end()}
})
const wss=new WebSocketServer({server,path:'/play',maxPayload:4096,perMessageDeflate:false})
await mkdir('.cache',{recursive:true})
const lobby=new Lobby((result,m,invalid)=>{
 appendFile('.cache/results.ndjson',JSON.stringify({result,log:m?.log,events:m?.events,invalid})+'\n').catch(console.error)
})
wss.on('connection',(ws,req)=>{
 const origin=req.headers.origin
 if(origin&&origin!=='null'&&origin!=='https://yangwei251003.github.io'&&origin!==process.env.GAME_ORIGIN&&
  !['https://','http://'].some(p=>origin===p+req.headers.host)){ws.close(1008);return}
 const c={send:p=>{if(ws.readyState!==1||ws.bufferedAmount>=2000000)return false;ws.send(JSON.stringify(p));return true},close:()=>ws.close()}
 let stamp=Date.now(),count=0
 ws.on('message',data=>{
   const now=Date.now()
   if(now-stamp>=1000){count=0;stamp=now}
   if(++count>160)return
   let p;try{p=JSON.parse(data)}catch{return}
   if(!c.room&&lobby.rooms.size>=200&&p?.op==='create'){c.send({op:'error',error:'球馆已满'});return}
   lobby.receive(c,p,now)
 })
 ws.on('error',()=>ws.terminate())
 ws.on('close',()=>{
   const r=c.room,b=r?.seats[c.i]
   if(!r||b?.c!==c)return
   if(!r.m)r.disconnect(c.i,Date.now())
   else if(r.status==='ended'){b.live=false;b.c=null}
   else r.m.inputs[c.i]={}
 })
})
setInterval(()=>lobby.tick(),6)
server.listen(port,process.argv.includes('--qa')?'127.0.0.1':process.env.HOST||'0.0.0.0',()=>{
 console.log('AEROSTRIKE 2   http://localhost:'+port)
 if(process.argv.includes('--qa')||process.env.HOST==='127.0.0.1')return
 const ips=Object.entries(networkInterfaces()).filter(([name])=>!/(virtual|docker|vmware|vEthernet|tunnel|VPN|Tailscale)/i.test(name)).flatMap(([,v])=>v)
  .filter(x=>x.family==='IPv4'&&!x.internal&&/^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[0-1])\.)/.test(x.address))
  .map(x=>'http://'+x.address+':'+port)
 for(const url of ips)console.log('LAN   '+url)
 if(process.platform==='win32'&&process.argv.includes('--open')){
   const url=ips[0]||'http://localhost:'+port
   spawn('rundll32.exe',['url.dll,FileProtocolHandler',url],{windowsHide:true,stdio:'ignore'}).on('error',()=>console.log('Open '+url)).unref()
 }
})
