import {useCallback,useEffect,useRef,useState} from 'react';
import {ApiError,api,post} from '../api';
import {createFarm,deleteFarm,forgetPlanner,linkPlanner,loadFarms,localFarms,type MappedFarm} from '../farms';
import {loadProfile} from '../plan';
import {getStorageItem,isInitialFarmCompleted,keys,read,readSavedProfile,removeStorageItem,sameLocation,setStorageItem,startProfile,store,storeSavedProfile} from '../storage';
import type {CatalogCrop,FarmProfile,Location,SavedProfile} from '../types';
import {useFieldData} from './useFieldData';
import {usePlan} from './usePlan';
import {useNavigation,type Place} from './useNavigation';

const errorText=(e:unknown)=>e instanceof Error?e.message:String(e);
const isMissing=(e:unknown)=>e instanceof ApiError&&e.status===404;
const nextSeason=(seasons:Array<{id:number;start_month:number}>):number|null=>{
  const now=new Date().getMonth()+1,wait=(m:number)=>((m-now+12)%12)||12;
  return [...seasons].sort((a,b)=>wait(a.start_month)-wait(b.start_month))[0]?.id??null;
};
const answersOf=(r:SavedProfile):FarmProfile=>r.farmProfile||startProfile(r.context.selectedCrops,nextSeason(r.context.seasons));
const waters=(p?:FarmProfile|null)=>p?.water==='some_irrigation'||p?.water==='full_irrigation';
export const placeOf=(f:MappedFarm):Location=>({latitude:f.latitude,longitude:f.longitude,label:f.name,source:'saved farm'});

/** The open farm: where it is, its answers and its plan, and the steps that set it up. */
export function useFarmSession(){
  const nav=useNavigation(place=>onReturn(place));
  const [first]=useState(()=>readSavedProfile(getStorageItem(keys.session)));

  const [farms,setFarms]=useState<MappedFarm[]>(localFarms);
  const [farmsError,setFarmsError]=useState('');
  const [activeFarmId,setActiveFarmId]=useState<string|null>(()=>getStorageItem(keys.activeFarm));
  const [activeFarmName,setActiveFarmName]=useState(()=>getStorageItem(keys.activeFarmName)||'');
  const [setupDone,setSetupDone]=useState(isInitialFarmCompleted);

  const [sessionId,setSessionId]=useState(()=>getStorageItem(keys.session)||'');
  const [location,setLocation]=useState<Location|null>(()=>
    read<Location|null>(keys.location,null)||(first?{...first.context.location,label:null,source:'saved farm'}:null));
  // A place picked for a farm that does not exist yet. The open farm keeps its own place until then.
  const [newPlace,setNewPlace]=useState<Location|null>(null);
  const [addingFarm,setAddingFarm]=useState(false);
  const [newFarmName,setNewFarmName]=useState('');

  const [soil,setSoil]=useState<string>(()=>read<string>(keys.soil,'')||first?.farmProfile?.soil?.type||'unknown');
  const [irrigation,setIrrigation]=useState<boolean>(()=>read<boolean|null>(keys.irrigation,null)??waters(first?.farmProfile));
  const [selected,setSelected]=useState<string[]>(()=>{
    const kept=read<string[]>(keys.selected,[]);
    return kept.length?kept:first?.context.selectedCrops||[];
  });
  const [catalog,setCatalog]=useState<CatalogCrop[]>([]);
  const [saved,setSaved]=useState<SavedProfile|null>(first);
  const [profile,setProfile]=useState<FarmProfile|null>(first?.farmProfile||null);
  const [farmScreen,setFarmScreen]=useState<number>(()=>read(keys.screen,0));
  const [farmBusy,setFarmBusy]=useState(false),[farmError,setFarmError]=useState('');
  const [saveLabel,setSaveLabel]=useState('Ready');

  const field=useFieldData(location);
  const plan=usePlan(first);
  /** Goes up whenever another farm is opened, so late answers about the last one are dropped. */
  const turn=useRef(0);
  const edited=useRef(false),finishing=useRef(false);
  const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const saving=useRef<Promise<unknown>|null>(null);
  const savedRef=useRef(saved);
  savedRef.current=saved;

  useEffect(()=>store(keys.selected,selected),[selected]);
  useEffect(()=>store(keys.screen,farmScreen),[farmScreen]);
  useEffect(()=>store(keys.soil,soil),[soil]);
  useEffect(()=>store(keys.irrigation,irrigation),[irrigation]);
  const lat=location?.latitude,lon=location?.longitude;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- field changes on every render, fetchClimate does not
  useEffect(()=>{if(lat!==undefined&&lon!==undefined)void field.fetchClimate({latitude:lat,longitude:lon});},[lat,lon,field.fetchClimate]);

  // Leaving the setup pages ends "Add another farm". The map is part of it.
  useEffect(()=>{if(nav.view!=='wizard'&&nav.view!=='farm-map')setAddingFarm(false);},[nav.view]);

  const cropsOpen=nav.view==='wizard'&&nav.step===3;
  useEffect(()=>{
    if(cropsOpen&&location&&!field.cropReport&&!field.cropBusy&&!field.cropError)void field.fetchCrops(location,soil,irrigation);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- soil and water count when the farmer presses "Update my results"
  },[cropsOpen,location,field.cropReport,field.cropBusy,field.cropError]);

  const refreshFarms=useCallback(async()=>{
    try{const list=await loadFarms();setFarms(list);setFarmsError('');return list;}
    catch(e){const list=localFarms();setFarms(list);setFarmsError(errorText(e));return list;}
  },[]);

  function adopt(record:SavedProfile){
    edited.current=false;
    setSaved(record);setSelected(record.context.selectedCrops);setProfile(answersOf(record));
    setSoil(record.farmProfile?.soil?.type||'unknown');setIrrigation(waters(record.farmProfile));
  }
  function setPlace(l:Location|null){setLocation(l);if(l)store(keys.location,l);else removeStorageItem(keys.location);}
  function openFarmAs(f:MappedFarm|null,l:Location|null){
    turn.current++;edited.current=false;clearTimeout(timer.current);
    setActiveFarmId(f?.id||null);setActiveFarmName(f?.name||'');setSessionId(f?.plannerSessionId||'');
    for(const [key,value] of [[keys.activeFarm,f?.id],[keys.activeFarmName,f?.name],[keys.session,f?.plannerSessionId]] as const){
      if(value)setStorageItem(key,value);else removeStorageItem(key);
    }
    setAddingFarm(false);setNewPlace(null);
    setSaved(null);setProfile(null);setSelected([]);setFarmScreen(0);setFarmError('');
    setSoil('unknown');setIrrigation(false);
    plan.clear();field.reset(l);setPlace(l);
  }

  // On opening the app: bring back the farm that was open.
  useEffect(()=>{
    void refreshFarms();
    api<{crops:CatalogCrop[]}>('/api/crops').then(r=>setCatalog(r.crops)).catch(()=>{});
    if(!sessionId){if(nav.view==='wizard'&&nav.step>=4)nav.open({view:'wizard',step:location?3:1},true);return;}
    const mine=turn.current;
    void loadProfile(sessionId).catch(()=>null).then(async r=>{
      if(mine!==turn.current||edited.current)return;
      if(!r){if(nav.view==='wizard'&&nav.step>=4)nav.open({view:'wizard',step:3},true);return;}
      adopt(r);setSaveLabel('Answers restored');
      if(!location)setPlace({...r.context.location,label:null,source:'saved farm'});
      if(!r.completed){plan.clear();return;}
      markSetupDone();
      // The plan page makes a plan when there is none. Other pages only show the one there is.
      if(nav.view==='wizard'&&nav.step===5)await plan.open(r);else await plan.restore(r);
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the app opens
  },[]);

  function onReturn(place:Place){
    if(place.view==='wizard'&&place.step===5&&!plan.rotation&&saved?.completed)void plan.open(saved);
  }

  const save=(id:string,p:FarmProfile,finalize:boolean)=>
    post<SavedProfile>('/api/farm-profile',{sessionId:id,farmProfile:p,finalize,context:(savedRef.current||readSavedProfile(id))?.context});

  // Answers are kept on the device at once, and on the server shortly after the last change.
  useEffect(()=>{
    if(!profile||!sessionId||!edited.current)return;
    const context=(savedRef.current||readSavedProfile(sessionId))?.context;
    if(context)storeSavedProfile(sessionId,{sessionId,context,farmProfile:profile,completed:false,updatedAt:new Date().toISOString()});
    setSaveLabel('Saving…');
    const mine=turn.current;
    timer.current=setTimeout(()=>{
      if(finishing.current)return;
      const work=save(sessionId,profile,false);
      saving.current=work;
      work.then(r=>{
        if(mine!==turn.current)return;
        setSaved(r);storeSavedProfile(sessionId,r);setSaveLabel('Saved');setFarmError('');
      }).catch(()=>{
        if(mine===turn.current)setSaveLabel('Saved on this device. We will save it online when you are connected');
      }).finally(()=>{if(saving.current===work)saving.current=null;});
    },650);
    return ()=>clearTimeout(timer.current);
  },[profile,sessionId]);

  function updateProfile(p:FarmProfile){
    edited.current=true;
    setProfile(p);
    setSaved(prev=>prev&&{...prev,completed:false});
    plan.clear();
  }

  function markSetupDone(){setStorageItem(keys.initialComplete,'true');setSetupDone(true);}

  /** Open one of the saved farms, then go where `after` says, or to the next thing it needs. */
  async function activate(f:MappedFarm,after?:(record:SavedProfile|null)=>void){
    openFarmAs(f,placeOf(f));
    const mine=turn.current;
    let record:SavedProfile|null=null;
    try{
      record=await loadProfile(f.plannerSessionId);
    }catch(e){
      if(mine===turn.current)setFarmError(errorText(e));
    }
    if(mine!==turn.current)return;
    if(record){adopt(record);setSaveLabel('Answers restored');if(record.completed)void plan.restore(record);}
    else setSaveLabel('Ready');
    if(after)after(record);
    else if(record?.completed)nav.goTo('home');
    else nav.go(record?4:2);
  }

  const setupActive=!setupDone||addingFarm;
  function beginFarm(){setAddingFarm(true);setNewPlace(null);setNewFarmName('');setFarmError('');nav.go(1);}
  const pickPlace=(l:Location)=>addingFarm?setNewPlace(l):setPlace(l);

  async function createPointFarm(){
    const place=addingFarm?newPlace:location;
    if(!place||!newFarmName.trim())return;
    setFarmBusy(true);setFarmError('');
    try{
      const farm=await createFarm({name:newFarmName.trim(),latitude:place.latitude,longitude:place.longitude});
      openFarmAs(farm,place);
      nav.go(2);
      await refreshFarms();
    }catch(e){setFarmError(errorText(e));}
    finally{setFarmBusy(false);}
  }

  async function removeFarm(id:string){
    const farm=farms.find(f=>f.id===id);
    if(!farm)return;
    const left=await deleteFarm(farm);
    setFarms(left);
    if(activeFarmId!==id)return;
    if(left[0])await activate(left[0],()=>{});
    else openFarmAs(null,null);
  }

  /** Step 3 to 4: tie the chosen crops to this farm and open its questions. */
  async function startQuestions(){
    if(!location){nav.go(1);return;}
    if(selected.length<2){field.setCropError('Choose at least two crops.');nav.go(3);return;}
    const known=saved||readSavedProfile(sessionId);
    const sameCrops=!!known&&[...selected].sort().join()===[...known.context.selectedCrops].sort().join();
    if(known&&sessionId&&sameCrops&&sameLocation(known.context.location,location)){
      if(!profile)adopt(known);
      nav.go(4);
      return;
    }
    setFarmBusy(true);setFarmError('');
    try{
      const previous=sessionId,id=previous&&!known?previous:crypto.randomUUID();
      const made=await post<SavedProfile>('/api/farm-profile/context',{sessionId:id,latitude:location.latitude,longitude:location.longitude,selectedCrops:selected},60000);
      if(activeFarmId&&id!==previous){
        await linkPlanner(activeFarmId,id).catch(async e=>{
          if(!isMissing(e))throw e;
          await loadFarms(); // Puts the farm back if the server lost it.
          await linkPlanner(activeFarmId,id);
        });
        forgetPlanner(previous);
      }
      turn.current++;edited.current=false;
      storeSavedProfile(id,made);setStorageItem(keys.session,id);setSessionId(id);
      setSaved(made);setProfile(answersOf(made));setFarmScreen(0);setSaveLabel('Ready');
      plan.clear();
      nav.go(4);
      void refreshFarms();
    }catch(e){field.setCropError(errorText(e));}
    finally{setFarmBusy(false);}
  }

  async function finish(answers=profile){
    if(!answers||!sessionId)return;
    finishing.current=true;
    setFarmBusy(true);setFarmError('');
    try{
      clearTimeout(timer.current);
      await saving.current?.catch(()=>{});
      const r=await save(sessionId,answers,true);
      edited.current=false;
      storeSavedProfile(sessionId,r);
      setSaved(r);setProfile(r.farmProfile);setSaveLabel('Saved');
      // The plan is not chosen yet: the farmer still compares the options.
      markSetupDone();
      nav.go(5);
      void refreshFarms();
      await plan.open(r);
    }catch(e){setFarmError(errorText(e));}
    finally{finishing.current=false;setFarmBusy(false);}
  }

  async function saveNow(){
    if(!profile||!sessionId)return;
    clearTimeout(timer.current);
    setSaveLabel('Saving…');
    try{const r=await save(sessionId,profile,!!saved?.completed);setSaved(r);storeSavedProfile(sessionId,r);setSaveLabel('Saved');setFarmError('');}
    catch(e){setFarmError(errorText(e));setSaveLabel('Saved on this device');}
  }

  async function openPlan(){
    if(!saved?.completed){
      if(!location){nav.go(1);return;}
      if(!saved){await startQuestions();return;}
      setFarmError('Finish your farm details, then press Create my plan.');
      nav.go(4);
      return;
    }
    nav.go(5);
    if(!plan.rotation)await plan.open(saved);
  }
  async function choosePlan(optionId:string){
    setStorageItem(keys.finalized,'true');
    markSetupDone();
    nav.goTo('home');
    await plan.choose(saved,optionId);
  }

  function visit(step:number){
    if(step===5){void openPlan();return;}
    if(step===4){if(saved&&sessionId)nav.go(4);else void startQuestions();return;}
    nav.go(step>1&&!location?1:step);
  }

  return {
    nav,field,plan,farms,farmsError,refreshFarms,activeFarmId,activeFarmName,setupDone,setupActive,addingFarm,
    location,newPlace:addingFarm?newPlace:location,pickPlace,newFarmName,setNewFarmName,
    soil,setSoil,irrigation,setIrrigation,selected,setSelected,catalog,saved,profile,farmScreen,setFarmScreen,
    farmBusy,farmError,saveLabel,sessionId,
    activate,beginFarm,createPointFarm,removeFarm,startQuestions,updateProfile,finish,saveNow,openPlan,choosePlan,visit,
    regenerate:()=>saved?.completed?plan.open(saved,true):openPlan(),
  };
}
