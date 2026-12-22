#version 300 es
precision highp float;
out vec4 frag;
uniform float time;
uniform sampler2D land;
#define PI 3.14159265359
#define sat(x) clamp(x,0.,1.)
float hash(vec2 p){
 vec3 a=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
 a+=dot(a,a.yzx+33.33);
 return fract((a.x+a.y)*a.z);
}
float noise(vec2 p){
 vec2 id=floor(p),u=fract(p);
 u=u*u*(3.-2.*u);
 return mix(mix(hash(id),hash(id+vec2(1.,0.)),u.x),mix(hash(id+vec2(0.,1.)),hash(id+1.),u.x),u.y);
}
float fb(vec2 p){
 return noise(p)*.49+noise(p*2.17)*.26+noise(p*4.6)*.151+noise(p*9.6)*.069+noise(p*21.42)*.04;
}
float ring(float x,float width){return exp(-abs(x)/width);}
mat2 turn(float r){return mat2(cos(r),sin(r),-sin(r),cos(r));}
float stars(vec2 p,float s){
 vec2 id=floor(p/s);
 vec2 uv=fract(p/s)-.12-.76*vec2(hash(id+25.),hash(id-42.));
 float z=hash(id*4.23);
 return pow(z,11.)*(exp(-length(uv)*s*1.72)+.015*exp(-length(uv)*s*.15))*(1.1+.32*sin(time*1.82+z*342.));
}
vec3 film(vec3 x){return pow(max(vec3(0.),1.-exp(-x)),vec3(.72));}
void main(){
 float t=time;
 float rise=smoothstep(.12,1.06,t);
 float open=rise*(1.-.84*smoothstep(3.47,3.84,t)*(1.-smoothstep(3.84,4.36,t)));
 float horizon=smoothstep(0.,.36,t);
 float reveal=smoothstep(3.76,4.6,t);
 float flash=exp(-pow(abs(t-4.14)*4.7,2.));
 vec2 p=(gl_FragCoord.xy-vec2(640.,432.))/2.;
 float zoom=1.+.23*exp(-t*1.15)+.055*reveal+.009*t;
 vec2 q=p/zoom;
 float r=length(q);
 float a=atan(q.y,q.x);
 vec3 amber=vec3(1.,.37,.058);
 vec3 aqua=vec3(.065,.55,1.);
 vec3 ice=vec3(.57,.86,1.);
 vec3 col=vec3(.0014,.004,.013);
 float k=fb(q*.013+vec2(100.,t*.034));
 float fog=fb(q*.021+vec2(2.*k,-k));
 col+=vec3(.004,.025,.073)*pow(k+fog*.4,3.)*(.5+.5*cos(2.*a+.5));
 col+=ice*(stars(q+500.,10.)*.85+stars(q+923.,23.)*1.8)*(.18+.82*rise);
 float edge=sqrt(max(0.,1.-q.x*q.x/(250.*250.)));
 float shape=pow(edge,2.32);
 float lid=(q.y>0.?100.:83.)*shape*open;
 float dis=abs(q.y)-lid;
 float mask=(1.-smoothstep(-.6,.6,dis))*(1.-smoothstep(248.,250.,abs(q.x)));
 vec2 burn=vec2(285.*horizon,0.);
 float hx=abs(q.x);
 col+=(amber*(1.-rise)+ice*.38)*ring(q.y,1.)*(1.-smoothstep(0.,290.,hx))*horizon*(1.-mask);
 float lens=ring(hx-burn.x,2.6)*ring(q.y,.9);
 col+=amber*lens*10.;
 vec2 ray=q;ray.x=abs(ray.x);
 float warm=smoothstep(.22,.96,abs(q.x/250.));
 vec3 rim=mix(aqua,amber,warm);
 vec3 dust=col;
 if(mask>0.){
  col*=2.6;
  float refraction=fb(vec2(a*3.,r*.034-t*.2));
  float arc=fb(vec2(r*.021,15.*a+refraction));
  col+=aqua*(.022+.36*arc*arc)*ring(r-78.,64.);
  // Refracted strands around the rotating globe.
  float b=a+.047*sin(4.*a+t*.25)+.00065*r+.007*refraction;
  float fiber=fb(vec2(b*113.,.048*r+.2*t));
  float fine=fb(vec2(b*249.+t*.31,r*.117));
  float iris=pow(max(.001,fiber*.77+fine*.61),4.2);
  float pupil=55.+3.5*cos(.9*t)-7.*flash+2.*reveal;
  float f=r-pupil;
  col+=mix(aqua,ice,.43*fine)*smoothstep(-8.,0.,f)*ring(f-4.,19.)*(.17+2.64*iris);
  col+=amber*pow(max(fine,.01),5.8)*ring(f-8.,11.)*6.;
  col+=ice*(ring(r-84.,.36)*.36+ring(r-86.6,.23)*.26+ring(r-88.,.32)*.14)*(.31+.71*arc);
  col+=aqua*.24*ring(f,11.);
  if(r<pupil+.8){
   vec2 uv=q/pupil;
   vec3 norm=vec3(uv,sqrt(max(0.,1.-dot(uv,uv))));
   vec3 axis=norm;
   axis.xy=turn(-.32)*axis.xy;
   axis.yz=turn(-.28)*axis.yz;
   float lon=atan(axis.x,axis.z)+.04+.33*t+.36*reveal;
   float lat=asin(clamp(axis.y,-1.,1.));
   vec2 world=vec2(fract(.5+lon/(2.*PI)),.5-lat/PI);
   float coast=texture(land,world).r;
   float landmass=texture(land,world).g;
   float town=pow(hash(floor(world*vec2(1011.,591.))),5.)*landmass;
   vec2 ll=abs(fract(vec2(lon,lat)/PI*12.+.5)-.5);
   float grid=ring(min(ll.x,ll.y),.037);
   float light=sat(dot(norm,normalize(vec3(-.8,.56,.34))));
   float clouds=fb(world*vec2(92.,51.)-t*.054);
   vec3 ocean=vec3(.003,.016,.058)*(1.+3.*light)+aqua*grid*.11;
   vec3 globe=ocean+aqua*(.18+.41*light)*landmass+vec3(.41,.84,1.)*coast*.74;
   globe+=amber*(town*1.77+coast*.2)*(1.-light);
   globe+=ice*pow(max(0.,clouds-.38)*2.26,4.)*.28;
   globe+=ice*pow(max(0.,dot(norm,normalize(vec3(-.48,.52,.8)))),48.)*.48;
   globe+=aqua*(.16+light*1.9)*pow(1.-norm.z,2.6);
   col=mix(col,globe,1.-smoothstep(-.35,.45,f));
  }
  col+=mix(ice,amber,smoothstep(0.,.9,cos(a+.72)))*(ring(f,.55)*1.67+ring(f,3.8)*.26);
  col*=.54+.46*smoothstep(.0,15.,-dis);
 }
 // Gold prediction path and two incandescent pinpoints.
 float angle=-.23+.047*sin(t);
 vec2 xy=turn(angle)*q;
 xy.y+=8.*sin(t*.46);
 float orbit=length(xy*vec2(1.,3.18))-171.;
 float phi=atan(xy.y*3.18,xy.x);
 float move=-3.25+t*1.05+.31*sin(t*1.2);
 float between=mod(move-phi+2.*PI,2.*PI);
 float weight=(1.-smoothstep(1.,3.8,between))*(xy.y<0.?1.:smoothstep(65.,94.,r));
 col+=amber*weight*rise*(ring(orbit,.78)+ring(orbit,3.)*.24);
 for(int i=0;i<2;i++){
  float theta=move+float(i)*.54;
  vec2 pt=vec2(171.*cos(theta),53.77*sin(theta));
  vec2 v=xy-pt;
  float d=length(v);
  float strength=(i==0?1.:.4)*rise*(pt.y<0.?1.:smoothstep(65.,94.,length(pt)));
  col+=(i==0?amber:ice)*strength*(7.*ring(d,1.73)+.92*ring(d,6.)+ring(v.y,.27)*ring(v.x,25.));
  col+=ice*strength*(1.-smoothstep(1.8,2.3,d))*4.;
 }
 float m=(1.-smoothstep(242.,253.,hx))*horizon;
 col+=rim*m*(ring(dis,.49)*2.6+ring(dis,2.6)*.43+ring(dis,12.)*.132);
 col+=mix(amber,ice,.25)*ring(dis-4.2*shape, .48)*.51*m;
 col+=aqua*ring(dis-9.*shape,.2)*.6*m;
 col+=(amber+ice*.4)*(2.32*ring(abs(hx-243.)+abs(q.y),4.2)+.32*ring(q.y,.52)*ring(hx-245.,43.))*rise;
 col+=ice*(flash*.44+.5*ring(t-.12,.14))*ring(p.y,1.8)*ring(p.x,220.);
 col+=dust*reveal*.55;
 col*=smoothstep(-199.,-111.,p.y)*(1.-.42*smoothstep(205.,367.,length(p)));
 col+=vec3(.001,.003,.008);
 frag=vec4(film(max(col,vec3(.0)))+(hash(gl_FragCoord.xy+t)-.5)*.008,1.);
}
