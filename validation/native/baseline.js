const uuid="b23a583ed3fbe1b6",id="5d3cbdb8d4b54f4b",ec=eda.dmt_EditorControl,L=eda.pcb_PrimitiveLine;
 const tab=await ec.openDocument(uuid);
 if(!tab||!await ec.waitForDocumentReady(tab,15000)||(await eda.dmt_Pcb.getCurrentPcbInfo())?.uuid!==uuid)throw Error("PCB not ready");
const line=await L.get(id);
if(line?.getState_Net()!=="SIG")throw Error("wrong net");

if(line.getState_LineWidth()!==10)throw Error("wrong baseline");
const target=10;
await L.modify(id,{lineWidth:11});
await L.modify(id,{lineWidth:target});
const saved=await eda.pcb_Document.save();
const width=(await L.get(id)).getState_LineWidth();
if(!saved||width!==target)throw Error("failed to save");
 const drc=await eda.pcb_Drc.check(true,false,true);
const f=await eda.pcb_ManufactureData.getNetlistFile("blink");
if(!f?.size||!Array.isArray(drc))throw Error("missing evidence");
return {uuid,id,saved,width,net:line.getState_Net(),drc,filename:f.name,netlist:await f.text()}

