import {tau} from './mesh.js';
export const sweet=.457;
export function racket({loft,strand},kit){
  const b='bat',carbon=0x191922;
  loft(b,12,[[-.086,.014,carbon],[-.082,.018,carbon],[-.074,.018,0xd2ebcd],[-.070,.016,0xe8eddf],[.072,.014,0xe8eddf],[.076,.015,carbon],[.088,.012,carbon],[.106,.0048,kit.spark],[.145,.004,kit.base],[.196,.0038,carbon],[.293,.0035,carbon],[.319,.004,kit.base],[.335,.005,carbon]],([y,r,c],a)=>[r*Math.sin(a),y,r*Math.cos(a),c]);
  const grip=Array.from({length:125},(_,i)=>[.0153*Math.sin(i*.475),i*.00115-.07,.0153*Math.cos(i*.475)]);
  strand(b,0xc0c4be,grip,.0007,4);
  const w=.1003,h=.129;
  let loop=[];
  for(let i=0;i<=64;i++){
    let a=i*tau/64,y=Math.cos(a),x=Math.sin(a);
    const stripe=Math.abs(y-.24)<.2||Math.abs(y+.72)<.08;
    loop.push([w*x*(1+.06*y),sweet+h*y,0,.0051,stripe?kit.spark:y<-.36?kit.base:carbon]);
  }
  strand(b,carbon,loop,.005,9);
  for(let i=-10;i<=10;i++){
    let x=i/11,y=Math.sqrt(1-x*x);
    strand(b,0xeee7d2,[[x*w*(1-.06*y),sweet-y*h,0],[x*w*(1+.06*y),sweet+y*h,0]],.00062,4);
  }
  for(let i=-12;i<=12;i++){
    let y=i/13,x=w*Math.sqrt(1-y*y)*(1+.06*y);
    strand(b,0xd4deae,[[-x,sweet+h*y,0],[x,sweet+h*y,0]],.00066,4);
  }
}
