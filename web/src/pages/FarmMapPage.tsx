import {acresText} from '../farmerWords';
import {useT} from '../i18n';
import {useEffect,useRef,useState} from 'react';
import {MapPin,Undo2,Trash2,Save,LocateFixed,Layers,ArrowRight,Info,Check,Plus} from 'lucide-react';
import {api,query} from '../api';
import type {Location} from '../types';
import {Button,Status} from '../components/UI';

export type MappedFarm={
  id:string;
  name:string;
  coordinates:number[][];
  areaHectares:number|null;
  plannerSessionId:string;
  latitude:number;
  longitude:number;
  hasBoundary:boolean;
  profileStatus:'not_started'|'draft'|'ready';
  lastCropName?:string|null;
};

const TOKEN_KEY='Agronex.anonymous.map.session';
const getToken=()=>{let id=localStorage.getItem(TOKEN_KEY)||localStorage.getItem('cropwise.anonymous.map.session');if(!id){id=crypto.randomUUID();localStorage.setItem(TOKEN_KEY,id);}return id;};
const auth=()=>({'X-Agronex-Session':getToken()});
const distanceKm=(a:Location,b:MappedFarm)=>{const r=6371,rad=(v:number)=>v*Math.PI/180,lat=rad(b.latitude-a.latitude),lon=rad(b.longitude-a.longitude);const v=Math.sin(lat/2)**2+Math.cos(rad(a.latitude))*Math.cos(rad(b.latitude))*Math.sin(lon/2)**2;return r*2*Math.atan2(Math.sqrt(v),Math.sqrt(1-v));};

let leafletReady:Promise<any>|null=null;
function leaflet(){
  if((window as any).L)return Promise.resolve((window as any).L);
  if(leafletReady)return leafletReady;
  leafletReady=new Promise((resolve,reject)=>{
    if(!document.querySelector('link[data-Agronex-map]')){
      const style=document.createElement('link');style.rel='stylesheet';style.dataset.AgronexMap='1';style.href='https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';style.integrity='sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';style.crossOrigin='anonymous';document.head.appendChild(style);
    }
    const script=document.createElement('script');script.src='https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';script.integrity='sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';script.crossOrigin='anonymous';script.onload=()=>resolve((window as any).L);script.onerror=()=>reject(new Error('Map library could not load. Check your connection.'));document.head.appendChild(script);
  }).catch(err=>{leafletReady=null;throw err;});
  return leafletReady;
}

export function FarmMapPage({
  location,
  onLocation,
  onUseLocation,
  activeFarmId,
  existingPlannerSessionId,
  onAddFarm,
  onViewFarm,
  onContinueToProfile,
}: {
  location:Location|null;
  onLocation:()=>void;
  onUseLocation:(l:Location,f:MappedFarm)=>void;
  activeFarmId?:string|null;
  existingPlannerSessionId?:string|null;
  onAddFarm:()=>void;
  onViewFarm:(farm:MappedFarm)=>void;
  onContinueToProfile?:(farm:MappedFarm)=>void;
}){
  const dom=useRef<HTMLDivElement>(null),map=useRef<any>(null),draftLayer=useRef<any>(null),base=useRef<any>(null),satellite=useRef(false);
  const [points,setPoints]=useState<number[][]>([]);
  const [name,setName]=useState('My farm');
  const [editingFarmId,setEditingFarmId]=useState<string|null>(activeFarmId||null);
  const [justSavedFarm,setJustSavedFarm]=useState<MappedFarm|null>(null);
  const [farms,setFarms]=useState<MappedFarm[]>([]);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false);
  const [mapError,setMapError]=useState('');
  const t=useT();
  const [viewSatellite,setViewSatellite]=useState(false);
  const [mapReady,setMapReady]=useState(false);
  const [imageryError,setImageryError]=useState('');
  const [switching,setSwitching]=useState(false);

  async function loadFarms(){
    try{
      const r=await api<{farms:MappedFarm[]}>('/api/mapped-farms',{headers:auth()});
      setFarms(r.farms||[]);
      return r.farms||[];
    }catch(e){
      setError((e as Error).message);
      return [];
    }
  }

  useEffect(()=>{void loadFarms();},[]);

  // Auto-load boundary if activeFarmId changes and points is empty
  useEffect(()=>{
    if(!activeFarmId||!farms.length||points.length>0)return;
    const active=farms.find(f=>f.id===activeFarmId);
    if(active&&active.coordinates&&active.coordinates.length>=3){
      setPoints(active.coordinates);
      setName(active.name);
      setEditingFarmId(active.id);
      if(map.current&&(window as any).L){
        const bounds=active.coordinates.map(p=>[p[1],p[0]]);
        map.current.fitBounds(bounds,{padding:[35,35]});
      }
    }
  },[activeFarmId,farms.length,mapReady]);

  // Leaflet map initialization
  useEffect(()=>{
    if(!location||!dom.current)return;
    let gone=false;
    let m:any;
    setMapReady(false);
    setMapError('');
    leaflet().then((L:any)=>{
      if(gone||!dom.current)return;
      m=L.map(dom.current,{maxZoom:19,zoomControl:true,tap:true,touchZoom:true}).setView([location.latitude,location.longitude],16);
      map.current=m;
      base.current=L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap contributors',maxZoom:19}).addTo(m);
      m.on('click',(e:any)=>{
        setPoints(old=>old.length>=80?old:[...old,[Number(e.latlng.lng.toFixed(7)),Number(e.latlng.lat.toFixed(7))]]);
        setNotice('');
      });
      m.invalidateSize();
      setMapReady(true);
    }).catch(e=>{
      if(!gone)setMapError((e as Error).message);
    });
    return()=>{
      gone=true;
      if(m)m.remove();
      map.current=null;
      draftLayer.current=null;
      base.current=null;
      satellite.current=false;
      setMapReady(false);
    };
  },[location?.latitude,location?.longitude]);

  // Update polygon and draggable pins on map
  useEffect(()=>{
    if(!map.current||!(window as any).L)return;
    const L=(window as any).L;
    draftLayer.current?.remove();
    const layers=L.layerGroup().addTo(map.current);
    draftLayer.current=layers;

    if(points.length>=3){
      L.polygon(points.map(p=>[p[1],p[0]]),{color:'#176B45',fillColor:'#4ea56b',fillOpacity:.29,weight:3}).addTo(layers);
    }else if(points.length>1){
      L.polyline(points.map(p=>[p[1],p[0]]),{color:'#176B45',weight:3}).addTo(layers);
    }

    points.forEach((p,i)=>{
      const marker=L.marker([p[1],p[0]],{draggable:true}).addTo(layers);
      marker.bindTooltip(String(i+1));
      marker.on('dragend',(e:any)=>{
        const ll=e.target.getLatLng();
        setPoints(old=>old.map((item,j)=>i===j?[Number(ll.lng.toFixed(7)),Number(ll.lat.toFixed(7))]:item));
        setNotice(`Pin ${i+1} adjusted. Tap "${editingFarmId?'Save boundary changes':t('saveFarm')}" to save.`);
      });
    });
  },[points,mapReady,editingFarmId]);

  // Satellite vs Street layer toggle
  useEffect(()=>{
    if(!mapReady||!map.current||!(window as any).L)return;
    if(base.current&&satellite.current===viewSatellite)return;
    satellite.current=viewSatellite;
    const L=(window as any).L,m=map.current,previous=base.current;
    const tile=viewSatellite?
      L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{attribution:'Tiles © Esri, Maxar, Earthstar Geographics and GIS User Community',maxZoom:19}):
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap contributors',maxZoom:19});
    let failed=0,closed=false;
    setSwitching(true);
    setImageryError('');
    tile.on('tileload',()=>{if(!closed)setSwitching(false);});
    tile.on('tileerror',()=>{
      failed++;
      if(!closed&&failed>=3){
        setSwitching(false);
        setImageryError('Map images could not load. Check your connection or choose Street map.');
      }
    });
    tile.addTo(m);
    tile.bringToBack();
    base.current=tile;
    if(previous&&previous!==tile)m.removeLayer(previous);
    const timer=window.setTimeout(()=>{if(!closed)setSwitching(false);},9000);
    return()=>{closed=true;window.clearTimeout(timer);if(m.hasLayer(tile))m.removeLayer(tile);};
  },[viewSatellite,mapReady]);

  async function save(){
    if(points.length<3){
      setError('Please mark at least three corners on the map.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try{
      const midLat=points.reduce((s,p)=>s+p[1],0)/points.length;
      const midLon=points.reduce((s,p)=>s+p[0],0)/points.length;
      const linkExisting=!activeFarmId&&existingPlannerSessionId&&location&&Math.abs(midLat-location.latitude)<0.02&&Math.abs(midLon-location.longitude)<0.02?existingPlannerSessionId:null;
      const targetId=editingFarmId||activeFarmId;
      const active=farms.find(item=>item.id===targetId);

      const farm=active
        ? await api<MappedFarm>(`/api/mapped-farms/${query(active.id)}/boundary`,{
            method:'PATCH',
            headers:auth(),
            body:JSON.stringify({coordinates:points})
          })
        : await api<MappedFarm>('/api/mapped-farms',{
            method:'POST',
            headers:auth(),
            body:JSON.stringify({
              name:name.trim()||'My farm',
              coordinates:points,
              latitude:midLat,
              longitude:midLon,
              existingPlannerSessionId:linkExisting
            })
          });

      setEditingFarmId(farm.id);
      setJustSavedFarm(farm);
      // NOTE: We DO NOT call setPoints([]) here! Pins and polygon stay on the map so user can see and adjust them!
      setNotice(`✓ ${farm.name} boundary saved (about ${acresText(farm.areaHectares)} acres). You can drag the corner pins any time to adjust it.`);
      await loadFarms();
    }catch(e){
      setError((e as Error).message);
    }finally{
      setBusy(false);
    }
  }

  function inspectFarmPins(f:MappedFarm){
    setEditingFarmId(f.id);
    setName(f.name);
    setError('');
    setJustSavedFarm(null);
    if(f.coordinates&&f.coordinates.length>=3){
      setPoints(f.coordinates);
      if(map.current&&(window as any).L){
        const bounds=f.coordinates.map(p=>[p[1],p[0]]);
        map.current.fitBounds(bounds,{padding:[40,40]});
      }
      setNotice(`${f.name} is on the map. Drag any corner pin to adjust the boundary.`);
    }else{
      setPoints([]);
      if(map.current){
        map.current.setView([f.latitude,f.longitude],17);
      }
      setNotice(`Centered on ${f.name}. Tap 3 or more corners on the satellite map to draw its boundary.`);
    }
    dom.current?.scrollIntoView({behavior:'smooth',block:'center'});
  }

  function startNewBoundary(){
    setPoints([]);
    setEditingFarmId(null);
    setJustSavedFarm(null);
    setName('My farm');
    setNotice('Ready to mark a new boundary. Tap 3 or more corners on the map.');
  }

  async function remove(id:string){
    if(!window.confirm('Delete this farm from this browser session?'))return;
    setError('');
    try{
      await api('/api/mapped-farms/'+query(id),{method:'DELETE',headers:auth()});
      if(editingFarmId===id){
        setEditingFarmId(null);
        setPoints([]);
      }
      await loadFarms();
    }catch(e){
      setError((e as Error).message);
    }
  }

  const selectFarm=(f:MappedFarm)=>{
    onUseLocation({latitude:f.latitude,longitude:f.longitude,label:f.name,source:'mapped farm location'},f);
    setNotice(`Opening ${f.name}. Its crops, soil profile and rotation plan are active.`);
  };

  return (
    <div className="farm-map-page screen-main">
      <div className="page-title">
        <span className="eyebrow">YOUR LAND ON THE MAP</span>
        <h1>{t('mapTitle')}</h1>
        <p>{t('mapHelp')}</p>
      </div>

      {!location ? (
        <div className="home-card">
          <h2>First, find your farm's area</h2>
          <p>Search for your town or use your phone location. Then come back here to mark the field.</p>
          <Button onClick={onLocation}><MapPin size={17}/> {t('chooseLocation')}</Button>
        </div>
      ) : (
        <section className="home-card farm-map-container">
          <div className="section-head-simple">
            <h2><MapPin size={22}/> {location.label||'Selected area'}</h2>
            <button onClick={onLocation} className="quiet-action">{t('changeLocation')}</button>
          </div>

          <div className="farm-map-wrap">
            <div
              ref={dom}
              className="farm-map-canvas"
              role="application"
              aria-label="Interactive farm boundary map. Click to add farm corners. You can drag markers to correct their positions."
            />
            {mapError && (
              <div className="map-error">
                Map unavailable: {mapError}. You can still choose your town using Location.
              </div>
            )}
          </div>

          <div className="map-tools">
            <button
              type="button"
              aria-pressed={viewSatellite}
              onClick={()=>setViewSatellite(x=>!x)}
              disabled={!mapReady}
            >
              <Layers size={17}/>
              <span>{viewSatellite?t('streetMap'):t('satelliteMap')}</span>
            </button>
            <button
              type="button"
              disabled={!points.length}
              onClick={()=>setPoints(v=>v.slice(0,-1))}
            >
              <Undo2 size={17}/>
              <span>{t('undoPoint')}</span>
            </button>
            <button
              type="button"
              disabled={!points.length}
              onClick={()=>setPoints([])}
            >
              <Trash2 size={17}/>
              <span>{t('clearPoints')}</span>
            </button>
            <button
              type="button"
              onClick={startNewBoundary}
              title="Start a fresh boundary drawing"
            >
              <Plus size={17}/>
              <span>New Field</span>
            </button>
          </div>

          {switching && <p className="map-switch-status" role="status">{t('mapLoading')}</p>}
          {imageryError && <Status type="warn">{imageryError}</Status>}

          <p className="map-note">
            <Info size={17}/> Satellite pictures help you locate field corners. You can drag any marker to adjust its position.
          </p>

          <div className="farm-drawing">
            <strong>
              <Check size={16}/> {points.length} boundary points marked {points.length>=3?'· ready to save':'· tap at least 3 corners'}
            </strong>

            <label className="farm-name-label">
              <span>{t('farmName')}</span>
              <input
                maxLength={60}
                value={name}
                onChange={e=>setName(e.target.value)}
                placeholder="e.g. Ejisu Maize Field"
              />
            </label>

            <div className="farm-drawing-actions">
              <Button
                disabled={busy||points.length<3}
                onClick={()=>void save()}
              >
                <Save size={17}/> {editingFarmId ? 'Save boundary changes' : t('saveFarm')}
              </Button>

              {(justSavedFarm || (editingFarmId && farms.find(f=>f.id===editingFarmId))) && (
                <button
                  type="button"
                  className="continue-flow-btn"
                  onClick={()=>{
                    const target = justSavedFarm || farms.find(f=>f.id===editingFarmId);
                    if(target && onContinueToProfile) onContinueToProfile(target);
                    else onLocation();
                  }}
                >
                  <span>Continue to Farm Questionnaire</span>
                  <ArrowRight size={18}/>
                </button>
              )}
            </div>
          </div>

          {notice && <Status type="info">{notice}</Status>}
          {error && <Status type="error">{error}</Status>}
        </section>
      )}

      {/* Saved Farms Section */}
      <section className="home-card">
        <div className="section-head-simple">
          <h2><LocateFixed size={22}/> {t('mySavedFarms')}</h2>
          <button className="quiet-action" onClick={onAddFarm}>Add a farm</button>
          <span className="data-pill">{farms.length}</span>
        </div>

        {farms.length===0 ? (
          <p>{t('noFarms')}</p>
        ) : (
          <div className="saved-farm-list">
            {farms.map(f=>{
              const distance=location&&activeFarmId!==f.id?distanceKm(location,f):null;
              const isSelected = activeFarmId === f.id;
              return (
                <article key={f.id} className={isSelected?'selected-farm-card':''}>
                  <div className="saved-farm-info">
                    <div className="saved-farm-title-row">
                      <strong>{f.name}</strong>
                      {isSelected && <span className="saved-farm-badge">Active</span>}
                    </div>
                    <small>
                      {f.hasBoundary?`About ${acresText(f.areaHectares)} acres, boundary drawn`:'Pinned location · boundary not drawn'}
                      {' · '}
                      {f.profileStatus==='ready'?t('planSaved'):f.profileStatus==='draft'?t('inProgress'):t('planNotStarted')}
                      {f.lastCropName?` · Last crop: ${f.lastCropName}`:''}
                      {distance!==null?` · ${distance>=25?`About ${Math.round(distance)} km away`:'Same local area'}`:''}
                    </small>
                  </div>

                  <div className="saved-farm-actions">
                    <button
                      type="button"
                      onClick={()=>inspectFarmPins(f)}
                      title="View or drag pins on satellite map"
                    >
                      <MapPin size={15}/>
                      <span>{f.hasBoundary ? 'View/Edit Pins' : 'Draw Pins'}</span>
                    </button>

                    {f.profileStatus !== 'ready' ? (
                      <button
                        type="button"
                        className="primary-farm-btn"
                        onClick={()=>onContinueToProfile ? onContinueToProfile(f) : selectFarm(f)}
                      >
                        <span>Setup Farm</span>
                        <ArrowRight size={15}/>
                      </button>
                    ) : (
                      <button
                        type="button"
                        className={isSelected ? '' : 'primary-farm-btn'}
                        onClick={()=>selectFarm(f)}
                      >
                        <span>{isSelected ? 'Active Farm' : t('openFarm')}</span>
                        <ArrowRight size={15}/>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={()=>onViewFarm(f)}
                    >
                      Details
                    </button>

                    <button
                      type="button"
                      className="delete-farm"
                      onClick={()=>void remove(f.id)}
                      aria-label={`Delete ${f.name}`}
                    >
                      <Trash2 size={16}/>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
        <p className="fine-print">
          Each farm keeps its own crop profile and latest plan. This browser session is saved locally.
        </p>
      </section>
    </div>
  );
}
