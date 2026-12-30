// Disposable Pages asset. Always regenerate and verify against the exact revision
// about to be published, including uploads that change only a single value.
import {readFileSync,writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import decode from '../sales-feed.js';
const data = new URL('../shared-data/',import.meta.url);
const src = readFileSync(new URL('sales-history.json',data),'utf8');
const source = JSON.parse(src);
function encode(source) {
  const {uploads,...shared} = source;
  const count = uploads.length;
  if (!uploads.every(row=>Object.keys(row).join(',')==='d,v,g,m,a'&&
     [row.d,row.v,row.g,row.m].every(v=>typeof v==='string')&&typeof row.a==='number')) {
    return {version:1,count,shared:source};
  }
  const dates=[], vendors=[], pairs=[], datesAt=[], vendorsAt=[], productsAt=[], amounts=[];
  function dictionary(list) {
    const ids=new Map();
    return (key,value=key)=>{
      if(!ids.has(key)){ids.set(key,list.length);list.push(value)}
      return ids.get(key);
    };
  }
  const date=dictionary(dates),vendor=dictionary(vendors),pair=dictionary(pairs);
  for (const {d,v,g,m,a} of uploads) {
    datesAt.push(date(d));vendorsAt.push(vendor(v));
    productsAt.push(pair(JSON.stringify([g,m]),[g,m]));amounts.push(a);
  }
  return {version:1,count,shared,dates,vendors,pairs,datesAt,vendorsAt,productsAt,amounts};
}
const file = new URL('sales-view-v1.json',data);
const result = JSON.stringify(encode(source));
writeFileSync(file,result);
const feed = JSON.parse(readFileSync(file,'utf8'));
assert.deepStrictEqual(decode(feed),source,'Published sales, row order and settings must be identical');
const alt={uploads:[{date:'2026-01-01',amount:-1,custom:'new column'}]};
assert.deepStrictEqual(decode(encode(alt)),alt);
assert.throws(()=>decode({...feed,count:feed.count+1}));
console.log('Verified '+feed.count+' shared rows and all settings. Compressed bytes '+gzipSync(src).length+' → '+gzipSync(result).length);
