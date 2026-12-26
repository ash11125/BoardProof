// Synthetic format-conformance fixtures, NOT editor-ready or electrically verified boards.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../examples');
const sch='sch/Main/Power.esch2', pcb='pcb/Main.epcb2';
const record=(type,id,payload,ticket)=>JSON.stringify({type,...(id===null?{}:{id}),ticket})+'||'+JSON.stringify(payload)+'|';
const sheet=[['DOCHEAD',null,{docType:'SCH_PAGE'}],['META','META',{title:'Power'}],['COMPONENT','R1',{locked:false,x:100,y:200,rotation:0}],['ATTR','A1',{parentId:'R1',key:'Value',value:'1k'}],['ATTR','A2',{parentId:'R1',key:'Footprint',value:'R0603'}],['NETLABEL','N1',{name:'VCC',x:140,y:200}],['TEXT','T1',{text:'Review || note | literal'}]];
const board=[['DOCHEAD',null,{docType:'PCB'}],['META','META',{title:'Main'}],['COMPONENT','J1',{locked:true,x:50,y:50,rotation:0}],['VIA','V1',{x:150,y:90,net:'GND',diameter:24}],['LINE','L1',{net:'VCC',layer:1,width:10,points:[100,50,150,50]}]];
const policy={locked:[{file:pcb,id:'J1',type:'COMPONENT'}],allow:[{file:sch,id:'A1',type:'ATTR',fields:['/payload/value'],exact:{'/payload/value':{from:'1k',to:'2.2k'}}}]};
const cases=['baseline','noise-only','approved-value','locked-break','network-change','malformed'];
for(const name of cases){const base=path.join(root,name);fs.mkdirSync(path.join(base,'sch/Main'),{recursive:true});fs.mkdirSync(path.join(base,'pcb'),{recursive:true});
  const S=structuredClone(sheet),B=structuredClone(board);
  if(name==='approved-value')S[3][2].value='2.2k';
  if(name==='locked-break')B[2][2].x=80;
  if(name==='network-change'){S[5][2].name='GND';B[4][2].width=6;}
  const write=(file,arr)=>{let lines=arr.map((r,i)=>record(...r,name==='noise-only'?i+100:i+1));if(name==='noise-only')lines=[lines[0],...lines.slice(1).reverse()];if(name==='malformed'&&file===sch)lines.push('{"type":"ATTR"}||{broken|');fs.writeFileSync(path.join(base,file),lines.join('\n')+'\n');};
  // Simple JSON project index for testing the documented storage contract.
  fs.writeFileSync(path.join(base,'Demo.eprj3'),JSON.stringify({name:'Demo',description:'Synthetic semantic-diff fixture',schematic:'Power',pcb:'Main'},null,name==='noise-only'?0:2));
  write(sch,S);write(pcb,B);
}
fs.writeFileSync(path.join(root,'policy.json'),JSON.stringify(policy,null,2)+'\n');
