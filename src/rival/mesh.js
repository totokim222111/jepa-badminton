import * as T from 'three';
export const C=(s,b=1)=>new T.Color(s).multiplyScalar(b), V=(...a)=>new T.Vector3(...a), tau=Math.PI*2;
export const clamp=(x,l=0,h=1)=>Math.max(l,Math.min(h,x));
export function smooth(a,b,v){v=clamp((v-a)/(b-a));return v*v*(3-2*v)}
export function builder(compact=false){
  const pos=[],uv=[],col=[],tri=[],bi=[],bw=[],joints={},names=[];
  const joint=n=>joints[n]??(joints[n]=names.push(n)-1);
  function point(p,c,b,tex){
    uv.push(...(tex||[0,0]));
    let [u,v,f]=typeof b=='string'?[b,b,0]:b;
    bi.push(joint(u),joint(v),0,0);bw.push(1-f,f,0,0);
    const color=c.isColor?c:C(c);col.push(color.r,color.g,color.b);
    pos.push(...p);
  }
  function loft(b,n,rings,fn,invert=false){
    // Keep joint transforms, seams and anatomy. Reduce only the radial
    // samples of small accessories and the dense textile surface.
    if(compact){
      if(n===92&&rings.length===73)rings=rings.filter((_,j)=>j%2===0)
      if(n>=16)n=Math.max(12,Math.round(n*.60))
    }
    const start=pos.length/3;
    rings.forEach((ring,j)=>{
      for(let i=0;i<n;i++){
        let [x,y,z,c,bone,tex]=fn(ring,i*tau/n,j,i);
        point([x,y,z],c,bone||b,tex);
        if(j){
          const a=start+j*n+i,h=start+j*n+(i+1)%n;
          if(invert)tri.push(a-n,a,h,h,h-n,a-n);
          else tri.push(a-n,h-n,h,h,a,a-n);
        }
      }
    });
  }
  function ball(b,c,x,y,z,w,h,d,n=10){
    if(compact)n=Math.max(5,Math.round(n*.7))
    const m=Math.max(5,Math.floor(n*.7));
    loft(b,n,Array.from({length:m+1},(_,i)=>(i/m-.5)*Math.PI),
      (e,a)=>[x+w*Math.cos(e)*Math.sin(a),y+h*Math.sin(e),z+d*Math.cos(e)*Math.cos(a),c]);
  }
  function strand(b,c,path,r=.002,n=7){
    if(compact)n=Math.max(3,Math.round(n*.7))
    let pts=path.map(p=>V(...p)),norm;
    const rings=pts.map((p,i)=>{
      let d=pts[Math.min(i+1,pts.length-1)].clone().sub(pts[Math.max(i-1,0)]).normalize();
      if(!norm)norm=Math.abs(d.y)>.8?V(0,0,1):V(0,1,0);
      norm.addScaledVector(d,-d.dot(norm)).normalize();
      const w=path[i][3]??r;
      return [p,norm.clone().multiplyScalar(w),V().crossVectors(d,norm).multiplyScalar(w),path[i][4]??c];
    });
    loft(b,n,rings,([p,x,y,color],a)=>{
      let v=p.clone().addScaledVector(x,Math.sin(a)).addScaledVector(y,Math.cos(a));
      return [v.x,v.y,v.z,color];
    },true);
  }
  function shape(b,arr,transform,invert=false){
    const unpack=(s,ctor)=>new ctor(Uint8Array.from(atob(s),ch=>ch.charCodeAt(0)).buffer);
    const v=unpack(arr[0],Int16Array),t=unpack(arr[1],Uint16Array),base=pos.length/3;
    for(let i=0;i<v.length;i+=3){
      let [x,y,z,color,k]=transform(v[i]*.0001,v[i+1]*.0001,v[i+2]*.0001);
      point([x,y,z],color,k||b);
    }
    for(let i=0;i<t.length;i+=3)tri.push(base+t[i],base+t[i+(invert?2:1)],base+t[i+(invert?1:2)]);
  }
  function finish(scene){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setAttribute('color',new T.Float32BufferAttribute(col,3));
    g.setAttribute('skinWeight',new T.Float32BufferAttribute(bw,4));
    g.setAttribute('skinIndex',new T.Uint16BufferAttribute(bi,4));
    g.setIndex(tri);g.computeVertexNormals();
    const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.74,metalness:.01,side:T.DoubleSide});
    const mesh=new T.SkinnedMesh(g,mat);
    mesh.name='SmashLab • singles athlete';
    mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;
    const rig={};
    const bones=names.map(k=>{
      const o=new T.Bone();o.name=k;mesh.add(o);rig[k]=o;return o;
    });
    mesh.bind(new T.Skeleton(bones));scene.add(mesh);
    return {mesh,rig};
  }
  return {shape,loft,ball,strand,finish};
}
