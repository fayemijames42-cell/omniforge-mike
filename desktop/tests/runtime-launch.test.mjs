import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {once} from 'node:events';
import {runInNewContext} from 'node:vm';
import {startLocalServer} from '../../server/local-runtime.mjs';
test('A desktop launcher can select a larger local model on an isolated loopback port',async()=>{
 const folder=await mkdtemp(join(tmpdir(),'omniforge-desktop-'));
 await writeFile(join(folder,'index.html'),'<html><head></head><body>MICHELLE</body></html>');
 const server=startLocalServer({host:'127.0.0.1',port:0,model:'qwen3.5:9b',publicDir:folder,desktopMode:true});
 try{
  await once(server,'listening');
  const base='http://127.0.0.1:'+server.address().port;
  const response=await fetch(base+'/');
  assert.equal(response.status,200);
  const html=await response.text();
  assert.match(html,/omniforge-local-runtime/);
  assert.match(html,/omniforge-desktop-runtime/);
  const health=await(await fetch(base+'/api/health')).json();
  assert.equal(health.model,'qwen3.5:9b');
  assert.equal(health.cloudflare,false);
 }finally{
  await new Promise(resolve=>server.close(resolve));
  await rm(folder,{recursive:true,force:true});
 }
});


async function setupWindow(api){
 const setup=await readFile(new URL('../setup.js',import.meta.url),'utf8');
 const ids=['machine','recommendation','modelCards','install','open','message','progress'];
 class Element{
  children=[];
  classes=new Set();
  classList={toggle:(name,on)=>on?this.classes.add(name):this.classes.delete(name)};
  append(...children){this.children.push(...children)}
  replaceChildren(){this.children=[]}
  setAttribute(){}
 }
 const elements=Object.fromEntries(ids.map(id=>[id,new Element()]));
 runInNewContext(setup,{
  window:{omniforgeDesktop:{onProgress(){},...api}},
  document:{getElementById:id=>elements[id],createElement:()=>new Element()}
 });
 await new Promise(resolve=>setImmediate(resolve));
 return elements;
}
const initialStatus={
 tiers:[
  {id:'lite',name:'Lite',model:'qwen3.5:0.8b',ramGB:4,downloadGB:1.3,note:'Small model'},
  {id:'standard',name:'Standard',model:'qwen3.5:4b',ramGB:8,downloadGB:4,note:'Larger model'}
 ],
 recommended:'lite',selected:'qwen3.5:0.8b',ramGB:8,freeGB:45,platform:'win32',arch:'x64',
 engineAvailable:true,installed:[]
};

test('A failed model download remains visible and unlocks the original selection for retry',async()=>{
 const download=Promise.withResolvers();
 const ui=await setupWindow({status:async()=>initialStatus,install:()=>download.promise});
 const attempt=ui.install.onclick();
 try{
  assert.equal(ui.open.disabled,true);
  assert.equal(ui.modelCards.children.every(card=>card.disabled===true),true);
 }finally{
  download.reject(Error('The registry connection was interrupted.'));
  await attempt;
 }
 assert.equal(ui.message.textContent,'The registry connection was interrupted.');
 assert.equal(ui.message.classes.has('error'),true);
 assert.equal(ui.install.disabled,false);
 assert.equal(ui.open.disabled,false);
});

test('A completed model download updates the offline-ready controls',async()=>{
 let installed=false;
 const ui=await setupWindow({
  status:async()=>({...initialStatus,installed:installed?['qwen3.5:0.8b']:[]}),
  install:async()=>{installed=true;return 'Model installed successfully.'}
 });
 await ui.install.onclick();
 assert.equal(ui.message.textContent,'Model installed successfully.');
 assert.equal(ui.install.textContent,'Model installed');
 assert.equal(ui.install.disabled,true);
 assert.match(ui.open.textContent,/offline ready/);
});
