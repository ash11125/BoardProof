import fs from 'node:fs';import {readProject} from '../src/fs.mjs';import {realPolicy} from '../src/demo.mjs';
const text=p=>fs.readFileSync(p,'utf8');const escapeScript=s=>s.replace(/<\/script/gi,'<\\/script');
const core=text('src/core.mjs').replace(/^export /gm,'');
const demo=text('src/demo.mjs').replace(/^import .*\n/gm,'').replace(/^export /gm,'');
const cases={real:readProject('examples/upstream-blink'),policy:JSON.parse(text('examples/policy.json'))};
for(const name of ['baseline','noise-only','approved-value','malformed'])cases[name]=readProject('examples/'+name);
const html=text('ui/template.html').replace('/*__CORE__*/',()=>escapeScript(core)).replace('/*__DATA__*/',()=>escapeScript(`const DEMO=${JSON.stringify(cases)}; const REAL_POLICY=${JSON.stringify(realPolicy)};\n${demo}`)).replace('/*__APP__*/',()=>escapeScript(text('ui/app.js')));
fs.writeFileSync('BoardProof.html',html);console.log('Built BoardProof.html, '+Buffer.byteLength(html)+' bytes');
