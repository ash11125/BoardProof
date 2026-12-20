#!/usr/bin/env node
import fs from 'node:fs';
import {compare,markdown,VERSION} from './src/core.mjs';
import {readProject} from './src/fs.mjs';
import {probeEDA} from './src/eda.mjs';

const help=`BoardProof ${VERSION}\n\nUsage:\n  node cli.mjs compare BASELINE CANDIDATE [--policy FILE] [--format json|markdown] [--out FILE]\n  node cli.mjs doctor [--exe PATH]\n\nExit codes: 0 PASS, 2 REVIEW, 3 BLOCK, 1 invalid input or unavailable diagnostic.\nThe gate does not validate manufacturing readiness.`;
function options(args,allowed) {const o={};for(let i=0;i<args.length;i+=2){if(!allowed.includes(args[i])||args[i+1]===undefined||Object.hasOwn(o,args[i]))throw new Error('invalid option '+args[i]);o[args[i]]=args[i+1];}return o;}
try {
  const [cmd,...args]=process.argv.slice(2);
  if(!cmd||cmd==='--help'){console.log(help);}
  else if(cmd==='compare') {
    if(args.length<2)throw new Error('provide baseline and candidate');
    const [base,next,...rest]=args, o=options(rest,['--policy','--format','--out']);
    const format=o['--format']||'json'; if(!['json','markdown'].includes(format))throw new Error('invalid output format');
    const policy=o['--policy']?JSON.parse(fs.readFileSync(o['--policy'],'utf8').replace(/^\uFEFF/,'')):{};
    const report=compare(readProject(base),readProject(next),policy);
    const out=format==='markdown'?markdown(report):JSON.stringify(report,null,2)+'\n';
    if(o['--out'])fs.writeFileSync(o['--out'],out,{encoding:'utf8',flag:'wx'}); // never overwrite existing evidence or input
    else process.stdout.write(out);
    process.exitCode={PASS:0,REVIEW:2,BLOCK:3}[report.status];
  } else if(cmd==='doctor') {
    const o=options(args,['--exe']); const result=await probeEDA(o['--exe']);console.log(JSON.stringify(result,null,2));process.exitCode=result.status==='VERIFIED'?0:1;
  } else throw new Error('unknown command: '+cmd);
} catch(e){console.error('BoardProof:',e.message);process.exitCode=1;}
