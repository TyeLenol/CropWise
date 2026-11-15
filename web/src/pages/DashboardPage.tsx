import {useT} from '../i18n';
import {useEffect,useState} from 'react';
import {ArrowRight,CloudRain,CloudSun,MapPin,RefreshCw,ShieldCheck,Leaf,CalendarDays,Info,Volume2,Sun,Compass} from 'lucide-react';
import {EvidencePanel} from '../components/EvidencePanel';
import {api,query} from '../api';
import type {Location,Climate,RotationReport} from '../types';
import {Button,Status} from '../components/UI';
export type Weather={source:string;updatedAt:string|null;timezone:string|null;current:{temperatureC:number|null;humidity:number|null;precipitationMm:number|null;weatherCode:number|null};days:{date:string;highC:number|null;lowC:number|null;rainMm:number|null;rainProbability:number|null;weatherCode:number|null}[];advisory:{title:string;message:string;level:string;evidence:string};soilMoisture:{status:string;description:string};caveat:string};
const number=(v:number|null|undefined,unit='')=>typeof v==='number'&&Number.isFinite(v)?`${Math.round(v)}${unit}`:'—';
const dayName=(date:string)=>{const d=new Date(date+'T12:00:00');return Number.isNaN(+d)?date:d.toLocaleDateString('en-GH',{weekday:'short'});};
const symbol=(code:number|null|undefined)=>code==null?'☁️':code<3?'☀️':code<50?'⛅':code<70?'🌧️':'⛈️';
export function DashboardPage({location,climate,rotation,onLocation,onMap,onClimate,onCrops,onPlan}:{location:Location|null;climate:Climate|null;rotation:RotationReport|null;onLocation:()=>void;onMap:()=>void;onClimate:()=>void;onCrops:()=>void;onPlan:()=>void}){
 const [weather,setWeather]=useState<Weather|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[showEvidence,setShowEvidence]=useState(false);
 const t=useT();
 async function load(){if(!location)return;setBusy(true);setError('');try{setWeather(await api<Weather>(`/api/weather?lat=${query(location.latitude)}&lon=${query(location.longitude)}`,{},25000));}catch(e){setWeather(null);setError((e as Error).message)}finally{setBusy(false)}}
 useEffect(()=>{void load()},[location?.latitude,location?.longitude]);
 return <div className="farmer-home screen-main space-y-5">
  <section className="farmer-hero relative overflow-hidden rounded-[28px] bg-emerald-950 text-white">
   <div className="farmer-hero-image" aria-hidden="true"/>
   <div className="farmer-hero-content relative z-10 p-6 md:p-9">
    <span className="farmer-tag">{t('heroTag')}</span>
    <h1 className="mt-3 text-3xl font-extrabold tracking-tight md:text-5xl"><span className="text-lime-300">{t('heroTitle')}</span></h1>
    <p className="mt-3 max-w-xl text-base text-white/90">{t('heroDescription')}</p>
    <div className="mt-5 flex flex-wrap gap-3"><Button onClick={location?onPlan:onLocation}>{location?t('makePlan'):t('findFarm')} <ArrowRight size={19}/></Button><Button kind="outline" onClick={onMap}><MapPin size={18}/> {t('farms')}</Button></div>
   </div>
  </section>
  {!location?<section className="farmer-feature-card"><div className="farmer-feature-icon"><MapPin size={38}/></div><div><h2>{t('whereFarm')}</h2><p>{t('whereFarmHelp')}</p></div><Button onClick={onLocation}>{t('chooseLocation')} <ArrowRight size={17}/></Button></section>:<>
   <div className="farmer-location-bar"><div><small>{t('farmArea')}</small><h2><MapPin size={21}/>{location.label||t('selectedArea')}</h2></div><button type="button" onClick={onLocation}><Compass size={17}/> {t('change')}</button></div>
   <section id="farm-alerts" className={`farmer-action-card ${weather?.advisory.level==='caution'?'farmer-caution':''}`} aria-label="Weather advice">
    <div className="farmer-section-top"><span className="farmer-section-label"><CloudSun size={20}/> {t('whatToCheck')}</span><button className="farmer-icon-button" type="button" onClick={()=>void load()} disabled={busy} aria-label={t('refreshForecast')}><RefreshCw size={19} className={busy?'spin':''}/></button></div>
    {busy?<p role="status">{t('checkingForecast')}</p>:weather?<><div className="farmer-weather-summary"><span className="farmer-weather-symbol" role="img" aria-label="Weather">{symbol(weather.current.weatherCode)}</span><div><strong>{number(weather.current.temperatureC,'°C')}</strong><small>{t('todaysForecast')} · {t('rainAmount',{amount:number(weather.days[0]?.rainMm)})}</small></div></div><div className="farmer-advice"><ShieldCheck size={25}/><div><h2>{weather.advisory.title}</h2><p>{weather.advisory.message}</p></div></div><div className="farmer-mini-forecast" aria-label={t('nextThreeDays')}>{weather.days.slice(0,3).map(d=><div key={d.date}><strong>{dayName(d.date)}</strong><span>{symbol(d.weatherCode)}</span><small>{t('rainAmount',{amount:number(d.rainMm)})}</small></div>)}</div><details className="farmer-why"><summary>{t('why')}<Info size={16}/></summary><p>{weather.advisory.evidence}</p><p>{weather.caveat}</p><small>{weather.source} · Updated {weather.updatedAt||'time not reported'}</small></details></>:<><p className="farmer-no-data">{t('weatherUnavailable')}</p>{error&&<details className="farmer-why"><summary>Technical details</summary><p>{error}</p></details>}<Button kind="outline" onClick={()=>void load()}>{t('retry')}</Button></>}
   </section>
   <section className="farmer-feature-card farmer-next-plan"><div className="farmer-feature-icon"><Leaf size={38}/></div><div><small className="farmer-kicker">{t('nextStep')}</small><h2>{rotation?.options.length?t('plantingReady'):t('growNext')}</h2><p>{rotation?.options.length?`Compare ${rotation.options.length} saved planting option${rotation.options.length===1?'':'s'} and choose what suits you.`:t('pickCropsCompare')}</p><div className="farmer-quick-actions"><button onClick={onCrops}>{t('chooseCrops')}<ArrowRight size={15}/></button><button onClick={onPlan}>{t('seePlans')}<ArrowRight size={15}/></button></div></div></section>
   <section className="farmer-shortcuts" aria-label="Quick actions"><button onClick={onMap}><span className="farmer-shortcut-icon"><MapPin size={26}/></span><strong>{t('farmMap')}</strong><small>{t('seeLand')}</small><ArrowRight size={18}/></button><button onClick={onClimate}><span className="farmer-shortcut-icon warm"><CalendarDays size={26}/></span><strong>{t('growingSeasons')}</strong><small>{t('findRainyPeriods')}</small><ArrowRight size={18}/></button></section>
   <details className="farmer-expert"><summary><Info size={18}/> {t('howKnow')}</summary><p>CropWise combines regional NASA POWER historical rainfall with a recent weather forecast. These are area-wide estimates, not measurements from your field. Check local conditions before planting.</p><p>The planning tool is a student prototype; it cannot guarantee yield, crop profit or irrigation needs.</p><button onClick={()=>setShowEvidence(v=>!v)}>{showEvidence?t('hideEvidence'):t('seeEvidence')}</button>{showEvidence&&<EvidencePanel location={location}/>}</details>
  </>}
  <footer className="farmer-footnote"><Sun size={17}/> Always check your field and consult a local agricultural extension officer before major planting decisions.</footer>
 </div>;
}
