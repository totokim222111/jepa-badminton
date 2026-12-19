import test from 'node:test'
import assert from 'node:assert/strict'
import {audit} from '../src/fairness.js'
import {readFileSync} from 'node:fs'
test('F20-01 · balance run includes 120 pairings and 16 mirrors',()=>{
 const d=JSON.parse(readFileSync(new URL('../docs/balance.json',import.meta.url)))
 assert.equal(d.n,13600);assert.equal(d.rounds,50)
 assert.equal(new Set(d.out.map(x=>x.a+':'+x.b)).size,136)
 assert.equal(d.out.filter(x=>x.a===x.b).length,16)
 assert.ok(d.out.every(x=>x.stalled===0&&x.points>=3000&&x.wins<=100))
})
test('F20-02/03 · synthetic boundary cases, unique players and cluster penalties',()=>{
 const opt={tier:'open',opponent:'b'}
 const make=n=>Array.from({length:n},(_,i)=>({...opt,id:i+1,a:'a'+i,b:'b'+i,won:i<n/2,first:i%2?'a':'b',seat:(i>>1)%2,lagBand:'low',swapped:false,version:2,source:'human'}))
 for(const pair of [false,true]){
   const n=pair?400:1100,k={...opt,pair},a=make(n)
   const v=audit(a.slice(0,n-1),k)
   assert.equal(v.status,'观察');assert.equal(v.eligible,n-1);assert.ok(v.ci[0]<.50&&v.ci[1]>.50)
   assert.equal(audit(a,k).status,'区间内')
   assert.equal(audit(a.map((r,i)=>({...r,won:i<n*.7})),k).status,'复核')
   assert.equal(audit(a.map((r,i)=>({...r,won:i<n*.52})),k).status,'补测')
   assert.equal(audit(a.map(r=>({...r,b:'repeat'})),k).effective,1)
   assert.equal(audit(a.concat(a[0],{...a[0],id:'add',source:'AI'},{...a[0],id:'swap',swapped:true},{...a[0],id:'void',void:true}),k).excluded,4)
 }
})
