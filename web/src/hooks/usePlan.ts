import {useRef,useState} from 'react';
import {post} from '../api';
import {loadPlan,makePlan,planMatches,withPlanOnServer} from '../plan';
import {readSavedRotation,storeSavedRotation} from '../storage';
import type {RotationReport,SavedProfile} from '../types';

/** The planting plan of the open farm. */
export function usePlan(initial:SavedProfile|null){
  const [rotation,setRotation]=useState<RotationReport|null>(()=>{
    const local=readSavedRotation(initial?.sessionId);
    return planMatches(local,initial)?local:null;
  });
  const [planBusy,setBusy]=useState(false),[planError,setError]=useState('');
  const turn=useRef(0);

  /** Load the farm's plan, or make one. A plan made from other answers is never reused. */
  async function open(record:SavedProfile,again=false){
    const mine=++turn.current;
    setBusy(true);setError('');
    try{
      const plan=(again?null:await loadPlan(record))||await makePlan(record);
      if(mine===turn.current)setRotation(plan);
    }catch(e){
      if(mine===turn.current){setError(e instanceof Error?e.message:String(e));if(!again)setRotation(null);}
    }finally{if(mine===turn.current)setBusy(false);}
  }
  /** Show the farm's plan if there is one, without making a new one. */
  async function restore(record:SavedProfile){
    const mine=++turn.current;
    const plan=await loadPlan(record).catch(()=>null);
    if(mine===turn.current)setRotation(plan);
  }
  function clear(){turn.current++;setRotation(null);setBusy(false);setError('');}
  async function choose(record:SavedProfile|null,optionId:string){
    if(!rotation)return;
    const picked={...rotation,chosenOptionId:optionId};
    setRotation(picked);
    storeSavedRotation(rotation.sessionId,picked);
    await withPlanOnServer(record,picked,()=>post('/api/rotation/choose',{sessionId:rotation.sessionId,optionId})).catch(()=>{});
  }
  return {rotation,setRotation,planBusy,planError,setPlanError:setError,open,restore,clear,choose};
}
