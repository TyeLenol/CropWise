import {useCallback,useEffect,useState,useSyncExternalStore} from 'react';
import {getStorageItem} from './storage';
import type {Language} from './i18n';

/**
 * One reader for the whole app, so two buttons never talk over each other.
 * It tries Khaya first, then the phone's own English voice.
 * English words are never handed to a Twi or Ewe voice: they are translated first, or read in English.
 */
let stopCurrent:(()=>void)|null=null;
let owner='';
const listeners=new Set<()=>void>();
const setOwner=(id:string)=>{owner=id;listeners.forEach(f=>f());};
const subscribe=(f:()=>void)=>{listeners.add(f);return ()=>{listeners.delete(f);};};

const json=(url:string,body:unknown,signal:AbortSignal)=>
  fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal});

async function read(text:string,language:Language,signal:AbortSignal,say:(m:string)=>void,asWritten:boolean):Promise<void>{
  let words=text.slice(0,800),spoken:Language=language;
  if(language!=='en'&&!asWritten){
    const r=await json('/api/language/translate',{text:words,language},signal).catch(()=>null);
    const done=r?.ok?(await r.json()).translation as string:'';
    if(done){words=done.slice(0,800);say('Translated by a computer. It can make mistakes. Press again to stop.');}
    else{spoken='en';say('Reading in English, because this voice is not available right now.');}
  }
  const speed=Number(getStorageItem('Agronex.speech-speed'))||0.82;
  const res=await json('/api/language/speak',{text:words,language:spoken,speaker_id:getStorageItem('Agronex.voice')||'female'},signal).catch(()=>null);
  if(signal.aborted)return;
  if(res?.ok){
    const url=URL.createObjectURL(await res.blob()),audio=new Audio(url);
    audio.playbackRate=speed;
    try{
      await new Promise<void>((resolve,reject)=>{
        signal.addEventListener('abort',()=>{audio.pause();resolve();},{once:true});
        audio.onended=()=>resolve();audio.onerror=()=>reject(new Error('audio'));
        audio.play().catch(reject);
      });
      return;
    }finally{URL.revokeObjectURL(url);}
  }
  if(!('speechSynthesis' in window)||spoken!=='en')throw new Error('no voice');
  await new Promise<void>((resolve,reject)=>{
    const u=new SpeechSynthesisUtterance(words);
    u.lang='en-GB';u.rate=speed;u.onend=()=>resolve();u.onerror=()=>signal.aborted?resolve():reject(new Error('voice'));
    signal.addEventListener('abort',()=>{window.speechSynthesis.cancel();resolve();},{once:true});
    window.speechSynthesis.cancel();window.speechSynthesis.speak(u);
  });
}

export function useSpeech(id:string,language:Language){
  const speaking=useSyncExternalStore(subscribe,()=>owner===id);
  const [message,setMessage]=useState('');
  const toggle=useCallback(async(text:string,asWritten=false)=>{
    const mine=owner===id;
    stopCurrent?.();
    if(mine){setMessage('Stopped reading.');return;}
    const ctrl=new AbortController();
    const stop=()=>{ctrl.abort();if(stopCurrent===stop){stopCurrent=null;setOwner('');}};
    stopCurrent=stop;setOwner(id);setMessage('Reading aloud. Press again to stop.');
    try{await read(text,language,ctrl.signal,setMessage,asWritten);if(!ctrl.signal.aborted)setMessage('Finished reading.');}
    catch{if(!ctrl.signal.aborted)setMessage('Reading aloud is not available right now.');}
    finally{stop();}
  },[id,language]);
  useEffect(()=>()=>{if(owner===id)stopCurrent?.();},[id]);
  return {speaking,message,toggle};
}

/** What the Listen button at the top reads: each page writes its own short summary. */
let summary='';
export function usePageSummary(text:string){
  useEffect(()=>{summary=text;return ()=>{if(summary===text)summary='';};},[text]);
}
export function pageSummary():string{
  if(summary)return summary;
  const page=document.getElementById('main-content');
  const parts=[page?.querySelector('h1'),page?.querySelector('h1 ~ p, .page-title p')].map(e=>e?.textContent?.trim()).filter(Boolean);
  return parts.join('. ')||'Agronex is ready.';
}
