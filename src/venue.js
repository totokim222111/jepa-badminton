import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

import {height} from './flight.js'

const pi=Math.PI
function paint(w,h,draw){
  const c=document.createElement('canvas')
  c.width=w;c.height=h;draw(c.getContext('2d'),w,h)
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8
  return t
}
const flat=(color,map)=>new T.MeshBasicMaterial({color,map:map||null})
function mesh(scene,geo,mat,x=0,y=0,z=0){
  const obj=new T.Mesh(geo,mat);obj.position.set(x,y,z);scene.add(obj);return obj
}
function logo(c,x,y,s,col){
  c.save();c.translate(x,y);c.scale(s,s);c.fillStyle=col
  for(let i=0;i<3;i++){
    c.beginPath();c.moveTo(i*.29,-.45+i*.13);c.lineTo(i*.29+.29,-.45+i*.13)
    c.lineTo(i*.125-.11,.47);c.lineTo(i*.125-.204,.47);c.fill()
  }
  c.beginPath();c.arc(-.068,.64,.143,0,pi*2);c.fill();c.restore()
}
// `small` leaves the lines and the lettering to `marks`, which stay sharp at
// the player's feet.
function court(cyber=false,small=false){
 return paint(small?1024:2048,small?2048:4096,(c,w,h)=>{
  let seed=117
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  c.translate(w/2,h/2);c.scale(w/11,w/11)
  c.fillStyle=cyber?'#13092d':'#086e62';c.fillRect(-6,-12,12,24)
  for(let i=-2;i<=2;i++){
    c.fillStyle=cyber?(i%2?'#24115244':'#0c1e4a44'):(i%2?'#046e621c':'#00987921')
    c.fillRect(2*i-1,-12,2,24)
    c.fillStyle='rgba(5,28,24,.18)';c.fillRect(2*i-1,-12,.007,24)
  }
  for(const a of [-1,1]){
    for(const b of [-1,1]){
      c.save();c.translate(2.8*a,4.1*b);c.scale(.63,1.81)
      const sheen=c.createRadialGradient(0,0,.03,0,0,2.9)
      sheen.addColorStop(0,'#dcffef2c');sheen.addColorStop(.38,'#c6ffee1e');sheen.addColorStop(1,'#87cdff00')
      c.fillStyle=sheen;c.fillRect(-3,-3,6,6);c.restore()
    }
  }
  const light=c.createRadialGradient(0,-1,.5,0,0,9.5)
  if(cyber){light.addColorStop(0,'#ff2e9358');light.addColorStop(.5,'#00f5ff34');light.addColorStop(1,'#060414c8')}else{light.addColorStop(0,'#42bb9058');light.addColorStop(.5,'#2cbd9034');light.addColorStop(1,'#021427a3')}
  c.fillStyle=light;c.fillRect(-6,-12,12,24)
  // Diffuse scuffs at the edges and service line
  for(let n=0;n<2700;n++){
    c.save();c.translate(random()*8-4,random()*15-7.5);c.rotate(random()*pi)
    c.fillStyle=random()>.5?'#f2ffe60b':'#0e30440c'
    for(let j=0;j<4;j++)c.fillRect(0,j*.006,random()*.18,.0035)
    c.restore()
  }
  const img=c.getImageData(0,0,w,h),a=img.data
  for(let i=0;i<a.length;i+=4){
    const grain=(random()-.5)*13
    a[i]+=grain;a[i+1]+=grain;a[i+2]+=grain
  }
  c.putImageData(img,0,0)
  if(small)return
  c.strokeStyle=cyber?'#00f5ff':'#ecf8ea';c.lineWidth=.04;c.strokeRect(-3.03,-6.68,6.06,13.36)
  c.beginPath()
  for(const s of [1,-1]){
    for(const z of [1.98,5.94]){c.moveTo(-3.04,z*s);c.lineTo(3.04,z*s)}
    c.moveTo(0,1.98*s);c.lineTo(0,6.68*s)
    c.moveTo(2.57*s,-6.68);c.lineTo(2.57*s,6.68)
  }
  c.stroke()
  for(const sign of [-1,1]){
    c.save();c.rotate(sign*pi/2)
    logo(c,-1.15,-3.85,.48,'#dff9e9')
    c.transform(1,0,-.19,1,0,0)
    c.fillStyle='#def3eb';c.font='.64px Barlow, sans-serif'
    c.scale(.01,.01);c.font='52px Barlow, sans-serif';if(cyber){c.fillStyle='#ff3ca6';c.fillText('CYBERSTRIKE',-172,-367)}else{c.fillText('AEROSTRIKE',-158,-367)};c.restore()
    c.save();if(sign===1)c.rotate(pi)
    c.fillStyle='#dcffefeb';c.textAlign='center'
    c.scale(.01,.01);c.font='38px Barlow, sans-serif';if(cyber){c.fillStyle='#00f5ff';c.fillText('C Y B E R   M O D   /   M I T   R E M I X',0,-729)}else{c.fillText('S I N G L E S    /    O P E N     2 6',0,-729)};c.restore()
  }
 })
}
// Court lines worked out per pixel: 4 cm wide at any distance, never blurred
// and never shimmering. The box filter is exact for a straight edge.
export function lines(mat,paint){
 mat.onBeforeCompile=s=>{
   s.uniforms.paint=paint
   s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 ground;')
     .replace('#include <begin_vertex>','#include <begin_vertex>\nground=(modelMatrix*vec4(position,1.)).xz;')
   s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
     varying vec2 ground; uniform vec3 paint;
     float bar(float d,float w){return max(0.,min(d+w*.5,.02)-max(d-w*.5,-.02))/w;}`)
     .replace('#include <map_fragment>',`#include <map_fragment>
     vec2 p=abs(ground),dx=dFdx(ground),dy=dFdy(ground);
     vec2 w=max(vec2(length(vec2(dx.x,dy.x)),length(vec2(dx.y,dy.y))),vec2(.0004));
     float along=(bar(p.x-3.03,w.x)+bar(p.x-2.57,w.x)+bar(p.x,w.x)*step(1.98,p.y))*step(p.y,6.7);
     float across=(bar(p.y-1.98,w.y)+bar(p.y-5.94,w.y)+bar(p.y-6.68,w.y))*step(p.x,3.05);
     diffuseColor.rgb=mix(diffuseColor.rgb,paint,min(1.,max(along,across))*.94);`)
 }
 mat.customProgramCacheKey=()=>'court-lines'
}
// The names painted beside and behind the court.
function lettering(){
 const map=paint(2048,512,c=>{
   c.fillStyle='#fff';logo(c,96,116,150,'#fff')
   c.save();c.transform(1,0,-.19,1,0,0);c.font='176px Barlow, sans-serif';c.fillText('JEPA  BADMINTON',270,204);c.restore()
   c.textAlign='center';c.font='120px Barlow, sans-serif';c.fillText('J E P A   /   B A D M I N T O N',1024,440)
 })
 const flat=(w,h,x,z,turn,v0,v1)=>{
   const g=new T.PlaneGeometry(w,h).rotateX(-pi/2).rotateY(turn).translate(x,.004,z),uv=g.attributes.uv
   for(let i=0;i<uv.count;i++)uv.setY(i,v0+(v1-v0)*uv.getY(i))
   return g
 }
 // Clear of the umpire's stand by the net post.
 return new T.Mesh(mergeGeometries([
   flat(5.2,.65,-4.0,-3.9,pi/2,.5,1),flat(5.2,.65,4.0,3.9,-pi/2,.5,1),
   flat(4.2,.525,0,-7.3,0,0,.5),flat(4.2,.525,0,7.3,pi,0,.5)
 ]),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,opacity:.9}))
}
function barrier(){
 return paint(4096,256,(c,w,h)=>{
  const names=remix?['JEPA','BADMINTON','OPEN  /  26','JEPA','VELOCITY','BADMINTON','OPEN  /  26']:['AEROSTRIKE','FLIGHT  21','OPEN  /  26','AEROSTRIKE','VELOCITY','FLIGHT  21','OPEN  /  26']
  for(let i=0;i<7;i++){
    c.save();c.translate(w*i/7,0)
    c.fillStyle=['#006b75','#182849','#1644a7','#102338','#006e68','#172a4a','#13409d'][i]
    c.fillRect(0,0,w/7-4,h)
    c.fillStyle=i%3?'#f4f7ff':'#d2fe47';c.fillRect(2,4,w/7-10,4)
    if(i===3||i===0)logo(c,94,124,96,'#cdff43')
    c.transform(1,0,-.2,1,0,0);c.textAlign='center';c.font='106px Barlow, sans-serif'
    c.fillText(names[i],i===3||i===0?370:320,163,384)
    c.restore()
  }
  for(let i=0;i<h;i+=4){c.fillStyle='#060f2a30';c.fillRect(0,i,w,1)}
 })
}
export function net(scene,cord=[.039,.052,.074],strip=0xe3ebea){
  const geometry=new T.PlaneGeometry(6.1,.76,52,1)
  const p=geometry.getAttribute('position')
  for(let i=0;i<p.count;i++)p.setY(i,p.getY(i)+height(p.getX(i))-.38)
  // Analytic coverage at subpixel scale instead of a high-frequency alpha test.
  const woven=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`varying vec2 st;
      void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader:`varying vec2 st;
      void main(){
        vec2 grid=st*vec2(355.,44.);
        vec2 fw=max(fwidth(grid),vec2(.001));
        vec2 a=abs(fract(grid+.5)-.5);
        vec2 m=1.-smoothstep(vec2(.048)-fw*.51,vec2(.048)+fw*.51,a);
        m*=min(vec2(1.),vec2(.17)/fw);
        m=mix(m,vec2(.096),smoothstep(.32,.98,fw));
        float v=(m.x+m.y-m.x*m.y)*.67;
        // The cord around it: never thinner than a pixel, only fainter.
        vec2 rim=vec2(min(st.x,1.-st.x),st.y),wide=max(vec2(.002,.008),fwidth(st)*2.);
        vec2 c=(1.-smoothstep(wide*.5,wide,rim))*min(vec2(1.),vec2(.0035,.014)/wide);
        v=max(v,max(c.x,c.y)*.85);
        gl_FragColor=vec4(${cord.map(v=>v.toFixed(3)).join()},v);
      }`})
  woven.forceSinglePass=true
  const fence=mesh(scene,geometry,woven);fence.renderOrder=1
  const tape=new T.PlaneGeometry(6.1,.035,52,1),a=tape.attributes.position
  for(let i=0;i<a.count;i++)a.setY(i,a.getY(i)+height(a.getX(i))-.0175)
  const band=mesh(scene,tape,flat(strip));band.material.side=T.DoubleSide
}
function lightMap(){
 return paint(256,256,c=>{
  const f=c.createRadialGradient(128,128,0,128,128,126)
  f.addColorStop(0,'#ffffff');f.addColorStop(.052,'#d6f4ffdc');f.addColorStop(.13,'#7ac7ff5c')
  f.addColorStop(.42,'#8eb2ff19');f.addColorStop(1,'#64b7ff00');c.fillStyle=f;c.fillRect(0,0,256,256)
 })
}
// The remix has its own name on the boards. The classic build keeps the original.
let remix=false
// Soft contact shadows for the net posts, both feet of the court and the
// shuttle. Outdoors, `sun` also throws one long shadow away from the light:
// {x,z} is where the top of a person one metre tall lands, `a` how dark.
function contacts(world,mask){
   // The quads share one material. Per-instance RGBA carries opacity.
   const n=11,geometry=new T.PlaneGeometry(1,1).rotateX(-pi/2)
   const alpha=new T.InstancedBufferAttribute(new Float32Array(n),1)
   geometry.setAttribute('strength',alpha)
   const tone={value:new T.Vector3(.015,.04,.08)}
   const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{mask:{value:mask},tone},
    vertexShader:`attribute float strength; varying vec2 st; varying float amount;
     void main(){st=uv;amount=strength;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform sampler2D mask; uniform vec3 tone; varying vec2 st; varying float amount;
     void main(){gl_FragColor=vec4(tone,texture2D(mask,st).a*amount);}`
   })
   const pool=new T.InstancedMesh(geometry,material,n),matrix=new T.Matrix4()
   pool.frustumCulled=false;world.add(pool)
   let sun=null,posts=.58
   function put(i,x,z,w,h,a){
    pool.setMatrixAt(i,matrix.makeScale(w,1,h).setPosition(x,.005,z))
    alpha.setX(i,a)
   }
   // From the feet along the light, `tall` metres of person, `wide` across.
   function cast(i,x,z,tall,wide,a,lift=0){
    const l=Math.hypot(sun.x,sun.z),dx=sun.x/l,dz=sun.z/l,long=tall*l
    matrix.set(-dz*wide,0,dx*long,x+sun.x*(lift+tall*.46), 0,1,0,.004, dx*wide,0,dz*long,z+sun.z*(lift+tall*.46), 0,0,0,1)
    pool.setMatrixAt(i,matrix);alpha.setX(i,a)
   }
   const place=()=>{put(0,-3.34,0,1.42,.9,posts);put(1,3.34,0,1.42,.9,posts)}
   place()
   return {
    setVisible(active){pool.visible=active},
    outdoors(o){
     sun=o?.sun||null;posts=o?0:.58;tone.value.fromArray(o?.tone||[.015,.04,.08]);place()
    },
    update(actors,q){
     const b=actors[0],size=.46+q.y*.6,soft=sun?.55:1
     put(2,b.x,b.z,2.66,2.07,.23*soft)
     put(3,q.x+(sun?sun.x*q.y:0),q.z+(sun?sun.z*q.y:0),.24*size,.18*size,q.hidden?0:.45/(1+q.y))
     actors.forEach((a,i)=>put(i+4,a.x,a.z,1.65*(sun?.62:1),.74*(sun?.8:1),.62))
     pool.count=4+actors.length
     if(sun)actors.forEach((a,i)=>cast(pool.count++,a.x,a.z,1.75,.92,sun.a))
     pool.instanceMatrix.needsUpdate=true;alpha.needsUpdate=true
    }
   }
}
export function venue(world,tex,compact=false,tour=false){
 remix=tour
 const scene=new T.Group();world.add(scene);scene.name='End change'
 // The headset version brings its own stands. This wraps the flat panorama.
 if(tour)scene.add(tex)
 else{
  tex.colorSpace=T.SRGBColorSpace
  tex.wrapS=T.RepeatWrapping
  const bg=mesh(scene,new T.SphereGeometry(43,compact?72:112,compact?52:90),flat(0xa0b1c9,tex),0,.22,0)
  bg.material.side=T.BackSide;bg.rotation.y=-.89
  const uv=bg.geometry.attributes.uv
  for(let i=0;i<uv.count;i++){
     const v=uv.getY(i)-.5
     const remap=v<0?v: v<.066?v*1.82:.12+(v-.066)*.875
     uv.setXY(i,uv.getX(i)*2-.89,.477+remap)
  }
 }
 const floor=mesh(scene,new T.PlaneGeometry(45,45),flat(0x102944),0,-.011,0)
 floor.rotation.x=-pi/2
 const texClassic=court(false,tour),texCyber=court(true,tour)
 const floorMat=flat(0xffffff,window.__cyberMode?texCyber:texClassic)
 const ink={value:new T.Color('#ecf8ea')},names=tour&&lettering()
 if(tour){lines(floorMat,ink);names.renderOrder=-1;scene.add(names)}
 window.__applyCyberVenue=on=>{
   floorMat.map=on?texCyber:texClassic;floorMat.needsUpdate=true
   ink.value.set(on?'#00f5ff':'#ecf8ea')
   if(tour)names.material.color.set(on?'#ff3ca6':'#dff5ea')
 }
 const mat=mesh(scene,new T.PlaneGeometry(11,22),floorMat)
 mat.rotation.x=-pi/2;mat.receiveShadow=true
 const boxes=new Map()
 function box(x,y,z,w,h,d,col,rx=0,ry=0,rz=0){
   const geo=new T.BoxGeometry(w,h,d)
   geo.rotateX(rx);geo.rotateY(ry);geo.rotateZ(rz);geo.translate(x,y,z)
   if(!boxes.has(col))boxes.set(col,[])
   boxes.get(col).push(geo)
 }
 const ads=barrier(),led=flat(0xc7d9f4,ads)
 for(const s of [1,-1]){
   const end=mesh(scene,new T.PlaneGeometry(16,.915),led,0,.458,10.12*s)
   end.rotation.y=s<0?0:pi
   const side=mesh(scene,new T.PlaneGeometry(20.4,.915),led,7.92*s,.458,0)
   side.rotation.y=-s*pi/2
   box(0,.935,10.12*s,16,.042,.084,0x364155)
   if(!tour){
     box(0,.672,13.7*s,29.6,1.39,.36,0x081624)
     box(0,1.44,13.7*s,29.6,.10,.39,0x101f32)
     box(0,1.63,13.75*s,30,.025,.14,0x2989bc)
     box(12.34*s,.69,0,.5,1.5,28,0x071c29)
     box(12.34*s,1.66,0,.24,.028,28,0x348bb2)
   }
   box(0,.038,10.15*s,16.1,.076,.29,0x091725)
   box(7.92*s,.935,0,.084,.042,20.4,0x364155)
   const x=3.057*s
   box(x+s*.309,.088,0,.69,.172,.35,0x1d3671)
   box(x+s*.309,.175,0,.68,.017,.32,0x36589b)
   box(x,.776,0,.062,1.55,.064,0xfbd858)
   box(x,.78,.034,.035,1.5,.008,0xffed83)
   box(x,1.55,0,.071,.046,.071,0x202d46)
   for(let j=0;j<3;j++)box(x+s*.21,.064,(j-1)*.12,.61,.12,.034,0x111f37)
   for(const d of [-1,1]){
     box(x+s*.51,.087,d*.152,.105,.117,.075,0x121726)
     box(x+s*.51,.087,d*.19,.055,.054,.007,0x62768a)
   }
 }
 net(scene)
 // Low sideline seats, equipment bins and an umpire stand. In the headset it
 // stands by the net post, where umpires sit and where the player can see it.
 const stand=tour?0:3.1
 for(const i of [-1,1]){
   const z=stand+i*.36
   box(-4.23,1.01,z,.071,2.04,.062,0x536988,0,0,.115)
   box(-4.67,1.01,z,.071,2.04,.062,0x536988,0,0,-.07)
 }
 for(let y=.28;y<1.8;y+=.29)box(-4.115-y*.115,y,stand,.126,.054,.78,0x82909f)
 for(const s of [-1,1]){
   box(-4.42,2.115,stand+s*.373,.51,.09,.063,0x20354a)
   box(-4.45,1.32,stand+s*.375,.51,.65,.052,0x15375b)
   box(-4.45,1.58,stand+s*.406,.51,.042,.025,0xdaf434)
   box(-4.45,.054,stand+s*.35,.8,.108,.125,0x273042)
 }
 box(-4.4,1.96,stand,.59,.14,.82,0x1b3155)
 box(-4.72,2.27,stand,.086,.65,.82,0x2d4874)
 for(let i=0;i<4;i++){
   const x=i%2?-6.7:6.7,z=(i<2?1:-1)*5.85
   box(x,.29,z,.52,.58,1.35,0x182645)
   box(x,.59,z,.57,.034,1.42,0x4264a1)
   box(x,.61,z,.51,.023,1.32,0x101932)
 }
 const lamp=lightMap(),glow=new T.SpriteMaterial({map:lamp,transparent:true,blending:T.AdditiveBlending,depthWrite:false,opacity:.8})
 for(const s of [1,-1]){
   for(let i=0;i<5;i++){
     const x=s*8.6,z=-10+i*5,y=11.4
     box(x,y+.2,z,.74,.26,3.3,0x1c2737)
     for(const u of [-1,1]){
       box(x+u*.29,y+.4,z,.063,.062,5.02,0x202e41)
       box(x+u*.29,y+.84,z,.06,.062,5.02,0x202e41)
       box(x+u*.29,y+2.47,z,.036,3.74,.036,0x1b2b36)
       for(let n=-4;n<5;n++)box(x+u*.29,y+.62,z+n*.56,.043,.736,.036,0x2c3947,n%2?.87:-.87)
     }
     for(let j=-3;j<=3;j++)for(let l=0;l<2;l++)
       box(x+l*.28*s,y,z+j*.425,.174,.095,.23,0xe1eeff,0,0,-s*.69)
     const sprite=new T.Sprite(glow);sprite.position.set(x-.59*s,y-.29,z);sprite.scale.set(9,8,1);scene.add(sprite)
   }
 }
 if(tour){
   const panels=scene.children.filter(o=>o.material===led)
   mesh(scene,mergeGeometries(panels.map(o=>{
     o.updateMatrix()
     scene.remove(o)
     return o.geometry.applyMatrix4(o.matrix)
   })),led)
   const parts=[]
   for(const [col,arr] of boxes){
     const color=new T.Color(col)
     for(const g of arr){
       const colors=new Float32Array(g.attributes.position.count*3)
       for(let i=0;i<colors.length;i+=3)color.toArray(colors,i)
       g.setAttribute('color',new T.BufferAttribute(colors,3));parts.push(g)
     }
   }
   mesh(scene,mergeGeometries(parts),new T.MeshBasicMaterial({vertexColors:true}))
 }else for(const [col,arr] of boxes)mesh(scene,mergeGeometries(arr),flat(col))
 const mask=paint(256,256,c=>{
   const f=c.createRadialGradient(128,128,0,128,128,128)
   f.addColorStop(0,'rgba(2,12,31,1)');f.addColorStop(.6,'rgba(2,13,24,.36)');f.addColorStop(1,'rgba(0,20,25,0)')
   c.fillStyle=f;c.fillRect(0,0,256,256)
 })
 if(tour){
   return contacts(world,mask)
 }
 function shadow(x,z,w,h,opacity){
    const m=mesh(world,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:mask,transparent:true,depthWrite:false,opacity}),x,.007,z)
    m.rotation.x=-pi/2;return m
 }
 for(const s of [1,-1])shadow(s*3.34,0,1.42,.9,.58)
 const foot=shadow(0,0,1.65,.74,.62),ao=shadow(0,0,2.66,2.07,.23),orb=shadow(0,0,.24,.18,.47)
 return (b,q)=>{
   foot.position.set(b.x,.006,b.z);foot.material.opacity= Math.max(.06,.63-b.jump*1.7)
   ao.position.set(b.x,.004,b.z+.033)
   orb.position.set(q.x,.012,q.z);orb.material.opacity=.45/(1+q.y)
   orb.scale.setScalar(.46+q.y*.6)
 }
}
