import {useSyncExternalStore} from 'react';
import {getStorageItem,setStorageItem} from './storage';

/**
 * Data saver: hides decorative photos (crop cards, Home banners, setup
 * backgrounds) so farmers on prepaid mobile data only download what they need.
 * Defaults to on when the phone or browser already asks to save data.
 */
const KEY='Agronex.data-saver';
const EVENT='agronex:data-saver';

function systemSaveData(){
  const c=(navigator as Navigator&{connection?:{saveData?:boolean}}).connection;
  return !!c?.saveData;
}
export function isDataSaver(){
  const stored=getStorageItem(KEY);
  return stored===null?systemSaveData():stored==='true';
}
function apply(on:boolean){document.documentElement.classList.toggle('cw-data-saver',on);}
export function setDataSaver(on:boolean){
  setStorageItem(KEY,String(on));
  apply(on);
  window.dispatchEvent(new Event(EVENT));
}
function subscribe(callback:()=>void){
  window.addEventListener(EVENT,callback);
  window.addEventListener('storage',callback);
  return ()=>{window.removeEventListener(EVENT,callback);window.removeEventListener('storage',callback);};
}
export function useDataSaver():[boolean,()=>void]{
  const on=useSyncExternalStore(subscribe,isDataSaver,()=>false);
  return [on,()=>setDataSaver(!on)];
}
if(typeof document!=='undefined')apply(isDataSaver());
