/* Private, single-owner browser runtime. HTTPS proxy required; model stays on host. */
import {createServer} from 'node:http';
import {createHash,timingSafeEqual} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createLocalHandler} from './local-runtime.mjs';

const digest=s=>createHash('sha256').update(s).digest();
const deny=(res,status,code,message,headers={})=>{
 res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff',...headers});
 res.end(JSON.stringify({code,error:message}));
};
export function createWebHandler({origin,password,model,publicDir,context=16384,ollamaFetch,researchEnabled=false,researchFetch}={}){
 let canonical;
 try{canonical=new URL(origin);}catch{throw Error('Set an explicit HTTPS origin.');}
 if(canonical.protocol!=='https:'||canonical.origin!==origin||canonical.username||canonical.password)throw Error('Use an exact HTTPS origin without a path.');
 if(typeof password!=='string'||password.length<32||/[\r\n]/.test(password))throw Error('Use an independently generated 32+ character secret.');
 if(typeof model!=='string'||!model.trim()||model.length>100)throw Error('Set the approved model installed on the host.');
 if(!Number.isInteger(context)||context<4096||context>32768)throw Error('Context must be 4096–32768.');
 const expected=digest('Basic '+Buffer.from('michelle:'+password).toString('base64'));
 const handler=createLocalHandler({publicDir,model,webOrigin:origin,webContext:context,webResearch:researchEnabled,...(researchFetch?{researchFetch}:{}),...(ollamaFetch?{ollamaFetch}:{})});
 let active=0,started=0,windowStart=0;
 return async(req,res)=>{
  // Only the reverse proxy should reach loopback. Require authentication for
  // assets as well as API routes; never accept query-string credentials.
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('X-Frame-Options','DENY');
  if(!timingSafeEqual(digest(String(req.headers.authorization||'')),expected)){
   deny(res,401,'AUTH_REQUIRED','Private workspace. Sign in.',{'www-authenticate':'Basic realm="OMNIFORGE private workspace", charset="UTF-8"'});return;
  }
  const requestOrigin=req.headers.origin;
  if((requestOrigin&&requestOrigin!==origin)||(req.method==='POST'&&(requestOrigin!==origin||!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||'')))){
   deny(res,403,'ORIGIN_BLOCKED','Only same-origin JSON requests are allowed.');return;
  }
  const isChat=req.method==='POST'&&req.url?.split('?')[0]==='/api/chat';
  if(!isChat){await handler(req,res);return;}
  const now=Date.now();
  if(now-windowStart>=60000){windowStart=now;started=0;}
  if(active>=1||started>=12){deny(res,429,'HOST_BUSY','The private host is busy. Retry shortly.',{'retry-after':'15'});return;}
  active++;started++;
  try{await handler(req,res);}finally{active--;}
 };
}
export function startWebServer(){
 const handler=createWebHandler({origin:process.env.OMNIFORGE_WEB_ORIGIN,password:process.env.OMNIFORGE_WEB_PASSWORD,model:process.env.OMNIFORGE_WEB_MODEL,context:Number(process.env.OMNIFORGE_WEB_CONTEXT||16384),researchEnabled:process.env.OMNIFORGE_WEB_RESEARCH==='1'});
 const port=Number(process.env.OMNIFORGE_PORT||4321);
 const server=createServer(handler);
 server.requestTimeout=30000;
 server.headersTimeout=15000;
 server.listen(port,'127.0.0.1',()=>console.log('OMNIFORGE private web runtime listening on loopback; HTTPS reverse proxy required.'));
 return server;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))startWebServer();
