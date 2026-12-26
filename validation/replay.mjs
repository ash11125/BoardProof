// Node 20+. Run from the unpacked BoardProof directory. No external services.
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {test} from 'node:test';
const read=n=>readFileSync('validation/'+n,'utf8').replace(/\r\n/g,'\n');
const json=n=>JSON.parse(read(n));
for (const [name,policy,exit] of [['self',null,0],['review',null,2],['locked','lock',3],['approved','allow-width',2]]) {
 test('snapshot '+name+' exit '+exit,()=>{
  const args=['cli.mjs','compare','validation/before','validation/'+(name==='self'?'before':'after')];
  if(policy)args.push('--policy','validation/'+policy+'.json');
  for(const fmt of ['json','markdown']){
   const p=spawnSync(process.execPath,[...args,'--format',fmt],{encoding:'utf8'});
   assert.equal(p.status,exit,p.stderr);
   if(fmt==='json')assert.deepEqual(JSON.parse(p.stdout),json(name+'.json'));
   else assert.equal(p.stdout.trim().replace(/\r\n/g,'\n'),read(name+'.md').trim());
  }
 });
}
test('two native exports, same PCB netlist, distinct widths, known DRC and format issues',()=>{
 assert.equal(read('before.enet'),read('after.enet'));
 assert(json('before.enet').components);
 for (const [side,width] of [['before',10],['after',12]]){
  const native=json(side+'-drc.json');
  assert.equal(native.net,'SIG');assert.equal(native.width,width);assert(native.saved);
  assert.deepEqual(native.drc.map(item=>[item.name,item.count]),[['Clearance Error in the same footprint',1],['Netlist Error',1]]);
  const format=json(side+'-format.json');assert.equal(format.ok,false);assert.equal(format.summary.error,5);
  const [header,payload]=read(side+'/pcb/PCB1.epcb2').split('\n')[264].split('||');
  assert.equal(JSON.parse(header).id,native.id);assert.equal(JSON.parse(payload.replace(/\|$/,'')).width,width);
 }
});
test('browser downloads = full CLI report, even when filtered',()=>{
 assert.deepEqual(json('download.json'),json('locked.json'));
 assert.equal(read('download.md').trim(),read('locked.md').trim());
 for(const client of ['browser.json','edge.json']){
  const result=json(client);
  assert.deepEqual(result.errors,[]);
  assert.deepEqual(result.requests,[]);
  assert.equal(result.downloads.filter(x=>x.match).length,3);
 }
});
test('Inspector listed the tool and returned the same report as the CLI',()=>{
 const {list,call}=json('inspector.json');
 assert.equal(list.tools[0].name,'boardproof_compare');
 assert.equal(call.isError,false);
 assert.deepEqual(JSON.parse(call.content[0].text),json('locked.json'));
});
test('bundled DRC and format summaries agree with the recorded snapshots',()=>{
 const summary=json('summary.json');
 assert.equal(summary.engineVersion,json('locked.json').engineVersion);
 assert.equal(summary.gate,'BLOCK');
 for(const side of ['before','after']){
  const raw=json(side+'-drc.json');
  assert.deepEqual(summary.checks[side].issues,raw.drc.map(({name,count})=>({name,count})));
  assert.equal(summary.checks[side].width,raw.width);
  assert.equal(summary.checks[side].formatErrors,json(side+'-format.json').summary.error);
 }
});
