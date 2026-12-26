// Optional: Playwright Core plus a browser installed locally. No network service needed.
import {chromium} from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

process.chdir(fileURLToPath(new URL('..',import.meta.url)));
const target=process.argv[2]||'chrome';
if(!['chrome','msedge'].includes(target))throw Error('Use chrome or msedge');
const destination=path.resolve('out','browser-'+target);
fs.mkdirSync(destination,{recursive:true});
const val=n=>path.resolve('validation',n);
const text=p=>fs.readFileSync(p,'utf8').replace(/\r\n/g,'\n');
const browser=await chromium.launch({channel:target,headless:true});
const results={target,version:browser.version(),offline:true,errors:[],requests:[],runs:[],downloads:[],layouts:[]};
try{
  const page=await browser.newPage({offline:true,acceptDownloads:true,locale:'zh-CN',viewport:{width:1280,height:810}});
  page.on('pageerror',e=>results.errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url()))results.requests.push(r.url())});
  await page.goto(pathToFileURL(path.resolve('BoardProof.html')).href);
  const el=id=>page.locator('#'+id);
  const click=id=>el(id).click();
  async function state(label,status,records){
    await page.locator('#gate[data-status="'+status+'"]').waitFor({timeout:5000});
    if(records)assert.equal(await el('records').innerText(),String(records));
    results.runs.push({label,status,records});
  }
  async function choose(key,side){
    await page.bringToFront();
    const event=page.waitForEvent('filechooser');
    await click(key);
    await (await event).setFiles(val(side),{timeout:15000});
    await el(key+'Label').filter({hasText:side}).waitFor();
  }
  async function download(key,file,reference){
    const event=page.waitForEvent('download');
    await click(key);
    const result=await event;
    const output=path.join(destination,file);
    await result.saveAs(output);
    const parse=s=>file.endsWith('.json')?JSON.parse(s):s.trim();
    assert.deepEqual(parse(text(output)),parse(text(val(reference))));
    results.downloads.push({file,reference,match:true});
  }
  await state('native','REVIEW',466);
  assert.equal(await el('reviews').innerText(),'3');
  await page.locator('.trace').first().waitFor();
  assert.equal(await page.locator('.trace').count(),2);
  await page.locator('.trace').evaluateAll(imgs=>Promise.all(imgs.map(img=>img.decode())));
  await page.screenshot({path:path.join(destination,'native.png')});
  await click('nativeHeadline');
  assert.match(await el('nativeDetail').innerText(),/Netlist Error/);
  await click('nativeHeadline');
  await click('lock');await state('native/lock','BLOCK',466);
  await download('savePolicy','policy.json','lock.json');
  await click('approve');await state('native/exact','REVIEW',466);
  assert.equal(await el('passes').innerText(),'1');
  assert.equal(await el('reviews').innerText(),'2');
  const rule=JSON.parse(await el('policy').inputValue());
  rule.allow[0].exact['/payload/width'].to=13;
  await el('policy').fill(JSON.stringify(rule));await state('dirty','PENDING');
  for(const key of ['json','md','savePolicy'])assert(await el(key).isDisabled());
  await click('compare');await state('native/mismatch','REVIEW',466);
  assert.match(await el('evidence').innerText(),/VALUE_MISMATCH/);
  assert.equal(await el('passes').innerText(),'0');
  for(const [preset,s,n] of [['real-lock','BLOCK',530],['real-trace','REVIEW',530],['noise-only','PASS',13],['approved-value','PASS',13],['malformed','BLOCK',13]]){
    await el('preset').selectOption(preset);await state(preset,s,n);
    assert(await el('nativeInfo').isHidden());
  }
  await choose('base','before');await state('one folder','PENDING');
  await choose('next','after');await state('custom','REVIEW',466);
  assert(await el('nativeInfo').isHidden());
  await el('search').fill('width');
  assert.equal(await page.locator('#evidence details').count(),1);
  await el('policy').fill(text(val('lock.json')));
  await state('custom/dirty','PENDING');
  await click('compare');await state('custom/lock','BLOCK',466);
  await page.locator('[data-filter="BLOCK"]').click();
  assert.equal(await page.locator('#evidence details').count(),1);
  await download('json','download.json','locked.json');
  await download('md','download.md','locked.md');
  await el('preset').selectOption('native');
  for(const [width,height] of [[1440,900],[1024,768],[390,844]]){
    await page.setViewportSize({width,height});
    const actual=await page.evaluate(()=>document.documentElement.scrollWidth);
    assert(actual<=width,'horizontal overflow at '+width);
    results.layouts.push({width,height,scrollWidth:actual});
  }
  assert.deepEqual(results.requests,[]);assert.deepEqual(results.errors,[]);
  fs.writeFileSync(path.join(destination,'browser.json'),JSON.stringify(results,null,2)+'\n');
  console.log(target,results.version,results.runs.length,'checks,',results.downloads.length,'downloads,',results.layouts.length,'viewport checks');
}finally{await browser.close()}
