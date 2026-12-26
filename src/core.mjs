/** Pure, synchronous comparison engine. Inputs are maps of project-relative paths to text. */
export const VERSION = '0.2.0';
const SOURCE = /\.(esch2|epcb2|epan2)$/i;
const CONFIG = /\.(eprj3|ecfg|evar|edev|esym|efoo|json)$/i;
export const supported = p => SOURCE.test(p) || CONFIG.test(p);
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const obj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
export function stable(v) {
  if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  if (obj(v)) return '{' + Object.keys(v).sort().map(k => JSON.stringify(k)+':'+stable(v[k])).join(',') + '}';
  return JSON.stringify(v);
}
// Read a balanced JSON object without splitting delimiters occurring in quoted text.
function jsonEnd(s, start = 0) {
  if (!'{['.includes(s[start] || '')) throw new Error('expected JSON object or array');
  const stack=[]; let inString=false, escaped=false;
  for (let i=start;i<s.length;i++) {
    const c=s[i];
    if (inString) { if (escaped) escaped=false; else if(c==='\\') escaped=true; else if(c==='"') inString=false; continue; }
    if(c==='"') { inString=true; continue; }
    if(c==='{'||c==='[') stack.push(c);
    if(c==='}'||c===']') {
      const opening=stack.pop(); if((c==='}'&&opening!=='{')||(c===']'&&opening!=='[')) throw new Error('mismatched JSON bracket');
      if(!stack.length) return i+1;
    }
  }
  throw new Error('unterminated JSON');
}
export function parseRecord(line) {
  const s=line.trim(); const end=jsonEnd(s); const header=JSON.parse(s.slice(0,end));
  if(!obj(header)||typeof header.type!=='string'||!header.type) throw new Error('record has no type');
  const rest=s.slice(end).trim(); let payload=null;
  if(rest) {
    if(!rest.startsWith('||')) throw new Error('expected || before record payload');
    const tail=rest.slice(2).trim();
    if(tail!==''&&tail!=='|') {const stop=jsonEnd(tail); payload=JSON.parse(tail.slice(0,stop));
      if(!['','|'].includes(tail.slice(stop).trim())) throw new Error('unexpected characters after payload');}
  }
  const {ticket, ...cleanHeader}=header; // editor bookkeeping only, never strip inner data
  return {type:header.type, id:header.id==null?null:String(header.id), data:{header:cleanHeader,payload}};
}
function problem(file,line,reason) {return {file,line,reason};}
function put(list, key, record, errors, file) {
  if(list.has(key)) errors.push(problem(file,record.line,`duplicate record identity: ${key}`));
  else list.set(key,record);
}
function safePath(p) {return typeof p==='string'&&p.length>0&&!p.startsWith('/')&&!p.includes('\\')&&!p.includes(':')&&!p.split('/').some(s=>s==='..'||s==='.'||s==='');}
export function scan(files) {
  const records=new Map(), issues=[], ignored=[];
  const names=Object.keys(files).sort();
  const indexes=names.filter(p=>/^[^/]+\.eprj3$/i.test(p));
  if(indexes.length!==1) issues.push(problem('(project)',null,`expected exactly one root .eprj3 index; found ${indexes.length}`));
  if(names.length>3000) issues.push(problem('(project)',null,'more than 3000 files is unsupported'));
  for(const file of names) {
    if(!safePath(file)) {issues.push(problem(file,null,'unsafe project path')); continue;}
    if(!supported(file)) {ignored.push(file); continue;}
    const content=files[file];
    if(typeof content!=='string'||content.length>15_000_000) {issues.push(problem(file,null,'not text or exceeds 15 MB character limit'));continue;}
    const s=content.replace(/^\uFEFF/,''); const list=new Map(); records.set(file,list);
    if(!SOURCE.test(file)) {
      try { const value=JSON.parse(s); if(!obj(value)&&!Array.isArray(value)) throw new Error('configuration must contain object/array');
        put(list,'JSON:@file',{type:'JSON',id:'@file',line:1,data:value},issues,file); continue;
      } catch(e) { if(/\.eprj3$/i.test(file)) {issues.push(problem(file,1,`invalid project index: ${e.message}`)); continue;} }
    }
    const anonymous=new Map(), documents=new Set(); let heads=0, document=null;
    if(/\.evar$/i.test(file)&&!s.trim())continue; // official empty assembly-variant container
    for(const [i,line] of s.split(/\r?\n/).entries()) {
      if(!line.trim()) continue;
      try { const r=parseRecord(line); r.line=i+1;
        if(r.type==='DOCHEAD') {
          heads++; const p=r.data.payload;
          if(!obj(p)||typeof p.docType!=='string')throw new Error('DOCHEAD lacks docType');
          document=p.docType+':'+(p.uuid??'@single');
          if(documents.has(document))throw new Error('duplicate document '+document);
          documents.add(document);
          anonymous.clear();
        } else if(document===null)throw new Error('record before DOCHEAD');
        r.document=document;
        let key;
        if(r.id!==null) key=`${r.type}:${r.id}`;
        else if(r.type==='DOCHEAD'||r.type==='META') key=`${r.type}:@singleton`;
        else { const fingerprint=`${r.type}:@anonymous:${stable(r.data)}`; const n=(anonymous.get(fingerprint)||0)+1; anonymous.set(fingerprint,n); key=fingerprint+':'+n; }
        put(list,JSON.stringify([document,r.type,key]),r,issues,file);
      } catch(e) {issues.push(problem(file,i+1,e.message));}
    }
    if(SOURCE.test(file)&&heads===0) issues.push(problem(file,null,'missing DOCHEAD'));
    if(!list.size) issues.push(problem(file,null,'no readable records'));
  }
  if(!names.some(p=>SOURCE.test(p))) issues.push(problem('(project)',null,'no supported schematic, PCB, or panel source file'));
  return {records,issues,ignored};
}
const escPointer=s=>String(s).replaceAll('~','~0').replaceAll('/','~1');
function fields(a,b,p='') {
  if(stable(a)===stable(b)) return [];
  if(obj(a)&&obj(b)) return [...new Set([...Object.keys(a),...Object.keys(b)])].sort().flatMap(k=>fields(own(a,k)?a[k]:undefined,own(b,k)?b[k]:undefined,p+'/'+escPointer(k)));
  return [{path:p||'/',before:a===undefined?null:a,after:b===undefined?null:b,beforePresent:a!==undefined,afterPresent:b!==undefined}];
}
function ruleMatch(rule,c) {return rule.file===c.file&&rule.id===c.id&&(!rule.type||rule.type===c.type)&&(!rule.document||rule.document===c.document);}
export function validatePolicy(policy={}) {
  if(!obj(policy)) throw new Error('policy must be an object');
  for(const k of Object.keys(policy)) if(!['locked','allow'].includes(k)) throw new Error('unknown policy field '+k);
  for(const k of ['locked','allow']) {
    if(policy[k]===undefined)continue;
    if(!Array.isArray(policy[k]))throw new Error(`${k} must be an array`);
    for(const r of policy[k]) {
      if(!obj(r)||!safePath(r.file)||typeof r.id!=='string'||!r.id||r.type!==undefined&&typeof r.type!=='string') throw new Error(`invalid ${k} rule`);
      if(r.document!==undefined&&(typeof r.document!=='string'||!r.document.trim()))throw new Error('document must be a nonempty string');
      if(r.type!==undefined&&!r.type.trim())throw new Error('type must be a nonempty string');
      if(Object.keys(r).some(f=>!['file','id','type','document',...(k==='allow'?['fields','exact']:[])].includes(f))) throw new Error(`unknown field in ${k} rule`);
      if(k==='allow'){
        if(!Array.isArray(r.fields)||!r.fields.length||r.fields.some(f=>typeof f!=='string'||!f.startsWith('/')||/~(?![01])/.test(f))||new Set(r.fields).size!==r.fields.length)
          throw new Error('allow must specify unique JSON-pointer fields');
        if(own(r,'exact')&&(!obj(r.exact)||Object.keys(r.exact).length!==r.fields.length||r.fields.some(f=>{
          const pair=r.exact[f];
          return !own(r.exact,f)||!obj(pair)||!own(pair,'from')||!own(pair,'to')||Object.keys(pair).length!==2;
        })))throw new Error('exact requires one {from,to} pair per allowed field');
      }
    }
  }
  return {locked:policy.locked||[],allow:policy.allow||[]};
}
function locked(record,identity,policy) {
  return record?.data?.payload?.locked===true || record?.data?.header?.locked===true ||
    policy.locked.some(rule=>ruleMatch(rule,identity));
}
function approved(rule,change) {
  if(!ruleMatch(rule,change))return false;
  if(rule.exact && rule.fields.length!==change.fields.length)return false;
  return change.fields.every(f=>{
    if(!rule.fields.includes(f.path) || !f.beforePresent || !f.afterPresent)return false;
    if(!rule.exact)return true;
    const pair=rule.exact[f.path];
    return stable(pair.from)===stable(f.before) && stable(pair.to)===stable(f.after);
  });
}
function saveMetadata(c) {
  if(c.action!=='MODIFIED'||!c.fields.length)return false;
  const pattern=c.type==='DOCHEAD' ? /^\/payload\/(?:version|updateTime)$/ :
    c.type==='JSON' && /\.eprj3$/i.test(c.file) ? /^\/profile\/(?:pcbs|sheets|schematics)\/[^/]+\/(?:version|updateTime)$/ : null;
  return !!pattern&&c.fields.every(f=>pattern.test(f.path)&&f.beforePresent&&f.afterPresent);
}
function classify(change,policy,old,newer,protectedParent=false) {
  if(locked(old,change,policy)) return ['BLOCK','LOCKED_CHANGED','锁定记录被改变；必须恢复或重新定义基线。'];
  if(protectedParent) return ['BLOCK','LOCKED_CHILD_CHANGED','锁定对象的直接下属记录发生变化；禁止借由属性记录绕过锁定约束。'];
  if(change.action==='FILE_REMOVED') return ['BLOCK','DOCUMENT_REMOVED','受支持的工程文件被删除。'];
  if(change.action==='REMOVED') return ['REVIEW','RECORD_REMOVED','记录删除可能改变功能、连接或装配，需确认。'];
  if(change.action==='MODIFIED'&&change.type!=='JSON'&&old?.data?.payload!=null&&newer?.data?.payload===null)
    return ['REVIEW','PAYLOAD_REMOVED','原记录的内容已清空，需核实删除影响。'];
  if(change.id!==null&&change.action==='MODIFIED'&&policy.allow.some(r=>approved(r,change)))return ['PASS','EXPLICIT_ALLOW','变更符合显式放行规则。'];
  if(saveMetadata(change))return ['REVIEW','SAVE_METADATA','仅版本或更新时间发生变化，保留原值供复核。'];
  if(change.action==='MODIFIED'&&policy.allow.some(r=>r.exact&&ruleMatch(r,change)))return ['REVIEW','VALUE_MISMATCH','实际变更与批准的字段或前后值不符。'];
  if(change.action==='FILE_ADDED') return ['REVIEW','DOCUMENT_ADDED','新增工程文件需要复核。'];
  if(/^(COMPONENT|ATTR|WIRE|NETLABEL|PORT|PIN|PAD|VIA|LINE|TRACK|COPPER|POLYGON|REGION|RULE|BOARDOUTLINE|JSON)/i.test(change.type))return ['REVIEW','ENGINEERING_CHANGE','涉及器件、网络、几何或设置，需核对影响与原生检查。'];
  return ['REVIEW','UNCLASSIFIED_CHANGE','未知或普通图元发生变化；保守地要求人工复核。'];
}
const payload=r=>obj(r?.data?.payload)?r.data.payload:{};
function parents(r) {
  const ids=[payload(r).parentId];
  // PCB PAD_NET stores the component and pin in its encoded record ID.
  if(r?.type==='PAD_NET'&&typeof r.id==='string'){
    try {
      const item=JSON.parse(r.id);
      if(Array.isArray(item)&&item[0]==='PAD_NET'&&item.length===4)ids.push(item[1]);
    } catch { /* Other ID layouts carry no inferred parent. */ }
  }
  return ids.filter(v=>typeof v==='string'&&v.length>0||Number.isSafeInteger(v)).map(String);
}
function context(change,old,newer,oldRecords,newRecords,policy) {
  const parentIds=[...new Set([...parents(old),...parents(newer)])];
  const netNames=r=>{const p=payload(r);return [p.netName,p.net,p.padNet,...(r?.type==='NETLABEL'?[p.name]:[]),...(r?.type==='ATTR'&&p.key==='NET'?[p.value]:[])].filter(n=>typeof n==='string'&&n);};
  const nets=[...new Set([...netNames(old),...netNames(newer)])];
  const refs=new Map();let protectedParent=false;
  // A one-hop evidence index within the same document, not a connectivity solver.
  for(const [side,records] of [['baseline',oldRecords],['candidate',newRecords]])for(const r of records.values()) {
    if(r.document!==change.document||r.id===change.id&&r.type===change.type)continue;
    let relation=null;
    if(parentIds.includes(r.id)){
      relation='PARENT';
      if(side==='baseline'&&locked(r,{file:change.file,type:r.type,id:r.id,document:r.document},policy))protectedParent=true;
    } else if(change.id!==null&&parents(r).includes(change.id))relation='CHILD';
    else if(nets.some(n=>netNames(r).includes(n)))relation='SAME_NET_LABEL';
    if(relation){const key=`${relation}:${r.type}:${r.id??r.line}`;if(!refs.has(key)||side==='candidate')refs.set(key,{relation,side,type:r.type,id:r.id,line:r.line,document:r.document});}
  }
  return {protectedParent,related:[...refs.values()].slice(0,20),relatedCount:refs.size,netNames:nets};
}
export function compare(before,after,rawPolicy={}) {
  const policy=validatePolicy(rawPolicy), a=scan(before), b=scan(after), changes=[];
  const issues=[...a.issues.map(x=>({...x,side:'baseline'})),...b.issues.map(x=>({...x,side:'candidate'}))];
  for(const file of [...new Set([...a.records.keys(),...b.records.keys()])].sort()) {
    const old=a.records.get(file), newer=b.records.get(file);
    if(!old||!newer) {
      const change={file,type:'FILE',id:'@file',action:old?'FILE_REMOVED':'FILE_ADDED',beforeLine:null,afterLine:null,fields:[],recordCount:(old||newer).size};
      [change.severity,change.rule,change.reason]=classify(change,policy); changes.push(change); continue;
    }
    for(const key of [...new Set([...old.keys(),...newer.keys()])].sort()) {
      const x=old.get(key), y=newer.get(key); if(x&&y&&stable(x.data)===stable(y.data))continue;
      const r=x||y;
      const change={file,document:r.document??null,type:r.type,id:r.id??(r.type==='JSON'?'@file':null),action:!x?'ADDED':!y?'REMOVED':'MODIFIED',beforeLine:x?.line??null,afterLine:y?.line??null,fields:fields(x?.data,y?.data)};
      const ctx=context(change,x,y,old,newer,policy);change.related=ctx.related;change.relatedCount=ctx.relatedCount;change.netNames=ctx.netNames;
      [change.severity,change.rule,change.reason]=classify(change,policy,x,y,ctx.protectedParent); changes.push(change);
    }
  }
  // Rank high-impact records ahead of save bookkeeping, keeping every field.
  const rank=c=>c.severity==='BLOCK'?0:c.rule==='SAVE_METADATA'?3:c.severity==='REVIEW'?1:2;
  changes.sort((x,y)=>rank(x)-rank(y));
  // A stale lock is a policy error rather than a deceptively green gate.
  for(const lock of policy.locked) {
    const hits=[...(a.records.get(lock.file)?.values()||[])].filter(r=>r.id===lock.id&&(!lock.type||r.type===lock.type)&&(!lock.document||r.document===lock.document));
    if(hits.length!==1)issues.push({file:lock.file,line:null,side:'policy',reason:`lock ${lock.id} matches ${hits.length} baseline records`});
  }
  for(const allow of policy.allow) {
    const hits=[...(a.records.get(allow.file)?.values()||[])].filter(r=>r.id===allow.id&&(!allow.type||r.type===allow.type)&&(!allow.document||r.document===allow.document));
    if(hits.length!==1)issues.push({file:allow.file,line:null,side:'policy',reason:`allow ${allow.id} matches ${hits.length} baseline records`});
  }
  const counts={BLOCK:0,REVIEW:0,PASS:0}; for(const c of changes) counts[c.severity]++;
  counts.BLOCK+=issues.length;
  return {schemaVersion:1,engineVersion:VERSION,status:counts.BLOCK?'BLOCK':counts.REVIEW?'REVIEW':'PASS',counts,issues,changes,ignored:{baseline:a.ignored,candidate:b.ignored},stats:{baselineFiles:a.records.size,candidateFiles:b.records.size,baselineRecords:[...a.records.values()].reduce((n,m)=>n+m.size,0),candidateRecords:[...b.records.values()].reduce((n,m)=>n+m.size,0)},scope:'Static semantic comparison only. Does not run native ERC/DRC, prove electrical continuity, or authorize manufacturing.'};
}
export function markdown(report) {
  const clean=s=>String(s??'—').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('|','\\|').replaceAll('\r',' ').replaceAll('\n',' ');
  const value=v=>clean(JSON.stringify(v));
  const lines=['# BoardProof 改版审计',`门禁结论：**${report.status}**`, `阻断 ${report.counts.BLOCK} · 待复核 ${report.counts.REVIEW} · 明确放行 ${report.counts.PASS}`, '',report.scope,'','## 解析与政策问题'];
  lines.splice(3,0,'',`引擎 v${report.engineVersion} · 基线 ${report.stats.baselineRecords} 条 · 候选 ${report.stats.candidateRecords} 条`);
  if(!report.issues.length)lines.push('无');
  for(const x of report.issues)lines.push(`- ${clean(x.side)}: ${clean(x.file)}:${clean(x.line)} — ${clean(x.reason)}`);
  lines.push('','## 记录变化','| 等级 | 路径 | 类型 / ID | 操作 | 前 / 后行号 | 规则 |','|---|---|---|---|---|---|');
  for(const c of report.changes)lines.push(`| ${c.severity} | ${clean(c.file)} | ${clean(c.type)} / ${clean(c.id)} | ${c.action} | ${clean(c.beforeLine)} / ${clean(c.afterLine)} | ${c.rule} |`);
  if(!report.changes.length)lines.push('| — | 无语义变化 | — | — | — | — |');
  for(const c of report.changes){lines.push('',`### ${clean(c.file)} · ${clean(c.type)} / ${clean(c.id)}`,c.reason);if(c.document)lines.push('- 文档 · '+clean(c.document));if(c.netNames?.length)lines.push('- 相关网络 · '+c.netNames.map(clean).join('、'));for(const f of c.fields)lines.push(`- ${clean(f.path)}: ${f.beforePresent?value(f.before):'(不存在)'} → ${f.afterPresent?value(f.after):'(不存在)'}`);if(c.relatedCount)lines.push(`- One-hop related records: ${c.relatedCount} (up to 20 shown; not connectivity proof)`,...c.related.map(r=>`  - ${r.relation} · ${clean(r.type)} / ${clean(r.id)} (${r.side} line ${r.line})`));}
  lines.push('','## 未纳入范围的文件',`基线：${report.ignored.baseline.map(clean).join(', ')||'无'}`,`候选：${report.ignored.candidate.map(clean).join(', ')||'无'}`,'');
  return lines.join('\n');
}
