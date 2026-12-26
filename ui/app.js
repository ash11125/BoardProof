const $=id=>document.getElementById(id);let baseline,candidate,report,filter='ALL';let readEpoch={base:0,next:0}; const custom={base:null,next:null}, pending=new Set();
const labels={BLOCK:'阻断',REVIEW:'待复核',PASS:'放行'};
const describe={BLOCK:'存在锁定约束或解析问题，必须处理后重新核验。',REVIEW:'发现工程变更，需要人工确认并执行适用的原生检查。',PASS:'未发现阻断或待复核的静态变更；不代表可制造。'};
function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
function notice(text,error=false){$('notice').textContent=text;$('notice').classList.toggle('error',error);}
function refresh(){
  if(!report)return; const r=report;
  $('gate').dataset.status=r.status;$('gateText').textContent=labels[r.status]+' · '+r.status;$('gateIcon').textContent=r.status==='PASS'?'✓':r.status==='REVIEW'?'?':'!';$('gateReason').textContent=describe[r.status];
  $('blocks').textContent=r.counts.BLOCK;$('reviews').textContent=r.counts.REVIEW;$('passes').textContent=r.counts.PASS;$('records').textContent=r.stats.baselineRecords.toLocaleString();$('changeCount').textContent=`${r.changes.length} 项语义变更 · ${r.issues.length} 个问题`;
  $('json').disabled=false;$('md').disabled=false;render();
}
function render(){const container=$('evidence');container.replaceChildren();if(!report)return;
  const q=$('search').value.trim().toLowerCase(),match=x=>!q||JSON.stringify(x).toLowerCase().includes(q);
  if(filter==='ALL'||filter==='BLOCK')for(const x of report.issues.filter(match)) { const row=el('div','error-row');row.append(el('div','badge BLOCK','BLOCK'),el('p','filetitle',`${x.side} · ${x.file}:${x.line??'—'}`),el('p','',x.reason));container.append(row);}
  const changes=report.changes.filter(c=>(filter==='ALL'||filter===c.severity)&&match(c));
  for(const [i,c] of changes.entries()){const d=el('details','change');d.open=i===0;const s=el('summary');const meta=el('div');meta.append(el('div','filetitle',`${c.file} · ${c.type} / ${c.id??'匿名'}`),el('div','sub',`${c.document??'工程级'} · ${c.action} · ${c.beforeLine??'—'} → ${c.afterLine??'—'} 行`));s.append(el('span','badge '+c.severity,c.severity),meta,el('span','arrow','⌄'));d.append(s);const detail=el('div','detail');detail.append(el('div','evidence',c.rule+' · '+c.reason));
    for(const f of c.fields){const box=el('div','field'),diff=el('div','diff'),before=el('div'),after=el('div');box.append(el('div','fieldname',f.path));before.append(el('span','','基线'),el('pre','',f.beforePresent?JSON.stringify(f.before,null,2):'（不存在）'));after.append(el('span','','候选'),el('pre','',f.afterPresent?JSON.stringify(f.after,null,2):'（不存在）'));if(f.path==='/payload/width')drawTrace(c,before,after);diff.append(before,after);box.append(diff);detail.append(box);}if(c.netNames?.length)detail.append(el("div","subnet","相关网络　"+c.netNames.join(" · ")));if(c.relatedCount){detail.append(el('div','evidence',`一跳关联证据：${c.relatedCount} 条（非连通性证明，最多展示 20 条）`));for(const r of c.related)detail.append(el('p','sub',`${r.relation} · ${r.type} / ${r.id??'匿名'} · ${r.side} 第 ${r.line} 行`));}d.append(detail);container.append(d);}
  if(!container.children.length)container.append(el('div','empty',report.changes.length||report.issues.length?'没有符合当前筛选条件的证据。':'✓ 未发现语义变更。'));
  if(filter==='ALL'&&(report.ignored.baseline.length||report.ignored.candidate.length)){const ignored=el('details','change');ignored.append(el('summary','',`未纳入分析的文件（基线 ${report.ignored.baseline.length} / 候选 ${report.ignored.candidate.length}）`),el('pre','detail',JSON.stringify(report.ignored,null,2)));container.append(ignored);}
}
// Draw only matching LINE records in this document and layer, on one shared scale.
const traceCache=new WeakMap();
function traces(project,file,doc){
  if(!traceCache.has(project))traceCache.set(project,new Map());
  const cache=traceCache.get(project);
  if(!cache.has(file)){
    const groups=new Map();
    for(const r of scan({[file]:project[file]}).records.get(file)?.values()??[]){
      if(r.type!=='LINE')continue;
      const p=r.data.payload;
      if(!p||![p.startX,p.startY,p.endX,p.endY,p.width].every(Number.isFinite)||p.width<=0)continue;
      if(!groups.has(r.document))groups.set(r.document,new Map());
      groups.get(r.document).set(r.id,p);
    }
    cache.set(file,groups);
  }
  return cache.get(file).get(doc);
}
function drawTrace(c,before,after){
  if(c.type!=='LINE'||!c.id||!c.document?.startsWith('PCB:'))return;
  const rows=[baseline,candidate].map(project=>{
    const map=traces(project,c.file,c.document),line=map?.get(c.id);
    if(!line)return [];
    const nearby=(c.related||[]).filter(r=>r.type==='LINE').map(r=>map.get(r.id))
      .filter(p=>p&&line.netName&&p.netName===line.netName&&p.layerId===line.layerId);
    return [...nearby,line];
  });
  if(rows.some(group=>!group.length))return;
  const all=rows.flat(), xs=all.flatMap(l=>[l.startX,l.endX]),ys=all.flatMap(l=>[-l.startY,-l.endY]);
  const margin=Math.max(...all.map(l=>l.width))*1.2;
  const x=Math.min(...xs)-margin,y=Math.min(...ys)-margin;
  const w=Math.max(...xs)-x+margin,h=Math.max(...ys)-y+margin;
  if(![w,h,x,y].every(Number.isFinite)||w<=0||h<=0)return;
  rows.forEach((lines,i)=>{
    const paths=lines.map((p,j)=>{
      const color=j<lines.length-1?'#5d7292':i?'#78ddc0':'#ff9393';
      return '<line x1="'+p.startX+'" y1="'+(-p.startY)+'" x2="'+p.endX+'" y2="'+(-p.endY)+'" stroke="'+color+'" stroke-width="'+p.width+'" stroke-linecap="round"/>';
    });
    const img=el('img','trace');
    img.alt=(i?'候选':'基线')+'直线段示意，彩色为修改段，灰色为关联线段。';
    img.title=img.alt+'同一比例，仅展示已识别的同层线段。';
    img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+[x,y,w,h].join(' ')+'">'+paths.join('')+'</svg>');
    (i?after:before).append(img);
  });
}

function resetFilter(){
  filter='ALL';
  $('search').value='';
  document.querySelectorAll('.tab').forEach(b=>b.classList.toggle('active',b.dataset.filter==='ALL'));
}
function invalidate(title,reason,error=false){
  report=null;
  $('json').disabled=$('md').disabled=$('savePolicy').disabled=true;
  $('gate').dataset.status=error?'BLOCK':'PENDING';
  $('gateText').textContent=title;
  $('gateIcon').textContent=error?'!':'…';
  $('gateReason').textContent=reason;
  for(const id of ['blocks','reviews','passes','records','changeCount'])$(id).textContent='—';
  $('evidence').replaceChildren(el('div','empty',reason));
  notice(reason,error);
}
function run(){
  if(pending.size)return;
  if(!baseline||!candidate)return invalidate('等待选择工程','请依次选择基线和候选工程目录。');
  try{
    const policy=JSON.parse($('policy').value.trim()||'{}');
    report=compare(baseline,candidate,policy);
    refresh();
    $('savePolicy').disabled=false;
    notice('审计完成。导出包含未筛选的完整结果。');
  }catch(e){
    invalidate('无法审计',e.message,true);
  }
}
function selectRule(id){
  for(const name of ['review','lock','approve'])$(name).setAttribute('aria-pressed',String(name===id));
  if(!id)return;
  $('policy').value=JSON.stringify(id==='review'?{}:DEMO.saved[id],null,2);
  resetFilter();run();
}
function nativePanel(enabled){
  $('quick').hidden=$('nativeInfo').hidden=!enabled;
  $('nativeInfo').open=false;
  if(!enabled)return;
  const {checks,doctor,sameNetlist}=DEMO.saved;
  const counts=checks.map(c=>c.drc.drc.reduce((sum,group)=>sum+group.count,0));
  $('nativeHeadline').textContent='原生检查记录　PCB 网表'+(sameNetlist?'相同':'变化')+'　·　DRC '+counts.join(' → ')+' 项　·　格式错误 '+checks.map(c=>c.format.error).join(' → ')+' 项';
  const content=$('nativeDetail');
  content.replaceChildren(el('p','','JLCEDA Pro '+doctor.bridgeVersion+' · 随包快照的历史检查记录，未启动本机 EDA。'));
  checks.forEach(({drc,format},i)=>{
    const problems=drc.drc.map(g=>g.name+' × '+g.count).join('，');
    content.append(el('p','',(i?'候选':'基线')+'　'+drc.net+' 线宽 '+drc.width+'　·　'+(problems||'未报告 DRC 问题')+'　·　PCB 格式错误 '+format.error+' 项'));
  });
  content.append(el('p','','板上网表跨版本比较与原理图一致性检查分开进行。请查看 validation 中的原生记录。'));
}
function showCustom(){
  $('preset').value='custom';
  nativePanel(false);
  $('caseLabel').textContent='本地工程';
  baseline=custom.base?.data;candidate=custom.next?.data;
  for(const key of ['base','next']){
    const item=custom[key];
    $(key+'Label').textContent=pending.has(key)?'正在读取…':item?item.name+' · '+Object.keys(item.data).length+' 个文件':'请选择目录';
  }
}
function preset(){
  for(const key of ['base','next']){
    readEpoch[key]++;
    $(key).value='';
  }
  pending.clear();$('compare').disabled=false;
  const p=$('preset').value;
  resetFilter();nativePanel(p==='native');
  if(p==='custom'){
    showCustom();$('policy').value='{}';run();return;
  }
  if(p==='native'){
    baseline=DEMO.saved.before;candidate=DEMO.saved.after;
    $('baseLabel').textContent='blink · before · 线宽 10';
    $('nextLabel').textContent='blink · after · 线宽 12';
    $('caseLabel').textContent='EDA 实机快照';
    selectRule('review');return;
  }
  if(p.startsWith('real-')){
    baseline=DEMO.real;candidate=mutateBlink(baseline,p==='real-lock'?'locked':'trace');
    $('policy').value=JSON.stringify(REAL_POLICY,null,2);
    $('baseLabel').textContent='官方历史 blink 示例';
    $('nextLabel').textContent=p==='real-lock'?'受控变更 · 锁定部件 X +50':'受控变更 · 走线宽度 +2';
    $('caseLabel').textContent='官方样例 · 受控变更';
  }else{
    baseline=DEMO.baseline;candidate=DEMO[p];$('policy').value=JSON.stringify(DEMO.policy,null,2);
    $('baseLabel').textContent='模拟测试基线';
    $('nextLabel').textContent=$('preset').selectedOptions[0].textContent;
    $('caseLabel').textContent='合成格式测试案例';
  }
  run();
}
for(const id of ['lock','approve','review'])$(id).addEventListener('click',()=>selectRule(id));
$('policy').addEventListener('input',()=>{
  selectRule(null);
  invalidate('待重新审计','规则已修改，请重新运行审计后再导出。');
});
$('savePolicy').addEventListener('click',()=>{
  if(report)download('boardproof-policy.json',JSON.stringify(JSON.parse($('policy').value.trim()||'{}'),null,2),'application/json');
});

async function readFiles(input){const out=Object.create(null);let total=0;const list=[...input.files];if(!list.length)throw new Error('未选择文件');if(list.length>3000)throw new Error('文件数量超出 3000');for(const f of list){const parts=f.webkitRelativePath.split('/');if(parts.length<2)throw new Error('请选择工程目录，而不是单个文件');const name=parts.slice(1).join('/');if(name.split('/').some(p=>['.git','node_modules'].includes(p)))continue;if(supported(name)){total+=f.size;if(f.size>15_000_000||total>100_000_000)throw new Error('项目文本超过大小限制');out[name]=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer());}else out[name]=null;}return out;}
for(const side of ['base','next'])$(side).addEventListener('change',async(e)=>{
  const ticket=++readEpoch[side];
  const input=e.target;
  const name=input.files[0]?.webkitRelativePath.split('/')[0];
  if($('preset').value!=='custom')$('policy').value='{}';
  resetFilter();
  pending.add(side);custom[side]=null;
  showCustom();$('compare').disabled=true;
  invalidate('正在读取','等待本地目录读取完成。');
  let failure;
  try{
    const data=await readFiles(input);
    if(readEpoch[side]===ticket)custom[side]={name,data};
  }catch(err){failure=err;}
  if(readEpoch[side]!==ticket)return;
  pending.delete(side);showCustom();
  $('compare').disabled=pending.size>0;
  if(failure){
    input.value='';
    invalidate('目录读取失败',failure.message,true);
  }else if(!pending.size)run();
});

$('preset').addEventListener('change',preset);$('compare').addEventListener('click',run);$('search').addEventListener('input',render);$('tabs').addEventListener('click',e=>{const b=e.target.closest('[data-filter]');if(!b)return;filter=b.dataset.filter;document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x===b));render();});
function download(name,content,type){if(!report)return;const url=URL.createObjectURL(new Blob([content],{type}));const link=el('a');link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
$('json').addEventListener('click',()=>download('boardproof-report.json',JSON.stringify(report,null,2),'application/json'));$('md').addEventListener('click',()=>download('boardproof-report.md',markdown(report),'text/markdown;charset=utf-8'));preset();
