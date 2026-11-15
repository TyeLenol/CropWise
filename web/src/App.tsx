import {useCallback,useEffect,useRef,useState} from 'react';
import {Menu,Leaf,ArrowRight,MapPin,CloudSun,Sprout,ClipboardList,CalendarDays,ChevronDown,House,Settings2,Languages,Volume2,VolumeX} from 'lucide-react';
import {api,post,query} from './api';
import {keys,read,store,sameLocation,startProfile} from './storage';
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
import {Onboarding} from './components/Onboarding';
import {SettingsSheet} from './components/SettingsSheet';

const STEPS=['Location','Growing seasons','Crops','Farm details','My plan'];
const nextSeason=(seasons:Array<{id:number;start_month:number}>):number|null=>{if(!seasons.length)return null;const current=new Date().getMonth()+1;return [...seasons].sort((a,b)=>(((a.start_month-current+12)%12)||12)-(((b.start_month-current+12)%12)||12))[0].id;};
const legacySession=<T,>(key:string,fallback:T):T=>{try{const raw=sessionStorage.getItem(key);return raw?JSON.parse(raw) as T:fallback;}catch{return fallback;}};
const ICONS=[MapPin,CloudSun,Sprout,ClipboardList,CalendarDays];
const ACTIVE_FARM_KEY='cropwise.active-mapped-farm';
const MAP_SESSION_KEY='cropwise.anonymous.map.session';
const mapAuth=()=>{let token=localStorage.getItem(MAP_SESSION_KEY);if(!token){token=crypto.randomUUID();localStorage.setItem(MAP_SESSION_KEY,token);}return {'X-CropWise-Session':token};};
function errorText(e:unknown){return e instanceof Error?e.message:String(e);}
export default function App(){
 const [language,setLanguage]=useState<LanguageChoice|null>(()=>{const value=localStorage.getItem('cropwise.language');return ['en','tw','ee'].includes(value||'')?value as LanguageChoice:null;});
 const [onboarded,setOnboarded]=useState(()=>localStorage.getItem('cropwise.intro.completed')==='true'||localStorage.getItem('cropwise.onboarded')==='true');
 const [initialFarmComplete,setInitialFarmComplete]=useState(()=>localStorage.getItem('cropwise.initial-farm.completed')==='true');
 const [addingFarm,setAddingFarm]=useState(false),[setupFarmName,setSetupFarmName]=useState(''),[detailFarm,setDetailFarm]=useState<MappedFarm|null>(null);
 const tr=(key:string,vars:Record<string,string|number>={})=>text(key,language||'en',vars);
 const [largeText,setLargeText]=useState(()=>localStorage.getItem('cropwise.large-text')==='true');
 const [contrast,setContrast]=useState(()=>localStorage.getItem('cropwise.high-contrast')==='true');
 const [reduceMotion,setReduceMotion]=useState(()=>localStorage.getItem('cropwise.reduce-motion')==='true');
 const [settingsOpen,setSettingsOpen]=useState(false);
 const [speaking,setSpeaking]=useState(false);
 const [translationState,setTranslationState]=useState<TranslationState>('english');
 const [view,setView]=useState<'home'|'farms'|'wizard'|'farm-detail'>(()=>read<'home'|'farms'|'wizard'|'farm-detail'>('cropwise.react.view','home'));
 const changeLanguage=(v:LanguageChoice)=>{localStorage.setItem('cropwise.language',v);setLanguage(v);};
 const changeLargeText=()=>setLargeText(v=>{localStorage.setItem('cropwise.large-text',String(!v));return !v;});
 const changeContrast=()=>setContrast(v=>{localStorage.setItem('cropwise.high-contrast',String(!v));return !v;});
 const changeReduceMotion=()=>setReduceMotion(v=>{localStorage.setItem('cropwise.reduce-motion',String(!v));return !v;});
 const quickListen=()=>{
  if(!('speechSynthesis' in window))return;
  window.speechSynthesis.cancel();
  if(speaking){setSpeaking(false);return;}
  const content=document.querySelector('.stage-content,.eco-home,.farm-map-page')?.textContent?.replace(/\s+/g,' ').trim()||'CropWise is ready.';
  const speech=new SpeechSynthesisUtterance(content.slice(0,1600));speech.lang=language==='tw'?'ak':language==='ee'?'ee':'en-GB';speech.rate=.84;speech.onend=()=>setSpeaking(false);speech.onerror=()=>setSpeaking(false);setSpeaking(true);window.speechSynthesis.speak(speech);
 };
 const resetLocalData=()=>{if(!window.confirm('Reset saved farms, plans and local preferences on this device? This cannot be undone.'))return;Object.keys(localStorage).filter(key=>key.startsWith('cropwise.')).forEach(key=>localStorage.removeItem(key));window.location.reload();};
 const setupActive=!initialFarmComplete||addingFarm;
 const goHome=()=>{setView('home');store('cropwise.react.view','home');setMenu(false);window.scrollTo(0,0);};
 const goMap=()=>{setView('farms');store('cropwise.react.view','farms');setMenu(false);window.scrollTo(0,0);};
 const goAlerts=()=>{goHome();window.setTimeout(()=>document.getElementById('farm-alerts')?.scrollIntoView({behavior:'smooth',block:'center'}),60);};
 const [step,setStep]=useState(()=>Math.max(1,Math.min(5,Number(read(keys.step,1))||1)));
 const [menu,setMenu]=useState(false),[location,setLocation]=useState<Location|null>(()=>read<Location|null>(keys.location,legacySession<Location|null>('cropwise.stage1.location',null)));
 const [climate,setClimate]=useState<Climate|null>(null),[climateBusy,setClimateBusy]=useState(false),[climateError,setClimateError]=useState('');
 const [cropReport,setCropReport]=useState<CropReport|null>(null),[cropBusy,setCropBusy]=useState(false),[cropError,setCropError]=useState('');
 const [soil,setSoil]=useState<string>(()=>read<string>('cropwise.react.soil','unknown')),[irrigation,setIrrigation]=useState<boolean>(()=>read<boolean>('cropwise.react.irrigation',false));
 const [selected,setSelected]=useState<string[]>(()=>read<string[]>(keys.selected,legacySession<string[]>('cropwise.stage3.shortlist',[])));
 const [catalog,setCatalog]=useState<CatalogCrop[]>([]);
 const [sessionId,setSessionId]=useState(()=>localStorage.getItem(keys.session)||'');
 const [activeFarmId,setActiveFarmId]=useState<string|null>(()=>localStorage.getItem(ACTIVE_FARM_KEY));
 const [activeFarmName,setActiveFarmName]=useState<string>(()=>localStorage.getItem(ACTIVE_FARM_KEY+'.name')||'');
 const [saved,setSaved]=useState<SavedProfile|null>(null),[profile,setProfile]=useState<FarmProfile|null>(null),[farmScreen,setFarmScreen]=useState(()=>read(keys.screen,0));
 const [farmBusy,setFarmBusy]=useState(false),[farmError,setFarmError]=useState(''),[saveLabel,setSaveLabel]=useState('Ready');
 const [rotation,setRotation]=useState<RotationReport|null>(null),[planBusy,setPlanBusy]=useState(false),[planError,setPlanError]=useState('');
 const profileReady=!!saved?.completed,requestToken=useRef(0),skipAutoSave=useRef(true);
 const draftTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const pendingDraft=useRef<Promise<SavedProfile>|null>(null);
 const go=(s:number)=>{setView('wizard');store('cropwise.react.view','wizard');setStep(s);store(keys.step,s);setMenu(false);window.scrollTo({top:0,behavior:'smooth'});};
 async function createPointFarm(){if(!location||!setupFarmName.trim())return;setFarmBusy(true);setFarmError('');try{const farm=await api<MappedFarm>('/api/mapped-farms',{method:'POST',headers:mapAuth(),body:JSON.stringify({name:setupFarmName.trim(),latitude:location.latitude,longitude:location.longitude})});setActiveFarmId(farm.id);setActiveFarmName(farm.name);localStorage.setItem(ACTIVE_FARM_KEY,farm.id);localStorage.setItem(ACTIVE_FARM_KEY+'.name',farm.name);setSessionId(farm.plannerSessionId);localStorage.setItem(keys.session,farm.plannerSessionId);setSaved(null);setProfile(null);setSelected([]);store(keys.selected,[]);setFarmScreen(0);go(3);await fetchCrops(location,soil,irrigation);}catch(e){setFarmError(errorText(e));go(1);}finally{setFarmBusy(false);}}
 function beginAdditionalFarm(){setAddingFarm(true);setSetupFarmName('');setLocation(null);store(keys.location,null);setClimate(null);setCropReport(null);setSelected([]);store(keys.selected,[]);setSaved(null);setProfile(null);setRotation(null);setSessionId('');localStorage.removeItem(keys.session);go(1);}
 const onSelectLocation=(l:Location)=>{if(!sameLocation(location,l)){setActiveFarmId(null);setActiveFarmName('');localStorage.removeItem(ACTIVE_FARM_KEY);localStorage.removeItem(ACTIVE_FARM_KEY+'.name');setClimate(null);setCropReport(null);setSaved(null);setProfile(null);setRotation(null);setSelected([]);store(keys.selected,[]);setSessionId('');localStorage.removeItem(keys.session);localStorage.removeItem(keys.draft);}setLocation(l);store(keys.location,l);};
 useEffect(()=>{store(keys.selected,selected)},[selected]);useEffect(()=>{store(keys.screen,farmScreen)},[farmScreen]);useEffect(()=>{store('cropwise.react.soil',soil)},[soil]);useEffect(()=>{store('cropwise.react.irrigation',irrigation)},[irrigation]);
 useEffect(()=>{api<{crops:CatalogCrop[]}>('/api/crops').then(r=>setCatalog(r.crops)).catch(e=>console.warn('Crop catalog unavailable:',e));},[]);
 const fetchClimate=useCallback(async(l:Location)=>{const token=++requestToken.current;setClimateBusy(true);setClimateError('');try{const r=await api<Climate>(`/api/climate?lat=${query(l.latitude)}&lon=${query(l.longitude)}`);if(token===requestToken.current){setClimate(r);return r;}}catch(e){if(token===requestToken.current){setClimateError(errorText(e));setClimate(null);}}finally{if(token===requestToken.current)setClimateBusy(false);}return null;},[]);
 const fetchCrops=useCallback(async(l:Location,s:string,ir:boolean)=>{const token=++requestToken.current;setCropBusy(true);setCropError('');try{const r=await post<CropReport>('/api/suitability',{latitude:l.latitude,longitude:l.longitude,soil_type:s,irrigation:ir,farm_size_hectares:null});if(token===requestToken.current){setCropReport(r);return r;}}catch(e){if(token===requestToken.current){setCropError(errorText(e));setCropReport(null);}}finally{if(token===requestToken.current)setCropBusy(false);}return null;},[]);
 const openClimate=async()=>{if(!location)return;go(2);if(!climate||!sameLocation(climate.location,location))await fetchClimate(location);};
 const openCrops=async()=>{if(!location)return;go(3);if(!cropReport||!sameLocation(cropReport.location,location))await fetchCrops(location,soil,irrigation);};
 const toggleCrop=(id:string)=>setSelected(items=>items.includes(id)?items.filter(x=>x!==id):[...items,id]);
 const saveProfile=useCallback(async(p:FarmProfile,finalize:boolean,id=sessionId)=>{if(!id)throw new Error('Select your crops to start the farm profile.');return post<SavedProfile>('/api/farm-profile',{sessionId:id,farmProfile:p,finalize});},[sessionId]);
 // A local backup is written immediately. The server draft is saved after a short pause.
 useEffect(()=>{if(!profile||!sessionId)return;if(skipAutoSave.current){skipAutoSave.current=false;return;}store(keys.draft,{sessionId,profile});setSaveLabel('Saving…');const timer=setTimeout(()=>{const operation=saveProfile(profile,false);pendingDraft.current=operation;operation.then(r=>{setSaved(r);setSaveLabel('Saved');setFarmError('');}).catch(e=>{setSaveLabel('Saved on device');setFarmError(`Could not save to the server: ${errorText(e)}. Your browser still has a draft.`);}).finally(()=>{if(pendingDraft.current===operation)pendingDraft.current=null;});},650);draftTimer.current=timer;return()=>{clearTimeout(timer);if(draftTimer.current===timer)draftTimer.current=null;};},[profile,sessionId,saveProfile]);
 const updateProfile=(p:FarmProfile)=>{skipAutoSave.current=false;setProfile(p);setSaved(prev=>prev?{...prev,completed:false}:prev);setRotation(null);};
 async function restoreFarm(id:string){try{const r=await api<SavedProfile>(`/api/farm-profile?session_id=${query(id)}`);setSaved(r);setSessionId(id);setSaveLabel('Answers restored');if(!location){const l:Location={...r.context.location,label:null,source:'saved farm'};setLocation(l);store(keys.location,l);}setSelected(r.context.selectedCrops);let draft=read<{sessionId:string;profile:FarmProfile}|null>(keys.draft,null);skipAutoSave.current=true;setProfile(r.completed?r.farmProfile||startProfile(r.context.selectedCrops,nextSeason(r.context.seasons)):draft?.sessionId===id?draft.profile:r.farmProfile||startProfile(r.context.selectedCrops,nextSeason(r.context.seasons)));return r;}catch{setSaveLabel('Could not restore saved session');return null;}}
 useEffect(()=>{const id=localStorage.getItem(keys.session);if(id){void restoreFarm(id).then(r=>{if(r?.completed){setInitialFarmComplete(true);localStorage.setItem('cropwise.initial-farm.completed','true');if(view!=='wizard'){void api<RotationReport>(`/api/rotation?session_id=${query(id)}`).then(setRotation).catch(()=>{});}}if(!r&&step>3)go(3);else if(r&&step===5){void openPlan(id);}else if(r&&step===2){const l:Location={...r.context.location,label:location?.label||null,source:'restored farm'};void fetchClimate(l);}else if(r&&step===3){const l:Location={...r.context.location,label:location?.label||null,source:'restored farm'};void fetchCrops(l,soil,irrigation);}});}else if(step>=4){if(view==='wizard')go(1);}else if(step===2&&location){void fetchClimate(location);}else if(step===3&&location){void fetchCrops(location,soil,irrigation);}},[]); // initial restoration only
 async function activateMappedFarm(l:Location,f:MappedFarm){
  setFarmError('');
  // Finish outgoing farm's unsaved draft BEFORE switching session identities.
  try{
   if(draftTimer.current){clearTimeout(draftTimer.current);draftTimer.current=null;}
   if(pendingDraft.current)await pendingDraft.current;
   if(profile && sessionId && saved && !saved.completed)await saveProfile(profile,false,sessionId);
  }catch(e){setFarmError(`Could not save the previous farm: ${errorText(e)}. Try again before switching.`);return;}
  requestToken.current++;
  skipAutoSave.current=true;
  setActiveFarmId(f.id);setActiveFarmName(f.name);
  localStorage.setItem(ACTIVE_FARM_KEY,f.id);localStorage.setItem(ACTIVE_FARM_KEY+'.name',f.name);
  setClimate(null);setCropReport(null);setRotation(null);setSelected([]);store(keys.selected,[]);
  setSaved(null);setProfile(null);setFarmScreen(0);
  setSessionId(f.plannerSessionId);localStorage.setItem(keys.session,f.plannerSessionId);
  setSoil('unknown');setIrrigation(false);
  setLocation(l);store(keys.location,l);
  localStorage.removeItem(keys.draft);
  try{
   const record=await api<SavedProfile>(`/api/farm-profile?session_id=${query(f.plannerSessionId)}`);
   setSaved(record);setSelected(record.context.selectedCrops);
   skipAutoSave.current=true;
   setProfile(record.farmProfile||startProfile(record.context.selectedCrops,nextSeason(record.context.seasons)));
   const farmSoil=record.farmProfile?.soil?.type;
   setSoil(farmSoil||'unknown');setIrrigation(record.farmProfile?.water==='some_irrigation'||record.farmProfile?.water==='full_irrigation');
   setSaveLabel(record.completed?'Plan saved for this farm':'Draft restored for this farm');
   if(record.completed){
    try{const storedPlan=await api<RotationReport>(`/api/rotation?session_id=${query(f.plannerSessionId)}`);setRotation(storedPlan);}
    catch{/* A changed profile can invalidate only this farm's old plan. The user may regenerate it. */}
   }
  }catch(e){
   if(!(e instanceof Error && 'status' in e && (e as Error & {status?:number}).status===404)){
     setFarmError(`Farm details could not be restored: ${errorText(e)}`);
   }else setSaveLabel('Start a plan for this farm');
  }
  goHome();
 }
 async function openFarm(){if(!location){setFarmError('Select your farm location first.');go(1);return;}if(selected.length<2){setCropError('Choose at least two crops.');go(3);return;}
 setFarmBusy(true);setFarmError('');try{let id=sessionId;let r:SavedProfile|null=null;const selectionMatches=saved?.context?.selectedCrops&&[...selected].sort().join('|')===[...saved.context.selectedCrops].sort().join('|');
 if(!id||!saved||!sameLocation(saved?.context.location||null,location)||!selectionMatches){
  const previousId=id;
  id=activeFarmId && !saved && id ? id : crypto.randomUUID();
  skipAutoSave.current=true;
  const created=await post<SavedProfile>('/api/farm-profile/context',{sessionId:id,latitude:location.latitude,longitude:location.longitude,selectedCrops:selected});
  if(activeFarmId && id!==previousId){
   const token=localStorage.getItem('cropwise.anonymous.map.session');
   if(!token)throw new Error('Farm map session missing. Reopen My Farms.');
   await api(`/api/mapped-farms/${query(activeFarmId)}/planner`,{method:'PATCH',headers:{'X-CropWise-Session':token},body:JSON.stringify({plannerSessionId:id})});
  }
  r=created;setSaved(created);setSessionId(id);localStorage.setItem(keys.session,id);
  setProfile(startProfile(selected,nextSeason(created.context.seasons)));setFarmScreen(0);localStorage.removeItem(keys.draft);
 }
 else if(!profile)r=await restoreFarm(id);
 if((r||saved||profile)&&id)go(4);
 }catch(e){setFarmError(errorText(e));}finally{setFarmBusy(false);}}
 async function finalizeFarm(){if(!profile||!sessionId)return;setFarmBusy(true);setFarmError('');try{if(draftTimer.current)clearTimeout(draftTimer.current);if(pendingDraft.current)await pendingDraft.current.catch(()=>{});const r=await saveProfile(profile,true);skipAutoSave.current=true;setProfile(r.farmProfile);setSaved(r);setSaveLabel('Finalized');localStorage.removeItem(keys.draft);await openPlan(sessionId);if(setupActive){localStorage.setItem('cropwise.initial-farm.completed','true');setInitialFarmComplete(true);setAddingFarm(false);setSetupFarmName('');goHome();}}catch(e){setFarmError(errorText(e));}finally{setFarmBusy(false);}}
 async function saveNow(){if(!profile)return;setSaveLabel('Saving…');try{const r=await saveProfile(profile,!!saved?.completed);setSaved(r);setSaveLabel('Saved');setFarmError('');}catch(e){setFarmError(errorText(e));setSaveLabel('Saved on device');}}
 async function openPlan(id=sessionId){if(!id){setPlanError('Finish Stage 4 first.');return;}go(5);setPlanBusy(true);setPlanError('');try{const savedProfile=await api<SavedProfile>(`/api/farm-profile?session_id=${query(id)}`);if(!savedProfile.completed)throw new Error('Finish and save the Farm Profile before opening Stage 5.');setSaved(savedProfile);skipAutoSave.current=true;setProfile(savedProfile.farmProfile);try{const r=await api<RotationReport>(`/api/rotation?session_id=${query(id)}`);setRotation(r);}catch(e){if(!errorText(e).includes('No current saved rotation plan'))throw e;const r=await post<RotationReport>('/api/rotation/generate',{sessionId:id});setRotation(r);}}catch(e){setPlanError(errorText(e));setRotation(null);}finally{setPlanBusy(false);}}
 async function regenerate(){if(!sessionId)return;setPlanBusy(true);setPlanError('');try{const r=await post<RotationReport>('/api/rotation/generate',{sessionId});setRotation(r);}catch(e){setPlanError(errorText(e));}finally{setPlanBusy(false);}}
 async function navigate(target:number){if(target===1){go(1);return;}if(target===2){if(!location){go(1);return;}await openClimate();return;}if(target===3){if(!location){go(1);return;}await openCrops();return;}if(target===4){if(saved?.context&&sessionId){go(4);return;}await openFarm();return;}if(target===5){if(!profileReady){if(!location){go(1);return;}if(selected.length<2){await openCrops();setCropError('Choose at least two crops to compare planting plans.');return;}if(!saved){await openFarm();return;}setFarmError('Save your completed Farm Profile before continuing.');go(4);return;}await openPlan();}}
 useEffect(()=>{if(!settingsOpen)return;const close=(event:KeyboardEvent)=>{if(event.key==='Escape')setSettingsOpen(false);};window.addEventListener('keydown',close);return()=>window.removeEventListener('keydown',close);},[settingsOpen]);
 useEffect(()=>{const background=[...document.querySelectorAll<HTMLElement>('.app-header,.main-wrap,.cw-bottom-nav')];background.forEach(element=>{element.inert=settingsOpen;});return()=>background.forEach(element=>{element.inert=false;});},[settingsOpen]);
 return <I18nProvider language={language||'en'}><div className={`cw-app ${largeText?'cw-large-text':''} ${contrast?'cw-high-contrast':''} ${reduceMotion?'cw-reduce-motion':''}`}>
 {!language?<LanguageGate onPick={changeLanguage}/>:!onboarded?<Onboarding language={language} largeText={largeText} onLargeText={changeLargeText} contrast={contrast} onContrast={changeContrast} onDone={()=>{localStorage.setItem('cropwise.intro.completed','true');setOnboarded(true);go(1);}}/>:<>
 <header className="app-header"><div className="header-inner"><button className="brand" onClick={goHome} aria-label="CropWise home"><span className="brand-icon">✳</span><strong>cropwise<span>.</span></strong></button><div className="header-actions"><span className="earth-data"><span className="live-dot"/> Farming guidance</span><label className="header-language"><Languages size={16}/><span className="sr-only">Interface language</span><select value={language} onChange={event=>changeLanguage(event.target.value as LanguageChoice)} aria-label="Choose interface language"><option value="en">English</option><option value="tw">Twi</option><option value="ee">Ewe</option></select></label><button type="button" className="quick-listen" aria-pressed={speaking} onClick={quickListen}>{speaking?<VolumeX size={18}/>:<Volume2 size={18}/>}<span>{speaking?'Stop':'Listen'}</span></button><div className="section-menu-wrap">{menu&&<div id="sections-menu" className="section-menu" role="navigation" aria-label="Go to app section">{STEPS.map((name,i)=>{name=[tr('location'),tr('growingSeasons'),tr('chooseCrops'),tr('profileTitle'),tr('plans')][i];const Icon=ICONS[i];const accessible=i===0||i===1&&!!location||i===2&&!!location||i===3&&(!!saved||selected.length>=2)||i===4&&profileReady;return <button key={name} disabled={!accessible} className={step===i+1?'selected':''} onClick={()=>{void navigate(i+1);setMenu(false);}}><Icon size={18}/><span>{name}</span><small>{step===i+1?'Here':accessible?'Open':'Locked'}</small></button>})}</div>}</div></div></div></header>
 
 <main className="main-wrap">{activeFarmId&&<div className="active-farm-banner"><MapPin size={17}/><span>Working on <strong>{activeFarmName||'selected farm'}</strong></span><button type="button" onClick={goMap}>{tr('switchFarm')}</button></div>}
 {view==='home'&&initialFarmComplete?<DashboardPage location={location} climate={climate} rotation={rotation} onLocation={()=>go(1)} onMap={goMap} onClimate={()=>void navigate(2)} onCrops={()=>void navigate(3)} onPlan={()=>void navigate(5)}/>:view==='farms'&&initialFarmComplete?<FarmMapPage location={location} onLocation={()=>go(1)} activeFarmId={activeFarmId} existingPlannerSessionId={saved&&!activeFarmId?sessionId:null} onUseLocation={(l,f)=>{void activateMappedFarm(l,f)}} onAddFarm={beginAdditionalFarm} onViewFarm={farm=>{setDetailFarm(farm);setView('farm-detail');}}/>:view==='farm-detail'&&detailFarm?<FarmDetailPage farm={detailFarm} onBack={goMap} onSwitch={()=>void activateMappedFarm({latitude:detailFarm.latitude,longitude:detailFarm.longitude,label:detailFarm.name,source:'farm detail'},detailFarm)} onEdit={()=>{void activateMappedFarm({latitude:detailFarm.latitude,longitude:detailFarm.longitude,label:detailFarm.name,source:'farm detail'},detailFarm).then(()=>go(4));}} onBoundary={()=>{void activateMappedFarm({latitude:detailFarm.latitude,longitude:detailFarm.longitude,label:detailFarm.name,source:'farm detail'},detailFarm).then(goMap);}}/>:<>
 <div className="wizard-card"><div className="wizard-top"><div><span className="eyebrow">{setupActive?'FIRST FARM SETUP':'CROPWISE'}</span><h2>{[tr('locTitle'),tr('growingSeasons'),tr('chooseCrops'),tr('quickChoices'),tr('planTitle')][step-1]}</h2></div><div className="step-label">STEP <strong>0{setupActive?([1,3,4].indexOf(step)+1):step}</strong> / {setupActive?'03':'05'}</div></div><div className="main-progress"><div style={{width:`${setupActive?([1,3,4].indexOf(step)+1)*33:step*20}%`}}/></div><nav className="stage-nav" aria-label="Progress" style={{alignItems:'center',justifyContent:'center'}}>{(setupActive?[1,3,4]:[1,2,3,4,5]).map(target=>{const i=target-1;const name=[tr('location'),tr('growingSeasons'),tr('chooseCrops'),tr('profileTitle'),tr('plans')][i];const Icon=ICONS[i];return <button key={name} onClick={()=>void navigate(target)} className={step===target?'current':step>target?'done':''} aria-current={step===target?'step':undefined}><span className="stage-index">{step>target?'✓':setupActive?[1,3,4].indexOf(target)+1:target}</span><span className="stage-name">{name}</span></button>})}</nav></div>
 <div className="stage-content">{step===1&&<LocationPage location={location} onSelect={onSelectLocation} farmName={setupActive?setupFarmName:undefined} onFarmName={setupActive?setSetupFarmName:undefined} setupError={setupActive?farmError:undefined} onNext={()=>void (setupActive?createPointFarm():openCrops())}/>} {step===2&&<ClimatePage climate={climate} location={location} loading={climateBusy} error={climateError} onBack={()=>go(1)} onNext={()=>void openCrops()} onRetry={()=>location&&void fetchClimate(location)}/>} {step===3&&<CropsPage report={cropReport} loading={cropBusy} error={cropError} selected={selected} onToggle={toggleCrop} onBack={()=>go(setupActive?1:2)} onNext={()=>void openFarm()} onRetry={()=>location&&void fetchCrops(location,soil,irrigation)} soil={soil} setSoil={setSoil} irrigation={irrigation} setIrrigation={setIrrigation} onRecalculate={()=>location&&void fetchCrops(location,soil,irrigation)}/>} {step===4&&(saved&&profile? <FarmPage saved={saved} profile={profile} onChange={updateProfile} catalog={catalog} screen={farmScreen} setScreen={setFarmScreen} saveState={farmBusy?'Working…':saveLabel} onFinalize={finalizeFarm} onBack={()=>go(3)} onSaveNow={saveNow} error={farmError}/>:farmBusy?<Loading label="Loading your saved Farm Profile…"/>:<div className="stack"><Status type="warn">{farmError||'Please select at least two crops before starting your Farm Profile.'}</Status><Button kind="outline" onClick={()=>go(3)}>Go to crop selection</Button></div>)} {step===5&&<RotationPage report={rotation} profile={profile} loading={planBusy} error={planError} onBack={()=>go(4)} onGenerate={()=>void regenerate()} onUpdate={setRotation} sessionId={sessionId} catalog={catalog}/>}</div></>}
 </main>{initialFarmComplete&&<nav className="cw-bottom-nav" aria-label="Main mobile navigation"><button onClick={goHome} aria-current={view==='home'?'page':undefined}><House size={22}/>{tr('home')}</button><button onClick={goMap} aria-current={view==='farms'?'page':undefined}><MapPin size={22}/>{tr('farms')}</button><button onClick={()=>void navigate(5)} aria-current={view==='wizard'&&step===5?'page':undefined}><Sprout size={22}/>{tr('plans')}</button><button onClick={()=>setSettingsOpen(true)} aria-haspopup="dialog" aria-expanded={settingsOpen}><Settings2 size={22}/>Settings</button></nav>}
 {settingsOpen&&<SettingsSheet language={language} onLanguage={changeLanguage} largeText={largeText} onLargeText={changeLargeText} contrast={contrast} onContrast={changeContrast} reduceMotion={reduceMotion} onReduceMotion={changeReduceMotion} translationState={translationState} location={location?.label||null} onClose={()=>setSettingsOpen(false)} onReset={resetLocalData}/>}
 <footer className="app-footer"><div><Leaf size={17}/><span>CropWise · Designed for better farming decisions</span></div><small>Weather and crop planning for Ghanaian farmers</small></footer></>}<LiveTranslation language={language||'en'} onState={setTranslationState}/></div></I18nProvider>;
}
