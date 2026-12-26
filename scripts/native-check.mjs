// This opt-in lab runs on a new copy of the bundled MIT blink fixture only.
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {probeEDA} from '../src/eda.mjs';
import {compare,markdown,scan} from '../src/core.mjs';
import {readProject} from '../src/fs.mjs';

process.chdir(fileURLToPath(new URL('..',import.meta.url)));
if(process.argv.length!==2)throw Error('No project argument accepted. This lab uses the bundled blink fixture.');
const preflight=await probeEDA(process.env.EASYEDA_EXE);
if(!['VERIFIED','DISCONNECTED'].includes(preflight.status))throw Error('Check node cli.mjs doctor: '+preflight.status);
for(const option of ['invoke','session','validate','--headless']){
 if(!preflight.help.stdout.includes(option))throw Error('Missing client capability '+option);
}
fs.mkdirSync('out',{recursive:true});
const root=fs.mkdtempSync('out/eda-'),project=path.resolve(root,'copy');
const save=(name,data)=>fs.writeFileSync(path.join(root,name),typeof data==='string'?data:JSON.stringify(data,null,2)+'\n',{flag:'wx'});
const policy=JSON.parse(fs.readFileSync('validation/lock.json','utf8'));
const trace=policy.locked[0];
function native(...args){
 const child=spawnSync(preflight.executable,args,{windowsHide:true,encoding:'utf8',timeout:110000,maxBuffer:8_000_000});
 if(child.error)throw child.error;
 const r=JSON.parse(child.stdout.trim());
 if(child.status!==0||r.ok!==true)throw Error(args[0]+': '+JSON.stringify(r.error||child.stderr));
 return r.value;
}
function inspect(input,width){
 const scanned=scan(input);
 if(scanned.issues.length)return false;
 const line=[...(scanned.records.get(trace.file)?.values()??[])].find(r=>r.type===trace.type&&r.document===trace.document&&r.id===trace.id);
 return line?.data.payload?.netName==='SIG'&&line.data.payload.width===width;
}
async function snapshot(stage,width){
 let last=null,streak=0;
 for(let i=0;i<60;i++){
  await delay(500);
  try {
   const data=readProject(project);
   if(inspect(data,width)&&JSON.stringify(data)===JSON.stringify(last))streak++;
   else streak=0;
   last=data;
   if(streak>=3){
    const dest=path.join(root,stage);
    fs.cpSync(project,dest,{recursive:true});
    assert.deepEqual(readProject(dest),data,'Copy changed during save');
    return data;
   }
  } catch(err) {
   if(!['EBUSY','EPERM','ENOENT'].includes(err.code))throw err;
   last=null;streak=0;
  }
 }
 throw Error('Could not verify stable on-disk '+stage+' width '+width);
}
assert(inspect(readProject('examples/upstream-blink'),10),'Unexpected fixture');
fs.cpSync('examples/upstream-blink',project,{recursive:true});
console.log('Evidence directory:',root);
const input=path.join(project,'blink.eprj3');
const opened=native('open','--headless','--path',input);
if(!opened?.sessionId||!opened.headless||path.relative(opened.path,input)!=='')throw Error('Unexpected session identity');
const {sessionId}=opened;
const snapshots={},exportsByStage={},checks={};
try {
 const {connected,versionMatch,bridgeVersion}=native('doctor');
 assert(connected&&versionMatch&&bridgeVersion,'Client / bridge verification failed');
 save('doctor.json',{status:'VERIFIED',connected,versionMatch,bridgeVersion});
 let loaded=false;
 for(let i=0;i<15&&!loaded;i++){
  await delay(1200);
  loaded=native('invoke','--session',sessionId,'--timeout','15000','--code',
   'const pcbs=await eda.dmt_Pcb.getAllPcbsInfo();return Array.isArray(pcbs)&&pcbs.some(p=>p.uuid==="b23a583ed3fbe1b6");');
 }
 assert(loaded,'Editor did not load the blink project. Check desktop startup and access to local projects.');
 const ready=native('invoke','--session',sessionId,'--timeout','30000','--code',
  'const ec=eda.dmt_EditorControl;const tab=await ec.openDocument("b23a583ed3fbe1b6");return !!tab&&await ec.waitForDocumentReady(tab,20000);');
 assert.equal(ready,true,'PCB not ready');
 for(const [stage,script,width] of [['before','baseline',10],['after','candidate',12]]){
  console.log('Checking '+stage+' snapshot in EDA '+bridgeVersion);
  const {netlist,...result}=native('invoke','--session',sessionId,'--code-file',path.resolve('validation/native/'+script+'.js'));
  assert(result.saved&&result.width===width&&result.id===trace.id&&result.net==='SIG'&&Array.isArray(result.drc));
  assert(JSON.parse(netlist).components);
  const data=await snapshot(stage,width);
  const format=native('format','validate','--file',path.join(root,stage,trace.file));
  assert(typeof format.ok==='boolean'&&Number.isInteger(format.summary?.error));
  if(format.input)format.input.path=stage+'/'+trace.file;
  save(stage+'-drc.json',result);save(stage+'-format.json',format);save(stage+'.enet',netlist);
  snapshots[stage]=data;exportsByStage[stage]=netlist;
  checks[stage]={width,issues:result.drc.map(x=>({name:x.name,count:x.count})),formatErrors:format.summary.error};
 }
}finally{
 const close=native('session','close','--session',sessionId,'--destroy');
 assert.equal(close.status,'closed');
}
const report=compare(snapshots.before,snapshots.after,policy);
const diff=report.changes.find(x=>x.id===trace.id&&x.document===trace.document);
assert(diff?.rule==='LOCKED_CHANGED'&&diff.fields.some(f=>f.path==='/payload/width'&&f.before===10&&f.after===12));
save('locked.json',report);save('locked.md',markdown(report));
const summary={engineVersion:report.engineVersion,checks,identicalPCBNetlists:exportsByStage.before===exportsByStage.after,gate:report.status,rule:diff.rule,
 note:'The lab verifies detection of a deliberate change. Inspect both native result sets independently.'};
save('summary.json',summary);
console.log(JSON.stringify(summary,null,2));
