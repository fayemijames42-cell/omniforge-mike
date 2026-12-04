/* Opt-in, finite public-topic research. Never sends chat text or identifiers to external services. */
import {lookupWikipedia} from '../research.js';
const titles=['Transistor','Diode','Electric current','Ohm’s law','Electrical resistance','Electromagnetic induction','Capacitor','Inductor','Transformer','Digital electronics','Binary number','Boolean algebra','Photosynthesis','Periodic table','Chemical reaction','Differential calculus','Integral calculus','Pythagorean theorem','Solar system','Gravity'];
const key=s=>String(s).toLowerCase().replace(/[’']/g,'').replace(/\s+/g,' ').trim();
const topics=new Map(titles.map(t=>[key(t),t]));
function matchPublicTopic(text){
 const match=String(text||'').trim().match(/^(?:what (?:is|are)|define|explain|tell me about|look up)\s+(?:(?:a|an|the)\s+)?([^?!.]+)[?!.]?$/i);
 return match?topics.get(key(match[1]))||null:null;
}
export function createHostedResearch({fetcher=globalThis.fetch,now=Date.now}={}){
 const cache=new Map();
 return async(input)=>{
  // Skip non-chat tasks and user-attached notes rather than transmit private context.
  if(input.currentHtml||input.projectContext||input.sources?.length||input.image||['write','code','create'].includes(input.focus))return null;
  let title=matchPublicTopic(input.message);
  if(!title&&/^(?:how does it work|why|explain more|tell me more|give an example)[?!. ]*$/i.test(String(input.message||''))){
   const last=(Array.isArray(input.history)?input.history:[]).filter(m=>m?.role==='user').at(-1);
   title=matchPublicTopic(last?.content);
  }
  if(!title)return null;
  const saved=cache.get(title);
  if(saved&&saved.expires>now())return saved.evidence;
  let sources=[];
  try{
   const result=await lookupWikipedia(title,fetcher);
   // Only an exact matched article is usable; a search result is not a fact check.
   sources=result.sources.filter(s=>key(s.title)===key(title)).slice(0,1);
  }catch{}
  const evidence={sources,retrievedAt:new Date(now()).toISOString()};
  cache.set(title,{expires:now()+(sources.length?24*60*60*1000:5*60*1000),evidence});
  return evidence;
 };
}
