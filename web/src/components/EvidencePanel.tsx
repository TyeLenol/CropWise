import {useEffect,useState} from 'react';
import {CloudRain,Droplets,ShoppingBasket,RefreshCw,ExternalLink,TriangleAlert,Calculator} from 'lucide-react';
import {api,post,query} from '../api';
import {Status} from './UI';
import type {Location} from '../types';

type ModelSoil={status:string;source:string;valueFraction:number;unit:string;modelTime:string;depth:string;message:string};
type SatelliteResult={soilMoisture:{status:string;message?:string;valueFraction?:number;unit?:string;observedAt?:string;stale?:boolean;pixelSizeKm?:number;quality?:string;source?:string;sourceUrl?:string};recentRain:{status:string;message?:string;rainfallMm?:number;observedAt?:string;samples?:number;source?:string;sourceUrl?:string};notice?:string};
export type Price={source:string;crop:string;market:string;observedAt:string;price:number;unit:string;priceType:string;currency:string;stale:boolean;daysOld:number};
type Markets={status:string;records:Price[];notice:string;sourcePage:string;setup:string;lastImportedAt:string|null};
const failed=(e:unknown)=>e instanceof Error?e.message:String(e);

export function EvidencePanel({location}:{location:Location|null}){
 const [satellite,setSatellite]=useState<SatelliteResult|null>(null),[satError,setSatError]=useState(''),[satBusy,setSatBusy]=useState(false);
 const [modelSoil,setModelSoil]=useState<ModelSoil|null>(null),[modelError,setModelError]=useState('');
 const [markets,setMarkets]=useState<Markets|null>(null),[marketError,setMarketError]=useState(''),[marketBusy,setMarketBusy]=useState(false);
 const [filter,setFilter]=useState('');
 const [marketFilter,setMarketFilter]=useState('');
 const [scenario,setScenario]=useState<Price|null>(null);
 const [yieldKg,setYieldKg]=useState(''),[area,setArea]=useState(''),[cost,setCost]=useState('');
 const [margin,setMargin]=useState<null|{estimatedGrossMarginGHS:number;estimatedRevenueGHS:number;warning:string}>(null),[marginError,setMarginError]=useState('');
 async function loadSat(){if(!location)return;setSatBusy(true);setSatError('');try{setSatellite(await api<SatelliteResult>(`/api/satellite?lat=${query(location.latitude)}&lon=${query(location.longitude)}`,{},60000));}catch(e){setSatError(failed(e));setSatellite(null)}finally{setSatBusy(false)}}
 async function loadPrices(){setMarketBusy(true);setMarketError('');try{setMarkets(await api<Markets>(`/api/markets?crop=${query(filter)}&market=${query(marketFilter)}&limit=80`));}catch(e){setMarketError(failed(e));setMarkets(null)}finally{setMarketBusy(false)}}
 async function refreshPrices(){setMarketBusy(true);setMarketError('');try{const status=await post<{status:string;message?:string;error?:string}>('/api/markets/refresh',{});if(status.status==='source_unavailable')setMarketError(status.message||status.error||'Market provider unavailable');const data=await api<Markets>('/api/markets?limit=80');setMarkets(data);}catch(e){setMarketError(failed(e))}finally{setMarketBusy(false)}}
 async function estimate(){if(!scenario)return;setMargin(null);setMarginError('');const areaN=Number(area),yieldN=Number(yieldKg),costN=Number(cost);if(!areaN||!yieldN||!Number.isFinite(costN)||cost===''||costN<0){setMarginError('Enter your farm area, expected yield per hectare, and total production costs.');return;}
  try{const result=await post<{estimatedGrossMarginGHS:number;estimatedRevenueGHS:number;warning:string}>('/api/markets/gross-margin',{crop:scenario.crop,market:scenario.market,observedAt:scenario.observedAt,areaHectares:areaN,expectedYieldKgPerHectare:yieldN,variableCostGHS:costN});setMargin(result);}catch(e){setMarginError(failed(e))}}
 useEffect(()=>{setSatellite(null);setModelSoil(null);if(location){void loadSat();setModelError('');api<ModelSoil>(`/api/model-soil?lat=${query(location.latitude)}&lon=${query(location.longitude)}`,{},25000).then(setModelSoil).catch(e=>setModelError(failed(e)))}} ,[location?.latitude,location?.longitude]);
 useEffect(()=>{void loadPrices()},[]);
 return <>
  <section className="home-card" aria-labelledby="regional-sat-heading">
   <div className="section-head-simple"><h2 id="regional-sat-heading"><Droplets size={22}/> Soil and recent rain</h2><span className="data-pill">NASA satellite data</span></div>
   <p>These are <strong>regional estimates</strong>, not soil sensors in your field. Check soil near crop roots before deciding to water.</p>
   {satBusy&&<p role="status">Checking authorized satellite data…</p>}{satError&&<Status type="warn">{satError}</Status>}
   {satellite&&<div className="evidence-grid"><div className="evidence-tile"><h3><Droplets size={19}/> Surface soil moisture</h3>{satellite.soilMoisture.status==='available'?<><strong>{satellite.soilMoisture.valueFraction?.toFixed(3)} m³/m³</strong><small>NASA SMAP · {satellite.soilMoisture.observedAt} · ~{satellite.soilMoisture.pixelSizeKm} km grid</small>{satellite.soilMoisture.stale&&<p className="data-warning">Older satellite observation</p>}</>:<><strong>Not available</strong><small>{satellite.soilMoisture.message||'No usable SMAP measurement'}</small></>}</div>
    <div className="evidence-tile"><h3><CloudRain size={19}/> Recent satellite rain</h3>{satellite.recentRain.status==='available'?<><strong>{satellite.recentRain.rainfallMm} mm</strong><small>GPM IMERG · {satellite.recentRain.observedAt} · previous complete UTC day</small></>:<><strong>Not available</strong><small>{satellite.recentRain.message||'No usable GPM measurement'}</small></>}</div></div>}
   {modelSoil&&<div className="evidence-model"><strong>🧭 Model-based topsoil estimate: {modelSoil.valueFraction.toFixed(3)} m³/m³</strong><small>{modelSoil.source} · 0–1 cm · {modelSoil.modelTime}</small><p>{modelSoil.message}</p></div>}{modelError&&<p className="source-caption">Modelled soil moisture unavailable: {modelError}. No value was substituted.</p>}
   <div className="source-caption">No observations are fabricated. Satellite data requires Earth Engine authorization; measurements can be missing or delayed. <a href="https://developers.google.com/earth-engine/guides/auth" target="_blank" rel="noreferrer">Setup guide <ExternalLink size={13}/></a></div>
   <button className="quiet-action" type="button" disabled={satBusy||!location} onClick={()=>void loadSat()}><RefreshCw size={16}/> Recheck satellite data</button>
  </section>
  <section className="home-card" aria-labelledby="market-heading"><div className="section-head-simple"><h2 id="market-heading"><ShoppingBasket size={22}/> Ghana crop market prices</h2><span className="data-pill">MoFA SRID</span></div>
   <p>Available prices are historical observations from selected markets, <strong>not today's farmgate prices</strong>. CropWise never estimates profit without your own expected yield and costs.</p>
   <form className="market-search" onSubmit={e=>{e.preventDefault();void loadPrices()}}><label>Crop<input value={filter} onChange={e=>setFilter(e.target.value)} placeholder="e.g. maize"/></label><label>Market<input value={marketFilter} onChange={e=>setMarketFilter(e.target.value)} placeholder="e.g. Kumasi"/></label><button className="cw-btn cw-secondary" type="submit" disabled={marketBusy}>Search prices</button></form>
   {marketBusy&&<p role="status">Checking recorded market prices…</p>}{marketError&&<Status type="warn">{marketError}</Status>}
   {markets&&markets.records.length>0?<><div className="market-results">{markets.records.slice(0,12).map((p,i)=><button key={`${p.crop}-${p.market}-${p.observedAt}-${p.unit}-${i}`} type="button" onClick={()=>{setScenario(p);setMargin(null);setMarginError('')}} className={`market-row ${scenario===p?'selected':''}`}><span><strong>{p.crop}</strong><small>{p.market} · {p.priceType}</small></span><span><strong>GH₵{p.price.toLocaleString()}/{p.unit}</strong><small>{p.observedAt} {p.stale?'· OLD DATA':''}</small></span></button>)}</div><small>Showing up to 12 of {markets.records.length} returned observations. All prices retain original units.</small></>:<Status type="info">No verified market-price records are loaded for this search. You can import the official MoFA file, or connect to the source when online.</Status>}
   <div className="market-actions"><button type="button" className="quiet-action" disabled={marketBusy} onClick={()=>void refreshPrices()}><RefreshCw size={16}/> Try official price download</button><a href="https://srid.mofa.gov.gh/node/18" target="_blank" rel="noreferrer">Official MoFA data <ExternalLink size={14}/></a></div>
   {scenario&&<div className="scenario-box"><h3><Calculator size={21}/> Optional income scenario — {scenario.crop}</h3><p>Using {scenario.priceType} price in {scenario.market} ({scenario.observedAt}). This is not a prediction.</p>{scenario.unit.toLowerCase().replace(/\s+/g,'').match(/^(kg|ghs\/kg|perkg|1kg|kilogram)$/)?<><div className="scenario-fields"><label>Farm area (ha)<input type="number" min="0.01" step="any" value={area} onChange={e=>setArea(e.target.value)}/></label><label>Your estimated yield (kg/ha)<input type="number" min="1" step="any" value={yieldKg} onChange={e=>setYieldKg(e.target.value)}/></label><label>Your expected total costs (GHS)<input type="number" min="0" step="any" value={cost} onChange={e=>setCost(e.target.value)}/></label></div><button className="cw-btn cw-primary" type="button" onClick={()=>void estimate()}>Estimate gross margin</button>{marginError&&<Status type="warn">{marginError}</Status>}{margin&&<div className="scenario-result" role="status"><strong>Illustrative gross margin: GH₵{margin.estimatedGrossMarginGHS.toLocaleString()}</strong><small>Revenue: GH₵{margin.estimatedRevenueGHS.toLocaleString()}</small><p>{margin.warning}</p></div>}</>:<Status type="warn">This record uses “{scenario.unit}”. CropWise won't guess how many kilograms that represents.</Status>}</div>}
   <p className="source-caption">For the small demo, MoFA prices can also be imported by running the included official-CSV importer. Values may be out of date.</p>
  </section>
 </>
}
