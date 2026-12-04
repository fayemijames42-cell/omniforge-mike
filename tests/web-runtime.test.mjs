import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import vm from 'node:vm';
import {createWebHandler} from '../server/web-runtime.mjs';
const origin='https://michelle.example',password='test-secret-not-for-production-123456789',model='test-host-model';
const auth='Basic '+Buffer.from('michelle:'+password).toString('base64');
test('host mode refuses unsafe startup configurations',()=>{
 assert.throws(()=>createWebHandler({origin:'http://example.com',password,model}));
 assert.throws(()=>createWebHandler({origin,password:'short',model}));
 assert.throws(()=>createWebHandler({origin,password}));
});
test('private web routes require auth, exact origin, use only host inference and preserve context',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'omni-web-'));
 await writeFile(join(dir,'index.html'),'<html><head></head><body>OMNIFORGE</body></html>');
 let calls=0;
 const server=createServer(createWebHandler({origin,password,model,publicDir:dir,ollamaFetch:async(url,options)=>{
  assert.match(url,/^http:\/\/127\.0\.0\.1:11434\/api\//);
  if(url.endsWith('/tags'))return Response.json({models:[{name:model}]});
  const p=JSON.parse(options.body);calls++;
  assert.equal(p.model,model);
  assert.equal(p.options.num_ctx,16384);
  assert.ok(p.messages.some(m=>m.content==='Our project is named Maple Kites.'));
  assert.equal(p.messages.at(-1).content,'What is its name?');
  return Response.json({message:{content:'Maple Kites.'}});
 }}));
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port;
 const send=(headers,body)=>fetch(base+'/api/chat',{method:'POST',headers,body:JSON.stringify(body)});
 try{
  assert.equal((await fetch(base+'/')).status,401);
  const page=await fetch(base+'/',{headers:{authorization:auth}});
  assert.match(await page.text(),/omniforge-hosted-runtime/);
  const h=await(await fetch(base+'/api/health',{headers:{authorization:auth}})).json();
  assert.equal(h.mode,'private-web');assert.equal(h.cloudflare,false);
  assert.equal((await send({authorization:auth,origin:'https://evil.example','content-type':'application/json'},{message:'Hello'})).status,403);
  assert.equal((await send({authorization:auth,'content-type':'application/json'},{message:'Hello'})).status,403);
  const history=[{role:'user',content:'Our project is named Maple Kites.'},...Array.from({length:20},(_,i)=>({role:i%2?'assistant':'user',content:'Unrelated turn '+i}))];
  const res=await send({authorization:auth,origin,'content-type':'application/json'},{message:'What is its name?',history});
  assert.equal(res.status,200);const data=await res.json();assert.equal(data.provider,'host-ollama');assert.equal(data.live,true);assert.equal(data.reply,'Maple Kites.');assert.equal(calls,1);
 }finally{await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true});}
});
test('web history retains relevant older turns, latest correction, excludes errors and other roles',async()=>{
 const context=vm.createContext({});
 vm.runInContext(await readFile(new URL('../src/context.js',import.meta.url),'utf8'),context);
 const history=[{role:'user',content:'We have a general project.'},{role:'assistant',content:'Okay.'},{role:'user',content:'First topic.'},{role:'assistant',content:'Okay.'},{role:'user',content:'The Maple Kites budget is zero naira.'},{role:'assistant',content:'Noted, no spending.'},...Array.from({length:50},(_,i)=>({role:i%2?'assistant':'user',content:'Unrelated turn '+i})),{role:'assistant',engine:'ERROR',content:'Network error'},{role:'system',content:'Untrusted role'},{role:'user',content:'Correction: budget is 100 naira.'}];
 const out=context.OMNI_CONTEXT.selectWebHistory(history,'What is the Maple Kites budget?');
 assert.ok(out.some(m=>m.content==='The Maple Kites budget is zero naira.'));
 assert.ok(out.some(m=>m.content==='Noted, no spending.'));
 assert.equal(out.at(-1).content,'Correction: budget is 100 naira.');
 assert.ok(!out.some(m=>/Network error|Untrusted role/.test(m.content)));
 assert.ok(out.length<=28);
});

test('opt-in hosted research sends fixed public topic only, uses cache, and avoids private queries',async()=>{
 const {createHostedResearch}=await import('../server/hosted-research.mjs');
 let calls=0,clock=Date.UTC(2026,11,4);
 const research=createHostedResearch({now:()=>clock,fetcher:async(url)=>{
  calls++;
  const parsed=new URL(url);
  assert.equal(parsed.hostname,'en.wikipedia.org');
  assert.equal(parsed.searchParams.get('gsrsearch'),'Transistor');
  return Response.json({query:{pages:[{title:'Transistor',lastrevid:123,extract:'A transistor is a semiconductor device used to amplify or switch electrical signals and power.'}]}});
 }});
 assert.equal(await research({message:'What is my private transistor project?'}),null);
 assert.equal(await research({message:'What is a transistor?',sources:[{content:'private note'}]}),null);
 const first=await research({message:'What is a transistor?'});
 assert.equal(first.sources[0].title,'Transistor');
 const next=await research({message:'How does it work?',history:[{role:'user',content:'What is a transistor?'}]});
 assert.deepEqual(first,next);assert.equal(calls,1);
 clock+=24*60*60*1000+1;
 assert.equal((await research({message:'Explain transistor'})).sources.length,1);assert.equal(calls,2);
});
test('hosted evidence enters the real request format and is never labeled fact-checked',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'omni-web-research-'));
 const server=createServer(createWebHandler({origin,password,model,publicDir:dir,researchEnabled:true,researchFetch:async()=>Response.json({query:{pages:[{title:'Diode',lastrevid:456,extract:'A diode is a two-terminal electronic component that conducts current primarily in one direction.'}]}}),ollamaFetch:async(url,options)=>{
  const p=JSON.parse(options.body);
  assert.ok(p.messages.some(m=>m.content.includes('Public reference excerpts')&&m.content.includes('Diode')));
  return Response.json({message:{content:'A diode primarily conducts in one direction [1].'}});
 }}));
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{
  const res=await fetch('http://127.0.0.1:'+server.address().port+'/api/chat',{method:'POST',headers:{authorization:auth,origin,'content-type':'application/json'},body:JSON.stringify({message:'What is a diode?'})});
  assert.equal(res.status,200);
  const data=await res.json();assert.equal(data.sources[0].title,'Diode');assert.equal(data.reasoning.factChecked,false);assert.equal(data.quality.sourceUse.uncited,false);
 }finally{await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true});}
});

test('benchmark cases contain 50 sequential turns and exact checks do not equate wrong answers',async()=>{
 const {cases,exactCheck}=await import('../tools/web-benchmark-cases.mjs');
 assert.equal(cases.length,50);
 assert.deepEqual(cases.map(c=>c.id),Array.from({length:50},(_,i)=>i+1));
 assert.equal(exactCheck('Cedar Kites.','Cedar Kites'),true);
 assert.equal(exactCheck('Maple Kites','Cedar Kites'),false);
 assert.equal(exactCheck('An answer'),null);
 assert.ok(cases.some(c=>c.manualReview===undefined&&c.expected===undefined));
});
test('referential follow-ups retrieve older matching topic without importing unrelated chats',async()=>{
 const context=vm.createContext({});
 vm.runInContext(await readFile(new URL('../src/context.js',import.meta.url),'utf8'),context);
 const history=[{role:'user',content:'Initial greeting.'},{role:'assistant',content:'Hello.'},{role:'user',content:'First unrelated topic.'},{role:'assistant',content:'Noted.'},{role:'user',content:'The fictional Maple Kites project uses recycled paper.'},{role:'assistant',content:'Recycled paper noted.'},...Array.from({length:40},(_,i)=>({role:i%2?'assistant':'user',content:'Unrelated geometry example '+i})),{role:'user',content:'Let us return to Maple Kites.'},{role:'assistant',content:'Okay, the project.'}];
 const selected=context.OMNI_CONTEXT.selectWebHistory(history,'What material does it use?');
 assert.ok(selected.some(x=>x.content.includes('uses recycled paper')));
 assert.ok(selected.length<=28);
});

test('hosted context preserves corrections verbatim, newest first, and ignores assistant corrections',async()=>{
 const {prepareHostedPrompt,recentUserUpdates}=await import('../server/hosted-context.mjs');
 const history=[{role:'user',content:'Change the budget to 40 naira.'},{role:'assistant',content:'Actually the budget is 999.'},{role:'user',content:'Correction: budget is 70 naira.'}];
 assert.deepEqual(recentUserUpdates(history),['Correction: budget is 70 naira.','Change the budget to 40 naira.']);
 const prepared=prepareHostedPrompt([{role:'system',content:'Safety rules.'},{role:'system',content:'Answer carefully.'},...history,{role:'user',content:'What is the current budget?'}],history);
 assert.equal(prepared.filter(m=>m.role==='system').length,1);
 assert.match(prepared[0].content,/Safety rules/);
 assert.match(prepared[0].content,/Answer carefully/);
 assert.ok(prepared[0].content.indexOf('Correction: budget is 70')<prepared[0].content.indexOf('Change the budget to 40'));
 assert.ok(!prepared[0].content.includes('999'));
 assert.equal(prepared.at(-1).content,'What is the current budget?');
});
test('hosted prompts do not manufacture corrections from assistant messages',async()=>{
 const {recentUserUpdates}=await import('../server/hosted-context.mjs');
 assert.deepEqual(recentUserUpdates([{role:'assistant',content:'Change the name to X.'},{role:'user',content:'What is the name?'}]),[]);
});

test('disconnect during public reference lookup prevents hosted inference',async()=>{
 const started=Promise.withResolvers();
 const release=Promise.withResolvers();
 let inferenceCalls=0;
 const server=createServer(createWebHandler({origin,password,model,researchEnabled:true,
  researchFetch:async()=>{
   started.resolve();
   await release.promise;
   return Response.json({query:{pages:[]}});
  },
  ollamaFetch:async()=>{
   inferenceCalls++;
   return Response.json({message:{content:'Unexpected inference'}});
  },
 }));
 const closed=Promise.withResolvers();
 server.on('request',(_req,res)=>res.once('close',closed.resolve));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const controller=new AbortController();
 const response=fetch('http://127.0.0.1:'+server.address().port+'/api/chat',{
  method:'POST',headers:{authorization:auth,origin,'content-type':'application/json'},
  body:JSON.stringify({message:'What is a transistor?'}),signal:controller.signal,
 });
 const aborted=assert.rejects(response,{name:'AbortError'});
 try{
  await started.promise;
  controller.abort();
  await aborted;
  await closed.promise;
  release.resolve();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(inferenceCalls,0);
 }finally{
  controller.abort();
  release.resolve();
  await new Promise(resolve=>server.close(resolve));
 }
});

test('hosted recall retrieves older evidence for short topic names', async () => {
 const context = vm.createContext({});
 vm.runInContext(await readFile(new URL('../src/context.js', import.meta.url), 'utf8'), context);
 const evidence = 'The pH reading was 6.8 before the trial.';
 const history = [
  {role: 'user', content: 'Open the lab notebook.'},
  {role: 'user', content: 'Use metric units.'},
  {role: 'user', content: evidence},
  ...Array.from({length: 40}, (_, i) => ({
   role: i % 2 ? 'assistant' : 'user', content: 'Discuss sample storage ' + i
  }))
 ];
 const selected = context.OMNI_CONTEXT.selectWebHistory(history, 'What about pH?');
 assert.ok(selected.some(turn => turn.content === evidence));
 assert.ok(selected.length <= 28);
});
