import {useEffect,useState} from 'react';
import {Coins,ChevronDown} from 'lucide-react';
import {api,post,query} from '../api';
import {useCropName,useT} from '../i18n';
import {Status} from './UI';
import {withPlanOnServer} from '../plan';
import type {Price,RotationReport,SavedProfile} from '../types';
import {acresToHectares,perAcreToPerHectare} from '../farmerWords';

type MarketResponse={records:Price[]};
type Comparison={optionId:string;name:string;complete:boolean;missing:string[];estimatedRevenueGHS:number|null;estimatedGrossMarginGHS:number|null;pricesUsed:Price[]};
type CompareResponse={plans:Comparison[];notice:string};
/** Bag sizes the farmer picks; nothing is assumed about a crop's bag weight. */
type HarvestUnit='bag100'|'bag50'|'kg';
const UNIT_KG:Record<HarvestUnit,number>={bag100:100,bag50:50,kg:1};
type FarmerInput={harvest:string;unit:HarvestUnit;costPerAcre:string;priceIndex:string};
const EMPTY:FarmerInput={harvest:'',unit:'bag100',costPerAcre:'',priceIndex:''};
const kg=(unit:string)=>/^(kg|ghs\/kg|perkg|1kg|kilogram)$/.test(unit.toLowerCase().replace(/\s+/g,''));
const pretty=(n:number)=>`GH₵${n.toLocaleString('en-GH',{maximumFractionDigits:0})}`;
const monthYear=(iso:string)=>{const d=new Date(`${iso}T12:00`);return Number.isNaN(d.getTime())?iso:d.toLocaleDateString('en-GH',{month:'short',year:'numeric'});};
const priceKind=(t:string)=>/wholesale/i.test(t)?'wholesale':'market';

export function RotationFinance({report,saved,sessionId}:{report:RotationReport;saved:SavedProfile|null;sessionId:string}){
 const t=useT(),cn=useCropName();
 const cropRows=Array.from(new Map(report.options.flatMap(o=>o.seasons).filter(s=>s.crop).map(s=>[s.crop,{id:s.crop,name:s.cropName}])).values());
 const hasRest=report.options.some(o=>o.seasons.some(s=>!s.crop));
 const [prices,setPrices]=useState<Record<string,Price[]>>({});
 const [inputs,setInputs]=useState<Record<string,FarmerInput>>({});
 const [acres,setAcres]=useState(''),[restCost,setRestCost]=useState('');
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[result,setResult]=useState<CompareResponse|null>(null);
 useEffect(()=>{let canceled=false;async function load(){const datasets=await Promise.all(cropRows.map(async c=>{
   try{const r=await api<MarketResponse>(`/api/markets?crop=${query(c.name)}&limit=150`);return [c.id,r.records.filter(p=>kg(p.unit)&&p.crop.toLowerCase().startsWith(c.name.toLowerCase()))] as const;}
   catch{return [c.id,[] as Price[]] as const;}}));if(!canceled)setPrices(Object.fromEntries(datasets));}
   // eslint-disable-next-line react-hooks/exhaustive-deps -- cropRows comes from report.options
   void load();return()=>{canceled=true}},[sessionId,report.options]);
 function edit(id:string,patch:Partial<FarmerInput>){setResult(null);setInputs(all=>({...all,[id]:{...(all[id]||EMPTY),...patch}}))}
 async function calculate(){setError('');setResult(null);const acresN=Number(acres);if(!Number.isFinite(acresN)||acresN<=0){setError(t('Enter how many acres you will plant to compare the plans.'));return;}
  const assumptions:Record<string,unknown>={};
  for(const crop of cropRows){const i=inputs[crop.id];if(!i?.harvest||!i?.costPerAcre||i.priceIndex==='')continue;
   const option=prices[crop.id]?.[Number(i.priceIndex)];if(!option)continue;
   // The backend works per hectare; convert the farmer's per-acre figures exactly.
   const kgPerAcre=Number(i.harvest)*UNIT_KG[i.unit];
   assumptions[crop.id]={cropLabel:option.crop,market:option.market,observedAt:option.observedAt,priceType:option.priceType,
     yieldKgPerHa:perAcreToPerHectare(kgPerAcre),variableCostGHSPerHa:perAcreToPerHectare(Number(i.costPerAcre))};}
  const rest=restCost.trim()?perAcreToPerHectare(Number(restCost)):null;setBusy(true);
  try{setResult(await withPlanOnServer(saved,report,()=>post<CompareResponse>('/api/rotation/finance',{sessionId,areaHectares:acresToHectares(acresN),restCostGHSPerHa:rest,assumptions})));}
  catch(e){setError(e instanceof Error?e.message:String(e))}finally{setBusy(false)}
 }
 return <section className="home-card" aria-labelledby="rotation-finance-heading"><details className="expand-details"><summary><span><Coins size={20}/> {t('Compare possible income (optional)')}</span><ChevronDown size={18}/></summary><div className="finance-compare">
  <h2 id="rotation-finance-heading">{t('What might each plan earn?')}</h2>
  <p>{t('Tell us what you expect to harvest and spend, and pick a price recorded at a market. We work out what could be left after costs. We never guess your harvest or future prices.')}</p>
  {Object.values(prices).some(p=>p.length)&&<p className="market-source-note">{t('These are past prices. The Ministry does not state the amount, and we read each one as the price of 1 kg. Ask buyers for today\'s price.')}</p>}
  <label className="finance-field">{t('Land you will plant (acres)')}<input type="number" min="0.01" step="any" inputMode="decimal" value={acres} onChange={e=>{setAcres(e.target.value);setResult(null)}} placeholder="e.g. 2"/></label>
  {cropRows.map(c=>{const i=inputs[c.id]||EMPTY;return <div key={c.id} className="finance-crop"><h3>{cn(c.id!,c.name)}</h3><div className="scenario-fields">
   <label>{t('Harvest you expect per acre')}<span className="finance-harvest"><input type="number" min="0.1" step="any" inputMode="decimal" value={i.harvest} onChange={e=>edit(c.id,{harvest:e.target.value})} placeholder="e.g. 8" aria-label={`${cn(c.id!,c.name)}: ${t('Harvest you expect per acre')}`}/><select value={i.unit} onChange={e=>edit(c.id,{unit:e.target.value as HarvestUnit})} aria-label={`${cn(c.id!,c.name)}: ${t('Harvest unit')}`}><option value="bag100">{t('bags of 100 kg')}</option><option value="bag50">{t('bags of 50 kg')}</option><option value="kg">{t('kg')}</option></select></span></label>
   <label>{t('Costs per acre (GH₵): seed, labour, fertiliser')}<input type="number" min="0" step="any" inputMode="decimal" value={i.costPerAcre} onChange={e=>edit(c.id,{costPerAcre:e.target.value})} placeholder="e.g. 1500"/></label>
   <label>{t('Market price')}<select value={i.priceIndex} onChange={e=>edit(c.id,{priceIndex:e.target.value})}><option value="">{t(prices[c.id]?.length?'Choose a price':'No market price recorded yet')}</option>{(prices[c.id]||[]).map((p,k)=><option key={k} value={k}>{t('{{crop}}, {{market}}: {{price}} per kg, {{kind}} price, {{date}}',{crop:p.crop,market:p.market,price:pretty(p.price),kind:priceKind(p.priceType),date:monthYear(p.observedAt)})}</option>)}</select></label>
  </div></div>;})}
  {hasRest&&<label className="finance-field">{t('Cost of resting the land, per acre (GH₵), such as cover-crop seed. Put 0 if nothing.')}<input type="number" min="0" step="any" inputMode="decimal" value={restCost} onChange={e=>{setRestCost(e.target.value);setResult(null)}} placeholder="e.g. 0"/></label>}
  <button className="cw-btn cw-primary" type="button" onClick={()=>void calculate()} disabled={busy}>{t(busy?'Checking market prices…':'Compare the plans')}</button>
  {error&&<Status type="error">{error}</Status>}{result&&<><div className="finance-results">{result.plans.map(p=><div className="finance-tile" key={p.optionId}><h3>{p.name}</h3>{p.complete&&p.estimatedGrossMarginGHS!==null?<><strong>{pretty(p.estimatedGrossMarginGHS)}</strong><small>{t('Money left after costs, for the whole plan')}</small><p>{t('Sales before costs')}: {pretty(p.estimatedRevenueGHS||0)}</p></>:<><strong>{t('Not enough to work it out yet')}</strong><small>{t('Still needed')}: {p.missing.slice(0,4).join('; ')}</small></>}</div>)}</div><p className="finance-caution">{result.notice}</p></>}
 </div></details></section>
}
