import * as T from 'three';

// Dimensions in millimetres. The working pivot is the centre of the string bed.
const tau=2*Math.PI, {sin,cos,sqrt,pow,abs}=Math;
export const HEAD=456;
const black=0x151c29, graphite=0x222e3d, lime=0xd4ff17, ice=0xd8eff3, dark=0x0b121a;
const flat=(a,b,t)=>a+(b-a)*t;
function surface(){
  const pts=[],colors=[],idx=[];
  let tint=new T.Color();
  // Wrapped columns avoid a normal split along the back of the frame.
  function rows(n,m,fn,flip=false){
    let off=pts.length/3;
    for(let i=0;i<n;i++){
      for(let j=0;j<m;j++){
        const [x,y,z,c,s=1]=fn(i/(n-1),tau*j/m,j,i);
        pts.push(x,y,z); tint.set(c); colors.push(tint.r*s,tint.g*s,tint.b*s);
        if(i===0)continue;
        const a=off+(i-1)*m+j, b=a+m, c0=off+(i-1)*m+(j+1)%m,d=c0+m;
        if(flip)idx.push(a,c0,b,b,c0,d);else idx.push(a,b,c0,b,d,c0);
      }
    }
  }
  function spin(table,n=28,oct=0){
    rows(table.length,n,(t,a,j,i)=>{
      let [y,r,col,s=1]=table[i];
      const octagon=1-oct*cos(8*a),r0=r*octagon;
      return [r0*cos(a),y,r0*sin(a),col,s];
    });
  }
  function build(mat){
    let g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pts,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.setIndex(idx);g.computeVertexNormals();g.computeBoundingSphere();
    return new T.Mesh(g,mat);
  }
  return {rows,spin,build};
}
const W=99,H=128;
const rim=a=>[W*sin(a)*(1+.047*cos(a)),H*cos(a)];
function shell(light=false){
  const geo=surface();
  const flare=(t,a)=>{
    const k=Math.abs(t-.5)*2;
    const u=k+.006*sin(a);
    if(k<.024)return dark;
    if((u>.049&&u<.056)||(u>.676&&u<.685)||(u>.85&&u<.862))return ice;
    if((u>.082&&u<.121)||(u>.227&&u<.235)||(u>.27&&u<.278)||(u>.76&&u<.848))return lime;
    if(u>.32&&u<.52 && Math.abs(sin(a))>.57){
      if((u*79)%1<.37)return 0x687183;
      return 0x3b4555;
    }
    return (u>.590&&u<.603)?0x91be0c:black;
  };
  // The AI's hoop retains the string plane, centre and sweep radius.
  const rival=light==='rival'
  geo.rows(rival?49:light?101:481,rival?5:light?7:16,(t,a)=>{
    const angle=t*tau,[x,y]=rim(angle);
    const k=cos(a)*(5.25+.65*abs(cos(angle)));
    const shine=.93+.10*cos(a*3)+.045*sin(t*2118+a*7);
    return [x+k*sin(angle),y+k*cos(angle)+HEAD,sin(a)*(4.8+.62*abs(sin(angle))),flare(t,a),shine];
  });
  // Molded carbon ferrule, shaft and throat. Narrow paint breaks catch the stadium lights.
  geo.spin([[-85,.02,dark],[-85,17,dark],[-81,16.5,dark],[-79,13.9,dark],[63,14.25,black],
    [65,15.2,graphite],[70,15.2,black],[70.4,15.3,ice],[71,15.1,ice],[71.45,15.2,lime],
    [74,14.9,lime],[74.35,14.8,black],[78,13.8,black],[90,8.5,graphite],[97,5.35,black],
    [98,5.12,ice],[100,4.5,ice],[102,4.2,black],[108,3.76,lime],[142,3.61,lime],[143,3.61,dark],
    [147,3.60,dark],[148,3.60,ice],[150,3.57,dark],[155,3.53,black],[156,3.52,lime],
    [157,3.52,black],[224,3.44,graphite],[256,3.41,black],[257,3.41,ice],[259,3.41,ice],
    [260,3.41,black],[262,3.41,black],[263,3.41,lime],[295,3.53,lime],[296,3.58,black],
    [302,3.84,black],[315,4.65,black],[321,5.65,dark],[326,8.67,dark],[330,9.5,dark],[332,4.3,dark]],rival?6:light?12:28);
  // Individual sunken grommets; each tube follows the normal to the hoop.
  for(let i=0;i<(light?0:76);i++){
    const a=tau*(i+.5)/76,[x,y]=rim(a),c=cos(a),s=sin(a);
    if(Math.abs(a-Math.PI)<.086)continue;
    geo.rows(5,8,(t,u,j,k)=>{
      const offset=[3.1,5.3,6.1,6.38,6.19][k];
      const radius=[1.7,1.82,1.74,1.35,.24][k];
      let e=radius*cos(u);
      return [x+s*offset+c*e,HEAD+y+c*offset-s*e,radius*sin(u),k<4?0x111823:0x020507];
    });
  }
  return geo.build(new T.MeshStandardMaterial({vertexColors:true,roughness:.26,metalness:.34,side:T.DoubleSide}));
}
function wrap(light=false){
  const geo=surface();
  // A stitched, perforated synthetic overgrip, wrapped along a bevelled octagonal handle.
  const rival=light==='rival'
  geo.rows(rival?6:light?22:191,rival?8:light?12:32,(t,a,j,i)=>{
    const edge=Math.max(0,1-t*13);
    const phase=(t*12+a/tau)%1;
    const seam=Math.exp(-Math.pow((phase-.5)*24,2));
    const leather=1.0-.39*seam+.049*sin(337*t+j*8)-.25*(i%7===0&&j%3===0);
    let r=(15.22+2.5*edge-.42*seam)*(1-.019*cos(a*8));
    return [r*cos(a),flat(-81,66,t),r*sin(a),i>184?0x1b2230:0x474c56,leather];
  });
  geo.spin([[-88,.1,0x161e27],[-88,12.8,0x253232],[-87.8,14.7,lime],[-87,16.6,lime],
    [-86.5,17.3,dark],[-84,17.8,dark],[-82,17.84,black],[-80,17.65,black]],rival?8:light?12:48,.018);
  return geo.build(new T.MeshStandardMaterial({vertexColors:true,roughness:.79}));
}
function strings(){
  // Screen-space filtered intersections retain thin nylon even at grazing angles.
  const material=new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,
    uniforms:{},
    vertexShader:`
      varying vec2 p;
      void main() {
        p=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 p;
      void main() {
        vec2 q=p/vec2(8.65,9.05)+vec2(.5,0.);
        vec2 r=p/vec2(99.*(1.+.047*p.y/128.),128.);
        if(dot(r,r)>1.) discard;
        vec2 grid=abs(fract(q+.5)-.5);
        vec2 v=max(fwidth(q),vec2(.001));
        vec2 line=clamp((.050 + .5*v-grid)/v,0.,1.)*min(vec2(1.),.103/v+.11);
        line=mix(line,vec2(.085),smoothstep(vec2(.4),vec2(1.3),v));
        float alpha=line.x+line.y-line.x*line.y;
        vec3 tint=mix(vec3(.85,.86,.79),vec3(.64,.68,.67),line.x);
        gl_FragColor=vec4(tint,alpha*.9);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  let p=new T.Mesh(new T.PlaneGeometry(211,258),material);
  p.position.y=HEAD;p.renderOrder=4;return p;
}
export function makeRacket(light=false){
  const obj=new T.Group();
  obj.name='Aero · 675';
  obj.scale.setScalar(.001);
  const frame=shell(light);frame.name='Carbon frame';
  const nylon=strings();nylon.name='String bed';
  obj.add(frame,wrap(light),nylon);
  return obj;
}
