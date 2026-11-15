import type {Location,FarmProfile,SavedProfile,RotationReport} from './types';

export const keys={
  location:'Agronex.react.location',
  step:'Agronex.react.step',
  selected:'Agronex.react.selected',
  session:'Agronex.stage4.session',
  draft:'Agronex.react.draft',
  screen:'Agronex.react.farmScreen',
  onboarded:'Agronex.onboarded',
  finalized:'Agronex.farm.finalized',
  initialComplete:'Agronex.initial-farm.completed',
  currentSavedProfile:'Agronex.farm.current_saved_profile',
  currentRotation:'Agronex.farm.current_rotation',
  activeFarm:'Agronex.active-mapped-farm',
  activeFarmName:'Agronex.active-mapped-farm.name',
  mapSession:'Agronex.anonymous.map.session',
  view:'Agronex.react.view',
  language:'Agronex.language',
  soil:'Agronex.react.soil',
  irrigation:'Agronex.react.irrigation',
};

export function getStorageItem(key:string):string|null{
  try{
    const val=localStorage.getItem(key);
    if(val!==null)return val;
    if(key.startsWith('Agronex.')){
      const legacyKey='cropwise.'+key.slice('Agronex.'.length);
      const legacyVal=localStorage.getItem(legacyKey);
      if(legacyVal!==null){
        try{localStorage.setItem(key,legacyVal);}catch{}
        return legacyVal;
      }
    }
    return null;
  }catch{
    return null;
  }
}

export function setStorageItem(key:string,value:string):void{
  try{
    localStorage.setItem(key,value);
  }catch{}
}

export function removeStorageItem(key:string):void{
  try{
    localStorage.removeItem(key);
    if(key.startsWith('Agronex.')){
      localStorage.removeItem('cropwise.'+key.slice('Agronex.'.length));
    }
  }catch{}
}

export function read<T>(key:string,fallback:T):T {
  try{
    const s=getStorageItem(key);
    return s?(JSON.parse(s) as T):fallback;
  }catch{
    return fallback;
  }
}

export function store(key:string,val:unknown){
  try{
    localStorage.setItem(key,JSON.stringify(val));
  }catch{}
}

export function storeSavedProfile(sessionId:string,profile:SavedProfile):void{
  if(!sessionId||!profile)return;
  store(`Agronex.savedProfile.${sessionId}`,profile);
  store(keys.currentSavedProfile,profile);
}

export function readSavedProfile(sessionId?:string|null):SavedProfile|null{
  if(sessionId){
    const byId=read<SavedProfile|null>(`Agronex.savedProfile.${sessionId}`,null)||
               read<SavedProfile|null>(`cropwise.savedProfile.${sessionId}`,null);
    if(byId)return byId;
  }
  const current=read<SavedProfile|null>(keys.currentSavedProfile,null)||
                read<SavedProfile|null>('cropwise.farm.current_saved_profile',null);
  if(current&&(!sessionId||current.sessionId===sessionId))return current;
  return null;
}

export function storeSavedRotation(sessionId:string,rotation:RotationReport):void{
  if(!sessionId||!rotation)return;
  store(`Agronex.rotation.${sessionId}`,rotation);
  store(keys.currentRotation,rotation);
}

export function readSavedRotation(sessionId?:string|null):RotationReport|null{
  if(sessionId){
    const byId=read<RotationReport|null>(`Agronex.rotation.${sessionId}`,null)||
               read<RotationReport|null>(`cropwise.rotation.${sessionId}`,null);
    if(byId)return byId;
  }
  return read<RotationReport|null>(keys.currentRotation,null)||
         read<RotationReport|null>('cropwise.farm.current_rotation',null);
}

export function isAlreadyOnboarded():boolean{
  return getStorageItem(keys.onboarded)==='true';
}

export function isInitialFarmCompleted():boolean{
  const finalized=getStorageItem(keys.finalized)==='true'||
                  getStorageItem(keys.initialComplete)==='true';
  if(finalized)return true;
  const sid=getStorageItem(keys.session);
  const profile=readSavedProfile(sid);
  return Boolean(profile?.completed);
}

export function startProfile(ids:string[],seasonId:number|null):FarmProfile{
  return {
    lastCropState:null,history:[],currentState:null,currentCrop:null,startSeasonId:seasonId,
    goal:null,mustGrow:[...ids],exclude:[],fallowPreference:null,horizonYears:3,
    intercropping:null,soil:{type:null,drainage:null},water:null,irrigationMonths:null,
    pests:null,inputs:{fertilizer:null,manure:null,organicOnly:null},labour:null,
    market:{channel:null,storage:null},plot:{size:null,unit:null,slope:null},risk:null,unknownFields:[]
  };
}

export const sameLocation=(a:Location|{latitude:number;longitude:number}|null,b:Location|{latitude:number;longitude:number}|null)=>
  !!a&&!!b&&Math.abs(a.latitude-b.latitude)<0.00015&&Math.abs(a.longitude-b.longitude)<0.00015;
