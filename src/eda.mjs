import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

function run(exe,args,timeout=25000) {return new Promise(resolve=>{
  let child, stdout='', stderr='', done=false,timer;
  const finish=(status,detail)=>{if(done)return;done=true;clearTimeout(timer);resolve({args,status,detail,stdout:stdout.slice(0,12000),stderr:stderr.slice(0,12000)});};
  try{child=spawn(exe,args,{shell:false,windowsHide:true,stdio:['ignore','pipe','pipe']});}
  catch(e){finish('error',e.message);return;}
  child.stdout.on('data',x=>{if(stdout.length<12000)stdout+=x;});child.stderr.on('data',x=>{if(stderr.length<12000)stderr+=x;});
  child.on('error',e=>finish('error',e.message));child.on('close',(code,signal)=>finish(code===0?'exit0':'failed',{code,signal}));
  timer=setTimeout(()=>{finish('timeout',`no completed response in ${timeout}ms`);child.kill();child.stdout.destroy();child.stderr.destroy();child.unref();},timeout);
});}
function findExe(explicit){const candidates=[explicit,process.env.EASYEDA_EXE];if(process.platform==='win32')for(const root of [process.env.ProgramFiles,process.env['ProgramFiles(x86)']].filter(Boolean))for(const n of ['lceda-pro','easyeda-pro','EasyEDA-Pro'])for(const f of ['lceda-pro.exe','easyeda-pro.exe'])candidates.push(path.join(root,n,f));
  return candidates.filter(Boolean).find(p=>fs.existsSync(p))||null;}
export async function probeEDA(explicit) {
  const exe=explicit?(fs.existsSync(explicit)?path.resolve(explicit):null):findExe();
  if(!exe)return {status:'UNAVAILABLE',reason:'client executable not found; use --exe PATH',nativeChecks:'NOT_RUN'};
  const help=await run(exe,['--help']);
  if(help.status!=='exit0'||!(/doctor/.test(help.stdout)&&/EasyEDA|LCEDA|EDA Pro/i.test(help.stdout)))return {status:'UNVERIFIED',executable:exe,help,reason:'local CLI help did not provide a verifiable command list',nativeChecks:'NOT_RUN'};
  const doctor=await run(exe,['doctor']); let value;
  try{value=JSON.parse(doctor.stdout.trim());}catch{}
  const verified=doctor.status==='exit0'&&value?.ok===true&&typeof value.value?.connected==='boolean';
  const connected=verified?value.value.connected:null;
  const status=!verified?'UNVERIFIED':!connected?'DISCONNECTED':value.value.versionMatch===false?'MISMATCH':'VERIFIED';
  return {status,executable:exe,help,doctor,connected,bridgeVersion:value?.value?.bridgeVersion??null,versionMatch:value?.value?.versionMatch??null,nativeChecks:'NOT_RUN',note:'CLI detection only; no project opened or design mutation performed.'};
}
