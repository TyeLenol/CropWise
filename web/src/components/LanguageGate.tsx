import {Globe2,Leaf,Volume2,VolumeX} from 'lucide-react';
import {text,type Language} from '../i18n';
import {useSpeech} from '../speech';
import {PrivacyNote} from './PrivacyNote';

export const LANGUAGES:{id:Language;name:string;description:string;greeting:string}[]=[
  {id:'en',name:'English',description:'Every page',greeting:'Welcome to Agronex.'},
  {id:'tw',name:'Asante Twi',description:'Partly translated',greeting:'Akwaaba.'},
  {id:'ee',name:'Eʋegbe (Ewe)',description:'Partly translated',greeting:'Woezɔ.'},
];
/** Options for a language menu. Says plainly which languages are not finished. */
export const LanguageOptions=()=><>{LANGUAGES.map(l=><option key={l.id} value={l.id}>{l.id==='en'?l.name:`${l.name}, partly translated`}</option>)}</>;

function LanguageRow({lang,onPick}:{lang:typeof LANGUAGES[number];onPick:(l:Language)=>void}){
  // The greeting is already in its own language, so it is read as it is written.
  const {speaking,message,toggle}=useSpeech(`greeting-${lang.id}`,lang.id);
  return (
    <li>
      <div className="language-option-row">
        <button type="button" className="language-main-choice" onClick={()=>onPick(lang.id)}>
          <Globe2 size={24} aria-hidden="true"/><span><strong>{lang.name}</strong><small>{lang.description}</small></span>
        </button>
        <button type="button" className="language-preview" onClick={()=>void toggle(lang.greeting,true)} aria-label={`Hear ${lang.name} greeting`} aria-pressed={speaking}>
          {speaking?<VolumeX size={25}/>:<Volume2 size={25}/>}
        </button>
      </div>
      <p className="language-preview-status" role="status">{message}</p>
    </li>
  );
}

export function LanguageGate({onPick}:{onPick:(l:Language)=>void}){
  return (
    <main className="language-gate">
      <section className="language-shell farmer-language-gate">
        <div className="language-leaves"><Leaf size={50} aria-hidden="true"/></div>
        {/* The dots stay with the word before them, so no line starts with one. */}
        <h1>{'Welcome\u00a0· Akwaaba\u00a0· Woezɔ'}</h1>
        <p>{text('Pick your language. Press the speaker to hear a greeting.')}</p>
        <ul className="language-options">{LANGUAGES.map(l=><LanguageRow key={l.id} lang={l} onPick={onPick}/>)}</ul>
        <PrivacyNote className="language-legal"/>
      </section>
    </main>
  );
}
