import * as T from 'three';
import {right,left} from './palms.js';
const {exp,sin,cos,abs,pow,sqrt,max,min,PI}=Math;
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const smooth=(a,b,t)=>T.MathUtils.smoothstep(t,a,b);
const gauss=(v,w)=>exp(-(v*v)/(w*w));
// Variation is local to the mesh, so the fibres and skin grain move with the arm.
function micro(woven){
  const n=256,bytes=new Uint8Array(n*n*4);
  let state=871233;
  const rand=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=(y*n+x)*4, t=2*PI/n;
    const mottling=cos(t*(x*8+y*3))*.5+sin(t*(x*12-y*17))*.27+sin(t*(y*29+x*25))*.15;
    const f=sin(40*t*x+sin(56*t*y)*1.35),g=sin(60*t*y+.6*sin(40*t*x));
    const shade=woven?204+22*f+12*g+16*(rand()-.5):235+10*mottling+27*(rand()-.5);
    bytes[i]=bytes[i+1]=bytes[i+2]=min(255,shade);bytes[i+3]=255;
  }
  const map=new T.DataTexture(bytes,n,n);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;
  map.needsUpdate=true;
  return map;
}
function skinColor(ao=1,red=0,pale=0){
  const color=new T.Color(0xd68967);
  color.r=(color.r+red*.050+pale*.068)*ao;
  color.g=(color.g-red*.022+pale*.059)*ao;
  color.b=(color.b-red*.007+pale*.043)*ao;
  return color;
}
function decode(str,Type){
  const raw=atob(str),arr=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;++i)arr[i]=raw.charCodeAt(i);
  return new Type(arr.buffer);
}
export function sculpt(rightSide,mat){
  const [m,faces,ao,spread]=rightSide?right:left;
  const open=spread&&decode(spread,Int8Array);
  const v=decode(m,Int16Array), f=decode(faces,Uint16Array),occ=decode(ao,Uint8Array);
  const rest=[],flex=[],color=[],uv=[];
  const g=new T.BufferGeometry();
  for(let j=0;j<v.length;j+=3){
    const x=v[j]*.01,y=v[j+1]*.01,z=v[j+2]*.01;
    let c,dx=0,dy=0,dz=0;
    if(rightSide){
      // An extended first finger relaxes away from the grip between exchanges.
      const trigger=smooth(18,37,y)*(1-smooth(25,44,x))*(1-smooth(12,24,z));
      const pressure=1-smooth(18,31,Math.hypot(x,z));
      c=skinColor(occ[j/3]/255*(1-.20*pressure),
        .52*gauss(z+27,13)+.43*gauss(x+27,11),.33*gauss(z-18,32));
      // Relax the lower finger pads while keeping the wrist seam fixed.
      const fingers=(1-smooth(-2,14,x))*smooth(-47,-30,y)*(1-smooth(18,34,y));
      dx=-trigger*max(0,-x*.15)+fingers*x*.057;dy=trigger*4.4;dz=-trigger*3+fingers*z*.057;
    }else{
      dx=open[j]*.5;dy=open[j+1]*.5;dz=open[j+2]*.5;
      c=skinColor(occ[j/3]/255,.65*gauss(y+28,42)+.1*gauss(z+10,5),.35*gauss(z-18,13));
    }
    // Local folded skin and pressure-blanched nail plates.
    if(rightSide){
      const fold=gauss(x+18+.15*z,1.2)*gauss(z-26,5)*gauss(y-9,11);
      c.multiplyScalar(1-.26*fold);
      const nail=(x+39)*.72+(4-z)*.69;
      const u=(x+39)*.69+(z-4)*.72;
      if(x<-31&&z>3){
        const mask=(1-smooth(.72,1.08,Math.hypot((u+2.6)/8.8,(y+1)/7.9)))*smooth(-2,2,-nail);
        c.lerp(new T.Color(0xe9a892),mask*.85);
      }
    }
    rest.push(x*.001,y*.001,z*.001);flex.push(dx*.001,dy*.001,dz*.001);
    color.push(c.r,c.g,c.b);uv.push((x-.41*z)/57,(y-.67*z)/57);
  }
  g.setAttribute('position',new T.Float32BufferAttribute(rest,3));
  g.setAttribute('color',new T.Float32BufferAttribute(color,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(new T.BufferAttribute(f,1));
  // Transport surface lighting to the released pose, including the finger pads.
  g.computeVertexNormals();
  const posed=g.clone();
  const p=posed.attributes.position.array;
  for(let i=0;i<p.length;i++)p[i]+=flex[i];
  posed.computeVertexNormals();
  const n=posed.attributes.normal.array;
  for(let i=0;i<n.length;i++)n[i]-=g.attributes.normal.array[i];
  g.morphTargetsRelative=true;
  g.morphAttributes.normal=[posed.attributes.normal];
  g.morphAttributes.position=[new T.Float32BufferAttribute(flex,3)];
  const model=new T.Mesh(g,mat);
  model.name=rightSide?'R · bevel grip':'L · shuttle release';
  return model;
}
function variable(table,t){
  const i=table.findIndex(a=>a[0]>=t);
  if(i<=0)return table[0][1];
  const [a,b]=table[i-1],[d,e]=table[i];
  return T.MathUtils.lerp(b,e,(t-a)/(d-a));
}
function forearm(material,isBand){
  // Broad brachioradialis, flexors, and the subcutaneous ridge of the ulna.
  const radial=48,N=isBand?46:64,extra=isBand?0:16;
  const radius=[[0,.021],[.027,.023],[.126,.025],[.28,.030],[.45,.036],[.63,.046],[.76,.047],[.9,.042],[1,.037]];
  const wide=[[0,.027],[.015,.031],[.105,.032],[.26,.034],[.45,.041],[.62,.045],[.75,.0465],[.925,.041],[1,.04]];
  const g=new T.BufferGeometry(),pos=[],col=[],uv=[],index=[];
  for(let i=0;i<=N;i++){
    const s=i/N,t=isBand?.003+.218*s:s;
    let stripe=t;
    for(let j=0;j<=radial;j++){
      const a=j/radial*2*PI;
      let rA=variable(radius,t),rB=variable(wide,t);
      const phase=a-1.45*t;
      const dorsal=gauss(cos(phase*.5-.57),.32)*gauss(t-.53,.29);
      const vein=gauss(sin(a+.55*t+.16*sin(t*12)),.093)*gauss(t-.44,.19);
      const sinew=gauss(sin(a-1.3+.4*t),.21)*gauss(t-.35,.28);
      let detail=.00145*sin(3*phase)*sin(PI*t)+.0038*dorsal+.0016*sinew+.00108*vein;
      let tint;
      if(isBand){
        const seam=-.0045+.011*smooth(0,.066,min(s,1-s))+.00025*cos(46*a)+.00035*cos(s*115);
        rA+=seam;rB+=seam;
        tint=new T.Color(i>=7&&i<=9?0xd7ff13:i===12?0xced9d6:i===41?0x495265:0x222732);
        tint.multiplyScalar(.94+.06*sin(i*.59+j*.73)+.10*sin(11*a+i*1.9));
      }else{
        tint=skinColor(.78+.22*smooth(.21,.295,t)-.04*sinew,.13+.28*gauss(t-.835,.12),.12);
        tint.r*=1-.105*vein;tint.b*=1+.07*vein;
      }
      pos.push((rA+detail)*cos(a)+.005*sin(PI*t),(rB+detail)*sin(a),t);
      col.push(tint.r,tint.g,tint.b);
      uv.push(j/radial*(isBand?3.6:4.),t*(isBand?6.5:5.3));
      if(j<radial&&i<N+extra){
        let a=i*(radial+1)+j,b=a+radial+1;
        index.push(a,a+1,b,a+1,b+1,b);
      }
    }
  }
  // Continue the forearm rings through the elbow as one manifold. The
  // last rings are steered to the shoulder by bend() below.
  for(let i=1;i<=extra;i++){
    const k=i/extra,c=skinColor(.985,.14,.12)
    for(let j=0;j<=radial;j++){
      const a=j/radial*2*PI,n=(N+i)*(radial+1)+j
      pos.push(.04*cos(a),.04*sin(a),1+k)
      uv.push(j/radial*4,5.3+4*k)
      col.push(c.r,c.g,c.b)
      if(j<radial&&i<extra)index.push(n,n+1,n+radial+1,n+1,n+radial+2,n+radial+1)
    }
  }
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(col,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(index);g.computeVertexNormals();
  // Correct the object-space normals of the unit-length parametric cylinder.
  const normals=g.attributes.normal;
  for(let i=0;i<=N;i++){
    const a=i*(radial+1),b=a+radial;
    const avg=V().fromBufferAttribute(normals,a).add(V().fromBufferAttribute(normals,b)).normalize();
    normals.setXYZ(a,...avg.toArray());normals.setXYZ(b,...avg.toArray());
  }
  const result=new T.Mesh(g,material);
  result.name=isBand?'Woven compression cuff':'Forearm';
  if(!isBand){
    const axis=V(0,0,1),dir=V(),hub=V(),across=V(),normal=V()
    const bendQ=new T.Quaternion(),stride=radial+1,points=g.attributes.position
    const rim=Array.from({length:stride},(_,j)=>V(cos(j/radial*2*PI),sin(j/radial*2*PI),0))
    result.frustumCulled=false
    result.bend=(upper,length)=>{
      const span=upper.length(),radius=min(span*.33,.073)
      dir.copy(upper).normalize()
      const turn=new T.Quaternion().setFromUnitVectors(axis,dir)
      // Fillet from the extensor surface to the upper arm, keeping both
      // end tangents. In the contact pose the elbow stays behind the grip.
      for(let i=-10;i<=extra;i++){
        const u=min(1,(i+10)/20),f=max(0,(i-10)/(extra-10))
        const t=i<10?u*u*(3-2*u):1
        const start=.172*length
        hub.set(0,0,length-start*(1-u)**2).addScaledVector(dir,radius*u*u+(span-radius)*f)
        bendQ.identity().slerp(turn,t)
        const r=.039+.014*sin(f*1.83)+.005*(1-u)
        const first=(N+i)*stride
        for(let j=0;j<=radial;j++){
          across.copy(rim[j]).applyQuaternion(bendQ)
          normal.copy(across).addScaledVector(dir,-.062*f)
          const blend=smooth(-10,-3,i)
          const n=first+j
          points.setXYZ(n,hub.x+across.x*r+.002*(1-blend),hub.y+across.y*r,(hub.z+across.z*r)/length)
          if(i>-10)normals.setXYZ(n,normal.x,normal.y,normal.z*length)
        }
      }
      points.needsUpdate=normals.needsUpdate=true
    }
  }
  return result;
}
export function makePlayer(scene){
  const pores=micro(false),knit=micro(true);
  const mat=new T.MeshStandardMaterial({map:pores,bumpMap:pores,bumpScale:.00037,roughness:.48,vertexColors:true});
  const cloth=new T.MeshStandardMaterial({map:knit,bumpMap:knit,bumpScale:.00035,roughness:.85,vertexColors:true});
  function side(R){
    const hand=sculpt(R,mat);
    const bone=new T.Group(),arm=forearm(mat,false),band=forearm(cloth,true);
    bone.add(arm,band);
    const longitudinal=(R?V(.391,-.21,.897):V(0,-1,.079)).normalize()
    const delta=new T.Quaternion(),inverse=new T.Quaternion(),fromElbow=V()

    scene.add(hand,bone);
    const wrist=R?V(.039,-.015,.059):V(-.012,-.139,.009);
    const up=new T.Vector3(),x=V(),y=V(),z=V(),basis=new T.Matrix4();
    const update=(p,rotation,elbow,finger,shoulder)=>{
      hand.position.copy(p);
      hand.quaternion.copy(rotation);
      hand.morphTargetInfluences[0]=finger;
      bone.position.copy(wrist).applyQuaternion(rotation).add(p);
      // Limit ulnar/radial deviation at the actual wrist seam. A fixed
      // elbow target used to force a right-angle kink at the handle.
      z.copy(longitudinal).applyQuaternion(rotation);
      const guide=fromElbow.subVectors(elbow,bone.position).normalize()
      const angle=z.angleTo(guide)
      if(angle>.0001)z.applyQuaternion(delta.identity().slerp(
        inverse.setFromUnitVectors(z,guide),min(1,.32/angle)))
      const length=.302;
      up.set(R?0:1,R?1:0,0).applyQuaternion(rotation);
      x.crossVectors(up,z);
      if(x.lengthSq()<.005)x.crossVectors(V(0,0,1),z);
      x.normalize();y.crossVectors(z,x);
      basis.makeBasis(x,y,z);
      bone.quaternion.setFromRotationMatrix(basis);
      arm.scale.z=length;
      band.scale.z=.276;
      fromElbow.subVectors(shoulder,bone.position).applyQuaternion(inverse.copy(bone.quaternion).invert())
      fromElbow.z-=length
      arm.bend(fromElbow,length)
    };
    return {hand,bone,update};
  }
  return {right:side(true),left:side(false)};
}
