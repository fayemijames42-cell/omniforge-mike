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
