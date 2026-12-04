/* OMNIFORGE offline/local reference controls; never makes inference calls. */
(function(root){'use strict';
const K=root.OMNI_KNOWLEDGE,$=s=>document.querySelector(s),KEY='omniforge-local-mode';
const LOCAL_RUNTIME=!!document.querySelector('meta[name="omniforge-local-runtime"][content="true"]');
const HOSTED_RUNTIME=!!document.querySelector('meta[name="omniforge-hosted-runtime"]');
let active=false;
try{active=localStorage.getItem(KEY)==='true'}catch{}
function isOffline(){return active}
function setOffline(value){
 active=!!value;
 try{localStorage.setItem(KEY,String(active))}catch{}
 renderMode();
}
function renderMode(){
 const button=$('#modeToggle');
 if(!button)return;
 button.textContent=active?'◈ This device only':'◈ Auto';
 button.classList.toggle('local-active',active);
 button.setAttribute('aria-pressed',String(active));
 button.title=active?'Use saved references and local tools. Tap for Auto.':(HOSTED_RUNTIME?'Use the private host model and saved references. Tap for saved references only.':LOCAL_RUNTIME?'Use the on-device model and saved references. Tap for saved references only.':'MICHELLE chooses saved knowledge, public lookup or AI. Tap to use this device only.');
 const status=document.querySelector('.status span');
 if(status)status.textContent=active?'DEVICE ONLY':'READY';
 const hint=$('#composerHint');
 if(active&&hint)hint.textContent='Stored answers only · no AI';
 else if(hint&&hint.textContent==='Stored answers only · no AI')hint.textContent='Changes stay on this device';
}
function toast(value){
 const host=$('#toast');if(!host)return;
 host.textContent=String(value);host.style.display='block';
 setTimeout(()=>{if(host.textContent===String(value))host.style.display='none'},4500);
}
const enc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
async function updateStatus(){
 const status=$('#memoryStatus');if(!status)return;
 try{
  const stats=await K.stats(),size=n=>n==null?'unknown':(n/1048576).toFixed(1)+' MB';
  status.textContent=stats.records+' starter and personal entries. '+stats.publicRecords+' snapshot references and '+stats.lookupRecords+' recent Wikipedia lookups saved on this device. Last public snapshot: '+(stats.publicUpdatedAt?new Date(stats.publicUpdatedAt).toLocaleString():'waiting for a download')+'. Browser storage: '+size(stats.usage)+' used (estimated quota '+size(stats.quota)+').';
 }catch(e){status.textContent='Knowledge storage unavailable: '+e.message}
}
async function fileImport(event){
 const files=[...(event.target.files||[])];let count=0;
 try{for(const f of files)count+=await K.importFile(f);await updateStatus();toast('Imported '+count+' XML records on this device.')}
 catch(e){toast('XML import error: '+e.message)}
 finally{event.target.value=''}
}
async function saveMemory(){
 try{
  const question=$('#memoryQuestion').value.trim(),answer=$('#memoryAnswer').value.trim();
  await K.addRecord({question,answer,source:'User-entered local reference',kind:'personal'});
  $('#memoryQuestion').value='';$('#memoryAnswer').value='';
  await updateStatus();toast('Knowledge saved locally. Not independently verified.');
 }catch(e){toast(e.message)}
}
async function exportMemory(){
 const data=await K.list();
 const xml='<?xml version="1.0" encoding="UTF-8"?>\n<knowledge>\n'+data.map(e=>'  <entry id="'+enc(e.id)+'"><question>'+enc(e.question)+'</question><answer>'+enc(e.answer)+'</answer><tags>'+enc(e.tags)+'</tags><source>'+enc(e.source)+'</source></entry>').join('\n')+'\n</knowledge>\n';
 if(!root.OMNI?.download)throw Error('Download helper unavailable.');
 root.OMNI.download(new Blob([xml],{type:'application/xml;charset=utf-8'}),'omniforge-knowledge.xml');
 toast('Knowledge XML exported.');
}
async function saveReply(event){
 const button=event.target.closest('[data-memory-id]');if(!button)return;
 event.preventDefault();
 try{
  const project=root.OMNI_TEST?.getProject(),msgs=project?.messages||[];
  const index=msgs.findIndex(m=>m.id===button.dataset.memoryId);
  if(index<0)throw Error('Reply not available.');
  const assistant=msgs[index],question=msgs.slice(0,index).reverse().find(m=>m.role==='user');
  if(!question||!['WORKERS AI','LIVE AI','ON-DEVICE AI','HOSTED AI'].includes(assistant.engine))throw Error('No eligible question/answer pair.');
  if(assistant.text.length>6000||/<html|<!doctype/i.test(assistant.text))throw Error('Use short plain-text answers only.');
  await K.addRecord({question:question.text,answer:assistant.text,source:'User-saved MICHELLE reply (not verified)',kind:'saved-ai'});
  await updateStatus();toast('Remembered on this device. AI answers should be checked for accuracy.');
 }catch(e){toast('Could not save memory: '+e.message)}
}
function bind(){
 // Private hosted pages should not be cached by an offline service worker.
 if(!HOSTED_RUNTIME){try{void navigator.serviceWorker?.register('/sw.js',{updateViaCache:'none'}).catch(()=>{})}catch{}}
 if(!K){
  $('#modeToggle').disabled=true;
  $('#memoryStatus').textContent='Local reference tools could not load. Reload to try again.';
  for(const id of ['memoryCheck','memoryImport','memorySave','memoryExport','memoryPersist'])$('#'+id).disabled=true;
  return;
 }
 $('#modeToggle')?.addEventListener('click',()=>{
  setOffline(!active);toast(active?'Chat will use saved references and local tools.':'MICHELLE will choose how to answer automatically.');
 });
 const refresh=async(force=false)=>{
  const results=await Promise.allSettled([K.syncBundled({force}),LOCAL_RUNTIME?Promise.resolve({status:'disabled for local-only runtime'}):K.syncDaily({force})]);
  await updateStatus();
  return results.map(result=>result.status==='fulfilled'?result.value.status:'unavailable');
 };
 $('#memoryCheck')?.addEventListener('click',()=>{
  void refresh(true).then(([starter,daily])=>toast('Starter references: '+starter+'. Daily Wikipedia snapshot: '+daily+'.')).catch(()=>toast('Reference updates are unavailable. Saved references are kept.'));
 });
 $('#memoryImport')?.addEventListener('change',fileImport);
 $('#memorySave')?.addEventListener('click',saveMemory);
 $('#memoryExport')?.addEventListener('click',()=>exportMemory().catch(e=>toast(e.message)));
 $('#memoryPersist')?.addEventListener('click',async()=>{
  if(!navigator.storage?.persist){toast('Persistent storage is not available. Export your knowledge.');return}
  const permitted=await navigator.storage.persist().catch(()=>false);
  toast(permitted?'Persistent browser storage granted; keep backups.':'Storage persistence not granted; save XML backups.');
 });
 document.addEventListener('click',saveReply);
 renderMode();
 void refresh().catch(()=>{});
 root.addEventListener('online',()=>{void refresh().catch(()=>{})});
 setInterval(()=>{void refresh().catch(()=>{})},3600000);
}
root.OMNI_OFFLINE_UI={isOffline,setOffline,updateStatus};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind,{once:true});else bind();
})(window);
