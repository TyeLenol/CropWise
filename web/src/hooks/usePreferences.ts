import {useEffect,useState} from 'react';
import {getStorageItem,keys,removeStorageItem,setStorageItem} from '../storage';
import type {Language} from '../i18n';

function useSwitch(key:string,className?:string):[boolean,()=>void]{
  const [on,setOn]=useState(()=>getStorageItem(key)==='true');
  useEffect(()=>{if(className)document.documentElement.classList.toggle(className,on);},[on,className]);
  return [on,()=>{setStorageItem(key,String(!on));setOn(!on);}];
}

/** Language and reading comfort, remembered on this device. */
export function usePreferences(){
  const [language,setLanguage]=useState<Language|null>(()=>{
    const value=getStorageItem(keys.language);
    return ['en','tw','ee'].includes(value||'')?value as Language:null;
  });
  const [largeText,toggleLargeText]=useSwitch('Agronex.large-text','cw-large-text');
  const [contrast,toggleContrast]=useSwitch('Agronex.high-contrast','cw-high-contrast');
  const [reduceMotion,toggleReduceMotion]=useSwitch('Agronex.reduce-motion','cw-reduce-motion');
  const [navCollapsed,toggleNavCollapsed]=useSwitch('Agronex.sidebar-collapsed');
  return {
    language,largeText,contrast,reduceMotion,navCollapsed,
    toggleLargeText,toggleContrast,toggleReduceMotion,toggleNavCollapsed,
    changeLanguage:(v:Language|null)=>{if(v)setStorageItem(keys.language,v);else removeStorageItem(keys.language);setLanguage(v);},
  };
}
export type Preferences=ReturnType<typeof usePreferences>;
