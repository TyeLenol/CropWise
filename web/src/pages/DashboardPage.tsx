import {useEffect,useState} from 'react';
import {
 ArrowRight,
 CloudRain,
 CloudSun,
 MapPin,
 RefreshCw,
 ShieldCheck,
 Leaf,
 CalendarDays,
 Info,
 Volume2,
 Sun,
 Compass,
 Store,
 Sprout,
 BarChart2,
 ChevronRight,
 AlertTriangle
} from 'lucide-react';
import {EvidencePanel} from '../components/EvidencePanel';
import {api,query} from '../api';
import {useT} from '../i18n';
import type {Location,Climate,RotationReport} from '../types';
import {Button,Status} from '../components/UI';

export type Weather={
 source:string;
 updatedAt:string|null;
 timezone:string|null;
 current:{
  temperatureC:number|null;
  humidity:number|null;
  precipitationMm:number|null;
  weatherCode:number|null;
 };
 days:{
  date:string;
  highC:number|null;
  lowC:number|null;
  rainMm:number|null;
  rainProbability:number|null;
  weatherCode:number|null;
 }[];
 advisory:{
  title:string;
  message:string;
  level:string;
  evidence:string;
 };
 soilMoisture:{
  status:string;
  description:string;
 };
 caveat:string;
};

const number=(v:number|null|undefined,unit='')=>
 typeof v==='number'&&Number.isFinite(v)?`${Math.round(v)}${unit}`:'—';

const dayName=(date:string)=>{
 const d=new Date(date+'T12:00:00');
 return Number.isNaN(+d)?date:d.toLocaleDateString('en-GH',{weekday:'short'});
};

const symbol=(code:number|null|undefined)=>
 code==null?'☁️':code<3?'☀️':code<50?'⛅':code<70?'🌧️':'⛈️';

export function DashboardPage({
 location,
 climate,
 rotation,
 onLocation,
 onMap,
 onClimate,
 onCrops,
 onPlan,
}: {
 location:Location|null;
 climate:Climate|null;
 rotation:RotationReport|null;
 onLocation:()=>void;
 onMap:()=>void;
 onClimate:()=>void;
 onCrops:()=>void;
 onPlan:()=>void;
}){
 const [weather,setWeather]=useState<Weather|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [showEvidence,setShowEvidence]=useState(false);
 const [speaking,setSpeaking]=useState(false);
 const t=useT();

 async function load(){
  if(!location)return;
  setBusy(true);
  setError('');
  try{
   setWeather(
    await api<Weather>(
     `/api/weather?lat=${query(location.latitude)}&lon=${query(location.longitude)}`,
     {},
     25000
    )
   );
  }catch(e){
   setWeather(null);
   setError((e as Error).message);
  }finally{
   setBusy(false);
  }
 }

 useEffect(()=>{
  void load();
 },[location?.latitude,location?.longitude]);

 function speakAdvisory(){
  const title=weather?.advisory?.title||'Rain expected tomorrow.';
  const msg=weather?.advisory?.message||'Check your field before watering.';
  if('speechSynthesis' in window){
   window.speechSynthesis.cancel();
   setSpeaking(true);
   const u=new SpeechSynthesisUtterance(`${title}. ${msg}`);
   u.lang='en-GB';
   u.rate=0.75;
   u.onend=()=>setSpeaking(false);
   u.onerror=()=>setSpeaking(false);
   window.speechSynthesis.speak(u);
  }
 }

 const activePlanSummary=rotation?.options?.[0];
 const currentCrop=activePlanSummary?.seasons?.[0]?.cropName||'Maize';
 const nextCrop=activePlanSummary?.seasons?.[1]?.cropName||'Cowpea';

 return (
  <div className="farmer-home screen-main space-y-4">
   {/* Pastoral Farm Greeting Banner with Ghanaian Farmscape */}
   <section className="farm-landscape-card" aria-label="Farm greeting">
    <div className="farm-landscape-art" aria-hidden="true">
     <svg viewBox="0 0 600 220" preserveAspectRatio="none" className="landscape-svg">
      <defs>
       <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#c5e8fa"/>
        <stop offset="65%" stopColor="#eef7fb"/>
        <stop offset="100%" stopColor="#d5eedb"/>
       </linearGradient>
       <linearGradient id="hillGradDistant" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#8cc99f"/>
        <stop offset="100%" stopColor="#5aa873"/>
       </linearGradient>
       <linearGradient id="hillGradMid" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#67b27e"/>
        <stop offset="100%" stopColor="#358451"/>
       </linearGradient>
       <linearGradient id="fieldGradFore" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#489d64"/>
        <stop offset="100%" stopColor="#1f6938"/>
       </linearGradient>
      </defs>
      {/* Sky */}
      <rect width="600" height="220" fill="url(#skyGrad)"/>
      {/* Sun glow */}
      <circle cx="520" cy="50" r="45" fill="#fde047" opacity="0.35"/>
      <circle cx="520" cy="50" r="28" fill="#fef08a" opacity="0.5"/>
      {/* Distant Hills */}
      <path d="M0 120 Q140 65 290 105 T540 80 T600 110 L600 220 L0 220 Z" fill="url(#hillGradDistant)" opacity="0.7"/>
      <path d="M0 138 Q180 88 350 128 T600 105 L600 220 L0 220 Z" fill="url(#hillGradMid)" opacity="0.85"/>
      {/* Foreground Rolling Field */}
      <path d="M0 160 Q190 120 380 155 T600 135 L600 220 L0 220 Z" fill="url(#fieldGradFore)"/>
      {/* Farmhouse / Thatched Cottage */}
      <rect x="465" y="128" width="90" height="46" fill="#c49a6c" rx="4"/>
      <polygon points="455,130 510,95 565,130" fill="#8c6239"/>
      <rect x="492" y="146" width="18" height="28" fill="#4a2e16" rx="2"/>
      <rect x="522" y="138" width="16" height="16" fill="#fff" opacity="0.85" rx="2"/>
      {/* Foliage & Tropical Trees */}
      <circle cx="430" cy="142" r="26" fill="#1b542c"/>
      <rect x="427" y="158" width="7" height="22" fill="#3e2714"/>
      <circle cx="580" cy="145" r="24" fill="#2d6d3d"/>
      {/* Palm Fronds Framing Top Left */}
      <path d="M0 0 C40 40 50 100 20 150 C50 110 80 80 40 10 Z" fill="#1e5830" opacity="0.45"/>
      <path d="M0 10 C60 50 80 120 40 170 C70 120 100 90 50 20 Z" fill="#154d26" opacity="0.6"/>
     </svg>
    </div>

    <div className="farm-landscape-content">
     <button
      type="button"
      className="farm-location-badge"
      onClick={onLocation}
      title="Tap to change farm location"
      aria-label="Farm location"
     >
      <MapPin size={15}/>
      <span>{location?.label||'Akosua’s Farm • Ejisu'}</span>
     </button>
     <h1 className="farm-greeting-title">
      Good morning,<br/>
      <strong>My Farm</strong>
     </h1>
    </div>
   </section>

   {/* High-Contrast Actionable Weather Alert Banner */}
   <section className="farm-alert-banner" aria-label="Farm weather alert">
    <div className="alert-banner-icon-box" aria-hidden="true">
     <AlertTriangle size={26} className="alert-triangle-icon"/>
     <CloudRain size={16} className="alert-cloud-icon"/>
    </div>
    <div className="alert-banner-text">
     <strong>{weather?.advisory?.title||'Rain expected tomorrow.'}</strong>
     <p>{weather?.advisory?.message||'Check your field before watering.'}</p>
    </div>
    <button
     type="button"
     className="alert-listen-pill"
     onClick={speakAdvisory}
     aria-label="Listen to weather alert"
    >
     <Volume2 size={17}/>
     <span>{speaking?'Playing…':'Listen'}</span>
    </button>
   </section>

   {/* "Today" Weather Card + Next 7 Days Strip */}
   <section className="tactile-card today-weather-card">
    <div className="card-top-bar">
     <span className="card-title-label">Today</span>
     <span className="badge-demo-tag">DEMO • illustrative values</span>
    </div>

    <div className="today-metrics-row">
     <div className="temp-cluster">
      <span className="weather-glyph" role="img" aria-label="Weather condition">
       {symbol(weather?.current?.weatherCode)}
      </span>
      <span className="temp-large">
       {number(weather?.current?.temperatureC??27,'°C')}
      </span>
     </div>

     <div className="rain-cluster">
      <div className="rain-chance-line">
       <span className="drop-icon">💧</span>
       <span className="rain-text">
        Rain chance: <strong>{weather?.days?.[0]?.rainProbability??65}%</strong>
       </span>
      </div>
      <span className="forecast-time-note">
       {t('rainAmount',{amount:number(weather?.days?.[0]?.rainMm)})} · Updated {weather?.updatedAt||'8:00 AM'}
      </span>
     </div>
    </div>

    <div className="card-divider"/>

    <div className="seven-day-section">
     <span className="seven-day-heading">Next 7 days</span>
     <div className="seven-day-strip" tabIndex={0} aria-label="7 day weather forecast">
      {(weather?.days&&weather.days.length>0
       ? weather.days
       : [
          {date:'2026-11-17',weatherCode:61,rainMm:6},
          {date:'2026-11-18',weatherCode:63,rainMm:8},
          {date:'2026-11-19',weatherCode:3,rainMm:0},
          {date:'2026-11-20',weatherCode:1,rainMm:0},
          {date:'2026-11-21',weatherCode:2,rainMm:1},
          {date:'2026-11-22',weatherCode:61,rainMm:5},
          {date:'2026-11-23',weatherCode:0,rainMm:0},
         ]
      ).slice(0,7).map((d,idx)=>(
       <div key={d.date||idx} className="seven-day-col">
        <span className="day-name">{dayName(d.date)}</span>
        <span className="day-symbol">{symbol(d.weatherCode)}</span>
        <span className="day-rain-dot">{d.rainMm&&d.rainMm>0?`💧${Math.round(d.rainMm)}`:'—'}</span>
       </div>
      ))}
     </div>
    </div>
   </section>

   {/* "Farm condition" Split Card */}
   <section className="tactile-card two-col-card farm-condition-card">
    <div className="col-left">
     <div className="condition-icon-badge">
      <Sprout size={26} className="sprout-icon"/>
     </div>
     <h2 className="col-card-title">
      Farm<br/>condition
     </h2>
    </div>

    <div className="col-divider"/>

    <div className="col-right">
     <div className="condition-row">
      <span className="metric-label">💧 Recent rain:</span>
      <span className="pill-tag pill-amber">
       {weather?.advisory?.level==='caution'?'Below usual':'Normal'}
      </span>
     </div>
     <div className="condition-row">
      <span className="metric-label">🟫 Soil moisture:</span>
      <span className="pill-tag pill-green">
       {weather?.soilMoisture?.status||'Regional estimate'}
      </span>
     </div>
    </div>
   </section>

   {/* "My planting plan" Split Card */}
   <section
    className="tactile-card two-col-card planting-plan-card"
    onClick={onPlan}
    role="button"
    tabIndex={0}
    onKeyDown={e=>e.key==='Enter'&&onPlan()}
    aria-label="View and compare rotation planting plans"
   >
    <div className="col-left">
     <div className="plan-icon-badge">
      <CalendarDays size={26} className="calendar-icon"/>
     </div>
     <h2 className="col-card-title">
      My<br/>planting<br/>plan
     </h2>
    </div>

    <div className="col-divider"/>

    <div className="col-right">
     <div className="rotation-flow-box">
      <div className="crop-pill current-crop">
       <span className="crop-emoji">🌽</span>
       <div className="crop-pill-text">
        <strong>{currentCrop}</strong>
        <small>(Current crop)</small>
       </div>
      </div>

      <span className="flow-arrow" aria-hidden="true">➔</span>

      <div className="crop-pill next-crop">
       <span className="crop-emoji">🫘</span>
       <div className="crop-pill-text">
        <strong>{nextCrop}</strong>
        <small>(Next in rotation)</small>
       </div>
      </div>
     </div>
    </div>
   </section>

   {/* "Market prices" Split Card */}
   <section
    className="tactile-card two-col-card market-prices-card"
    onClick={onCrops}
    role="button"
    tabIndex={0}
    onKeyDown={e=>e.key==='Enter'&&onCrops()}
    aria-label="Check crop market prices"
   >
    <div className="col-left">
     <div className="market-icon-badge">
      <Store size={26} className="market-icon"/>
     </div>
     <h2 className="col-card-title">
      Market<br/>prices
     </h2>
    </div>

    <div className="col-divider"/>

    <div className="col-right market-right-content">
     <div className="market-status-cluster">
      <div className="market-state-badge">
       <BarChart2 size={15}/>
       <span>Price data not available</span>
      </div>
      <p className="market-notice-sub">
       Check again later for market updates in your area.
      </p>
     </div>
     <ChevronRight size={20} className="market-chevron"/>
    </div>
   </section>

   {/* Technical Scientific Transparency Section (Collapsible) */}
   <details className="farmer-expert">
    <summary>
     <Info size={18}/>
     <span>Scientific details & satellite observations</span>
    </summary>
    <p>
     CropWise estimates historical trends from NASA POWER and regional weather forecasts from Open-Meteo. These are regional estimates and not direct plot sensor readings.
    </p>
    <button
     type="button"
     className="evidence-toggle-btn"
     onClick={()=>setShowEvidence(v=>!v)}
    >
     {showEvidence?'Hide technical observations':'Show satellite and market details'}
    </button>
    {showEvidence&&<EvidencePanel location={location}/>}
   </details>

   <footer className="farmer-footnote">
    <Sun size={17}/>
    <span>Always inspect your field and confirm planting decisions with a local agricultural extension officer.</span>
   </footer>

   {/* Persistent Floating Audio Reader on Mobile */}
   <button
    type="button"
    className="farmer-float-listen"
    aria-label="Read this page aloud"
    onClick={speakAdvisory}
   >
    🔊
   </button>
  </div>
 );
}
