import fs from 'node:fs';import path from 'node:path';
import {readProject} from '../src/fs.mjs';import {compare,markdown} from '../src/core.mjs';import {mutateBlink,realPolicy} from '../src/demo.mjs';
const baseline=readProject('examples/upstream-blink');
for(const mode of ['locked','trace']){
  const next=mutateBlink(baseline,mode),report=compare(baseline,next,realPolicy);
  const expected=mode==='locked'?'BLOCK':'REVIEW';if(report.status!==expected)throw new Error('unexpected gate: '+report.status);
  const output=path.join('out','real-'+mode);fs.mkdirSync(output,{recursive:true});
  for(const [file,data] of Object.entries(next)){const target=path.join(output,'candidate',file);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,data);}
  fs.writeFileSync(path.join(output,'policy.json'),JSON.stringify(realPolicy,null,2));
  fs.writeFileSync(path.join(output,'report.json'),JSON.stringify(report,null,2));fs.writeFileSync(path.join(output,'report.md'),markdown(report));
  console.log(`${mode}: ${report.status}, ${report.stats.baselineRecords} upstream records, ${report.changes.length} semantic changes`);
}
