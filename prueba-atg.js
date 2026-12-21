'use strict';
const ATG=require('./atg'),assert=require('node:assert/strict'),fs=require('node:fs');
const raw=Array.from({length:1000},(_,i)=>[i*60,100+Math.sin(i),0,0,100+Math.sin(i/12),0,i*60+59]);
const rows=ATG.closed(raw,59999);
assert.equal(rows.length,999);
assert.throws(()=>ATG.closed(raw.slice(0,3).concat(raw.slice(4)),59999));
assert.throws(()=>ATG.analyze(rows.slice(0,53)));
assert.equal(ATG.analyze(rows.map(a=>[a[0],100,100,a[3]])).cur.dir,0);
function check(data){
  const q=ATG.analyze(data);
  assert.equal(q.possible,315);
  const calc=t=>{
    const gs=Array.from({length:11},(_,j)=>{
      const w=43+j;
      let v=0,a=0;
      for(let i=0;i<w;i++){
        const z=Math.log(data[t-w+i+1][2]/data[t-w+i][2]);
        v+=Math.abs(z);a+=z*(2*i-w+1);
      }
      return v?100*a/((w-1)*v):0;
    });
    return {gs,v:gs.reduce((s,g)=>s+(g>=5?1:g<=-5?-1:0),0)};
  };
  const last=data.length-1,cur=calc(last),phases=Array(12).fill(1);
  q.cur.g.forEach((v,i)=>assert(Math.abs(v-cur.gs[i])<1e-8));
  let count=0;
  for(let t=last-326;t<=last-12;t++){
    if(cur.v&&calc(t).v===cur.v){
      const r=data[t+12][2]/data[t+1][1]-1;
      phases[t%12]*=1+Math.sign(cur.v)*r-.001*(2+r);
      count++;
    }
  }
  assert.equal(count,q.count);
  assert(Math.abs(phases.reduce((s,v)=>s+v,0)/12-1-q.profit)<1e-10);
  return q;
}
check(rows);
if(process.argv[2]){
  for(const [key,data] of Object.entries(JSON.parse(fs.readFileSync(process.argv[2])))){
    const q=check(ATG.closed(data,data.at(-1)[0]));
    console.log(key,q.count,q.wins,q.mean);
  }
}
const els={};
function find(k){return els[k]??={querySelector:find,nextElementSibling:{}};}
const root={querySelector:find,querySelectorAll:()=>[]};
const blobs=[];
global.document={createElement:()=>({click(){}})};
global.URL={createObjectURL(b){blobs.push(b);return 'test';},revokeObjectURL(){}};
global.setTimeout=()=>{};
ATG.run(raw,{par:'BTCUSDT',intervalo:'1m',mercadoATG:'spot',fecha:59999},root,()=>{});
assert.equal(root.innerHTML.match(/<details>/g).length,6);
assert(!root.innerHTML.includes('NaN'));
global.FormData=class{constructor(){return Object.entries({...ATG.defaults,w:50});}};
find('.atg-form').onsubmit({preventDefault(){}});
assert(root.innerHTML.includes('50 retornos'));
find('[data-reset]').onclick();
assert(root.innerHTML.includes('48 retornos'));
find('[data-report]').onclick();find('[data-trades]').onclick();
assert.equal(blobs.length,2);
assert(blobs.every(b=>b.size>50));
console.log('Pruebas ATG correctas');
