// Repack the reference tables without changing the SEED_DATA contract or the row order.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const path=new URL('../data.js',import.meta.url);
const before=fs.readFileSync(path,'utf8');
function read(text) {
  const window={};
  vm.runInNewContext(text,{window});
  return JSON.parse(JSON.stringify(window.SEED_DATA));
}
const original=read(before),meta={...original},tables={};
function encode(values) {
  if (!values.every(v=>typeof v==='string')) return {values};
  const dict=[...new Set(values)],lookup=new Map(dict.map((v,i)=>[v,i]));
  const indexes=values.map(value=>lookup.get(value));
  const runs=[];
  for(let i=0;i<indexes.length;i++){
    if(i&&indexes[i]===indexes[i-1])runs[runs.length-1]++;
    else runs.push(indexes[i],1);
  }
  return runs.length<indexes.length/2?{dict,runs}:{dict,values:indexes};
}
for (const [name,rows] of Object.entries(original)) {
  if(!Array.isArray(rows)||!rows.length||!rows.every(r=>r&&typeof r==='object'&&!Array.isArray(r)))continue;
  const keys=Object.keys(rows[0]);
  if(!rows.every(r=>JSON.stringify(Object.keys(r))===JSON.stringify(keys)))continue;
  tables[name]={keys,length:rows.length,columns:keys.map(k=>encode(rows.map(r=>r[k])))};
  delete meta[name];
}
// Use a literal constructor per schema so the large daily table gets a stable
// object shape. Column and key names come exclusively from the checked seed.
function unpack(name,{keys}){
  const fields=keys.map((k,i)=>'['+JSON.stringify(k)+']:c['+i+'][j]').join(',');
  return 'inflate('+JSON.stringify(name)+',(c,j)=>({'+fields+'}));';
}
const output=`// Generated losslessly by scripts/pack-seed.mjs; runtime SEED_DATA schema is unchanged.
(()=>{
const data=${JSON.stringify(meta)},tables=${JSON.stringify(tables)};
function inflate(name,make){
  const {length,columns}=tables[name];
  const c=columns.map(({dict,values,runs})=>{
    if(!dict)return values;
    if(!runs)return values.map(i=>dict[i]);
    const a=new Array(length);
    let at=0;
    for(let i=0;i<runs.length;i+=2){
      const end=at+runs[i+1];
      a.fill(dict[runs[i]],at,end);at=end;
    }
    return a;
  });
  const records=new Array(length);
  for(let j=0;j<length;j++)records[j]=make(c,j);
  data[name]=records;
}
${Object.entries(tables).map(([name,table])=>unpack(name,table)).join('\n')}
window.SEED_DATA=data;
})();
`;
assert.deepStrictEqual(read(output),original,'All seed fields and records must survive repacking');
if (process.argv.includes('--check'))assert.equal(output,before);
else if(Buffer.byteLength(output)<Buffer.byteLength(before)||before.startsWith('// Generated losslessly by scripts/pack-seed.mjs'))fs.writeFileSync(path,output);
console.log(JSON.stringify({before:Buffer.byteLength(before),after:fs.statSync(path).size}));
