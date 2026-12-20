import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';import path from 'node:path';import {fileURLToPath} from 'node:url';
// Browser-independent DOM contract smoke test; it does not claim to test real browser rendering or file picker UX.
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
class Element{constructor(){this.children=[];this.dataset={};this.handlers={};this.classList={toggle(){}};this.value='';this.textContent='';this.selectedOptions=[{textContent:'case'}];}append(...x){this.children.push(...x);}replaceChildren(...x){this.children=x;}addEventListener(n,f){this.handlers[n]=f;}closest(){return this;}}
test('offline HTML loads the real project demo, changes cases, and handles invalid policy',()=>{
  const html=fs.readFileSync(path.join(root,'BoardProof.html'),'utf8'),scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x=>x[1]);assert.equal(scripts.length,3);
  const nodes=new Map(),get=id=>{if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id);};get('preset').value='real-lock';
  const tabs=['ALL','BLOCK','REVIEW','PASS'].map(filter=>Object.assign(new Element(),{dataset:{filter}}));
  const ctx=vm.createContext({document:{getElementById:get,createElement:()=>new Element(),querySelectorAll:()=>tabs,body:new Element()},console,TextDecoder,Blob,URL,setTimeout});
  for(const script of scripts)vm.runInContext(script,ctx,{timeout:10000});assert.equal(get('gate').dataset.status,'BLOCK');assert.equal(get('records').textContent,'530');assert.equal(get('blocks').textContent,1);assert.equal(get('evidence').children.length,1);
  get('preset').value='real-trace';get('preset').handlers.change();assert.equal(get('gate').dataset.status,'REVIEW');assert.equal(get('reviews').textContent,1);
  get('preset').value='noise-only';get('preset').handlers.change();assert.equal(get('gate').dataset.status,'PASS');assert.equal(get('blocks').textContent,0);
  get('policy').value='{broken';get('compare').handlers.click();assert.equal(get('json').disabled,true);assert.equal(get('gateText').textContent,'无法审计');
});
