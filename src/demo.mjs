import {parseRecord} from './core.mjs';
export const realPolicy={locked:[{file:'pcb/PCB1.epcb2',type:'COMPONENT',id:'a0ee7cd54d8e3d86',document:'PCB:b23a583ed3fbe1b6'}],allow:[]};
/** Controlled mutations for regression; not native-editor actions or recommended engineering edits. */
export function mutateBlink(original,kind='locked') {
  const candidate={...original};const file='pcb/PCB1.epcb2';let hits=0,doc='';
  const id=kind==='locked'?'a0ee7cd54d8e3d86':'5d3cbdb8d4b54f4b';
  candidate[file]=original[file].split(/\r?\n/).map(line=>{
    if(!line.trim())return line;
    const r=parseRecord(line);if(r.type==='DOCHEAD')doc=r.data.payload.uuid;
    if(doc!=='b23a583ed3fbe1b6'||r.id!==id)return line;
    const data={...r.data.payload};if(kind==='locked')data.x+=50;else data.width+=2;hits++;
    return line.slice(0,line.indexOf('||')+2)+JSON.stringify(data)+'|';
  }).join('\n');if(hits!==1)throw new Error('unexpected upstream fixture identity count '+hits);return candidate;
}
