import {ApiError,api,post,query} from './api';
import {getStorageItem,readSavedProfile,readSavedRotation,storeSavedProfile,storeSavedRotation} from './storage';
import type {RotationOption,RotationReport,SavedProfile} from './types';

/** The plan the farmer picked, or the first one while they are still comparing. */
export function chosenOption(report:RotationReport|null|undefined):RotationOption|undefined{
  return report?.options.find(o=>o.id===report.chosenOptionId)||report?.options[0];
}

/** A plan is only valid for the farm and the answers it was made from. */
export function planMatches(report:RotationReport|null,saved:SavedProfile|null):report is RotationReport{
  if(!report||!saved||!saved.completed||report.sessionId!==saved.sessionId)return false;
  if(report.profileKey&&saved.profileKey)return report.profileKey===saved.profileKey;
  return report.profileUpdatedAt===saved.updatedAt;
}

export function restoreProfile(saved:SavedProfile):Promise<SavedProfile>{
  return post<SavedProfile>('/api/farm-profile/rehydrate',{
    sessionId:saved.sessionId,context:saved.context,farmProfile:saved.farmProfile,
    completed:saved.completed,updatedAt:saved.updatedAt
  });
}

const time=(p:SavedProfile)=>Date.parse(p.updatedAt)||0;

/** A farm's answers: the newer of the server's and this browser's copy. Null when neither has any. */
export async function loadProfile(id:string):Promise<SavedProfile|null>{
  const local=readSavedProfile(id);
  try{
    const remote=await api<SavedProfile>(`/api/farm-profile?session_id=${query(id)}`);
    const newest=local&&time(local)>time(remote)?await restoreProfile(local).catch(()=>local):remote;
    storeSavedProfile(id,newest);
    return newest;
  }catch(e){
    if(!local){
      if(e instanceof ApiError&&e.status===404)return null;
      throw e;
    }
    if(!(e instanceof ApiError&&e.status===404))return local;
    const back=await restoreProfile(local).catch(()=>local);
    storeSavedProfile(id,back);
    return back;
  }
}

/** Earlier versions kept the choice in the browser only. Carry it over once. */
function withEarlierChoice(report:RotationReport):RotationReport{
  if(report.chosenOptionId)return report;
  const id=getStorageItem('Agronex.chosen.strategy.'+report.sessionId);
  return id&&report.options.some(o=>o.id===id)?{...report,chosenOptionId:id}:report;
}

const isMissing=(e:unknown)=>e instanceof ApiError&&(e.status===404||e.status===422);

/**
 * The current plan for this farm, or null when one must be made.
 * If the server lost its copy, the browser's copy is put back first.
 */
export async function loadPlan(saved:SavedProfile):Promise<RotationReport|null>{
  const local=readSavedRotation(saved.sessionId);
  const usable=planMatches(local,saved)?withEarlierChoice(local):null;
  try{
    const report=withEarlierChoice(await api<RotationReport>(`/api/rotation?session_id=${query(saved.sessionId)}`));
    storeSavedRotation(saved.sessionId,report);
    return report;
  }catch(e){
    if(!usable){
      if(isMissing(e))return null;
      throw e;
    }
    if(isMissing(e))return putPlanBack(saved,usable).catch(()=>usable);
    return usable;
  }
}

export async function putPlanBack(saved:SavedProfile,report:RotationReport):Promise<RotationReport>{
  storeSavedProfile(saved.sessionId,await restoreProfile(saved));
  const restored=await post<RotationReport>('/api/rotation/rehydrate',{sessionId:saved.sessionId,report});
  storeSavedRotation(saved.sessionId,restored);
  return restored;
}

/** Run a request that needs the plan on the server, putting the plan back once if it is gone. */
export async function withPlanOnServer<T>(saved:SavedProfile|null,report:RotationReport,run:()=>Promise<T>):Promise<T>{
  try{return await run();}
  catch(e){
    if(!isMissing(e)||!saved||!planMatches(report,saved))throw e;
    await putPlanBack(saved,report);
    return run();
  }
}

export async function makePlan(record:SavedProfile):Promise<RotationReport>{
  const plan=await post<RotationReport>('/api/rotation/generate',{
    sessionId:record.sessionId,context:record.context,farmProfile:record.farmProfile
  },60000);
  storeSavedRotation(record.sessionId,plan);
  return plan;
}
