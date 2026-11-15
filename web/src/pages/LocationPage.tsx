import {useT} from '../i18n';
import {useEffect,useState,useRef} from 'react';
import type {FormEvent} from 'react';
import {MapPin,LocateFixed,Search,Map,Compass} from 'lucide-react';
import {api,query} from '../api';
import type {Location,Place} from '../types';
import {Panel,Eyebrow,Button,Field,Status,NavButtons} from '../components/UI';

type Props={location:Location|null;onSelect:(l:Location)=>void;onNext:()=>void;farmName?:string;onFarmName?:(name:string)=>void};
export function LocationPage({location,onSelect,onNext,farmName,onFarmName}:Props){
 const [search,setSearch]=useState(''),[results,setResults]=useState<Place[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[advanced,setAdvanced]=useState(false);
 const t=useT();
 const optedOther=useRef(false), gpsRequest=useRef(false);
 const [lat,setLat]=useState(location?.latitude.toString()||''),[lon,setLon]=useState(location?.longitude.toString()||''),[name,setName]=useState(location?.label||'');
 useEffect(()=>{if(location){setLat(String(location.latitude));setLon(String(location.longitude));setName(location.label||'');}},[location]);
 // Location permission is requested only after tapping "Use my location".
 async function locate(){if(gpsRequest.current)return;gpsRequest.current=true;setError('');if(!navigator.geolocation||!window.isSecureContext){setError(`We couldn't get your location. Try searching for your town instead.`);gpsRequest.current=false;return;}
  setBusy(true);navigator.geolocation.getCurrentPosition(async(pos)=>{
   const {latitude,longitude}=pos.coords;onSelect({latitude,longitude,label:null,source:'GPS'});
   try{const place=await api<{label:string}>(`/api/reverse?lat=${latitude}&lon=${longitude}`,{},25000);onSelect({latitude,longitude,label:place.label||null,source:'GPS'});}catch{setError(`We found your location, but couldn't get the town name. You can still carry on.`);}finally{setBusy(false);gpsRequest.current=false;}
  },()=>{setError(`Location access didn't work. No worries, you can search for your town.`);setBusy(false);gpsRequest.current=false;},{enableHighAccuracy:false,timeout:13000});}
 async function searchTown(e:FormEvent){e.preventDefault();optedOther.current=true;if(search.trim().length<2){setError('Type at least two letters to find your town.');return;}
  setBusy(true);setError('');setResults([]);try{const data=await api<{results:Place[]}>(`/api/geocode?q=${query(search.trim())}`,{},25000);setResults(data.results);if(!data.results.length)setError(`We couldn't find that town. Try adding the region, like "Ejisu, Ashanti".`);}catch(err){setError(String((err as Error).message));}finally{setBusy(false);}}
 function manual(e:FormEvent){e.preventDefault();optedOther.current=true;const a=Number(lat),b=Number(lon);if(!lat.trim()||!lon.trim()||!Number.isFinite(a)||!Number.isFinite(b)||Math.abs(a)>90||Math.abs(b)>180){setError(`Those coordinates don't look right. Check the numbers and try again.`);return;}onSelect({latitude:a,longitude:b,label:name||null,source:'manual entry'});setError('');}
 return <><div className="hero-intro"><Eyebrow>YOUR LAND, YOUR FUTURE</Eyebrow><h1>{t('whereFarm')}</h1><p>{t('locDescription')}</p></div>
 <Panel><div className="section-header"><div className="section-icon"><MapPin size={26}/></div><div><h2>Let's find your farm</h2><p>No sign-up needed. You don't have to draw your farm on a map.</p></div></div>
 <div className="location-actions"><button className="action-tile" onClick={locate} disabled={busy}><span className="round-icon"><LocateFixed/></span><strong>{t('gps')}</strong><small>{t('fastest')}</small></button><button className="action-tile" onClick={()=>{optedOther.current=true;document.getElementById('townSearch')?.focus();}}><span className="round-icon"><Search/></span><strong>{t('searchTown')}</strong><small>{t('noGps')}</small></button></div>
 <form className="search-row" onSubmit={searchTown}><input id="townSearch" aria-label={t('searchTown')} placeholder={t('locSearchHint')} value={search} onChange={e=>{optedOther.current=true;setSearch(e.target.value)}}/><Button disabled={busy} type="submit">{t('search')}</Button></form>
 {results.length>0&&<div className="search-results" aria-label="Matching places">{results.map((p,i)=><button key={i} onClick={()=>{onSelect({...p,source:'town search'});setResults([]);setError('');}}><MapPin size={16}/><span>{p.label}<small>{p.latitude.toFixed(4)}, {p.longitude.toFixed(4)}</small></span></button>)}</div>}
 {busy&&<Status>{t('lookingUp')}</Status>}{error&&<Status type="warn">{error}</Status>}
 {location&&<div className="selected-location"><div className="selected-top"><span className="round-icon"><Map size={21}/></span><div><small>{t('selectedLocation')}</small><strong>{location.label||`Your farm's location`}</strong><span>{location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}</span></div><span className="selected-badge">✓ {t('ready')}</span></div></div>}
 <details className="advanced" open={advanced} onToggle={e=>{optedOther.current=true;setAdvanced(e.currentTarget.open)}}><summary><Compass size={17}/> {t('manualCoordinates')}</summary><form onSubmit={manual} className="advanced-form"><div className="grid-two"><Field label={t('latitude')}><input value={lat} type="number" step="any" min="-90" max="90" onChange={e=>setLat(e.target.value)}/></Field><Field label={t('longitude')}><input value={lon} type="number" step="any" min="-180" max="180" onChange={e=>setLon(e.target.value)}/></Field></div><Field label={t('placeName')}><input value={name} onChange={e=>setName(e.target.value)} placeholder="My farm"/></Field><Button kind="secondary" type="submit">{t('useCoordinates')}</Button></form></details>
 {onFarmName&&<Field label="What do you call this farm?"><input value={farmName||''} maxLength={60} onChange={event=>onFarmName(event.target.value)} placeholder="e.g. North field"/></Field>}
 </Panel><NavButtons next={onNext} nextLabel={onFarmName?'Save this farm location':t('chooseMyCrops')} disabled={!location||!!onFarmName&&!farmName?.trim()}/></>}
