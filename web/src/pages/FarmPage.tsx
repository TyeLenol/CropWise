import {useState} from 'react';
import {ArrowRight,CheckCircle2,CloudRain,Droplets,Leaf,ShieldCheck,Sprout,Sun,CalendarDays} from 'lucide-react';
import type {CatalogCrop,FarmProfile,SavedProfile,CropRef} from '../types';
import {Button,ChoiceGrid,Field,Status} from '../components/UI';
const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
const HARVESTS:[string,string][]=[['this_season','This season'],['last_season','Last season'],['2_seasons_ago','Two seasons ago'],['over_a_year_ago','Over a year ago']];
type Props={saved:SavedProfile;profile:FarmProfile;onChange:(p:FarmProfile)=>void;catalog:CatalogCrop[];screen:number;setScreen:(n:number)=>void;saveState:string;onFinalize:()=>Promise<void>;onBack:()=>void;onSaveNow:()=>Promise<void>;error:string};
export function FarmPage({saved,profile:p,onChange,catalog,saveState,onFinalize,onBack,onSaveNow,error}:Props){
 const [localError,setLocalError]=useState('');
 const update=(patch:Partial<FarmProfile>)=>{setLocalError('');onChange({...p,...patch});};
 const cropName=(id:string)=>catalog.find(c=>c.id===id)?.name||id;
 const cropId=(v:string):CropRef=>({crop:v,isOther:!catalog.some(c=>c.id===v)});
 const next=()=>{
  if(!p.lastCropState){setLocalError('Choose the last crop grown, or New plot.');return;}
  if(p.lastCropState==='crop' && (!p.history[0]?.crop||!p.history[0]?.harvested)){setLocalError('Choose the previous crop and when it was harvested.');return;}
  if(!p.currentState){setLocalError('Tell us if anything is growing now.');return;}
  if(p.currentState==='growing'&&(!p.currentCrop?.crop||!p.currentCrop?.expectedHarvestMonth)){setLocalError('Choose the growing crop and its expected harvest month.');return;}
  if(!p.goal||!p.fallowPreference){setLocalError('Choose your priority and whether the field can rest.');return;}
  if(p.startSeasonId===null){setLocalError('No suitable growing season has been selected. Return to climate conditions.');return;}
  if(p.mustGrow.length<2){setLocalError('Choose at least two crops in the previous step.');return;}
  void onFinalize();
 };
 const cropOptions=<><option value="">Choose crop</option>{catalog.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</>;
 return <div className="farmer-profile space-y-4"><div className="farmer-step-intro"><span className="farmer-kicker">A FEW QUICK CHOICES</span><h1>Tell us about <em>your farm.</em></h1><p>Only what we need to help plan your next crops.</p></div>
 <div className="farmer-profile-summary"><span><CheckCircle2 size={17}/> Crops selected: <b>{p.mustGrow.map(cropName).join(', ')}</b></span><span><CalendarDays size={17}/> Planning: next estimated growing period</span></div>
 <section className="farmer-question"><div className="farmer-question-head"><div className="farmer-question-icon"><Sprout size={24}/></div><div><small>1 OF 5</small><h2>What grew here last?</h2></div></div>
 <ChoiceGrid value={p.lastCropState} onChange={v=>update({lastCropState:v as FarmProfile['lastCropState'],history:v==='none'?[]:p.history})} options={[["crop","🌽 I grew crops here"],["none","🌱 New plot"]]}/>
 {p.lastCropState==='crop'&&<div className="farmer-conditional"><Field label="Previous crop"><select value={p.history[0]?.crop||''} onChange={e=>update({history:e.target.value?[{...cropId(e.target.value),harvested:p.history[0]?.harvested}]:[]})}>{cropOptions}</select></Field><Field label="When was it harvested?"><select value={p.history[0]?.harvested||''} onChange={e=>update({history:p.history[0]?[{...p.history[0],harvested:e.target.value}]:[]})}><option value="">Choose harvest period</option>{HARVESTS.map(([v,label])=><option key={v} value={v}>{label}</option>)}</select></Field></div>}
 </section>
 <section className="farmer-question"><div className="farmer-question-head"><div className="farmer-question-icon"><Sun size={24}/></div><div><small>2 OF 5</small><h2>Is anything growing now?</h2></div></div>
 <ChoiceGrid value={p.currentState} onChange={v=>update({currentState:v as FarmProfile['currentState'],currentCrop:v==='empty'?null:p.currentCrop})} options={[["empty","☀️ Nothing growing"],["growing","🌿 Crops growing"]]}/>
 {p.currentState==='growing'&&<div className="farmer-conditional"><Field label="Crop growing now"><select value={p.currentCrop?.crop||''} onChange={e=>update({currentCrop:e.target.value?{...cropId(e.target.value),expectedHarvestMonth:p.currentCrop?.expectedHarvestMonth}:null})}>{cropOptions}</select></Field><Field label="Expected harvest month"><select value={p.currentCrop?.expectedHarvestMonth||''} onChange={e=>update({currentCrop:p.currentCrop?{...p.currentCrop,expectedHarvestMonth:e.target.value?Number(e.target.value):undefined}:null})}><option value="">Choose month</option>{MONTHS.map((month,i)=><option key={month} value={i+1}>{month}</option>)}</select></Field></div>}
 </section>
 <section className="farmer-question"><div className="farmer-question-head"><div className="farmer-question-icon"><Droplets size={24}/></div><div><small>3 OF 5 · OPTIONAL</small><h2>Can you water crops?</h2></div></div><ChoiceGrid value={p.water} onChange={v=>update({water:v as FarmProfile['water'],irrigationMonths:v==='rain_only'?[]:null})} options={[["rain_only","🌧️ Rain only"],["some_irrigation","💧 Sometimes"],["full_irrigation","🚿 Yes, regularly"]]}/><small className="farmer-helper">Not sure? Leave this unanswered. We won't guess.</small></section>
 <section className="farmer-question"><div className="farmer-question-head"><div className="farmer-question-icon"><Leaf size={24}/></div><div><small>4 OF 5</small><h2>What matters most?</h2></div></div><ChoiceGrid value={p.goal} onChange={v=>update({goal:v as FarmProfile['goal']})} options={[["household","🏡 Food for home"],["income","💰 Sell my crops"],["soil","🌿 Healthier soil"],["balanced","⚖️ A bit of each"]]}/></section>
 <section className="farmer-question"><div className="farmer-question-head"><div className="farmer-question-icon"><CloudRain size={24}/></div><div><small>5 OF 5</small><h2>Can your land rest between crops?</h2></div></div><ChoiceGrid value={p.fallowPreference} onChange={v=>update({fallowPreference:v as FarmProfile['fallowPreference']})} options={[["short_cover_crop","🌱 Short rest or cover"],["no_fallow","🚜 Need to keep farming"],["full_season","🍃 Yes, one whole season"]]}/><small className="farmer-helper">Your choice guides the plans. We won't assume you can afford to leave land unused.</small></section>
 <details className="farmer-optional"><summary>More farm details (optional)</summary><div className="farmer-conditional"><Field label="Soil type"><select value={p.soil.type||''} onChange={e=>update({soil:{...p.soil,type:(e.target.value||null) as FarmProfile['soil']['type']}})}><option value="">Not sure</option><option value="sandy">Sandy</option><option value="loam">Loamy</option><option value="clay">Clay</option></select></Field><Field label="Planning start season"><select value={p.startSeasonId??''} onChange={e=>update({startSeasonId:e.target.value?Number(e.target.value):null})}>{saved.context.seasons.map(s=><option key={s.id} value={s.id}>{s.label} ({s.start_name}–{s.end_name})</option>)}</select></Field><Field label="Planning length"><select value={p.horizonYears} onChange={e=>update({horizonYears:Number(e.target.value)})}><option value={2}>2 years</option><option value={3}>3 years</option><option value={4}>4 years</option></select></Field></div></details>
 {localError&&<Status type="warn">{localError}</Status>}{error&&<Status type="error">{error}</Status>}
 <div className="farmer-form-footer"><Button kind="outline" onClick={onBack}>Back to crops</Button><Button onClick={next}>Show my planting plans <ArrowRight size={19}/></Button></div><div className="farmer-save-note"><ShieldCheck size={16}/> {saveState} · <button type="button" onClick={()=>void onSaveNow()}>Save my answers</button></div>
 </div>;
}
