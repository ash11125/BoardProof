import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {compare,validatePolicy} from '../src/core.mjs';
import {readProject} from '../src/fs.mjs';
import {realPolicy} from '../src/demo.mjs';
const sheet='sch/Main/Power.esch2',pcb='pcb/PCB1.epcb2';
const b=readProject('examples/baseline'), c=readProject('examples/approved-value');
const rule=JSON.parse(fs.readFileSync('examples/policy.json','utf8'));
const exact=JSON.parse(fs.readFileSync('validation/allow-width.json','utf8'));
const base=readProject('validation/before'),next=readProject('validation/after');
const alter=(p,from,to)=>({...p,[sheet]:p[sheet].replace(from,to)});
const headerLock=p=>alter(p,'"ticket":3}||{"locked":false,','"ticket":3,"locked":true}||{');
test('a header-only lock wins over exact allowance on a child',()=>{
 const result=compare(headerLock(b),headerLock(c),rule);
 assert.equal(result.status,'BLOCK');
 assert.equal(result.changes[0].rule,'LOCKED_CHILD_CHANGED');
});
test('reparenting and removing a child of a locked baseline remain blocked',()=>{
 const a=headerLock(b);
 for(const target of [alter(a,'"parentId":"R1"','"parentId":"P2"'),alter(a,/^.*"id":"A1".*\n/m,'')]){
  assert.equal(compare(a,target).changes[0].rule,'LOCKED_CHILD_CHANGED');
 }
});
test('PAD_NET composite IDs inherit the component lock',()=>{
 const edited={...base,[pcb]:base[pcb].replace('"padNet":"SIG"','"padNet":"BAD"')};
 const r=compare(base,edited,realPolicy);
 assert.equal(r.status,'BLOCK');
 assert.equal(r.changes[0].rule,'LOCKED_CHILD_CHANGED');
 assert(r.changes[0].related.some(x=>x.relation==='PARENT'&&x.id===realPolicy.locked[0].id));
});
test('native snapshots put trace and pad evidence first, retaining both save records',()=>{
 const r=compare(base,next);
 assert.deepEqual(r.changes.map(x=>x.rule),['ENGINEERING_CHANGE','SAVE_METADATA','SAVE_METADATA']);
 assert.equal(r.counts.REVIEW,3);
 assert.equal(r.changes[0].related.filter(x=>x.type==='PAD_NET').length,2);
 const other={...next,'blink.eprj3':JSON.stringify({...JSON.parse(next['blink.eprj3']),name:'new'})};
 assert.equal(compare(base,other).changes.find(x=>x.type==='JSON').rule,'ENGINEERING_CHANGE');
});
test('exact approval checks type, source, target and every changed field',()=>{
 assert.equal(compare(base,next,exact).changes[0].severity,'PASS');
 for(const [a,z] of [[b,alter(c,'2.2k','3k')],[alter(b,'1k','1.1k'),c],[b,alter(c,'"2.2k"','2200')],[b,alter(c,'"2.2k"','"2.2k","extra":1')]]){
  assert.equal(compare(a,z,rule).changes[0].rule,'VALUE_MISMATCH');
 }
});
test('legacy fields allow replacements only, never a missing value or tombstone',()=>{
 const legacy={allow:[{file:sheet,id:'A1',fields:['/payload/value','/payload']}]};
 assert.equal(compare(b,c,legacy).status,'PASS');
 assert.equal(compare(b,alter(b,',"value":"1k"',''),legacy).status,'REVIEW');
 assert.equal(compare(b,alter(b,/\|\|\{"parentId":"R1".*"1k"\}/,'||'),legacy).changes[0].rule,'PAYLOAD_REMOVED');
});
test('invalid exact rules or ambiguous pointers are rejected',()=>{
 const r=rule.allow[0];
 for(const bad of [{exact:{}},{exact:{'/payload/value':{to:'2.2k'}}},{fields:['/x~9']},{fields:['/x','/x']},{type:''},{document:''}])
  assert.throws(()=>validatePolicy({allow:[{...r,...bad}]}));
});
