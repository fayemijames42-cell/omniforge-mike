// Real host inference acceptance; synthetic inputs only, no paid or cloud API.
import {createServer} from 'node:http';
import {randomBytes} from 'node:crypto';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createWebHandler} from '../server/web-runtime.mjs';
import '../src/context.js';
const model=process.env.OMNIFORGE_WEB_MODEL;
if(!model)throw Error('Set an installed, approved host model.');
const origin='https://integration.invalid',password=randomBytes(32).toString('hex');
const authorization='Basic '+Buffer.from('michelle:'+password).toString('base64');
const server=createServer(createWebHandler({origin,password,model,context:4096}));
await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
const base='http://127.0.0.1:'+server.address().port;
const history=[], report={model,mode:'real local host inference',turns:[]};
try{
 const ready=await fetch(base+'/api/health',{headers:{authorization},signal:AbortSignal.timeout(10000)});
 const health=await ready.json();assert.ok(ready.ok&&health.modelReady);
 assert.equal((await fetch(base+'/api/health')).status,401);
 const fixtures=[
 ['Which gas do humans need to breathe? Reply with its name.','oxygen'],
 ['Remember this fictional project name: Maple Kites. Reply with the name only.','maple kites'],
 ['What is its name? Reply with the name only.','maple kites'],
 ['Change its name to Cedar Kites. Reply with the new name only.','cedar kites'],
 ['What is the current project name? Reply with the name only.','cedar kites'],
 ];
 for(const [message,expected] of fixtures){
  const started=performance.now();
  const response=await fetch(base+'/api/chat',{method:'POST',headers:{authorization,origin,'content-type':'application/json'},body:JSON.stringify({message,history:globalThis.OMNI_CONTEXT.selectWebHistory(history,message),reasoningMode:'quick'}),signal:AbortSignal.timeout(120000)});
  const data=await response.json();
  const received=response.ok&&data.live===true&&data.provider==='host-ollama'&&data.model===model&&typeof data.reply==='string'&&!!data.reply.trim();
  const pass=received&&data.reply.trim().toLowerCase().replace(/[.!?]+$/,'')===expected;
  const item={message,expected,status:response.status,provider:data.provider||null,reply:received?data.reply:null,elapsedMs:Math.round(performance.now()-started),received,pass};
  report.turns.push(item);console.log(JSON.stringify(item));
  assert.ok(received,'Actual inference response required.');
  history.push({role:'user',content:message},{role:'assistant',content:data.reply});
 }
 assert.ok(report.turns.every(t=>t.pass),'Real model failed one or more narrow answer checks. Inspect recorded replies.');
}finally{
 report.completed=report.turns.length===5;
 report.exactPassed=report.turns.filter(t=>t.pass).length;
 await writeFile('web-host-smoke-result.json',JSON.stringify(report,null,2)+'\n');
 await new Promise(resolve=>server.close(resolve));
}
