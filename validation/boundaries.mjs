import {compare} from '../src/core.mjs';
import assert from 'node:assert/strict';
import {readProject} from '../src/fs.mjs';
import {readFileSync} from 'node:fs';
const file='sch/Main/Power.esch2';
const policy=JSON.parse(readFileSync('examples/policy.json','utf8'));
const b=readProject('examples/baseline'),c=readProject('examples/approved-value');
for(const v of [b,c]){
 const rows=v[file].split('\n');
 const [head,body]=rows[2].split('||');
 const h=JSON.parse(head);if(h.id!=='R1')throw Error('fixture changed');
 rows[2]=JSON.stringify({...h,locked:true})+'||'+body.replace('"locked":false,','');
 v[file]=rows.join('\n');
}
const headerOnly=compare(b,c,policy);
policy.locked.push({file,type:'COMPONENT',id:'R1'});
const explicit=compare(b,c,policy);
assert.equal(headerOnly.status,'BLOCK');
assert.equal(explicit.status,'BLOCK');
console.log(JSON.stringify({case:'Synthetic header.locked parent with approved child Value edit',headerOnly:headerOnly.status,explicitParentLock:explicit.status,rule:explicit.changes[0].rule},null,2));
