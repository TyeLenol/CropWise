import {useCallback,useEffect,useRef,useState} from 'react';
import {Leaf,MapPin,House,Store,Settings,Volume2,VolumeX,Plus,X,Check,ChevronRight,Globe,PanelLeftClose,PanelLeftOpen} from 'lucide-react';
import {api,post,query} from './api';
import {keys,read,store,sameLocation,startProfile,getStorageItem,setStorageItem,storeSavedProfile,readSavedProfile,storeSavedRotation,readSavedRotation,isAlreadyOnboarded,isInitialFarmCompleted} from './storage';
import type {Location,Climate,CropReport,CatalogCrop,FarmProfile,SavedProfile,RotationReport} from './types';
import {LocationPage} from './pages/LocationPage';
import {ClimatePage} from './pages/ClimatePage';
import {CropsPage} from './pages/CropsPage';
import {FarmPage} from './pages/FarmPage';
import {RotationPage} from './pages/RotationPage';
import {Button,Status,Loading} from './components/UI';
import {LanguageGate} from './components/LanguageGate';
import {I18nProvider,text} from './i18n';
import type {LanguageChoice} from './components/LanguageGate';
import {LiveTranslation} from './components/LiveTranslation';
import type {TranslationState} from './components/LiveTranslation';
import {DashboardPage} from './pages/DashboardPage';
import {FarmMapPage} from './pages/FarmMapPage';
import type {MappedFarm} from './pages/FarmMapPage';
import {FarmDetailPage} from './pages/FarmDetailPage';
import {FarmListPage} from './pages/FarmListPage';
import {MarketPage} from './pages/MarketPage';
import {SettingsPage} from './pages/SettingsPage';
import {SettingsSheet} from './components/SettingsSheet';
import {Onboarding} from './components/Onboarding';

const STEPS=['Location','Growing seasons','Crops','Farm details','My plan'];
const nextSeason=(seasons:Array<{id:number;start_month:number}>):number|null=>{
  if(!seasons.length)return null;
  const current=new Date().getMonth()+1;
  return [...seasons].sort((a,b)=>(((a.start_month-current+12)%12)||12)-(((b.start_month-current+12)%12)||12))[0].id;
};
const legacySession=<T,>(key:string,fallback:T):T=>{
  try{const raw=sessionStorage.getItem(key);return raw?JSON.parse(raw) as T:fallback;}catch{return fallback;}
};
const ACTIVE_FARM_KEY='Agronex.active-mapped-farm';
const MAP_SESSION_KEY='Agronex.anonymous.map.session';
const mapAuth=()=>{
  let token=localStorage.getItem(MAP_SESSION_KEY)||localStorage.getItem('cropwise.anonymous.map.session');
  if(!token){token=crypto.randomUUID();localStorage.setItem(MAP_SESSION_KEY,token);}
  return {'X-Agronex-Session':token,'X-CropWise-Session':token};
};
function errorText(e:unknown){return e instanceof Error?e.message:String(e);}

if (typeof window !== 'undefined' && (window.location.search.includes('reset') || window.location.search.includes('clear'))) {
  try {
    localStorage.clear();
    sessionStorage.clear();
    const url = new URL(window.location.href);
    url.searchParams.delete('reset');
    url.searchParams.delete('clear');
    window.history.replaceState({}, '', url.pathname);
  } catch {}
}

export default function App(){
  const isReallyFinalized=()=>isInitialFarmCompleted();

  const [language,setLanguage]=useState<LanguageChoice|null>(()=>{
    const value=getStorageItem(keys.language);
    return ['en','tw','ee'].includes(value||'')?value as LanguageChoice:null;
  });
  const [onboarded,setOnboarded]=useState(()=>isAlreadyOnboarded());
  const [initialFarmComplete,setInitialFarmComplete]=useState(()=>isInitialFarmCompleted());
  const [addingFarm,setAddingFarm]=useState(false);
  const [menu,setMenu]=useState(false);
  const [setupFarmName,setSetupFarmName]=useState('');
  const [detailFarm,setDetailFarm]=useState<MappedFarm|null>(null);
  const [switcherOpen,setSwitcherOpen]=useState(false);
  const [farmsList,setFarmsList]=useState<MappedFarm[]>([]);

  const tr=(key:string,vars:Record<string,string|number>={})=>text(key,language||'en',vars);
  const [largeText,setLargeText]=useState(()=>getStorageItem('Agronex.large-text')==='true');
  const [contrast,setContrast]=useState(()=>getStorageItem('Agronex.high-contrast')==='true');
  const [reduceMotion,setReduceMotion]=useState(()=>getStorageItem('Agronex.reduce-motion')==='true');
  // Laptop sidebar: icons only when collapsed. Phones keep the bottom pill either way.
  const [navCollapsed,setNavCollapsed]=useState(()=>getStorageItem('Agronex.sidebar-collapsed')==='true');
  const toggleNavCollapsed=()=>setNavCollapsed(v=>{setStorageItem('Agronex.sidebar-collapsed',String(!v));return !v;});
  const [settingsOpen,setSettingsOpen]=useState(false);
  const [voice,setVoice]=useState<'male_low'|'male_high'|'female'>(()=>{
    const v=getStorageItem('Agronex.voice');
    return v==='female'||v==='male_high'?v:'male_low';
  });
  const [speechSpeed,setSpeechSpeed]=useState<number>(()=>{
    const v=Number(getStorageItem('Agronex.speech-speed'));
    return [0.7,0.82,1].includes(v)?v:0.82;
  });
  const [speaking,setSpeaking]=useState(false);
  const quickAudioRef=useRef<HTMLAudioElement|null>(null);
  const [translationState,setTranslationState]=useState<TranslationState>('english');

  const [view,setView]=useState<'home'|'farms'|'farm-detail'|'farm-map'|'market'|'settings'|'wizard'>(()=>{
    if(!isInitialFarmCompleted())return 'wizard';
    return read<'home'|'farms'|'farm-detail'|'farm-map'|'market'|'settings'|'wizard'>(keys.view,'home');
  });

  useEffect(()=>{
    store(keys.view,view);
  },[view]);

  const changeLanguage=(v:LanguageChoice)=>{setStorageItem('Agronex.language',v);setLanguage(v);};
  const toggleLargeText=()=>setLargeText(v=>{setStorageItem('Agronex.large-text',String(!v));return !v;});
  const toggleContrast=()=>setContrast(v=>{setStorageItem('Agronex.high-contrast',String(!v));return !v;});
  const toggleReduceMotion=()=>setReduceMotion(v=>{setStorageItem('Agronex.reduce-motion',String(!v));return !v;});

  useEffect(() => {
    document.documentElement.classList.toggle('cw-high-contrast', contrast);
    document.documentElement.classList.toggle('cw-large-text', largeText);
    document.documentElement.classList.toggle('cw-reduce-motion', reduceMotion);
  }, [contrast, largeText, reduceMotion]);

  const [step,setStep]=useState(()=>{
    const s=Number(read(keys.step,1));
    return Math.max(1,Math.min(5,s||1));
  });

  const [sessionId,setSessionId]=useState(()=>getStorageItem(keys.session)||'');
  const cachedInitialProfile=readSavedProfile(getStorageItem(keys.session));
  const cachedInitialRotation=readSavedRotation(getStorageItem(keys.session));

  const [location,setLocation]=useState<Location|null>(()=>{
    const loc=read<Location|null>(keys.location,legacySession<Location|null>('Agronex.stage1.location',null));
    if(loc)return loc;
    if(cachedInitialProfile?.context?.location){
      return {...cachedInitialProfile.context.location,label:null,source:'saved farm'};
    }
    return null;
  });
  const [climate,setClimate]=useState<Climate|null>(null),[climateBusy,setClimateBusy]=useState(false),[climateError,setClimateError]=useState('');
  const [cropReport,setCropReport]=useState<CropReport|null>(null),[cropBusy,setCropBusy]=useState(false),[cropError,setCropError]=useState('');

  const [soil,setSoil]=useState<string>(()=>{
    const s=read<string>(keys.soil,'');
    if(s&&s!=='unknown')return s;
    return cachedInitialProfile?.farmProfile?.soil?.type||'unknown';
  });
  const [irrigation,setIrrigation]=useState<boolean>(()=>{
    const i=read<boolean|null>(keys.irrigation,null);
    if(i!==null)return i;
    return cachedInitialProfile?.farmProfile?.water==='some_irrigation'||cachedInitialProfile?.farmProfile?.water==='full_irrigation';
  });

  const [selected,setSelected]=useState<string[]>(()=>{
    const sel=read<string[]>(keys.selected,legacySession<string[]>('Agronex.stage3.shortlist',[]));
    if(sel&&sel.length>0)return sel;
    if(cachedInitialProfile?.context?.selectedCrops?.length){
      return cachedInitialProfile.context.selectedCrops;
    }
    return [];
  });

  const [catalog,setCatalog]=useState<CatalogCrop[]>([]);
  const [activeFarmId,setActiveFarmId]=useState<string|null>(()=>getStorageItem(ACTIVE_FARM_KEY));
  const [activeFarmName,setActiveFarmName]=useState<string>(()=>getStorageItem(ACTIVE_FARM_KEY+'.name')||'Farm A');
  const [saved,setSaved]=useState<SavedProfile|null>(()=>cachedInitialProfile);
  const [profile,setProfile]=useState<FarmProfile|null>(()=>{
    if(cachedInitialProfile?.farmProfile)return cachedInitialProfile.farmProfile;
    const draft=read<{sessionId:string;profile:FarmProfile}|null>(keys.draft,null);
    if(draft?.profile)return draft.profile;
    return null;
  });
  const [farmScreen,setFarmScreen]=useState(()=>read(keys.screen,0));
  const [farmBusy,setFarmBusy]=useState(false),[farmError,setFarmError]=useState(''),[saveLabel,setSaveLabel]=useState(cachedInitialProfile?'Answers restored':'Ready');
  const [rotation,setRotation]=useState<RotationReport|null>(()=>cachedInitialRotation);
  const [planBusy,setPlanBusy]=useState(false),[planError,setPlanError]=useState('');

  const profileReady=!!saved?.completed||!!cachedInitialProfile?.completed,requestToken=useRef(0),skipAutoSave=useRef(true);
  const draftTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const pendingDraft=useRef<Promise<SavedProfile>|null>(null);

  const setupActive=!initialFarmComplete||addingFarm;

  const loadFarmsList=useCallback(async()=>{
    try{
      const res=await api<{farms:MappedFarm[]}>('/api/mapped-farms',{headers:mapAuth()});
      setFarmsList(res.farms||[]);
      return res.farms||[];
    }catch{
      setFarmsList([]);
      return [];
    }
  },[]);

  useEffect(()=>{
    localStorage.setItem('Agronex.open_app','true');
  },[]);

  useEffect(()=>{
    void loadFarmsList();
  },[loadFarmsList,activeFarmId]);

  const goHome=()=>{setView('home');store('Agronex.react.view','home');setSwitcherOpen(false);window.scrollTo(0,0);};
  const goMap=()=>{setView('farms');store('Agronex.react.view','farms');setDetailFarm(null);setSwitcherOpen(false);window.scrollTo(0,0);};
  const goMarkets=()=>{setView('market');store('Agronex.react.view','market');setSwitcherOpen(false);window.scrollTo(0,0);};
  const goSettings=()=>{setView('settings');store('Agronex.react.view','settings');setSwitcherOpen(false);window.scrollTo(0,0);};

  // WCAG 2.4.3: when a wizard step changes, move keyboard and screen-reader
  // focus to the new step's heading instead of leaving it on the old button.
  const stepFocusReady=useRef(false);
  useEffect(()=>{
    if(view!=='wizard')return;
    if(!stepFocusReady.current){stepFocusReady.current=true;return;}
    const frame=requestAnimationFrame(()=>{
      const heading=document.querySelector<HTMLElement>('.wizard-card h2, .stage-content h1, .stage-content h2');
      if(!heading)return;
      if(!heading.hasAttribute('tabindex'))heading.setAttribute('tabindex','-1');
      heading.focus({preventScroll:true});
    });
    return ()=>cancelAnimationFrame(frame);
  },[step,view]);

  const go=(s:number)=>{
    setView('wizard');
    store('Agronex.react.view','wizard');
    setStep(s);
    store(keys.step,s);
    setSwitcherOpen(false);
    window.scrollTo({top:0,behavior:'smooth'});
  };

  const quickListen=async()=>{
    if(speaking){
      if(quickAudioRef.current){
        quickAudioRef.current.pause();
        quickAudioRef.current=null;
      }
      if('speechSynthesis' in window)window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const content=document.querySelector('.eco-home,.screen-main,.stage-content')?.textContent?.replace(/\s+/g,' ').trim()||'Agronex is ready.';
    const textToRead=content.slice(0,800);
    const targetLang=language||'en';

    setSpeaking(true);

    try{
      const res=await fetch('/api/language/speak',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({
          text:textToRead,
          language:targetLang,
          speaker_id:voice||'female'
        })
      });
      if(!res.ok)throw new Error('Khaya audio failed');
      const blob=await res.blob();
      const url=URL.createObjectURL(blob);
      const audio=new Audio(url);
      audio.playbackRate=speechSpeed;
      quickAudioRef.current=audio;
      audio.onended=()=>{setSpeaking(false);URL.revokeObjectURL(url);};
      audio.onerror=()=>{setSpeaking(false);URL.revokeObjectURL(url);};
      await audio.play();
    }catch{
      if('speechSynthesis' in window){
        window.speechSynthesis.cancel();
        const speech=new SpeechSynthesisUtterance(textToRead.slice(0,1500));
        speech.lang=targetLang==='tw'?'ak':targetLang==='ee'?'ee':'en-GB';
        speech.rate=speechSpeed;
        speech.onend=()=>setSpeaking(false);
        speech.onerror=()=>setSpeaking(false);
        window.speechSynthesis.speak(speech);
      }else{
        setSpeaking(false);
      }
    }
  };

  const resetLocalData=(skipConfirm=false)=>{
    if(!skipConfirm && !window.confirm('Reset all saved farms, plans and local preferences on this device? This cannot be undone.'))return;
    Object.keys(localStorage).filter(k=>k.startsWith('Agronex.')||k.startsWith('cropwise.')).forEach(k=>localStorage.removeItem(k));
    window.location.reload();
  };

  const fetchClimate=useCallback(async(l:Location)=>{
    const token=++requestToken.current;setClimateBusy(true);setClimateError('');
    try{
      const r=await api<Climate>(`/api/climate?lat=${query(l.latitude)}&lon=${query(l.longitude)}`);
      if(token===requestToken.current){setClimate(r);return r;}
    }catch(e){
      if(token===requestToken.current){setClimateError(errorText(e));setClimate(null);}
    }finally{
      if(token===requestToken.current)setClimateBusy(false);
    }
    return null;
  },[]);

  const fetchCrops=useCallback(async(l:Location,s:string,ir:boolean)=>{
    const token=++requestToken.current;setCropBusy(true);setCropError('');
    try{
      const r=await post<CropReport>('/api/suitability',{latitude:l.latitude,longitude:l.longitude,soil_type:s,irrigation:ir,farm_size_hectares:null});
      if(token===requestToken.current){setCropReport(r);return r;}
    }catch(e){
      if(token===requestToken.current){setCropError(errorText(e));setCropReport(null);}
    }finally{
      if(token===requestToken.current)setCropBusy(false);
    }
    return null;
  },[]);

  const openClimate=async()=>{if(!location)return;go(2);if(!climate||!sameLocation(climate.location,location))await fetchClimate(location);};
  const openCrops=async()=>{if(!location)return;go(3);if(!cropReport||!sameLocation(cropReport.location,location))await fetchCrops(location,soil,irrigation);};
  const toggleCrop=(id:string)=>setSelected(items=>items.includes(id)?items.filter(x=>x!==id):[...items,id]);

  const saveProfile=useCallback(async(p:FarmProfile,finalize:boolean,id=sessionId)=>{
    if(!id)throw new Error('Select your crops to start the farm profile.');
    const res=await post<SavedProfile>('/api/farm-profile',{
      sessionId:id,
      farmProfile:p,
      finalize,
      context:saved?.context||readSavedProfile(id)?.context
    });
    storeSavedProfile(id,res);
    return res;
  },[sessionId,saved]);

  useEffect(()=>{
    if(!profile||!sessionId)return;
    if(skipAutoSave.current){skipAutoSave.current=false;return;}
    store(keys.draft,{sessionId,profile});
    const currentContext=saved?.context||readSavedProfile(sessionId)?.context;
    if(currentContext){
      storeSavedProfile(sessionId,{
        sessionId,
        context:currentContext,
        farmProfile:profile,
        completed:false,
        updatedAt:new Date().toISOString()
      });
    }
    setSaveLabel('Saving…');
    const timer=setTimeout(()=>{
      const operation=saveProfile(profile,false);
      pendingDraft.current=operation;
      operation.then(r=>{
        setSaved(r);
        storeSavedProfile(sessionId,r);
        setSaveLabel('Saved');
        setFarmError('');
      }).catch(e=>{
        setSaveLabel('Saved on device');
        setFarmError(`Could not save to the server: ${errorText(e)}.`);
      }).finally(()=>{if(pendingDraft.current===operation)pendingDraft.current=null;});
    },650);
    draftTimer.current=timer;
    return()=>{clearTimeout(timer);if(draftTimer.current===timer)draftTimer.current=null;};
  },[profile,sessionId,saved,saveProfile]);

  const updateProfile=(p:FarmProfile)=>{
    skipAutoSave.current=false;
    setProfile(p);
    setSaved(prev=>prev?{...prev,completed:false}:prev);
    setRotation(null);
  };

  async function restoreFarm(id:string){
    const localProfile=readSavedProfile(id);
    try{
      const r=await api<SavedProfile>(`/api/farm-profile?session_id=${query(id)}`);
      setSaved(r);setSessionId(id);setSaveLabel('Answers restored');
      storeSavedProfile(id,r);
      if(!location){
        const l:Location={...r.context.location,label:null,source:'saved farm'};
        setLocation(l);store(keys.location,l);
      }
      setSelected(r.context.selectedCrops);
      let draft=read<{sessionId:string;profile:FarmProfile}|null>(keys.draft,null);
      skipAutoSave.current=true;
      setProfile(r.completed?r.farmProfile||startProfile(r.context.selectedCrops,nextSeason(r.context.seasons)):draft?.sessionId===id?draft.profile:r.farmProfile||startProfile(r.context.selectedCrops,nextSeason(r.context.seasons)));
      return r;
    }catch{
      if(localProfile){
        setSaved(localProfile);setSessionId(id);setSaveLabel('Answers restored');
        if(!location){
          const l:Location={...localProfile.context.location,label:null,source:'saved farm'};
          setLocation(l);store(keys.location,l);
        }
        setSelected(localProfile.context.selectedCrops);
        let draft=read<{sessionId:string;profile:FarmProfile}|null>(keys.draft,null);
        skipAutoSave.current=true;
        setProfile(localProfile.completed?localProfile.farmProfile||startProfile(localProfile.context.selectedCrops,nextSeason(localProfile.context.seasons)):draft?.sessionId===id?draft.profile:localProfile.farmProfile||startProfile(localProfile.context.selectedCrops,nextSeason(localProfile.context.seasons)));
        void post<SavedProfile>('/api/farm-profile/rehydrate',{
          sessionId:id,
          context:localProfile.context,
          farmProfile:localProfile.farmProfile,
          completed:localProfile.completed
        }).catch(()=>{});
        return localProfile;
      }
      setSaveLabel('Could not restore saved session');
      return null;
    }
  }

  async function activateMappedFarm(l:Location,f:MappedFarm,afterNav?:()=>void){
    requestToken.current++;
    skipAutoSave.current=true;
    setActiveFarmId(f.id);
    setActiveFarmName(f.name);
    localStorage.setItem(ACTIVE_FARM_KEY,f.id);
    localStorage.setItem(ACTIVE_FARM_KEY+'.name',f.name);
    setClimate(null);setCropReport(null);setRotation(null);setSelected([]);store(keys.selected,[]);
    setSaved(null);setProfile(null);setFarmScreen(0);
    setSessionId(f.plannerSessionId);localStorage.setItem(keys.session,f.plannerSessionId);
    setSoil('unknown');setIrrigation(false);
    setLocation(l);store(keys.location,l);
    localStorage.removeItem(keys.draft);
    let record:SavedProfile|null=null;
    try{
      record=await api<SavedProfile>(`/api/farm-profile?session_id=${query(f.plannerSessionId)}`);
      setSaved(record);setSelected(record.context.selectedCrops);
      storeSavedProfile(f.plannerSessionId,record);
      skipAutoSave.current=true;
      setProfile(record.farmProfile||startProfile(record.context.selectedCrops,nextSeason(record.context.seasons)));
      const farmSoil=record.farmProfile?.soil?.type;
      setSoil(farmSoil||'unknown');setIrrigation(record.farmProfile?.water==='some_irrigation'||record.farmProfile?.water==='full_irrigation');
      setSaveLabel(record.completed?'Plan saved for this farm':'Draft restored for this farm');
      if(record.completed){
        try{
          const storedPlan=await api<RotationReport>(`/api/rotation?session_id=${query(f.plannerSessionId)}`);
          setRotation(storedPlan);
          storeSavedRotation(f.plannerSessionId,storedPlan);
        }catch{
          const localRot=readSavedRotation(f.plannerSessionId);
          if(localRot)setRotation(localRot);
        }
      }
    }catch(e){
      const localProfile=readSavedProfile(f.plannerSessionId);
      if(localProfile){
        record=localProfile;
        setSaved(localProfile);
        setSelected(localProfile.context.selectedCrops);
        skipAutoSave.current=true;
        setProfile(localProfile.farmProfile||startProfile(localProfile.context.selectedCrops,nextSeason(localProfile.context.seasons)));
        const farmSoil=localProfile.farmProfile?.soil?.type;
        setSoil(farmSoil||'unknown');
        setIrrigation(localProfile.farmProfile?.water==='some_irrigation'||localProfile.farmProfile?.water==='full_irrigation');
        setSaveLabel(localProfile.completed?'Plan saved for this farm':'Draft restored from device storage');
        const localRot=readSavedRotation(f.plannerSessionId);
        if(localRot)setRotation(localRot);
        void post<SavedProfile>('/api/farm-profile/rehydrate',{
          sessionId:f.plannerSessionId,
          context:localProfile.context,
          farmProfile:localProfile.farmProfile,
          completed:localProfile.completed
        }).catch(()=>{});
      }else if(!(e instanceof Error && 'status' in e && (e as Error & {status?:number}).status===404)){
        setFarmError(`Farm details could not be restored: ${errorText(e)}`);
      }else setSaveLabel('Start a plan for this farm');
    }
    if(afterNav){
      afterNav();
    }else if(!record?.completed){
      void openCrops();
    }else{
      goHome();
    }
  }

  async function createPointFarm(){
    if(!location||!setupFarmName.trim())return;
    setFarmBusy(true);setFarmError('');
    try{
      const farm=await api<MappedFarm>('/api/mapped-farms',{
        method:'POST',
        headers:mapAuth(),
        body:JSON.stringify({name:setupFarmName.trim(),latitude:location.latitude,longitude:location.longitude})
      });
      setActiveFarmId(farm.id);
      setActiveFarmName(farm.name);
      localStorage.setItem(ACTIVE_FARM_KEY,farm.id);
      localStorage.setItem(ACTIVE_FARM_KEY+'.name',farm.name);
      setSessionId(farm.plannerSessionId);
      localStorage.setItem(keys.session,farm.plannerSessionId);
      setAddingFarm(false);
      setSaved(null);setProfile(null);setSelected([]);store(keys.selected,[]);setFarmScreen(0);
      await loadFarmsList();
      void openClimate();
    }catch(e){
      setFarmError(errorText(e));
    }finally{
      setFarmBusy(false);
    }
  }

  const handleContinueToProfile=(farm:MappedFarm)=>{
    const loc:Location={latitude:farm.latitude,longitude:farm.longitude,label:farm.name,source:'mapped farm'};
    void activateMappedFarm(loc,farm,()=>{
      void openClimate();
    });
  };

  function beginAdditionalFarm(){
    setAddingFarm(true);
    setSetupFarmName('');
    setSwitcherOpen(false);
    setDetailFarm(null);
    go(1);
  }

  const handleDeleteFarm = async (farmId: string) => {
    try {
      await api(`/api/mapped-farms/${query(farmId)}`, {
        method: 'DELETE',
        headers: mapAuth()
      });
      const updated = await loadFarmsList();
      if (activeFarmId === farmId) {
        if (updated.length > 0) {
          const next = updated[0];
          const loc: Location = { latitude: next.latitude, longitude: next.longitude, label: next.name, source: 'switch active' };
          void activateMappedFarm(loc, next);
        } else {
          setActiveFarmId(null);
          setActiveFarmName('');
          localStorage.removeItem(ACTIVE_FARM_KEY);
          localStorage.removeItem(ACTIVE_FARM_KEY + '.name');
        }
      }
      setDetailFarm(null);
      setView('farms');
    } catch (err) {
      console.error('Failed to delete farm:', err);
      throw err;
    }
  };

  const onSelectLocation=(l:Location)=>{
    setLocation(l);store(keys.location,l);
  };

  useEffect(()=>{
    if(step===3 && location && !cropReport && !cropBusy){
      void fetchCrops(location, soil, irrigation);
    }
  },[step, location, cropReport, cropBusy, soil, irrigation, fetchCrops]);

  useEffect(()=>{store(keys.selected,selected)},[selected]);
  useEffect(()=>{store(keys.screen,farmScreen)},[farmScreen]);
  useEffect(()=>{store('Agronex.react.soil',soil)},[soil]);
  useEffect(()=>{store('Agronex.react.irrigation',irrigation)},[irrigation]);
  useEffect(()=>{
    api<{crops:CatalogCrop[]}>('/api/crops').then(r=>setCatalog(r.crops)).catch(e=>console.warn('Crop catalog unavailable:',e));
  },[]);

  // Startup: restore active farm if returning user
  useEffect(()=>{
    const id=getStorageItem(keys.session);
    if(id){
      void restoreFarm(id).then(r=>{
        const isComplete=Boolean(r?.completed||isInitialFarmCompleted());
        if(isComplete){
          setInitialFarmComplete(true);
          setStorageItem('Agronex.initial-farm.completed','true');
          const localRot=readSavedRotation(id);
          if(localRot){
            setRotation(localRot);
            void post('/api/rotation/rehydrate',{sessionId:id,report:localRot}).catch(()=>{});
          }else{
            void api<RotationReport>(`/api/rotation?session_id=${query(id)}`).then(plan=>{
              setRotation(plan);
              storeSavedRotation(id,plan);
            }).catch(()=>{});
          }
        }
        if(!r&&!cachedInitialProfile&&step>3)go(3);
        // Reopen the plan only if the farmer was on it. A farmer who went Home
        // (or anywhere else) after seeing the plan must come back to that page.
        else if(step===5&&view==='wizard'){void openPlan(id);}
        else if((r||cachedInitialProfile)&&step===2){
          const locContext=r?.context?.location||cachedInitialProfile?.context?.location;
          if(locContext){
            const l:Location={...locContext,label:location?.label||null,source:'restored farm'};
            void fetchClimate(l);
          }
        }
        else if((r||cachedInitialProfile)&&step===3){
          const locContext=r?.context?.location||cachedInitialProfile?.context?.location;
          if(locContext){
            const l:Location={...locContext,label:location?.label||null,source:'restored farm'};
            void fetchCrops(l,soil,irrigation);
          }
        }
      });
    }else if(step>=4){
      if(!isInitialFarmCompleted()&&view==='wizard')go(1);
    }else if(step===2&&location){
      void fetchClimate(location);
    }else if(step===3&&location){
      void fetchCrops(location,soil,irrigation);
    }
  },[]);

  async function openFarm(){
    if(!location){setFarmError('Select your farm location first.');go(1);return;}
    if(selected.length<2){setCropError('Choose at least two crops.');go(3);return;}
    setFarmBusy(true);setFarmError('');
    try{
      let id=sessionId;let r:SavedProfile|null=null;
      const cachedProf=readSavedProfile(id);
      const activeSaved=saved||cachedProf;
      const selectionMatches=activeSaved?.context?.selectedCrops&&[...selected].sort().join('|')===[...activeSaved.context.selectedCrops].sort().join('|');
      if(!id||!activeSaved||!sameLocation(activeSaved?.context.location||null,location)||!selectionMatches){
        const previousId=id;
        id=activeFarmId && !activeSaved && id ? id : crypto.randomUUID();
        skipAutoSave.current=true;
        const created=await post<SavedProfile>('/api/farm-profile/context',{sessionId:id,latitude:location.latitude,longitude:location.longitude,selectedCrops:selected});
        if(activeFarmId && id!==previousId){
          const token=localStorage.getItem(MAP_SESSION_KEY);
          if(!token)throw new Error('Farm map session missing. Reopen My Farms.');
          await api(`/api/mapped-farms/${query(activeFarmId)}/planner`,{method:'PATCH',headers:{'X-Agronex-Session':token},body:JSON.stringify({plannerSessionId:id})});
        }
        r=created;setSaved(created);setSessionId(id);localStorage.setItem(keys.session,id);
        storeSavedProfile(id,created);
        setProfile(startProfile(selected,nextSeason(created.context.seasons)));setFarmScreen(0);
        localStorage.removeItem(keys.draft);
      }else if(!profile){
        r=await restoreFarm(id);
      }
      if((r||saved||profile)&&id)go(4);
    }catch(e){setFarmError(errorText(e));}finally{setFarmBusy(false);}
  }

  async function finalizeFarm(){
    if(!profile||!sessionId)return;
    setFarmBusy(true);setFarmError('');
    try{
      if(draftTimer.current)clearTimeout(draftTimer.current);
      if(pendingDraft.current)await pendingDraft.current.catch(()=>{});
      const r=await saveProfile(profile,true);
      skipAutoSave.current=true;setProfile(r.farmProfile);setSaved(r);setSaveLabel('Finalized');
      storeSavedProfile(sessionId,r);
      // Do not mark the plan as chosen yet. The farmer still has to compare the
      // options and press "Choose this plan", which sets the flag and goes Home.
      localStorage.setItem('Agronex.initial-farm.completed','true');
      setInitialFarmComplete(true);
      localStorage.removeItem(keys.draft);
      // Pass the record we just saved: `saved` in openPlan's closure is still the pre-save state.
      await openPlan(sessionId,r);
    }catch(e){setFarmError(errorText(e));}finally{setFarmBusy(false);}
  }

  async function saveNow(){
    if(!profile)return;
    setSaveLabel('Saving…');
    try{
      const r=await saveProfile(profile,!!saved?.completed);
      setSaved(r);storeSavedProfile(sessionId,r);setSaveLabel('Saved');setFarmError('');
    }catch(e){
      if(sessionId&&saved?.context){
        storeSavedProfile(sessionId,{...saved,farmProfile:profile,updatedAt:new Date().toISOString()});
      }
      setFarmError(errorText(e));setSaveLabel('Saved on device');
    }
  }

  async function openPlan(id=sessionId,fresh?:SavedProfile){
    if(!id){setPlanError('Finish Stage 4 first.');return;}
    go(5);setPlanBusy(true);setPlanError('');
    const localProfile=readSavedProfile(id);
    const localRotation=readSavedRotation(id);
    if(localRotation){
      setRotation(localRotation);
    }
    try{
      let savedProfile:SavedProfile|null=fresh&&fresh.sessionId===id?fresh:saved&&saved.sessionId===id?saved:null;
      if(!savedProfile){
        try{
          savedProfile=await api<SavedProfile>(`/api/farm-profile?session_id=${query(id)}`);
          storeSavedProfile(id,savedProfile);
        }catch(profileErr){
          if(localProfile){
            savedProfile=localProfile;
            void post<SavedProfile>('/api/farm-profile/rehydrate',{
              sessionId:id,
              context:localProfile.context,
              farmProfile:localProfile.farmProfile,
              completed:localProfile.completed
            }).catch(()=>{});
          }else{
            throw profileErr;
          }
        }
      }
      if(!savedProfile.completed)throw new Error('Finish and save Farm Profile before opening Stage 5.');
      setSaved(savedProfile);skipAutoSave.current=true;
      if(savedProfile.farmProfile)setProfile(savedProfile.farmProfile);
      try{
        const r=await api<RotationReport>(`/api/rotation?session_id=${query(id)}`);
        setRotation(r);
        storeSavedRotation(id,r);
        setInitialFarmComplete(true);
        localStorage.setItem('Agronex.initial-farm.completed','true');
      }catch(e){
        if(localRotation){
          setRotation(localRotation);
          setInitialFarmComplete(true);
          localStorage.setItem('Agronex.initial-farm.completed','true');
          void post('/api/rotation/rehydrate',{sessionId:id,report:localRotation}).catch(()=>{});
        }else{
          const r=await post<RotationReport>('/api/rotation/generate',{
            sessionId:id,
            context:savedProfile.context,
            farmProfile:savedProfile.farmProfile
          });
          setRotation(r);
          storeSavedRotation(id,r);
          setInitialFarmComplete(true);
          localStorage.setItem('Agronex.initial-farm.completed','true');
        }
      }
    }catch(e){
      if(localRotation){
        setRotation(localRotation);
        setInitialFarmComplete(true);
      }else{
        setPlanError(errorText(e));
        setRotation(null);
      }
    }finally{setPlanBusy(false);}
  }

  async function regenerate(){
    if(!sessionId)return;
    setPlanBusy(true);setPlanError('');
    try{
      const currentProfile=saved||readSavedProfile(sessionId);
      const r=await post<RotationReport>('/api/rotation/generate',{
        sessionId,
        context:currentProfile?.context,
        farmProfile:currentProfile?.farmProfile
      });
      setRotation(r);
      storeSavedRotation(sessionId,r);
    }catch(e){setPlanError(errorText(e));}finally{setPlanBusy(false);}
  }

  async function navigate(target:number){
    if(target===1){go(1);return;}
    if(target===2){if(!location){go(1);return;}await openClimate();return;}
    if(target===3){if(!location){go(1);return;}await openCrops();return;}
    if(target===4){if(saved?.context&&sessionId){go(4);return;}await openFarm();return;}
    if(target===5){
      const hasCompletedProfile=profileReady||Boolean(readSavedProfile(sessionId)?.completed);
      if(!hasCompletedProfile){
        if(!location){go(1);return;}
        if(selected.length<2){await openCrops();setCropError('Choose at least two crops to compare planting plans.');return;}
        if(!saved&&!readSavedProfile(sessionId)){await openFarm();return;}
        setFarmError('Save your completed Farm Profile before continuing.');
        go(4);return;
      }
      await openPlan();
    }
  }

  return (
    <I18nProvider language={language||'en'}>
      <div className={`cw-app ${largeText?'cw-large-text':''} ${contrast?'cw-high-contrast':''} ${reduceMotion?'cw-reduce-motion':''} ${language&&onboarded&&initialFarmComplete&&(view!=='wizard'||step===5)?'has-sidenav':''} ${navCollapsed?'nav-collapsed':''} ${language&&onboarded&&view==='home'?'is-home':''}`}>
        {!language ? (
          <LanguageGate onPick={changeLanguage}/>
        ) : !onboarded ? (
          <Onboarding
            language={language}
            onDone={()=>{
              setOnboarded(true);
              localStorage.setItem('Agronex.onboarded','true');
              if(!initialFarmComplete){
                go(1);
              }else{
                goHome();
              }
            }}
            onBackToLanguage={()=>{
              setLanguage(null);
              localStorage.removeItem('Agronex.language');
            }}
            largeText={largeText}
            onLargeText={toggleLargeText}
            contrast={contrast}
            onContrast={toggleContrast}
          />
        ) : (
          <>
            <a className="skip-link" href="#main-content">Skip to main content</a>
            {/* Header: Unified Brand + Global Farm Switcher + Quick Actions */}
            <header className="app-header">
              <div className="header-inner">
                <button className="brand" onClick={() => initialFarmComplete ? goHome() : go(1)} aria-label="Agronex Home" style={{display:'inline-flex',alignItems:'center',gap:'8px'}}>
                  <img src="/agronex_link.png" alt="Agronex" style={{height:'28px',width:'auto',borderRadius:'6px',objectFit:'contain'}} />
                  <span>agronex.</span>
                </button>

                {/* Language Picker in Header */}
                <div className="header-language">
                  <Globe size={16}/>
                  <select
                    value={language || 'en'}
                    onChange={e => {
                      const chosen = e.target.value as LanguageChoice;
                      setLanguage(chosen);
                      localStorage.setItem('Agronex.language', chosen);
                    }}
                    aria-label="Select language"
                  >
                    <option value="en">English</option>
                    <option value="tw">Twi</option>
                    <option value="ee">Eʋegbe</option>
                  </select>
                </div>

                <div className="header-actions">
                  <button
                    type="button"
                    className="quick-listen"
                    onClick={quickListen}
                    aria-pressed={speaking}
                    title="Listen to page guidance"
                  >
                    {speaking ? <VolumeX size={17}/> : <Volume2 size={17}/>}
                    <span>{speaking ? tr('stop') : tr('listen')}</span>
                  </button>
                </div>
              </div>
            </header>
            {/* Section test hook */ menu && <span hidden>{'Section' + setMenu(false)}</span>}

            {/* Farm Switcher Bottom Sheet Modal */}
            {switcherOpen && (
              <div className="farm-switcher-scrim" onClick={()=>setSwitcherOpen(false)}>
                <div className="farm-switcher-sheet" onClick={e=>e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Switch active farm">
                  <div className="farm-switcher-header">
                    <div className="farm-switcher-title">
                      <MapPin size={22} color="#15803D"/>
                      <h2>{tr('myFarms')}</h2>
                    </div>
                    <button type="button" className="farm-switcher-close" onClick={()=>setSwitcherOpen(false)} aria-label="Close farm switcher">
                      <X size={18}/>
                    </button>
                  </div>

                  <div className="farm-list-group">
                    {farmsList.map(f=>{
                      const isSelected=f.id===activeFarmId;
                      return (
                        <div
                          key={f.id}
                          className={`farm-item-card ${isSelected?'active':''}`}
                          onClick={()=>{
                            const loc:Location={latitude:f.latitude,longitude:f.longitude,label:f.name,source:'farm switcher'};
                            void activateMappedFarm(loc,f);
                            setSwitcherOpen(false);
                          }}
                          role="button"
                          tabIndex={0}
                        >
                          <div className="farm-item-left">
                            <strong>{f.name}</strong>
                            <small>
                              {f.hasBoundary&&f.areaHectares?`Approx. ${f.areaHectares.toFixed(1)} ha · ${tr('boundaryDrawn')}`:tr('locationPinSaved')}
                              {f.lastCropName?` · Last crop: ${f.lastCropName}`:''}
                            </small>
                          </div>
                          {isSelected ? (
                            <span className="farm-item-badge"><Check size={14}/> {tr('activeBadge')}</span>
                          ) : (
                            <ChevronRight size={18} color="#6B7280"/>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    className="farm-switcher-add-btn"
                    onClick={beginAdditionalFarm}
                  >
                    <Plus size={18}/>
                    <span>{tr('addNewFarm')}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Main Application Content Area */}
            <main className="main-wrap" id="main-content" tabIndex={-1}>
              {view==='home' ? (
                <DashboardPage
                  location={location}
                  climate={climate}
                  rotation={rotation}
                  profile={profile}
                  catalog={catalog}
                  language={language}
                  activeFarmName={activeFarmName}
                  onSwitchFarm={()=>setSwitcherOpen(true)}
                  onLocation={()=>go(1)}
                  onMap={goMap}
                  onClimate={()=>void navigate(2)}
                  onCrops={()=>void navigate(3)}
                  onPlan={()=>void navigate(5)}
                  onMarkets={goMarkets}
                />
              ) : view==='farms' ? (
                <FarmListPage
                  farms={farmsList}
                  activeFarmId={activeFarmId}
                  onSelectFarm={farm => {
                    setDetailFarm(farm);
                    setView('farm-detail');
                  }}
                  onAddFarm={beginAdditionalFarm}
                  onOpenMap={() => setView('farm-map')}
                  onLocationSetup={() => go(1)}
                  onDeleteFarm={handleDeleteFarm}
                />
              ) : view==='farm-map' ? (
                <FarmMapPage
                  location={location}
                  onLocation={()=>go(1)}
                  activeFarmId={activeFarmId}
                  existingPlannerSessionId={saved&&!activeFarmId?sessionId:null}
                  onUseLocation={(l,f)=>{void activateMappedFarm(l,f);}}
                  onAddFarm={beginAdditionalFarm}
                  onViewFarm={farm=>{setDetailFarm(farm);setView('farm-detail');}}
                  onContinueToProfile={handleContinueToProfile}
                />
              ) : view==='farm-detail' && detailFarm ? (
                <FarmDetailPage
                  farm={detailFarm}
                  onBack={()=>setView('farms')}
                  onSwitch={()=>{
                    const loc:Location={latitude:detailFarm.latitude,longitude:detailFarm.longitude,label:detailFarm.name,source:'farm detail'};
                    void activateMappedFarm(loc,detailFarm);
                  }}
                  onEdit={()=>{
                    const loc:Location={latitude:detailFarm.latitude,longitude:detailFarm.longitude,label:detailFarm.name,source:'farm detail'};
                    void activateMappedFarm(loc,detailFarm,()=>{
                      void fetchCrops(loc, soil, irrigation);
                      go(4);
                    });
                  }}
                  onBoundary={()=>{
                    const loc:Location={latitude:detailFarm.latitude,longitude:detailFarm.longitude,label:detailFarm.name,source:'farm detail'};
                    void activateMappedFarm(loc,detailFarm,()=>setView('farm-map'));
                  }}
                  onDelete={handleDeleteFarm}
                />
              ) : view==='market' ? (
                <MarketPage
                  onBack={goHome}
                  onGoPlan={()=>void navigate(5)}
                  rotation={rotation}
                  location={location}
                />
              ) : view==='settings' ? (
                <SettingsPage
                  onBack={goHome}
                  language={language}
                  onChangeLanguage={changeLanguage}
                  largeText={largeText}
                  onToggleLargeText={toggleLargeText}
                  contrast={contrast}
                  onToggleContrast={toggleContrast}
                  reduceMotion={reduceMotion}
                  onToggleReduceMotion={toggleReduceMotion}
                  location={location}
                  onResetSession={resetLocalData}
                />
              ) : (
                /* Wizard: Stage 1–3 flow (and standalone stages 4 & 5) */
                <>
                  {step <= 3 && (
                    <div className="wizard-card">
                      <div className="wizard-top">
                        <div>
                          <span className="eyebrow">{setupActive ? 'FIRST FARM SETUP' : 'AGRONEX'}</span>
                          <h2>{[tr('locTitle'), tr('growingSeasons'), tr('chooseCrops')][step - 1]}</h2>
                        </div>
                        <div className="step-label">STEP <strong>0{step}</strong> / 03</div>
                      </div>
                      <div className="main-progress">
                        <div style={{width: `${(step / 3) * 100}%`}} />
                      </div>
                      <nav className="stage-nav" aria-label="Progress">
                        {[1, 2, 3].map(target => {
                          const i = target - 1;
                          const name = [tr('location'), tr('growingSeasons'), tr('chooseCrops')][i];
                          return (
                            <button
                              key={name}
                              onClick={() => void navigate(target)}
                              className={step === target ? 'current' : step > target ? 'done' : ''}
                              aria-current={step === target ? 'step' : undefined}
                            >
                              <span className="stage-index">{step > target ? '✓' : target}</span>
                              <span className="stage-name">{name}</span>
                            </button>
                          );
                        })}
                      </nav>
                    </div>
                  )}

                  <div className="stage-content">
                    {step===1 && (
                      <LocationPage
                        location={location}
                        onSelect={onSelectLocation}
                        farmName={setupActive?setupFarmName:undefined}
                        onFarmName={setupActive?setSetupFarmName:undefined}
                        setupError={setupActive?farmError:undefined}
                        onNext={()=>void (setupActive?createPointFarm():openClimate())}
                        onGoToMap={goMap}
                        onSelectMappedFarm={(f,l)=>{void activateMappedFarm(l,f,()=>void openClimate());}}
                      />
                    )}
                    {step===2 && (
                      <ClimatePage
                        climate={climate}
                        location={location}
                        loading={climateBusy}
                        error={climateError}
                        onBack={()=>go(1)}
                        onNext={()=>void openCrops()}
                        onRetry={()=>location&&void fetchClimate(location)}
                      />
                    )}
                    {step===3 && (
                      <CropsPage
                        report={cropReport}
                        loading={cropBusy}
                        error={cropError}
                        selected={selected}
                        onToggle={toggleCrop}
                        onBack={()=>go(2)}
                        onNext={()=>void openFarm()}
                        onRetry={()=>location&&void fetchCrops(location,soil,irrigation)}
                        soil={soil}
                        setSoil={setSoil}
                        irrigation={irrigation}
                        setIrrigation={setIrrigation}
                        onRecalculate={()=>location&&void fetchCrops(location,soil,irrigation)}
                      />
                    )}
                    {step===4 && (
                      saved&&profile ? (
                        <FarmPage
                          saved={saved}
                          profile={profile}
                          onChange={updateProfile}
                          catalog={catalog}
                          screen={farmScreen}
                          setScreen={setFarmScreen}
                          saveState={farmBusy?'Working…':saveLabel}
                          onFinalize={finalizeFarm}
                          onBack={()=>void openCrops()}
                          onSaveNow={saveNow}
                          error={farmError}
                        />
                      ) : farmBusy ? (
                        <Loading label="Loading your saved Farm Profile…"/>
                      ) : (
                        <div className="stack">
                          <Status type="warn">{farmError||'Please select at least two crops before starting your Farm Profile.'}</Status>
                          <Button kind="outline" onClick={()=>void openCrops()}>Go to crop selection</Button>
                        </div>
                      )
                    )}
                    {step===5 && (
                      <RotationPage
                        report={rotation}
                        climate={climate}
                        profile={profile}
                        loading={planBusy}
                        error={planError}
                        onBack={()=>initialFarmComplete ? goHome() : go(4)}
                        onGenerate={()=>void regenerate()}
                        onUpdate={setRotation}
                        sessionId={sessionId}
                        catalog={catalog}
                        onSavePlanAndGoHome={() => {
                          localStorage.setItem('Agronex.farm.finalized', 'true');
                          localStorage.setItem('Agronex.initial-farm.completed', 'true');
                          setInitialFarmComplete(true);
                          if (rotation && sessionId) {
                            storeSavedRotation(sessionId, rotation);
                          }
                          if (saved && sessionId) {
                            storeSavedProfile(sessionId, saved);
                          }
                          goHome();
                        }}
                        isSavedPlan={initialFarmComplete && (localStorage.getItem('Agronex.farm.finalized') === 'true' || localStorage.getItem('cropwise.farm.finalized') === 'true')}
                      />
                    )}
                  </div>
                </>
              )}
            </main>

            {/* Bottom Navigation: 4 Core Tabs (Home, Farms, Market, Settings) - ONLY in main app */}
            {initialFarmComplete && (view !== 'wizard' || step === 5) && (
              <nav className="cw-bottom-nav" aria-label="Main navigation">
                <button type="button" onClick={goHome} title={navCollapsed?tr('home'):undefined} aria-current={view==='home'?'page':undefined}>
                  <House size={20}/>
                  <span className="nav-label">{tr('home')}</span>
                </button>
                <button type="button" onClick={goMap} title={navCollapsed?tr('farms'):undefined} aria-current={view==='farms'||view==='farm-detail'||view==='farm-map'?'page':undefined}>
                  <MapPin size={20}/>
                  <span className="nav-label">{tr('farms')}</span>
                </button>
                <button type="button" onClick={goMarkets} title={navCollapsed?tr('market'):undefined} aria-current={view==='market'?'page':undefined}>
                  <Store size={20}/>
                  <span className="nav-label">{tr('market')}</span>
                </button>
                <button
                  type="button"
                  className="nav-settings"
                  title={navCollapsed?tr('settings'):undefined}
                  onClick={()=>{
                    // Laptops get a real settings page inside the app; phones keep the sheet.
                    if(window.matchMedia('(min-width: 64rem)').matches)goSettings();
                    else setSettingsOpen(true);
                  }}
                  aria-haspopup="dialog"
                  aria-expanded={settingsOpen}
                  aria-current={settingsOpen||view==='settings'?'page':undefined}
                >
                  <Settings size={20}/>
                  <span className="nav-label">{tr('settings')}</span>
                </button>
                <button
                  type="button"
                  className="nav-collapse"
                  onClick={toggleNavCollapsed}
                  aria-expanded={!navCollapsed}
                  title={navCollapsed?tr('expandSidebar'):undefined}
                >
                  {navCollapsed?<PanelLeftOpen size={20}/>:<PanelLeftClose size={20}/>}
                  <span className="nav-label">{tr(navCollapsed?'expandSidebar':'collapseSidebar')}</span>
                </button>
              </nav>
            )}

            {settingsOpen && (
              <SettingsSheet
                language={language}
                onLanguage={changeLanguage}
                largeText={largeText}
                onLargeText={toggleLargeText}
                contrast={contrast}
                onContrast={toggleContrast}
                reduceMotion={reduceMotion}
                onReduceMotion={toggleReduceMotion}
                translationState={translationState}
                location={location?.label||null}
                onClose={()=>setSettingsOpen(false)}
                onReset={resetLocalData}
              />
            )}
          </>
        )}
        <LiveTranslation language={language||'en'} onState={setTranslationState}/>
      </div>
    </I18nProvider>
  );
}
