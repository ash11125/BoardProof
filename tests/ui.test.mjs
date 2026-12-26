import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';import path from 'node:path';import {fileURLToPath} from 'node:url';
// Browser-independent DOM contract smoke test; it does not claim to test real browser rendering or file picker UX.
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
class Element{constructor(){this.children=[];this.dataset={};this.handlers={};this.classList={toggle(){}};this.value='';this.textContent='';this.selectedOptions=[{textContent:'case'}];}append(...x){this.children.push(...x);}replaceChildren(...x){this.children=x;}addEventListener(n,f){this.handlers[n]=f;}closest(){return this;}}
Element.prototype.setAttribute=function(name,value){this[name]=value;};
function boot(preset='native'){
  const html=fs.readFileSync(path.join(root,'BoardProof.html'),'utf8'),scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x=>x[1]);assert.equal(scripts.length,3);
  const nodes=new Map(),get=id=>{if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id);};get('preset').value=preset;
  const tabs=['ALL','BLOCK','REVIEW','PASS'].map(filter=>Object.assign(new Element(),{dataset:{filter}}));
  const ctx=vm.createContext({document:{getElementById:get,createElement:()=>new Element(),querySelectorAll:()=>tabs,body:new Element()},console,TextDecoder,Blob,URL,setTimeout});
  for(const script of scripts)vm.runInContext(script,ctx,{timeout:10000});
  return get;
}
test('offline HTML loads the real project demo, changes cases, and handles invalid policy',()=>{
  const get=boot('real-lock');
  assert.equal(get('gate').dataset.status,'BLOCK');assert.equal(get('records').textContent,'530');assert.equal(get('blocks').textContent,1);assert.equal(get('evidence').children.length,1);
  get('preset').value='real-trace';get('preset').handlers.change();assert.equal(get('gate').dataset.status,'REVIEW');assert.equal(get('reviews').textContent,1);
  get('preset').value='noise-only';get('preset').handlers.change();assert.equal(get('gate').dataset.status,'PASS');assert.equal(get('blocks').textContent,0);
  get('policy').value='{broken';get('compare').handlers.click();assert.equal(get('json').disabled,true);assert.equal(get('gateText').textContent,'无法审计');
});
test('native quick rules use the same two snapshots, including save metadata',()=>{
  const get=boot();
  assert.equal(get('records').textContent,'466');
  assert.equal(get('reviews').textContent,3);
  assert.match(get('nativeHeadline').textContent,/DRC 2 → 2/);
  get('lock').handlers.click();
  assert.equal(get('blocks').textContent,1);
  get('approve').handlers.click();
  assert.equal(get('passes').textContent,1);
  assert.equal(get('reviews').textContent,2);
  assert.equal(get('gate').dataset.status,'REVIEW');
});
test('any rule edit invalidates previous PASS and disables every export until rerun',()=>{
  const get=boot('approved-value');
  assert.equal(get('gate').dataset.status,'PASS');
  get('policy').value='{}';get('policy').handlers.input();
  assert.equal(get('gate').dataset.status,'PENDING');
  for(const k of ['json','md','savePolicy'])assert.equal(get(k).disabled,true);
  get('compare').handlers.click();
  assert.equal(get('gate').dataset.status,'REVIEW');
  for(const k of ['json','md','savePolicy'])assert.equal(get(k).disabled,false);
});
function choose(get,side,folder,delay){
  const files=['Demo.eprj3','pcb/Main.epcb2','sch/Main/Power.esch2'].map(name=>({
    webkitRelativePath:folder+'/'+name,size:200,
    async arrayBuffer(){await delay;return fs.readFileSync(path.join(root,'examples',folder,name));}
  }));
  return get(side).handlers.change({target:{files}});
}
test('concurrent input reads stay separate and stale reads cannot replace new data',async()=>{
  const get=boot();
  let release;
  const waiting=new Promise(r=>release=r);
  const old=choose(get,'base','malformed',waiting);
  assert.equal(get('json').disabled,true);
  await choose(get,'next','noise-only');
  assert.equal(get('compare').disabled,true);
  await choose(get,'base','baseline');
  assert.equal(get('gate').dataset.status,'PASS');
  release();await old;
  assert.equal(get('gate').dataset.status,'PASS');
  assert.equal(get('nativeInfo').hidden,true);
});
test('unreadable files never leave the previous report exportable',async()=>{
  const get=boot('noise-only');
  await get('next').handlers.change({target:{files:[{webkitRelativePath:'bad/x.eprj3',size:1,arrayBuffer:async()=>new Uint8Array([255])}]}});
  assert.equal(get('gateText').textContent,'目录读取失败');
  assert.equal(get('json').disabled,true);
  get('compare').handlers.click();
  assert.equal(get('md').disabled,true);
});
