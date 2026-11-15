import {useEffect} from 'react';
import type {LanguageChoice} from './LanguageGate';
export type TranslationState='english'|'demo'|'checking'|'translating'|'ready'|'setup'|'error';
// Production-safe demo: local labels only. No background translation requests.
export function LiveTranslation({language,onState}:{language:LanguageChoice;onState:(v:TranslationState)=>void}){
 useEffect(()=>{document.documentElement.lang=language==='tw'?'ak':language==='ga'?'gaa':language==='ee'?'ee':'en';onState(language==='en'?'english':'demo');},[language,onState]);
 return null;
}
