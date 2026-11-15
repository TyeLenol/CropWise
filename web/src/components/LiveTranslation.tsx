import {useEffect} from 'react';
import {api,post} from '../api';
import type {LanguageChoice} from './LanguageGate';

export type TranslationState='english'|'checking'|'translating'|'ready'|'setup'|'error'|'demo';
// Stable zero-API demo mode. Disable only after local translations are reviewed.
export const SAFE_DEMO_MODE = true;
type BatchReply={translations:Record<string,string>;language:string;machineTranslated:boolean};
type BackendStatus={configured:boolean};
type TextTrack={source:string;translation:string;language:string};
type AttrTrack={source:string;translation:string;language:string};
const localKey=(lang:string)=>`cropwise.khaya.ui-cache.v2.${lang}`;
const skipTag='SCRIPT,STYLE,NOSCRIPT,TEXTAREA,CODE,PRE,SVG,IFRAME';
const cacheLimit=450;
function readCache(lang:string):Record<string,string>{try{return JSON.parse(localStorage.getItem(localKey(lang))||'{}') as Record<string,string>;}catch{return {};}}
function saveCache(lang:string,cache:Record<string,string>){
 try{const entries=Object.entries(cache).slice(-cacheLimit);localStorage.setItem(localKey(lang),JSON.stringify(Object.fromEntries(entries)));}catch{/* storage unavailable */}
}
function relevant(str:string){const t=str.trim();return t.length>1 && t.length<=750 && /[a-zA-Z]{2,}/.test(t);}
function visible(el:Element):boolean{
 if(el.closest('[data-no-translate], [hidden], [aria-hidden="true"]'))return false;
 if(el.matches(skipTag)||el.closest(skipTag))return false;
 const collapsed=el.closest('details:not([open])');
 if(collapsed && !el.closest('summary'))return false;
 return true;
}
function preservedNumbers(source:string,translated:string){
 const values=(v:string)=>v.match(/\d+(?:[.,]\d+)*/g)||[];
 const original=values(source),next=values(translated);
 return original.length===next.length&&original.every((item,i)=>item===next[i]);
}

/** Presentation-layer localization of the *existing* React screens.
 * Khaya generates the translated UI text; server and browser cache avoid repeat calls.
 * Never modifies backend calculations, stored answers, or form input values.
 * Machine output is unreviewed. On error keep English visible and report the failure.
 */
export function LiveTranslation({language,onState}:{language:LanguageChoice;onState:(v:TranslationState)=>void}){
 useEffect(()=>{
  if(SAFE_DEMO_MODE){onState(language==='en'?'english':'demo');return;}
  const root=document.querySelector('.cw-app');if(!root){onState('error');return;}
  const textTracks=new WeakMap<Text,TextTrack>();
  const attrTracks=new WeakMap<Element,Record<string,AttrTrack>>();
  const touchedTexts=new Set<Text>();const touchedAttributes=new Set<Element>();
  const cache=readCache(language);
  const pending=new Set<string>();
  const rejected=new Set<string>();
  let stopped=false,busy=false,configured=false,timer:ReturnType<typeof setTimeout>|null=null;
  let retriesBlocked=false;
  const write=(node:Text,source:string,translation:string)=>{
   textTracks.set(node,{source,translation,language});touchedTexts.add(node);
   if(node.textContent!==translation)node.textContent=translation;
  };
  const trackAttribute=(el:Element,attr:string,source:string,translation:string)=>{
   const record=attrTracks.get(el)||{};
   record[attr]={source,translation,language};attrTracks.set(el,record);touchedAttributes.add(el);
   if(el.getAttribute(attr)!==translation)el.setAttribute(attr,translation);
  };
  const handleText=(node:Text)=>{
   const parent=node.parentElement;
   if(!parent || !visible(parent))return;
   let value=node.textContent||'';
   const previous=textTracks.get(node);
   if(previous&&previous.language===language&&value===previous.translation)return;
   // React might have refreshed a node with its original English string.
   if(previous&&value===previous.source&&previous.language===language && previous.translation!==previous.source){
    write(node,previous.source,previous.translation);return;
   }
   const normalized=value.trim();if(!relevant(normalized))return;
   const translated=cache[normalized];
   if(translated&&preservedNumbers(normalized,translated)){
    const lead=value.match(/^\s*/)?.[0]||'',trail=value.match(/\s*$/)?.[0]||'';
    write(node,value,lead+translated+trail);
   }else{if(!rejected.has(normalized))pending.add(normalized);textTracks.set(node,{source:value,translation:value,language});touchedTexts.add(node);}
  };
  const handleAttr=(el:Element,attr:string)=>{
   const value=el.getAttribute(attr);if(!value||!relevant(value))return;
   const record=attrTracks.get(el)?.[attr];
   if(record?.language===language&&value===record.translation)return;
   const translated=cache[value];
   if(translated&&preservedNumbers(value,translated))trackAttribute(el,attr,value,translated);
   else{if(!rejected.has(value))pending.add(value);trackAttribute(el,attr,value,value);}
  };
  function scan(){
   if(stopped)return;
   const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
   let item:Node|null;
   while((item=walker.nextNode()))handleText(item as Text);
   const elements=[root,...Array.from(root.querySelectorAll('[placeholder],[title],[aria-label]'))];
   for(const el of elements){if(!visible(el))continue;
    for(const attr of ['placeholder','title','aria-label'])if(el.hasAttribute(attr))handleAttr(el,attr);
   }
   // A phrase may have been requeued while an earlier request was in flight.
   for(const key of Array.from(pending))if(cache[key] || rejected.has(key))pending.delete(key);
   if(language!=='en' && pending.size>0 && configured && !retriesBlocked){onState('translating');schedule();}
  }
  function schedule(){if(timer || stopped || busy)return;timer=setTimeout(()=>{timer=null;void flush();},330);}
  async function flush(){
   if(stopped||busy||!configured||retriesBlocked||!pending.size)return;
   const texts=Array.from(pending).slice(0,12);texts.forEach(t=>pending.delete(t));busy=true;
   try{
    const result=await post<BatchReply>('/api/language/translate-batch',{language,texts});
    if(stopped)return;
    for(const [original,translated] of Object.entries(result.translations)){
      if(translated && preservedNumbers(original,translated))cache[original]=translated;
      else rejected.add(original); // Never spend quota repeating a failed numerical-safety check.
    }
    saveCache(language,cache);
    scan();
    if(!pending.size)onState('ready');
   }catch(err){
    if(stopped)return;
    retriesBlocked=true;pending.clear();onState('error');
    console.warn('Khaya translation unavailable; retaining unmodified text:',err);
   }finally{
    busy=false;if(!stopped&&pending.size && !retriesBlocked)schedule();
   }
  }
  const observer=new MutationObserver(()=>{if(stopped)return; if(timer)return;
   timer=setTimeout(()=>{timer=null;scan();},210);
  });
  if(language==='en'){onState('english');return;}
  // Cached phrases are applied even without an active connection.
  scan();
  observer.observe(root,{subtree:true,characterData:true,childList:true,attributes:true,attributeFilter:['title','aria-label','placeholder','open']});
  onState('checking');
  void api<BackendStatus>('/api/language/status').then(r=>{
   if(stopped)return;configured=!!r.configured;
   if(!configured){pending.clear();onState('setup');return;}
   scan();if(!pending.size)onState('ready');
  }).catch(()=>{if(!stopped){onState('error');retriesBlocked=true;}});
  return ()=>{
   stopped=true;observer.disconnect();if(timer)clearTimeout(timer);
   // Restore English on language switches and unmount, including attributes.
   for(const node of touchedTexts){const rec=textTracks.get(node);
    if(rec && node.isConnected && node.textContent===rec.translation)node.textContent=rec.source;
   }
   for(const el of touchedAttributes){const recs=attrTracks.get(el)||{};
    for(const [attr,rec] of Object.entries(recs)){
     if(el.isConnected&&el.getAttribute(attr)===rec.translation)el.setAttribute(attr,rec.source);
    }
   }
  };
 },[language,onState]);
 return null;
}
