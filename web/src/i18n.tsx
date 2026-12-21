/** Free, bundled, offline-first interface phrases; no API calls or billing.
 * WARNING: Twi/Ewe entries are draft community-language candidates.
 * Missing phrases and all unreviewed safety-critical advice stay English.
 */
import {createContext,useCallback,useContext,useEffect,useMemo} from 'react';
import type {ReactNode} from 'react';
import english from './locales/en.json';
import twi from './locales/tw.json';
import ewe from './locales/ee.json';

export type Language = 'en'|'tw'|'ee';
type Vars = Record<string,string|number>;
const catalog:Record<Language,Record<string,string>> = {en:english,tw:twi,ee:ewe};
const languageContext=createContext<Language>('en');

export function text(key:string,language:Language='en',vars:Vars={}):string {
 const source=catalog.en[key]||key;
 let template=catalog[language][key]||source;
 // Do not show a partial or mistranslated value if placeholder contracts differ.
 const placeholders=(s:string)=>[...s.matchAll(/\{\{([a-zA-Z][a-zA-Z0-9_]*)\}\}/g)].map(m=>m[1]).sort().join('|');
 if(placeholders(source)!==placeholders(template))template=source;
 return template.replace(/\{\{([a-zA-Z][a-zA-Z0-9_]*)\}\}/g,(_whole,name:string)=>vars[name]===undefined?'—':String(vars[name]));
}
export function I18nProvider({language,children}:{language:Language;children:ReactNode}){
 useEffect(()=>{document.documentElement.lang=language==='tw'?'ak':language==='ee'?'ee':'en';},[language]);
 return <languageContext.Provider value={language}>{children}</languageContext.Provider>;
}
/** Intl locale for dates and numbers. CLDR has Akan (ak) and Ewe (ee) month and weekday names. */
export const intlLocale=(language:Language)=>language==='tw'?'ak-GH':language==='ee'?'ee-GH':'en-GH';
export function useLanguage(){return useContext(languageContext);}
/** Local crop name (draft candidate, see locales/README.md) or the English catalogue name. */
export function cropName(id:string,english:string,language:Language):string{return (language!=='en'&&catalog[language][`crop.${id}`])||english;}
export function useCropName(){const language=useContext(languageContext);return useCallback((id:string,english:string)=>cropName(id,english,language),[language]);}
export function useT(){const language=useContext(languageContext);return useMemo(()=>((key:string,vars:Vars={})=>text(key,language,vars)),[language]);}
// Number of non-English, not-yet-reviewed candidate strings (not % accuracy).
export function coverage(language:Language){const source=catalog[language];return {candidates:Object.keys(source).filter(k=>k in catalog.en&&source[k]!==catalog.en[k]).length,total:Object.keys(catalog.en).length};}
