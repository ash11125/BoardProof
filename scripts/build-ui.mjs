import fs from 'node:fs';import {readProject} from '../src/fs.mjs';import {realPolicy} from '../src/demo.mjs';
import {VERSION,compare} from '../src/core.mjs';
const text=p=>fs.readFileSync(p,'utf8');const escapeScript=s=>s.replace(/<\/script/gi,'<\\/script');
const core=text('src/core.mjs').replace(/^export /gm,'');
const demo=text('src/demo.mjs').replace(/^import .*\n/gm,'').replace(/^export /gm,'');
const get=name=>JSON.parse(text('validation/'+name+'.json'));
const saved={before:readProject('validation/before'),after:readProject('validation/after'),
  lock:get('lock'),approve:get('allow-width'),doctor:get('doctor'),
  checks:['before','after'].map(s=>({drc:get(s+'-drc'),format:get(s+'-format').summary})),
  sameNetlist:text('validation/before.enet')===text('validation/after.enet')};
const line=compare(saved.before,saved.after,saved.lock).changes.find(c=>c.rule==='LOCKED_CHANGED'&&c.id===saved.lock.locked[0].id);
const width=line?.fields.find(f=>f.path==='/payload/width');
if(!width||!saved.checks.every(({drc},i)=>drc.saved&&drc.id===line.id&&line.document==='PCB:'+drc.uuid&&drc.width===(i?width.after:width.before)&&line.netNames.includes(drc.net)))throw Error('Native evidence mismatch');
const cases={saved,real:readProject('examples/upstream-blink'),policy:JSON.parse(text('examples/policy.json'))};
for(const name of ['baseline','noise-only','approved-value','malformed'])cases[name]=readProject('examples/'+name);
const html=text('ui/template.html').replace('/*__CORE__*/',()=>escapeScript(core)).replace('/*__DATA__*/',()=>escapeScript(`const DEMO=${JSON.stringify(cases)}; const REAL_POLICY=${JSON.stringify(realPolicy)};\n${demo}`)).replace('/*__APP__*/',()=>escapeScript(text('ui/app.js')));
fs.writeFileSync('BoardProof.html',html.replace('__VERSION__',VERSION));console.log('Built BoardProof.html, '+Buffer.byteLength(html)+' bytes');
