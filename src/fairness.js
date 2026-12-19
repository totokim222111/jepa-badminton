// Offline analysis for a single rule version, skill tier and opponent stratum.
// Expected rows: anonymous ids a/b, id, won (for a), source, version, tier,
// opponent, first ('a'/'b'), seat (0/1), lagBand and swapped (boolean).
export function audit(rows,{tier,opponent,version=2,pair=false}){
 const seen=new Set(),kept=[],parents=new Map()
 const root=x=>{
  if(!parents.has(x))parents.set(x,x)
  while(parents.get(x)!==x){parents.set(x,parents.get(parents.get(x)));x=parents.get(x)}
  return x
 }
 for(const r of rows){
   if(!r.id||!r.a||!r.b||r.a===r.b||r.source!=='human'||r.swapped!==false||seen.has(r.id)||
     r.version!==version||r.tier!==tier||r.opponent!==opponent||typeof r.won!=='boolean'||r.void||
     !['a','b'].includes(r.first)||![0,1].includes(r.seat)||!r.lagBand)continue
   seen.add(r.id);kept.push(r);parents.set(root(r.a),root(r.b))
 }
 // Direct standardisation: equal weights within each latency band for both
 // service/seat orientations. A missing orientation precludes a verdict.
 const strata=new Map(),clusters=new Map()
 for(const r of kept){
   const k=r.first+r.seat
   if(!strata.has(r.lagBand))strata.set(r.lagBand,new Map())
   const s=strata.get(r.lagBand);s.set(k,(s.get(k)||0)+1)
 }
 const incomplete=[...strata.values()].some(x=>x.size!==4)
 let rate=0
 for(const r of kept){
   const s=strata.get(r.lagBand)
   const weight=1/strata.size/s.size/s.get(r.first+r.seat)
   rate+=weight*Number(r.won)
   const p=root(r.a)
   clusters.set(p,(clusters.get(p)||0)+weight)
 }
 // Conservative effective sample size. Repeated players on either side make
 // a connected group. Count at most one independent unit per group.
 const neff=clusters.size?1/[...clusters.values()].reduce((s,w)=>s+w*w,0):0
 const n=Math.min(clusters.size,Math.floor(neff+1e-6))
 const limit=pair?400:1100,lo=pair?.45:.47,hi=1-lo
 let ci=null,status='观察'
 if(n){
   const z=1.95996398454,d=1+z*z/n
   const mid=(rate+z*z/(2*n))/d,half=z*Math.sqrt(rate*(1-rate)/n+z*z/(4*n*n))/d
   ci=[Math.max(0,mid-half),Math.min(1,mid+half)]
   if(!incomplete&&n>=limit)status=ci[0]>hi||ci[1]<lo?'复核':ci[0]<lo||ci[1]>hi?'补测':'区间内'
 }
 return {eligible:kept.length,excluded:rows.length-kept.length,groups:clusters.size,effective:n,rate:kept.length?rate:null,ci,status,incomplete}
}
