import {useEffect,useRef,useState} from 'react';
import {Volume2,VolumeX,CaseUpper,Contrast,Languages} from 'lucide-react';
import {LANGUAGES} from './LanguageGate';
import type {LanguageChoice} from './LanguageGate';
import type {TranslationState} from './LiveTranslation';

const englishLabel=(l:LanguageChoice)=>l==='tw'?'Asante Twi':l==='ga'?'Ga':l==='ee'?'Ewe':'English';
function getCurrentScreenText():string{
 const root=document.querySelector('.stage-content')||document.querySelector('.main-wrap');
 if(!root)return '';
 const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
 const chunks:string[]=[];let part:Node|null;
 while((part=walker.nextNode())){
  const parent=(part as Text).parentElement;if(!parent)continue;
  if(parent.closest('[aria-hidden="true"],[hidden],nav,button,script,style,svg,[data-no-speech]'))continue;
  if(parent.closest('details:not([open])')&&!parent.closest('summary'))continue;
  if(window.getComputedStyle(parent).display==='none')continue;
  const txt=(part.textContent||'').trim();if(txt && txt.length>2)chunks.push(txt);
  if(chunks.join(' ').length>2000)break;
 }
 return chunks.join('. ').replace(/\s+/g,' ').slice(0,1950);
}
function sections(text:string):string[]{
 const out:string[]=[];let remaining=text;
 while(remaining.length && out.length<4){
  let n=Math.min(650,remaining.length);
  if(n<remaining.length){const boundary=Math.max(remaining.lastIndexOf('. ',n),remaining.lastIndexOf('; ',n),remaining.lastIndexOf(' ',n));if(boundary>250)n=boundary+1;}
  out.push(remaining.slice(0,n).trim());remaining=remaining.slice(n).trim();
 }
 return out.filter(Boolean);
}
export function AccessibilityBar({language,onLanguage,largeText,onLargeText,contrast,onContrast,translationState}:{language:LanguageChoice;onLanguage:(v:LanguageChoice)=>void;largeText:boolean;onLargeText:()=>void;contrast:boolean;onContrast:()=>void;translationState:TranslationState}){
 const [speech,setSpeech]=useState('');const [speaking,setSpeaking]=useState(false);
 const [voice,setVoice]=useState<'male_low'|'male_high'|'female'>(()=>{const v=localStorage.getItem('cropwise.voice');return v==='female'||v==='male_high'?v:'male_low';});
 const [speed,setSpeed]=useState<number>(()=>{const v=Number(localStorage.getItem('cropwise.speech-speed'));return [0.7,0.82,1].includes(v)?v:0.82;});
 const controller=useRef<AbortController|null>(null),currentAudio=useRef<HTMLAudioElement|null>(null),currentUrl=useRef<string|null>(null);
 function stop(){controller.current?.abort();currentAudio.current?.pause();currentAudio.current=null;
  if(currentUrl.current)URL.revokeObjectURL(currentUrl.current);currentUrl.current=null;
  window.speechSynthesis?.cancel();setSpeaking(false);setSpeech('Audio stopped.');}
 useEffect(()=>()=>{controller.current?.abort();currentAudio.current?.pause();if(currentUrl.current)URL.revokeObjectURL(currentUrl.current);window.speechSynthesis?.cancel();},[]);
 async function listen(){
  if(speaking){stop();return;}
  if(language!=='en' && translationState!=='ready' && translationState!=='demo'){
   setSpeech('Language translation is not ready. Wait for translation or check Khaya setup before listening.');return;
  }
  const speechLanguage=translationState==='demo'?'en':language;
  const content=getCurrentScreenText();if(!content){setSpeech('Nothing on this page to read.');return;}
  const ctrl=new AbortController();controller.current=ctrl;setSpeaking(true);
  setSpeech(`Preparing ${englishLabel(speechLanguage)} audio using Khaya. Spoken text is sent to Khaya.`);
  try{
   for(const segment of sections(content)){
    if(ctrl.signal.aborted)break;
    const response=await fetch('/api/language/speak',{method:'POST',headers:{'Content-Type':'application/json'},
     body:JSON.stringify({text:segment,language:speechLanguage,speaker_id:voice}),signal:ctrl.signal});
    if(!response.ok){const err=await response.json().catch(()=>({}));throw new Error(err.detail||`Speech service returned ${response.status}`);}
    if(!(response.headers.get('content-type')||'').includes('audio/'))throw new Error('Khaya did not return an audio file.');
    const blob=await response.blob(),url=URL.createObjectURL(blob);currentUrl.current=url;
    const audio=new Audio(url);audio.playbackRate=speed;currentAudio.current=audio;
    setSpeech(`Reading in ${englishLabel(speechLanguage)}. Tap Listen to stop.`);
    await new Promise<void>((resolve,reject)=>{
      const abort=()=>reject(new Error('Audio stopped.'));
      ctrl.signal.addEventListener('abort',abort,{once:true});
      audio.onended=()=>{ctrl.signal.removeEventListener('abort',abort);resolve();};
      audio.onerror=()=>{ctrl.signal.removeEventListener('abort',abort);reject(new Error('Cannot play the audio on this device.'));};
      void audio.play().catch(e=>{ctrl.signal.removeEventListener('abort',abort);reject(e);});
     });
    URL.revokeObjectURL(url);currentUrl.current=null;
   }
   if(!ctrl.signal.aborted)setSpeech('Finished reading.');
  }catch(err){
   if(!ctrl.signal.aborted){const message=err instanceof Error?err.message:String(err);
    if(speechLanguage==='en' && 'speechSynthesis' in window){
     const u=new SpeechSynthesisUtterance(content.slice(0,1500));u.lang='en-GB';u.rate=.85;
     window.speechSynthesis.speak(u);setSpeech('Khaya is unavailable. Reading in English using the browser voice.');
    }else setSpeech(`Audio unavailable: ${message}`);
   }
  }finally{if(controller.current===ctrl){controller.current=null;currentAudio.current=null;setSpeaking(false);}if(currentUrl.current){URL.revokeObjectURL(currentUrl.current);currentUrl.current=null;}}
 }
 return <div className="access-bar" aria-label="Accessibility options"><label className="language-select"><Languages size={17}/><span className="sr-only">Interface language</span><select value={language} onChange={e=>{stop();onLanguage(e.target.value as LanguageChoice);}} aria-label="Choose language">{LANGUAGES.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label><button type="button" title="Listen to the visible page text using Khaya" aria-pressed={speaking} onClick={()=>void listen()}>{speaking?<VolumeX size={18}/>:<Volume2 size={18}/>}<span>{speaking?'Stop':'Listen'}</span></button><label className="language-select"><span className="sr-only">Speech voice</span><select value={voice} onChange={e=>{stop();const v=e.target.value as typeof voice;setVoice(v);localStorage.setItem('cropwise.voice',v);}} aria-label="Speech voice"><option value="male_low">Male voice</option><option value="male_high">Male high</option><option value="female">Female voice</option></select></label><label className="language-select"><span className="sr-only">Speech speed</span><select value={speed} onChange={e=>{stop();const v=Number(e.target.value);setSpeed(v);localStorage.setItem('cropwise.speech-speed',String(v));}} aria-label="Speech speed"><option value={0.7}>Slow</option><option value={0.82}>Gentle</option><option value={1}>Normal</option></select></label><button type="button" title="Change text size" aria-pressed={largeText} onClick={onLargeText}><CaseUpper size={18}/><span>Text</span></button><button type="button" title="High contrast mode" aria-pressed={contrast} onClick={onContrast}><Contrast size={18}/><span>Contrast</span></button>{speech&&<span className="access-feedback" data-no-translate role="status">{speech}</span>}</div>;
}
