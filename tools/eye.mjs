// The closing eye of JEPA Table Tennis with this game's words. 7 s, offline only.
//   node tools/eye.mjs land-50m.json    (TopoJSON from world-atlas@2.0.2)
import fs from 'node:fs'
import {chromium} from 'playwright'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
if(process.platform==='win32'&&!process.env.NODE_OPTIONS?.includes('isolate-chromium.cjs'))throw Error('BrowserStation required')
const atlas=JSON.parse(fs.readFileSync(process.argv[2],'utf8'))
const source=fs.readFileSync(new URL('./eye.frag',import.meta.url),'utf8').replace(/^\uFEFF/,'')
const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--enable-gpu','--ignore-gpu-blocklist']})
const out=spawn('ffmpeg',['-y','-loglevel','error','-f','image2pipe','-framerate','24','-vcodec','mjpeg','-i','-','-an','-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-vcodec','libx264','-threads','4','-preset','veryfast','-crf','11','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','art-source/intro/eye.mp4'],{stdio:['pipe','ignore','inherit'],windowsHide:true})
const done=once(out,'exit')
let n=0
try{
 const p=await browser.newPage()
 await p.exposeFunction('frame',async jpg=>{
  const image=Buffer.from(jpg,'base64')
  if(!out.stdin.write(image))await once(out.stdin,'drain')
  n++
 })
 await p.evaluate(async({source,atlas})=>{
  function canvas(width,height){const c=document.createElement('canvas');c.width=width;c.height=height;return c}
  const texture=canvas(4096,2048),g=texture.getContext('2d')
  const {scale,translate}=atlas.transform
  const arcs=atlas.arcs.map(arc=>{
   let x=0,y=0
   return arc.map(([dx,dy])=>{x+=dx;y+=dy;return [(x*scale[0]+translate[0]+180)*4096/360,(90-y*scale[1]-translate[1])*2048/180]})
  })
  g.fillStyle='#000';g.fillRect(0,0,4096,2048)
  g.fillStyle='#00ff00';g.lineWidth=2.55;g.strokeStyle='#ffff00'
  for(const polygons of atlas.objects.land.geometries[0].arcs){
   g.beginPath()
   for(const contour of polygons){
    let start=true
    for(const i of contour)for(const pt of (i<0?[...arcs[~i]].reverse():arcs[i])){
     if(start)g.moveTo(...pt);else g.lineTo(...pt)
     start=false
    }
    g.closePath()
   }
   g.fill('evenodd');g.stroke()
  }
  const screen=canvas(2560,1440),gl=screen.getContext('webgl2',{alpha:false,preserveDrawingBuffer:true,antialias:false})
  const prog=gl.createProgram()
  for(const [stage,code] of [[gl.VERTEX_SHADER,'#version 300 es\nvoid main(){gl_Position=vec4(vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.),0.,1.);}'],[gl.FRAGMENT_SHADER,source.replace('gl_FragCoord.xy-vec2','gl_FragCoord.xy*.5-vec2')]]){
   const s=gl.createShader(stage);gl.shaderSource(s,code);gl.compileShader(s)
   if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s))
   gl.attachShader(prog,s)
  }
  gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog))
  gl.useProgram(prog)
  const clock=gl.getUniformLocation(prog,'time')
  const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,texture)
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
  const output=canvas(1280,720),ctx=output.getContext('2d',{alpha:false})
  ctx.imageSmoothingQuality='high'
  const ease=x=>{const a=Math.max(0,Math.min(1,x));return a*a*(3-2*a)}
  const label=(t,start,end,words)=>{
   const u=t-start,open=ease((u+.024)/.41)*(1-ease((t-end+.28)/.28))
   const stroke=ease((u+.18)/.26)*(1-ease((t-end+.23)/.32))
   if(stroke===0)return
   ctx.save();ctx.translate(640,593)
   ctx.textBaseline='middle';ctx.textAlign='left'
   const w=words.map(([s,font])=>{ctx.font=font;return ctx.measureText(s).width})
   const width=w.reduce((s,v)=>s+v,0)
   const scale=Math.min(1,1160/width)
   const aperture=(dir)=>{
    const y=dir*open*55,b=stroke*600
    ctx.moveTo(-b,0)
    ctx.bezierCurveTo(-b*.8,y*1.06,-b*.75,y,0,y)
    ctx.bezierCurveTo(b*.75,y,b*.8,y*1.06,b,0)
   }
   const gradient=ctx.createLinearGradient(-610,0,610,0)
   ;[[0,'#159bec00'],[.23,'#158fe7'],[.42,'#b9eeff'],[.51,'#ffffff'],[.72,'#ffbf67'],[1,'#ff9d2200']].forEach(([x,c])=>gradient.addColorStop(x,c))
   ctx.lineWidth=1.8;ctx.shadowColor='#379bfd';ctx.shadowBlur=11;ctx.strokeStyle=gradient
   ctx.globalAlpha=stroke*(1-open*.77);ctx.beginPath();aperture(-1);aperture(1);ctx.stroke()
   ctx.beginPath();aperture(-1);ctx.bezierCurveTo(stroke*480,open*58,stroke*450,open*55,0,open*55)
   ctx.bezierCurveTo(-stroke*450,open*55,-stroke*480,open*58,-stroke*600,0);ctx.clip()
   ctx.scale(scale,scale*(.08+.92*open));ctx.globalAlpha=open
   let x=-width/2
   for(const [i,[s,font,color]] of words.entries()){
    ctx.shadowBlur=11;ctx.shadowColor='#03091f';ctx.font=font;ctx.fillStyle=color;ctx.fillText(s,x,2);x+=w[i]
   }
   ctx.restore()
  }
  const font='bold 51px "Malgun Gothic", sans-serif'
  for(let i=0;i<168;i++){
   const t=i/24
   gl.uniform1f(clock,t);gl.drawArrays(gl.TRIANGLES,0,3)
   ctx.drawImage(screen,0,0,1280,720)
   label(t,.19,3.83,[['JEPA','italic 900 64px "Arial Black", sans-serif','#ffca74'],['는 당신의 행동을 봅니다.',font,'#f2f8ff']])
   label(t,4.04,6.91,[['그것이 ',font,'#f4f7ff'],['월드모델','bold 66px "Malgun Gothic", sans-serif','#ffcd82'],['입니다.',font,'#f4f7ff']])
   await window.frame(output.toDataURL('image/jpeg',.976).split(',')[1])
  }
 },{source,atlas})
 await p.context().close()
}finally{out.stdin.end();await browser.close()}
assert.equal((await done)[0],0);assert.equal(n,168)
console.log(n,'frames')
