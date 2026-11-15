import {useEffect,useRef,useState} from 'react';
import {Globe2,Volume2,Leaf,CheckCircle2,LoaderCircle} from 'lucide-react';
import {text} from '../i18n';
export type LanguageChoice='en'|'tw'|'ga'|'ee';
export const LANGUAGES:{id:LanguageChoice;name:string;description:string}[]=[
 {id:'en',name:'English',description:'English'},
 {id:'tw',name:'Asante Twi',description:'Twi / Akan'},
 {id:'ga',name:'Ga',description:'Gã'},
 {id:'ee',name:'Ewe',description:'Eʋegbe'},
];
// Common interface terms use the same local phrase pack as all farmer screens.
export function copy(key:string,language:LanguageChoice='en'):string{return text(key,language);}
export const PREVIEW_TEXT:Record<LanguageChoice,string>={en:'Welcome to CropWise.',tw:'Akwaaba.',ga:'Miifala.',ee:'Woezɔ.'};
export function LanguageGate({onPick}:{onPick:(l:LanguageChoice)=>void}){
 const [preview,setPreview]=useState(''),[active,setActive]=useState<LanguageChoice|null>(null);
 const audioRef=useRef<HTMLAudioElement|null>(null),urlRef=useRef<string|null>(null);
 useEffect(()=>()=>{audioRef.current?.pause();if(urlRef.current)URL.revokeObjectURL(urlRef.current);},[]);
 async function playLanguage(language:LanguageChoice){
  if(active)return;setActive(language);setPreview('Preparing greeting…');
  try{
   const res=await fetch('/api/language/speak',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:PREVIEW_TEXT[language],language,speaker_id:'male_low'})});
   if(!res.ok){const error=await res.json().catch(()=>({}));throw new Error(error.detail||'Audio service unavailable');}
   const url=URL.createObjectURL(await res.blob());urlRef.current=url;
   const audio=new Audio(url);audio.playbackRate=0.82;audioRef.current=audio;
   setPreview(`Playing ${LANGUAGES.find(x=>x.id===language)?.name} greeting.`);
   await new Promise<void>((resolve,reject)=>{audio.onended=()=>resolve();audio.onerror=()=>reject(new Error('Audio could not play'));void audio.play().catch(reject);});
   setPreview('Choose a language to continue.');
  }catch(err){setPreview(`Greeting audio unavailable: ${err instanceof Error?err.message:'Try again later.'}`);}
  finally{setActive(null);audioRef.current?.pause();audioRef.current=null;if(urlRef.current){URL.revokeObjectURL(urlRef.current);urlRef.current=null;}}
 }
 return <main className="language-gate"><section className="language-shell farmer-language-gate"><div className="language-leaves"><Leaf size={50}/></div><span className="eyebrow">CROPWISE · MADE FOR GHANAIAN FARMERS</span><h1>Welcome · Akwaaba · Miifala · Woezɔ</h1><p>Pick your language. Tap <Volume2 size={17} style={{display:'inline'}}/> to hear a greeting.</p><div className="language-options">{LANGUAGES.map(lang=><div className="language-option-row" key={lang.id}><button className="language-main-choice" onClick={()=>{audioRef.current?.pause();onPick(lang.id);}}><Globe2 size={24}/><span><strong>{lang.name}</strong><small>{lang.description}</small></span><CheckCircle2 className="choice-arrow" size={20}/></button><button className="language-preview" type="button" disabled={active!==null} onClick={()=>void playLanguage(lang.id)} aria-label={`Hear ${lang.name} greeting`}>{active===lang.id?<LoaderCircle size={25} className="spin"/>:<Volume2 size={25}/>}</button></div>)}</div>{preview&&<div className="language-preview-status" role="status">{preview}</div>}<p className="farmer-language-note">Demo: core labels have draft local translations. Farming guidance stays in English where a reliable translation has not been reviewed.</p><small className="language-legal">Your language choice stays on this device. Change it at any time.</small></section></main>;
}
