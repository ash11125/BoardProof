/** Minimal read-only MCP stdio server (newline-delimited JSON-RPC). */
import readline from 'node:readline';
import fs from 'node:fs';
import path from 'node:path';
import {compare,VERSION} from './src/core.mjs';
import {readProject,confined} from './src/fs.mjs';
const root=fs.realpathSync(process.argv[2]||process.cwd());
const send=v=>process.stdout.write(JSON.stringify(v)+'\n');
const tool={name:'boardproof_compare',description:'Read-only semantic change report for two EasyEDA Pro .eprj3 projects under the configured workspace. Does not run native DRC or approve production.',inputSchema:{type:'object',properties:{baseline:{type:'string'},candidate:{type:'string'},policy:{type:'string',description:'Optional policy JSON path, within workspace'}},required:['baseline','candidate'],additionalProperties:false}};
function response(id,result){send({jsonrpc:'2.0',id,result});}
function error(id,code,message){send({jsonrpc:'2.0',id:id??null,error:{code,message}});}
const knownVersions=['2025-11-25','2025-06-18','2025-03-26','2024-11-05'];
const rl=readline.createInterface({input:process.stdin,crlfDelay:Infinity});
for await(const line of rl){let q;try{q=JSON.parse(line);}catch{error(null,-32700,'parse error');continue;}
  if(!q||q.jsonrpc!=='2.0'||typeof q.method!=='string'){error(q?.id,-32600,'invalid request');continue;}
  if(q.id===undefined)continue; // notifications have no response
  try{
    if(q.method==='initialize')response(q.id,{protocolVersion:knownVersions.includes(q.params?.protocolVersion)?q.params.protocolVersion:'2025-06-18',capabilities:{tools:{listChanged:false}},serverInfo:{name:'boardproof',version:VERSION}});
    else if(q.method==='ping')response(q.id,{});
    else if(q.method==='tools/list')response(q.id,{tools:[tool]});
    else if(q.method==='tools/call') {
      if(q.params?.name!==tool.name){error(q.id,-32602,'unknown tool');continue;}
      try{const a=q.params.arguments;if(!a||typeof a.baseline!=='string'||typeof a.candidate!=='string'||Object.keys(a).some(k=>!['baseline','candidate','policy'].includes(k))||a.policy!==undefined&&typeof a.policy!=='string')throw new Error('invalid tool arguments');
        const policy=a.policy?JSON.parse(fs.readFileSync(confined(root,a.policy),'utf8').replace(/^\uFEFF/,'')):{};
        const report=compare(readProject(confined(root,a.baseline)),readProject(confined(root,a.candidate)),policy);
        response(q.id,{content:[{type:'text',text:JSON.stringify(report,null,2)}],isError:false});
      }catch(e){response(q.id,{content:[{type:'text',text:e.message}],isError:true});}
    }else error(q.id,-32601,'method not found');
  }catch(e){error(q.id,-32603,e.message);}
}
