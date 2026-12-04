/* Explicit real-model acceptance, never called by routine CI. */
import {createServer} from 'node:http';
import {randomBytes} from 'node:crypto';
import {writeFile} from 'node:fs/promises';
import {setTimeout as sleep} from 'node:timers/promises';
import {createWebHandler} from '../server/web-runtime.mjs';
import {cases as baselineCases,extendedCases,exactCheck} from './web-benchmark-cases.mjs';
import '../src/context.js';
const requested=process.argv.slice(2);
if(requested.length&&(requested.length!==1||requested[0]!=='--extended'))throw Error('Usage: node tools/web-conversation-benchmark.mjs [--extended]');
const cases=requested.length?extendedCases:baselineCases;
const model=process.env.OMNIFORGE_WEB_MODEL;
if(!model)throw Error('Set OMNIFORGE_WEB_MODEL to a locally installed, approved model first.');
const origin='https://benchmark.invalid',password=randomBytes(32).toString('hex');
const authorization='Basic '+Buffer.from('michelle:'+password).toString('base64');
const server=createServer(createWebHandler({origin,password,model}));
await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
const base='http://127.0.0.1:'+server.address().port;
const report={schema:1,model,plannedTurns:cases.length,startedAt:new Date().toISOString(),mode:'real host Ollama; synthetic prompts only',turns:[]};
const history=[];
try{
 const status=await fetch(base+'/api/health',{headers:{authorization},signal:AbortSignal.timeout(10000)});
 const health=await status.json();
 if(!status.ok||!health.modelReady)throw Error('The real host model is not ready; no benchmark was run.');
 for(const item of cases){
  const selected=globalThis.OMNI_CONTEXT.selectWebHistory(history,item.message);
  const start=performance.now();
  let response,data;
  for(let attempt=0;attempt<6;attempt++){
   response=await fetch(base+'/api/chat',{method:'POST',headers:{authorization,origin,'content-type':'application/json'},body:JSON.stringify({message:item.message,history:selected,reasoningMode:'quick'}),signal:AbortSignal.timeout(120000)});
   data=await response.json();
   if(response.status!==429)break;
   if(attempt<5)await sleep(15000);
  }
  const valid=response.ok&&typeof data.reply==='string'&&(data.live===true&&data.provider==='host-ollama'&&data.model===model||data.toolOnly===true&&data.provider==='local-calculator');
  const turn={...item,elapsedMs:Math.round(performance.now()-start),status:response.status,provider:data.provider||null,reply:valid?data.reply:null,exactPass:valid?exactCheck(data.reply,item.expected):item.expected===undefined?null:false,manualReview:item.expected===undefined};
  report.turns.push(turn);
  if(valid)history.push({role:'user',content:item.message},{role:'assistant',content:data.reply});
  else history.push({role:'user',content:item.message});
  console.log('Turn '+item.id+'/'+cases.length+': '+(valid?'reply received':'failed')+'; '+(turn.exactPass===null?'manual review':turn.exactPass?'exact check passed':'exact check failed'));
  if(!valid)break;
 }
}finally{
 await new Promise(resolve=>server.close(resolve));
 report.finishedAt=new Date().toISOString();
 report.completed=report.turns.length===cases.length&&report.turns.every(t=>t.reply!==null);
 const exact=report.turns.filter(t=>t.exactPass!==null);
 report.exactChecks={passed:exact.filter(t=>t.exactPass===true).length,attempted:exact.length,total:cases.filter(c=>c.expected!==undefined).length};
 report.openEndedChecks=report.turns.filter(t=>t.manualReview).length;
 await writeFile(process.env.OMNIFORGE_BENCHMARK_OUTPUT||(requested.length?'web-benchmark-1000-result.json':'web-benchmark-result.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
 console.log(JSON.stringify({completed:report.completed,exactChecks:report.exactChecks,openEndedChecks:report.openEndedChecks}));
 if(!report.completed)process.exitCode=1;
}
