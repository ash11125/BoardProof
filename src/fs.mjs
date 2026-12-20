import fs from 'node:fs';
import path from 'node:path';
import {supported} from './core.mjs';

export function readProject(input) {
  let root=path.resolve(input); const stat=fs.lstatSync(root);
  if(stat.isSymbolicLink())throw new Error('project root must not be a symbolic link');
  if(stat.isFile()&&/\.eprj3$/i.test(root))root=path.dirname(root);
  else if(!stat.isDirectory())throw new Error('expected project directory or .eprj3 file');
  const files=Object.create(null); let total=0,count=0;
  function walk(dir) {
    for(const entry of fs.readdirSync(dir,{withFileTypes:true})) {
      if(['.git','node_modules'].includes(entry.name))continue;
      const absolute=path.join(dir,entry.name), relative=path.relative(root,absolute).split(path.sep).join('/');
      if(entry.isSymbolicLink())throw new Error(`symbolic link in project: ${relative}`);
      if(entry.isDirectory())walk(absolute);
      else if(entry.isFile()) {
        if(++count>3000)throw new Error('project contains more than 3000 files');
        if(!supported(relative)){files[relative]=null;continue;}
        const size=fs.statSync(absolute).size;total+=size;
        if(size>15_000_000||total>100_000_000)throw new Error('project exceeds supported text size');
        files[relative]=new TextDecoder('utf-8',{fatal:true}).decode(fs.readFileSync(absolute));
      } else throw new Error(`unsupported filesystem entry: ${relative}`);
    }
  }
  walk(root);return files;
}
export function confined(root,input) {
  const base=fs.realpathSync(root), candidate=fs.realpathSync(path.resolve(base,input));
  const rel=path.relative(base,candidate);
  if(rel==='..'||rel.startsWith(`..${path.sep}`)||path.isAbsolute(rel))throw new Error('path outside configured workspace');
  return candidate;
}
