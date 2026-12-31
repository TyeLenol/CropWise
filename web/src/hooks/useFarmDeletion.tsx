import {useState} from 'react';
import {DeleteFarmDialog} from '../components/ConfirmModal';
import type {MappedFarm} from '../farms';

/** Ask first, then delete. If deleting fails, the question stays open and says why. */
export function useFarmDeletion(onDelete:(id:string)=>Promise<void>){
  const [farm,setFarm]=useState<MappedFarm|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
  async function confirm(){
    setBusy(true);setError('');
    try{await onDelete(farm!.id);setFarm(null);}
    catch(e){setError(e instanceof Error?e.message:String(e));}
    finally{setBusy(false);}
  }
  return {
    ask:(f:MappedFarm)=>{setError('');setFarm(f);},
    dialog:farm&&<DeleteFarmDialog name={farm.name} busy={busy} error={error} onConfirm={confirm} onCancel={()=>setFarm(null)}/>,
  };
}
