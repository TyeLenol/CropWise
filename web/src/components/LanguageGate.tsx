import {useEffect,useRef,useState} from 'react';
import {Globe2, Volume2, Leaf, CheckCircle2, LoaderCircle} from 'lucide-react';
import {post} from '../api';
export type LanguageChoice='en'|'tw'|'ga'|'ee';
export const LANGUAGES:{id:LanguageChoice;name:string;description:string}[]=[
 {id:'en',name:'English',description:'English'},
 {id:'tw',name:'Asante Twi',description:'Twi / Akan'},
 {id:'ga',name:'Ga',description:'Ga'},
 {id:'ee',name:'Ewe',description:'Eʋegbe'},
];
type Translated={translation:string};
const INTRO='Welcome to CropWise. Choose this language to continue.';
export function LanguageGate({onPick}:{onPick:(l:LanguageChoice)=>void}){
 const [preview,setPreview]=useState('');const [active,setActive]=useState<LanguageChoice|null>(null);
 const audioRef=useRef<HTMLAudioElement|null>(null),urlRef=useRef<string|null>(null);
 useEffect(()=>()=>{audioRef.current?.pause();if(urlRef.current)URL.revokeObjectURL(urlRef.current);},[]);
 async function playLanguage(language:LanguageChoice){
  if(active)return;setActive(language);setPreview('Preparing language preview…');
  try{
   const text=language==='en'?INTRO:(await post<Translated>('/api/language/translate',{text:INTRO,language})).translation;
   const res=await fetch('/api/language/speak',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({text,language,speaker_id:'female'})});
   if(!res.ok){const failure=await res.json().catch(()=>({}));throw new Error(failure.detail||'Speech unavailable');}
   const url=URL.createObjectURL(await res.blob());urlRef.current=url;
   const audio=new Audio(url);audioRef.current=audio;
   setPreview(`Playing ${LANGUAGES.find(item=>item.id===language)?.name} preview.`);
   await new Promise<void>((resolve,reject)=>{audio.onended=()=>resolve();audio.onerror=()=>reject(new Error('Audio could not play.'));void audio.play().catch(reject);});
   URL.revokeObjectURL(url);urlRef.current=null;setPreview('Tap your language to continue.');
  }catch(err){setPreview(`Audio preview unavailable: ${err instanceof Error?err.message:'Please try again.'}`);
  }finally{setActive(null);audioRef.current=null;if(urlRef.current){URL.revokeObjectURL(urlRef.current);urlRef.current=null;}}
 }
 return <main className="language-gate"><section className="language-shell"><div className="language-leaves"><Leaf size={56}/></div><span className="eyebrow">CROPWISE · YOUR FARMING COMPANION</span><h1>Welcome to CropWise</h1><p>Choose your language. Tap a speaker to hear it first.</p><div className="language-options">{LANGUAGES.map(lang=><div className="language-option-row" key={lang.id}><button className="language-main-choice" onClick={()=>{audioRef.current?.pause();onPick(lang.id);}}><Globe2 size={24}/><span><strong>{lang.name}</strong><small>{lang.description}</small></span><CheckCircle2 className="choice-arrow" size={20}/></button><button className="language-preview" type="button" disabled={active!==null} onClick={()=>void playLanguage(lang.id)} aria-label={`Hear ${lang.name} audio preview`}>{active===lang.id?<LoaderCircle size={25} className="spin"/>:<Volume2 size={25}/>}</button></div>)}</div>{preview&&<div className="language-preview-status" role="status">{preview}</div>}<div className="language-assurance"><Volume2 size={23}/><span>Twi, Ga and Ewe text and speech use Khaya when configured. Machine translations need review by native speakers. If Khaya is unavailable, English remains visible with a warning.</span></div><small className="language-legal">Your choice is saved on this device. Change it later from the language selector.</small></section></main>;
}
