import {useT} from '../i18n';
import {CloudRain,CloudSun,ArrowRight} from 'lucide-react';
import type {Climate,Location} from '../types';
import {Panel,Eyebrow,Button,Status,Loading} from '../components/UI';
import {SeasonRibbon} from '../components/SeasonRibbon';
import {aboutTime,monthRainWord} from '../farmerWords';
const MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

/** One plain sentence for the climate warnings, instead of the technical list. */
function dataNote(warnings:string[]):string|null{
 const saved=warnings.find(w=>w.includes('saved copy'));
 if(saved){const date=saved.match(/downloaded ([\d-]+)/)?.[1];return `We couldn't reach NASA just now, so these seasons use the NASA records Agronex saved${date?` on ${date}`:''}.`;}
 if(warnings.length)return 'Some rain records for this area were incomplete, so these dates may be a little less exact. A local extension officer can confirm them.';
 return null;
}
export function ClimatePage({climate,location,loading,error,onBack,onNext,onRetry}:{climate:Climate|null;location:Location|null;loading:boolean;error:string;onBack:()=>void;onNext:()=>void;onRetry:()=>void}){
 const t=useT();
 const note=climate?dataNote(climate.warnings||[]):null;
 return <><div className="page-title"><Eyebrow>STEP 02 · GROWING SEASONS</Eyebrow><h1>Best Times for Planting</h1><p>Here are the natural rainy seasons and growing windows for {location?.label||'your farm'}. Next, you will choose crops that thrive during these periods.</p></div>
 {loading&&<Loading label="Looking at the rainy seasons near your farm…"/>}{error&&<Status type="error" onRetry={onRetry}>{error} Try again, or check your internet connection.</Status>}
 {climate&&!loading&&<>
 <Panel><div className="section-header"><div className="section-icon"><CloudSun size={25}/></div><div><h2>{t('yourSeasons')}</h2><p>{t('pastRainfall')}</p></div></div>
 <SeasonRibbon climate={climate} title="Your farm year at a glance"/>
 {climate.seasons.seasons.length? <div className="season-grid">{climate.seasons.seasons.map((s,i)=>{
   const perMonth=typeof s.rainfall_mm==='number'&&s.months.length?s.rainfall_mm/s.months.length:null;
   const length=aboutTime(s.length_days);
   return <div className="season-tile" key={s.id}><div className="season-line"><span className="season-number">0{i+1}</span>{length&&<span className="soft-pill">{length.charAt(0).toUpperCase()+length.slice(1)}</span>}</div><h3>{s.label}</h3><strong>{s.start_name} to {s.end_name}</strong><div className="season-bottom"><span><CloudRain size={16}/>{monthRainWord(perMonth)}</span></div></div>;
 })}</div>:<Status type="warn">We couldn't find a clear planting season here. A local agriculture officer can help you choose the right time.</Status>}
 {climate.seasons.rainfall_lull_months?.length? <Status type="info">Months that tend to have less rain: {climate.seasons.rainfall_lull_months.map(m=>MONTHS[m-1]).join(', ')}. This doesn't always mean a drought.</Status>:null}
 {note&&<Status type="info">{note}</Status>}
 </Panel>
 <div className="form-actions"><Button kind="outline" onClick={onBack}>← {t('changeLocation')}</Button><Button onClick={onNext} disabled={climate.seasons.seasons.length===0}>{t('chooseMyCrops')}<ArrowRight size={17}/></Button></div></>}</>}
