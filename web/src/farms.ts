import {ApiError,api,query} from './api';
import {restoreProfile} from './plan';
import {getStorageItem,read,readSavedProfile,removeStorageItem,setStorageItem,store,keys} from './storage';

export type MappedFarm={
  id:string;
  name:string;
  coordinates:number[][];
  areaHectares:number|null;
  plannerSessionId:string;
  latitude:number;
  longitude:number;
  hasBoundary:boolean;
  profileStatus:'not_started'|'draft'|'ready';
  lastCropName?:string|null;
};

const COPY='Agronex.farms';

function token():string{
  let id=getStorageItem(keys.mapSession);
  if(!id){id=crypto.randomUUID();setStorageItem(keys.mapSession,id);}
  return id;
}
/** The anonymous mark that says which farms belong to this browser. */
export const farmAuth=()=>({'X-Agronex-Session':token()});

/** This browser's own copy, used when the server cannot be reached or lost its data. */
export function localFarms():MappedFarm[]{
  const copy=read<MappedFarm[]|null>(COPY,null);
  if(Array.isArray(copy))return copy;
  // Earlier versions kept no copy of the list, but did remember the open farm and its answers.
  const id=getStorageItem(keys.activeFarm),planner=getStorageItem(keys.session);
  const place=readSavedProfile(planner)?.context?.location;
  if(!id||!planner||!place)return [];
  return [{id,plannerSessionId:planner,name:getStorageItem(keys.activeFarmName)||'My farm',coordinates:[],areaHectares:null,
    latitude:place.latitude,longitude:place.longitude,hasBoundary:false,profileStatus:'draft'}];
}
const keep=(farms:MappedFarm[])=>{store(COPY,farms);return farms;};
const list=async()=>(await api<{farms:MappedFarm[]}>('/api/mapped-farms',{headers:farmAuth()})).farms;

/** Farms on the server. Any that this browser knows and the server lost are put back first. */
export async function loadFarms():Promise<MappedFarm[]>{
  const known=localFarms();
  const farms=await list();
  const lost=known.filter(k=>!farms.some(f=>f.id===k.id));
  if(!lost.length)return keep(farms);
  await api('/api/mapped-farms/restore',{method:'POST',headers:farmAuth(),body:JSON.stringify({farms:lost})});
  // The answers go back too, so each farm shows its true state in the list.
  await Promise.all(lost.map(f=>{const saved=readSavedProfile(f.plannerSessionId);return saved&&restoreProfile(saved).catch(()=>null);}));
  return keep(await list());
}

/** Everything this browser holds about one farm. */
export function forgetPlanner(id:string){
  for(const key of ['savedProfile.','rotation.','chosen.strategy.'])removeStorageItem('Agronex.'+key+id);
  if(readSavedProfile()?.sessionId===id)removeStorageItem(keys.currentSavedProfile);
  if(read<{sessionId:string}|null>(keys.draft,null)?.sessionId===id)removeStorageItem(keys.draft);
}

export async function deleteFarm(farm:MappedFarm):Promise<MappedFarm[]>{
  try{await api(`/api/mapped-farms/${query(farm.id)}`,{method:'DELETE',headers:farmAuth()});}
  catch(e){if(!(e instanceof ApiError&&e.status===404))throw e;}
  forgetPlanner(farm.plannerSessionId);
  return keep(localFarms().filter(f=>f.id!==farm.id));
}

/** Settings > Reset: the server first, so nothing is left behind there if the connection drops. */
export async function deleteEverything():Promise<void>{
  const all=Object.keys(localStorage);
  const planners=[...new Set(all.map(k=>k.match(/\.savedProfile\.(.+)$/)?.[1]).concat(getStorageItem(keys.session)||undefined).filter((x):x is string=>!!x))];
  await api('/api/farm-data/delete',{method:'POST',headers:farmAuth(),body:JSON.stringify({plannerSessionIds:planners.slice(0,200)})});
  all.filter(k=>/^(Agronex|cropwise)\./.test(k)).forEach(k=>localStorage.removeItem(k));
}

export const createFarm=(body:object)=>api<MappedFarm>('/api/mapped-farms',{method:'POST',headers:farmAuth(),body:JSON.stringify(body)});
export const saveBoundary=(id:string,coordinates:number[][])=>
  api<MappedFarm>(`/api/mapped-farms/${query(id)}/boundary`,{method:'PATCH',headers:farmAuth(),body:JSON.stringify({coordinates})});
export const linkPlanner=(id:string,plannerSessionId:string)=>
  api(`/api/mapped-farms/${query(id)}/planner`,{method:'PATCH',headers:farmAuth(),body:JSON.stringify({plannerSessionId})});
