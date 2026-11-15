import {useT} from '../i18n';
import {useEffect,useRef,useState} from 'react';
import {MapPin,Undo2,Trash2,Save,LocateFixed,Layers,ArrowRight,Info} from 'lucide-react';
import {api,query} from '../api';
import type {Location} from '../types';
import {Button,Status} from '../components/UI';
export type MappedFarm={id:string;name:string;coordinates:number[][];areaHectares:number|null;plannerSessionId:string;latitude:number;longitude:number;hasBoundary:boolean;profileStatus:'not_started'|'draft'|'ready';lastCropName?:string|null};
const TOKEN_KEY='cropwise.anonymous.map.session';
const getToken=()=>{let id=localStorage.getItem(TOKEN_KEY);if(!id){id=crypto.randomUUID();localStorage.setItem(TOKEN_KEY,id);}return id;};
const auth=()=>({'X-CropWise-Session':getToken()});
const distanceKm=(a:Location,b:MappedFarm)=>{const r=6371,rad=(value:number)=>value*Math.PI/180,lat=rad(b.latitude-a.latitude),lon=rad(b.longitude-a.longitude);const v=Math.sin(lat/2)**2+Math.cos(rad(a.latitude))*Math.cos(rad(b.latitude))*Math.sin(lon/2)**2;return r*2*Math.atan2(Math.sqrt(v),Math.sqrt(1-v));};
let leafletReady:Promise<any>|null=null;
function leaflet(){
 if((window as any).L)return Promise.resolve((window as any).L);
 if(leafletReady)return leafletReady;
 leafletReady=new Promise((resolve,reject)=>{
   if(!document.querySelector('link[data-cropwise-map]')){const style=document.createElement('link');style.rel='stylesheet';style.dataset.cropwiseMap='1';style.href='https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';style.integrity='sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';style.crossOrigin='anonymous';document.head.appendChild(style);}
   const script=document.createElement('script');script.src='https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';script.integrity='sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';script.crossOrigin='anonymous';script.onload=()=>resolve((window as any).L);script.onerror=()=>reject(new Error('Map library could not load. Check your connection.'));document.head.appendChild(script);
 }).catch(err=>{leafletReady=null;throw err;});
 return leafletReady;
}
export function FarmMapPage({location,onLocation,onUseLocation,activeFarmId,existingPlannerSessionId,onAddFarm,onViewFarm}:{location:Location|null;onLocation:()=>void;onUseLocation:(l:Location,f:MappedFarm)=>void;activeFarmId?:string|null;existingPlannerSessionId?:string|null;onAddFarm:()=>void;onViewFarm:(farm:MappedFarm)=>void}){
 const dom=useRef<HTMLDivElement>(null), map=useRef<any>(null),draftLayer=useRef<any>(null),base=useRef<any>(null),satellite=useRef(false);
 const [points,setPoints]=useState<number[][]>([]),[name,setName]=useState('My farm'),[farms,setFarms]=useState<MappedFarm[]>([]),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[mapError,setMapError]=useState('');
 const t=useT();
 const [viewSatellite,setViewSatellite]=useState(false),[mapReady,setMapReady]=useState(false),[imageryError,setImageryError]=useState(''),[switching,setSwitching]=useState(false);
 async function loadFarms(){try{const r=await api<{farms:MappedFarm[]}>('/api/mapped-farms',{headers:auth()});setFarms(r.farms)}catch(e){setError((e as Error).message);}}
 useEffect(()=>{void loadFarms()},[]);
 useEffect(()=>{if(!location||!dom.current)return;let gone=false;let m:any;setMapReady(false);setMapError('');
 leaflet().then((L:any)=>{if(gone||!dom.current)return;
   m=L.map(dom.current,{maxZoom:19,zoomControl:true}).setView([location.latitude,location.longitude],16);map.current=m;
   base.current=L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap contributors',maxZoom:19}).addTo(m);
   m.on('click',(e:any)=>setPoints(old=>old.length>=80?old:[...old,[Number(e.latlng.lng.toFixed(7)),Number(e.latlng.lat.toFixed(7))]]));
   m.invalidateSize();setMapReady(true);
 }).catch(e=>{if(!gone)setMapError((e as Error).message);});
 return()=>{gone=true;if(m)m.remove();map.current=null;draftLayer.current=null;base.current=null;setMapReady(false);};
 },[location?.latitude,location?.longitude]);
 useEffect(()=>{if(!map.current||!(window as any).L)return;const L=(window as any).L;draftLayer.current?.remove();const layers=L.layerGroup().addTo(map.current);draftLayer.current=layers;
  if(points.length>=3)L.polygon(points.map(p=>[p[1],p[0]]),{color:'#176B45',fillColor:'#4ea56b',fillOpacity:.29,weight:3}).addTo(layers);
  else if(points.length>1)L.polyline(points.map(p=>[p[1],p[0]]),{color:'#176B45',weight:3}).addTo(layers);
  points.forEach((p,i)=>{const marker=L.marker([p[1],p[0]],{draggable:true}).addTo(layers);marker.bindTooltip(String(i+1));marker.on('dragend',(e:any)=>{const ll=e.target.getLatLng();setPoints(old=>old.map((item,j)=>i===j?[Number(ll.lng.toFixed(7)),Number(ll.lat.toFixed(7))]:item));});});
 },[points,mapReady]);
 useEffect(()=>{
  if(!mapReady||!map.current||(window as any).L)return;
  const L=(window as any).L,m=map.current,previous=base.current;
  const tile=viewSatellite?
   L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{attribution:'Tiles © Esri, Maxar, Earthstar Geographics and GIS User Community',maxZoom:19}):
   L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap contributors',maxZoom:19});
  let failed=0,closed=false;
  setSwitching(true);setImageryError('');
  tile.on('tileload',()=>{if(!closed)setSwitching(false);});
  tile.on('tileerror',()=>{failed++;if(!closed&&failed>=3){setSwitching(false);setImageryError('Map images could not load. Check your connection or choose Street map.');}});
  tile.addTo(m);tile.bringToBack();base.current=tile;
  if(previous&&previous!==tile)m.removeLayer(previous);
  const timer=window.setTimeout(()=>{if(!closed)setSwitching(false);},9000);
  return()=>{closed=true;window.clearTimeout(timer);if(m.hasLayer(tile))m.removeLayer(tile);};
 },[viewSatellite,mapReady]);
 async function save(){if(points.length<3){setError('Please mark at least three corners.');return;}setBusy(true);setError('');setNotice('');try{const midLat=points.reduce((s,p)=>s+p[1],0)/points.length,midLon=points.reduce((s,p)=>s+p[0],0)/points.length;
 const linkExisting=!activeFarmId&&existingPlannerSessionId&&location&&Math.abs(midLat-location.latitude)<0.02&&Math.abs(midLon-location.longitude)<0.02?existingPlannerSessionId:null;
 const active=farms.find(item=>item.id===activeFarmId);
 const farm=active&&!active.hasBoundary
  ?await api<MappedFarm>(`/api/mapped-farms/${query(active.id)}/boundary`,{method:'PATCH',headers:auth(),body:JSON.stringify({coordinates:points})})
  :await api<MappedFarm>('/api/mapped-farms',{method:'POST',headers:auth(),body:JSON.stringify({name,coordinates:points,latitude:midLat,longitude:midLon,existingPlannerSessionId:linkExisting})});
 setNotice(active&&!active.hasBoundary?`${farm.name} now has a saved boundary.`:`${farm.name} saved. Area: approximately ${farm.areaHectares?.toFixed(2)} hectares.`);setPoints([]);await loadFarms();}catch(e){setError((e as Error).message)}finally{setBusy(false);}}
 async function remove(id:string){if(!window.confirm('Delete this farm boundary from this browser session?'))return;setError('');try{await api('/api/mapped-farms/'+query(id),{method:'DELETE',headers:auth()});await loadFarms();}catch(e){setError((e as Error).message)}}
 const selectFarm=(f:MappedFarm)=>{onUseLocation({latitude:f.latitude,longitude:f.longitude,label:f.name,source:'mapped farm location'},f);setNotice(`Opening ${f.name}. Its own crops, history and plan will be restored if saved.`);};
 return <div className="farm-map-page screen-main"><div className="page-title"><span className="eyebrow">YOUR LAND ON THE MAP</span><h1>{t('mapTitle')}</h1><p>{t('mapHelp')}</p></div>
 {!location?<div className="home-card"><h2>First, find your farm's area</h2><p>Search for your town or use your location. Then come back here to mark the field.</p><Button onClick={onLocation}><MapPin size={17}/> {t('chooseLocation')}</Button></div>:<><section className="home-card farm-map-container"><div className="section-head-simple"><h2><MapPin size={22}/> {location.label||'Selected area'}</h2><button onClick={onLocation} className="quiet-action">{t('changeLocation')}</button></div><div className="farm-map-wrap"><div ref={dom} className="farm-map-canvas" role="application" aria-label="Interactive farm boundary map. Click to add farm corners. You can drag markers to correct their positions."/>{mapError&&<div className="map-error">Map unavailable: {mapError}. You can still choose your town using Location.</div>}</div><div className="map-tools"><button type="button" aria-pressed={viewSatellite} onClick={()=>setViewSatellite(x=>!x)} disabled={!mapReady}><Layers size={17}/>{viewSatellite?t('streetMap'):t('satelliteMap')}</button><button disabled={!points.length} onClick={()=>setPoints(v=>v.slice(0,-1))}><Undo2 size={17}/>{t('undoPoint')}</button><button disabled={!points.length} onClick={()=>setPoints([])}><Trash2 size={17}/>{t('clearPoints')}</button></div>{switching&&<p className="map-switch-status" role="status">{t('mapLoading')}</p>}{imageryError&&<Status type="warn">{imageryError}</Status>}<p className="map-note"><Info size={17}/> Satellite pictures may be old. They help you locate your farm; they do not show live crop health.</p><div className="farm-drawing"><strong>{points.length} boundary points added {points.length>=3?'· ready to save':'· add at least 3'}</strong><label>{t('farmName')} <input maxLength={60} value={name} onChange={e=>setName(e.target.value)} placeholder="My maize farm"/></label><Button disabled={busy||points.length<3} onClick={()=>void save()}><Save size={17}/> {t('saveFarm')}</Button></div>{notice&&<Status type="info">{notice}</Status>}{error&&<Status type="error">{error}</Status>}</section></>}
 <section className="home-card"><div className="section-head-simple"><h2><LocateFixed size={22}/> {t('mySavedFarms')}</h2><button className="quiet-action" onClick={onAddFarm}>Add a farm</button><span className="data-pill">{farms.length}</span></div>{farms.length===0?<p>{t('noFarms')}</p>:<div className="saved-farm-list">{farms.map(f=>{const distance=location&&activeFarmId!==f.id?distanceKm(location,f):null;return <article key={f.id} className={activeFarmId===f.id?'selected-farm-card':''}><div><strong>{f.name}</strong><small>{f.hasBoundary?`Approx. ${f.areaHectares?.toFixed(2)} hectares`:'Pinned location · boundary not drawn'} · {f.profileStatus==='ready'?'✅ '+t('planSaved'):f.profileStatus==='draft'?'📝 '+t('inProgress'):'🌱 '+t('planNotStarted')}{f.lastCropName?` · Last crop: ${f.lastCropName}`:''}{distance!==null?` · ${distance>=25?`About ${Math.round(distance)} km away — separate forecast`:'Same local area'}`:''}</small></div><button onClick={()=>onViewFarm(f)}>Details</button><button onClick={()=>selectFarm(f)}>{activeFarmId===f.id?'Open selected farm':t('openFarm')} <ArrowRight size={17}/></button><button className="delete-farm" onClick={()=>void remove(f.id)} aria-label={`Delete ${f.name}`}><Trash2 size={18}/></button></article>})}</div>}<p className="fine-print">Each farm keeps its own crop profile and latest plan. This browser session is not a secure cloud account or a land survey.</p></section>
 </div>;
}
