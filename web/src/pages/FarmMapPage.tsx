import {useEffect,useRef,useState} from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {ArrowRight,Info,Layers,LocateFixed,MapPin,Plus,Save,Trash2,Undo2} from 'lucide-react';
import {Button,Field,Status} from '../components/UI';
import {degreesProblem,goToFirstProblem} from '../validation';
import {acresText} from '../farmerWords';
import {createFarm,saveBoundary,type MappedFarm} from '../farms';
import {useFarmDeletion} from '../hooks/useFarmDeletion';
import {useT} from '../i18n';
import type {Location} from '../types';

const MAX_CORNERS=80;
const GHANA={lat:7.9,lng:-1.0,zoom:7};
const round=(n:number)=>Number(n.toFixed(6));
const corner=(p:{lat:number;lng:number})=>[round(p.lng),round(p.lat)];
const STREET={url:'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',by:'© OpenStreetMap contributors'};
const SATELLITE={url:'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',by:'Tiles © Esri, Maxar, Earthstar Geographics and GIS User Community'};

function distanceKm(a:Location,b:MappedFarm){
  const rad=(v:number)=>v*Math.PI/180,lat=rad(b.latitude-a.latitude),lon=rad(b.longitude-a.longitude);
  const v=Math.sin(lat/2)**2+Math.cos(rad(a.latitude))*Math.cos(rad(b.latitude))*Math.sin(lon/2)**2;
  return 6371*2*Math.atan2(Math.sqrt(v),Math.sqrt(1-v));
}

/**
 * Draw a field's edge. Tapping and dragging is the quick way. Everything can also be done with
 * buttons: move the map under the cross, then add or move a corner there, or type its position.
 */
export function FarmMapPage({location,farms,onChanged,activeFarmId,existingPlannerSessionId,newFarmName,onOpenFarm,onAddFarm,onViewFarm,onDelete,onContinue}:{
  location:Location|null;farms:MappedFarm[];onChanged:()=>Promise<unknown>;activeFarmId:string|null;existingPlannerSessionId:string|null;newFarmName:string;
  onOpenFarm:(f:MappedFarm)=>void;onAddFarm:()=>void;onViewFarm:(f:MappedFarm)=>void;onDelete:(id:string)=>Promise<void>;onContinue:(f:MappedFarm)=>void;
}){
  const t=useT();
  const dom=useRef<HTMLDivElement>(null),map=useRef<L.Map|null>(null),drawing=useRef<L.LayerGroup|null>(null);
  const [points,setPoints]=useState<number[][]>([]);
  const [name,setName]=useState(newFarmName||t('My farm'));
  const [editingId,setEditingId]=useState<string|null>(activeFarmId);
  const [saved,setSaved]=useState<MappedFarm|null>(null);
  const [error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
  const [satellite,setSatellite]=useState(false),[tilesFailed,setTilesFailed]=useState(false);
  const [typed,setTyped]=useState({lat:'',lng:''});
  /** Which typed boxes to check: after leaving one, or after pressing the button. */
  const [check,setCheck]=useState({lat:false,lng:false});
  const deletion=useFarmDeletion(async id=>{
    await onDelete(id);
    if(editingId===id)startNew();
  });
  const editing=farms.find(f=>f.id===editingId)||(saved?.id===editingId?saved:null);

  useEffect(()=>{
    const m=L.map(dom.current!,{maxZoom:19});
    if(location)m.setView([location.latitude,location.longitude],16);else m.setView([GHANA.lat,GHANA.lng],GHANA.zoom);
    m.on('click',(e:L.LeafletMouseEvent)=>addCorner(e.latlng));
    drawing.current=L.layerGroup().addTo(m);
    map.current=m;
    return ()=>{m.remove();map.current=null;};
  // eslint-disable-next-line react-hooks/exhaustive-deps -- one map for the life of the page
  },[]);

  // Start from the open farm's boundary, if it has one.
  const started=useRef(false);
  useEffect(()=>{
    const open=farms.find(f=>f.id===activeFarmId);
    if(started.current||!open)return;
    started.current=true;
    setName(open.name);
    if(open.hasBoundary&&!points.length){setPoints(open.coordinates);showCorners(open.coordinates);}
  // eslint-disable-next-line react-hooks/exhaustive-deps -- only on opening, before any corner is drawn
  },[farms,activeFarmId]);

  useEffect(()=>{
    const m=map.current!,source=satellite?SATELLITE:STREET;
    let failed=0;
    setTilesFailed(false);
    const layer=L.tileLayer(source.url,{attribution:source.by,maxZoom:19}).on('tileerror',()=>{if(++failed===3)setTilesFailed(true);}).on('tileload',()=>{failed=0;}).addTo(m);
    layer.bringToBack();
    return ()=>{layer.remove();};
  },[satellite]);

  useEffect(()=>{
    const group=drawing.current!.clearLayers(),line=points.map(p=>[p[1],p[0]] as L.LatLngTuple);
    if(points.length>=3)L.polygon(line,{color:'#176B45',fillColor:'#4ea56b',fillOpacity:.29,weight:3,interactive:false}).addTo(group);
    else if(points.length>1)L.polyline(line,{color:'#176B45',weight:3,interactive:false}).addTo(group);
    line.forEach((at,i)=>{
      L.marker(at,{draggable:true,keyboard:false,icon:L.divIcon({className:'corner-pin',html:String(i+1),iconSize:[34,34]})})
        .on('dragend',e=>moveCorner(i,(e.target as L.Marker).getLatLng())).addTo(group);
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps -- moveCorner only uses setters
  },[points]);

  function showCorners(all:number[][]){map.current?.fitBounds(all.map(p=>[p[1],p[0]] as L.LatLngTuple),{padding:[35,35]});}
  function addCorner(at:{lat:number;lng:number}){
    setPoints(old=>old.length>=MAX_CORNERS?old:[...old,corner(at)]);
    setNotice('');setError('');
  }
  function moveCorner(i:number,at:{lat:number;lng:number}){
    setPoints(old=>old.map((p,j)=>i===j?corner(at):p));
    setNotice(t('Corner {{n}} moved. Save when you are ready.',{n:i+1}));
  }
  function addTyped(){
    const at={lat:Number(typed.lat),lng:Number(typed.lng)};
    if(degreesProblem(typed.lat,90)||degreesProblem(typed.lng,180)){
      setCheck({lat:true,lng:true});
      goToFirstProblem();
      return;
    }
    addCorner(at);
    setTyped({lat:'',lng:''});setCheck({lat:false,lng:false});
    map.current?.panTo(at);
  }
  function startNew(){
    setPoints([]);setEditingId(null);setSaved(null);setName(t('My farm'));setError('');
    setNotice(t('Ready for a new field. Mark at least 3 corners.'));
  }
  function edit(f:MappedFarm){
    setEditingId(f.id);setName(f.name);setSaved(null);setError('');
    setPoints(f.hasBoundary?f.coordinates:[]);
    if(f.hasBoundary)showCorners(f.coordinates);else map.current?.setView([f.latitude,f.longitude],17);
    setNotice(t(f.hasBoundary?'{{name}} is on the map. Move any corner to change its edge.':'The map shows {{name}}. Mark at least 3 corners to draw its edge.',{name:f.name}));
    dom.current?.scrollIntoView({block:'center'});
  }

  async function save(){
    if(points.length<3){
      setNotice('');
      setError(t('Mark at least 3 corners of your field on the map, then save.'));
      return;
    }
    setBusy(true);setError('');setNotice('');
    try{
      const lat=points.reduce((s,p)=>s+p[1],0)/points.length,lng=points.reduce((s,p)=>s+p[0],0)/points.length;
      // Answers given before the farm was on the map stay with it, when it is the same place.
      const near=location&&Math.abs(lat-location.latitude)<.02&&Math.abs(lng-location.longitude)<.02;
      const farm=editing
        ?await saveBoundary(editing.id,points)
        :await createFarm({name:name.trim()||t('My farm'),coordinates:points,latitude:lat,longitude:lng,existingPlannerSessionId:near?existingPlannerSessionId:null});
      setEditingId(farm.id);setSaved(farm);
      setNotice(t('{{name}} is saved, about {{area}} acres. You can move the corners at any time.',{name:farm.name,area:acresText(farm.areaHectares)}));
      await onChanged();
    }catch(e){setError(e instanceof Error?e.message:String(e));}
    finally{setBusy(false);}
  }

  return (
    <div className="farm-map-page screen-main">
      <div className="page-title">
        <h1>{t('mapTitle')}</h1>
        <p>{t('mapHelp')}</p>
      </div>

      <section className="home-card farm-map-container">
        <h2><MapPin size={22} aria-hidden="true"/> {editing?.name||location?.label||t('New field')}</h2>
        <p className="map-note"><Info size={17} aria-hidden="true"/> {t('Tap each corner of your field. Or move the map until the cross is on a corner, then press Add a corner at the cross.')}</p>
        <div className="farm-map-wrap">
          <div ref={dom} className="farm-map-canvas" role="application" aria-label={t('Map of your field. Move it with the arrow keys and zoom with plus and minus.')}/>
          <span className="map-cross" aria-hidden="true"/>
        </div>
        {tilesFailed&&<Status type="warn">{t('Map pictures could not load. You can still type the corners below.')}</Status>}

        <div className="map-tools">
          <button type="button" className="map-add" onClick={()=>addCorner(map.current!.getCenter())} disabled={points.length>=MAX_CORNERS}><Plus size={17} aria-hidden="true"/><span>{t('Add a corner at the cross')}</span></button>
          <button type="button" aria-pressed={satellite} onClick={()=>setSatellite(x=>!x)}><Layers size={17} aria-hidden="true"/><span>{t('satelliteMap')}</span></button>
          <button type="button" disabled={!points.length} onClick={()=>setPoints(v=>v.slice(0,-1))}><Undo2 size={17} aria-hidden="true"/><span>{t('undoPoint')}</span></button>
          <button type="button" disabled={!points.length} onClick={()=>setPoints([])}><Trash2 size={17} aria-hidden="true"/><span>{t('clearPoints')}</span></button>
          <button type="button" onClick={startNew}><Plus size={17} aria-hidden="true"/><span>{t('New field')}</span></button>
        </div>

        <details className="farmer-optional map-corners">
          <summary>{t('Corners as a list ({{count}})',{count:points.length})}</summary>
          <ol>
            {points.map((p,i)=>(
              <li key={i}>
                <span>{i+1}. {p[1]}, {p[0]}</span>
                <button type="button" onClick={()=>moveCorner(i,map.current!.getCenter())} aria-label={t('Move corner {{n}} to the cross',{n:i+1})}>{t('Move to the cross')}</button>
                <button type="button" onClick={()=>setPoints(v=>v.filter((_,j)=>j!==i))} aria-label={t('Remove corner {{n}}',{n:i+1})}>{t('Remove')}</button>
              </li>
            ))}
          </ol>
          <form className="map-typed" onSubmit={e=>{e.preventDefault();addTyped();}}>
            {(['lat','lng'] as const).map(k=>(
              <Field key={k} className="" label={t(k==='lat'?'latitude':'longitude')} error={check[k]&&degreesProblem(typed[k],k==='lat'?90:180)?t(degreesProblem(typed[k],k==='lat'?90:180)):undefined}>
                <input inputMode="text" value={typed[k]} placeholder={k==='lat'?'6.72':'-1.62'}
                  onChange={e=>{setTyped({...typed,[k]:e.target.value});setCheck({...check,[k]:false});}}
                  onBlur={()=>{if(typed[k].trim())setCheck({...check,[k]:true});}}/>
              </Field>
            ))}
            <Button type="submit" kind="outline">{t('Add this corner')}</Button>
          </form>
        </details>

        <div className="farm-drawing">
          <strong role="status">
            {points.length>=3?t('{{count}} corners marked. Ready to save.',{count:points.length}):t('{{count}} corners marked. You need at least 3.',{count:points.length})}
          </strong>
          {!editing&&(
            <label className="farm-name-label">
              <span>{t('farmName')}</span>
              <input maxLength={60} value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Ejisu Maize Field"/>
            </label>
          )}
          <div className="farm-drawing-actions">
            <Button disabled={busy} onClick={save}><Save size={17} aria-hidden="true"/> {t(editing?'Save the new edge':'saveFarm')}</Button>
            {editing&&<Button kind="outline" onClick={()=>onContinue(editing)}>{t(editing.profileStatus==='ready'?'openFarm':'Continue with this farm')} <ArrowRight size={18} aria-hidden="true"/></Button>}
          </div>
        </div>
        {notice&&<Status type="info">{notice}</Status>}
        {error&&<Status type="error">{error}</Status>}
      </section>

      <section className="home-card">
        <div className="section-head-simple">
          <h2><LocateFixed size={22} aria-hidden="true"/> {t('mySavedFarms')}</h2>
          <button type="button" className="quiet-action" onClick={onAddFarm}>{t('addNewFarm')}</button>
        </div>
        {!farms.length&&<p>{t('noFarms')}</p>}
        <ul className="saved-farm-list">
          {farms.map(f=>{
            const open=activeFarmId===f.id,km=location&&!open?distanceKm(location,f):null;
            return (
              <li key={f.id} className={open?'selected-farm-card':''}>
                <div className="saved-farm-info">
                  <div className="saved-farm-title-row"><strong>{f.name}</strong>{open&&<span className="saved-farm-badge">{t('activeBadge')}</span>}</div>
                  <small>
                    {f.hasBoundary?t('acresWithBoundary',{area:acresText(f.areaHectares)}):t('locationPinSaved')}
                    {' · '}{t(f.profileStatus==='ready'?'planSaved':f.profileStatus==='draft'?'inProgress':'planNotStarted')}
                    {f.lastCropName?` · ${t('Last crop')}: ${f.lastCropName}`:''}
                    {km!==null&&km>=25?` · ${t('About {{km}} km away',{km:Math.round(km)})}`:''}
                  </small>
                </div>
                <div className="saved-farm-actions">
                  <button type="button" onClick={()=>edit(f)}><MapPin size={15} aria-hidden="true"/><span>{t(f.hasBoundary?'Change its edge':'Draw its edge')}</span></button>
                  {!open&&<button type="button" className="primary-farm-btn" onClick={()=>onOpenFarm(f)}><span>{t('openFarm')}</span><ArrowRight size={15} aria-hidden="true"/></button>}
                  <button type="button" onClick={()=>onViewFarm(f)}>{t('details')}</button>
                  <button type="button" className="delete-farm" onClick={()=>deletion.ask(f)} aria-haspopup="dialog" aria-label={`${t('delete')} ${f.name}`}><Trash2 size={16}/></button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
      {deletion.dialog}
    </div>
  );
}
