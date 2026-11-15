import {useEffect,useState} from 'react';
import {ArrowLeft,CloudSun,MapPin,NotebookPen,Sprout,SwitchCamera} from 'lucide-react';
import {api,query} from '../api';
import type {MappedFarm} from './FarmMapPage';
import {Button,Loading,Status} from '../components/UI';

type Summary={farm:MappedFarm;profile:null|{completed:boolean;updatedAt:string;selectedCrops:string[];lastCropName:string|null;currentCropName:string|null;currentState:string|null;soilType:string|null;water:string|null};plan:null|{name:string;seasonCount:number}};
type Weather={current:{temperatureC:number|null;humidity:number|null};advisory:{title:string;message:string}};
const TOKEN_KEY='cropwise.anonymous.map.session';
const auth=()=>({'X-CropWise-Session':localStorage.getItem(TOKEN_KEY)||''});
export function FarmDetailPage({farm,onBack,onSwitch,onEdit,onBoundary}:{farm:MappedFarm;onBack:()=>void;onSwitch:()=>void;onEdit:()=>void;onBoundary:()=>void}){
 const [summary,setSummary]=useState<Summary|null>(null),[weather,setWeather]=useState<Weather|null>(null),[error,setError]=useState('');
 async function load(){setError('');try{const data=await api<Summary>(`/api/mapped-farms/${query(farm.id)}/summary`,{headers:auth()});setSummary(data);try{setWeather(await api<Weather>(`/api/weather?lat=${query(data.farm.latitude)}&lon=${query(data.farm.longitude)}`,{},20000));}catch{setWeather(null);}}catch(err){setError(err instanceof Error?err.message:'Farm summary is unavailable.');}}
 useEffect(()=>{void load();},[farm.id]);
 if(error)return <main className="farm-detail"><Button kind="outline" onClick={onBack}><ArrowLeft/> My farms</Button><Status type="error" onRetry={()=>void load()}>{error}</Status></main>;
 if(!summary)return <main className="farm-detail"><Button kind="outline" onClick={onBack}><ArrowLeft/> My farms</Button><Loading label={`Loading ${farm.name}…`}/></main>;
 const {profile,plan}=summary;
 return <main className="farm-detail"><button className="detail-back" onClick={onBack}><ArrowLeft/> My farms</button><section className="farm-detail-hero"><span className="eyebrow">FARM WORKSPACE</span><h1>{summary.farm.name}</h1><p><MapPin size={16}/>{summary.farm.hasBoundary?`${summary.farm.areaHectares?.toFixed(2)} hectares with boundary`:'Pinned location · boundary not drawn'}</p><Button onClick={onSwitch}><SwitchCamera size={17}/> Switch to this farm</Button></section>
  <section className="detail-grid"><article><CloudSun/><div><span>Local weather</span><strong>{weather?.current.temperatureC===null||weather?.current.temperatureC===undefined?'Unavailable':`${Math.round(weather.current.temperatureC)}°C`}</strong><small>{weather?.advisory.title||'Weather is unavailable right now'}</small></div></article><article><Sprout/><div><span>Current field</span><strong>{profile?.currentCropName||(profile?.currentState==='empty'?'Field ready':'Not set')}</strong><small>{profile?.soilType?`${profile.soilType} soil`:'Soil not set'}</small></div></article></section>
  <section className="home-card"><div className="section-head-simple"><h2><NotebookPen size={20}/> Farm profile</h2><button className="quiet-action" onClick={onEdit}>Edit profile</button></div>{profile?<><p><strong>Crops:</strong> {profile.selectedCrops.join(', ')}</p><p><strong>Previous crop:</strong> {profile.lastCropName||'Not set'}</p><p><strong>Water:</strong> {profile.water?.replaceAll('_',' ')||'Not set'}</p></>:<p>This farm has no completed profile yet. Finish setup to create a crop plan.</p>}</section>
  <section className="home-card"><div className="section-head-simple"><h2>Planting plan</h2></div>{plan?<p><strong>{plan.name}</strong> · {plan.seasonCount} growing periods</p>:<p>No plan has been created for this farm yet.</p>}</section>
  {!summary.farm.hasBoundary&&<section className="home-card"><h2>Add a boundary when you are ready</h2><p>A boundary is optional. It helps you keep the map and farm area together without changing this farm’s profile.</p><Button kind="outline" onClick={onBoundary}><MapPin size={17}/> Draw farm boundary</Button></section>}
 </main>;
}
