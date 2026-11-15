import {useEffect,useState,useRef} from 'react';
import type {FormEvent} from 'react';
import {MapPin,LocateFixed,Search,Map,Compass} from 'lucide-react';
import {api,query} from '../api';
import type {Location,Place} from '../types';
import {Panel,Eyebrow,Button,Field,Status,NavButtons} from '../components/UI';

type Props={location:Location|null;onSelect:(l:Location)=>void;onNext:()=>void};
export function LocationPage({location,onSelect,onNext}:Props){
 const [search,setSearch]=useState(''),[results,setResults]=useState<Place[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[advanced,setAdvanced]=useState(false);
 const optedOther=useRef(false), gpsRequest=useRef(false);
 const [lat,setLat]=useState(location?.latitude.toString()||''),[lon,setLon]=useState(location?.longitude.toString()||''),[name,setName]=useState(location?.label||'');
 useEffect(()=>{if(location){setLat(String(location.latitude));setLon(String(location.longitude));setName(location.label||'');}},[location]);
 // Location permission is requested only after tapping "Use my location".
 async function locate(){if(gpsRequest.current)return;gpsRequest.current=true;setError('');if(!navigator.geolocation||!window.isSecureContext){setError('Location is unavailable in this browser. Search for a town or enter coordinates.');gpsRequest.current=false;return;}
  setBusy(true);navigator.geolocation.getCurrentPosition(async(pos)=>{
   const {latitude,longitude}=pos.coords;onSelect({latitude,longitude,label:null,source:'GPS'});
   try{const place=await api<{label:string}>(`/api/reverse?lat=${latitude}&lon=${longitude}`,{},25000);onSelect({latitude,longitude,label:place.label||null,source:'GPS'});}catch{setError('Coordinates detected, but the place name could not be retrieved. Your coordinates are still selected.');}finally{setBusy(false);gpsRequest.current=false;}
  },()=>{setError('Location permission was denied or unavailable. You can still search or enter coordinates.');setBusy(false);gpsRequest.current=false;},{enableHighAccuracy:false,timeout:13000});}
 async function searchTown(e:FormEvent){e.preventDefault();optedOther.current=true;if(search.trim().length<2){setError('Enter at least two letters.');return;}
  setBusy(true);setError('');setResults([]);try{const data=await api<{results:Place[]}>(`/api/geocode?q=${query(search.trim())}`,{},25000);setResults(data.results);if(!data.results.length)setError('No towns found. Try adding the region or country, or enter coordinates.');}catch(err){setError(String((err as Error).message));}finally{setBusy(false);}}
 function manual(e:FormEvent){e.preventDefault();optedOther.current=true;const a=Number(lat),b=Number(lon);if(!lat.trim()||!lon.trim()||!Number.isFinite(a)||!Number.isFinite(b)||Math.abs(a)>90||Math.abs(b)>180){setError('Enter valid coordinates: latitude −90 to 90, longitude −180 to 180.');return;}onSelect({latitude:a,longitude:b,label:name||null,source:'manual entry'});setError('');}
 return <><div className="hero-intro"><Eyebrow>YOUR LAND, YOUR FUTURE</Eyebrow><h1>Where is your <em>farm located?</em></h1><p>Find your farm to understand its growing weather and discover suitable crops.</p></div>
 <Panel><div className="section-header"><div className="section-icon"><MapPin size={26}/></div><div><h2>Let's find your farm</h2><p>We only use your location to look up regional climate data. No account needed.</p></div></div>
 <div className="location-actions"><button className="action-tile" onClick={locate} disabled={busy}><span className="round-icon"><LocateFixed/></span><strong>Use my location</strong><small>Allow GPS on this device</small></button><button className="action-tile" onClick={()=>{optedOther.current=true;document.getElementById('townSearch')?.focus();}}><span className="round-icon"><Search/></span><strong>Search my town</strong><small>Look up a town or district</small></button></div>
 <form className="search-row" onSubmit={searchTown}><input id="townSearch" aria-label="Search town" placeholder="Try Kumasi, Ghana" value={search} onChange={e=>{optedOther.current=true;setSearch(e.target.value)}}/><Button disabled={busy} type="submit">Search</Button></form>
 {results.length>0&&<div className="search-results" aria-label="Matching places">{results.map((p,i)=><button key={i} onClick={()=>{onSelect({...p,source:'town search'});setResults([]);setError('');}}><MapPin size={16}/><span>{p.label}<small>{p.latitude.toFixed(4)}, {p.longitude.toFixed(4)}</small></span></button>)}</div>}
 {busy&&<Status>Looking up your location…</Status>}{error&&<Status type="warn">{error}</Status>}
 {location&&<div className="selected-location"><div className="selected-top"><span className="round-icon"><Map size={21}/></span><div><small>SELECTED LOCATION</small><strong>{location.label||'Your farm coordinates'}</strong><span>{location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}</span></div><span className="selected-badge">✓ Ready</span></div></div>}
 <details className="advanced" open={advanced} onToggle={e=>{optedOther.current=true;setAdvanced(e.currentTarget.open)}}><summary><Compass size={17}/> Advanced: enter coordinates manually</summary><form onSubmit={manual} className="advanced-form"><div className="grid-two"><Field label="Latitude"><input value={lat} type="number" step="any" min="-90" max="90" onChange={e=>setLat(e.target.value)}/></Field><Field label="Longitude"><input value={lon} type="number" step="any" min="-180" max="180" onChange={e=>setLon(e.target.value)}/></Field></div><Field label="Place name (optional)"><input value={name} onChange={e=>setName(e.target.value)} placeholder="My farm"/></Field><Button kind="secondary" type="submit">Use these coordinates</Button></form></details>
 </Panel><NavButtons next={onNext} nextLabel="Understand my climate" disabled={!location}/></>}
