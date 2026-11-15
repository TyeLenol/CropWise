import {useEffect,useState} from 'react';
import {Coins,ChevronDown} from 'lucide-react';
import {api,post,query} from '../api';
import {Status} from './UI';
import type {RotationReport} from '../types';
import type {Price} from './EvidencePanel';

type MarketResponse={records:Price[]};
type Comparison={optionId:string;name:string;complete:boolean;missing:string[];estimatedRevenueGHS:number|null;estimatedGrossMarginGHS:number|null;pricesUsed:Price[]};
type CompareResponse={plans:Comparison[];notice:string};
type FarmerInput={yieldKgPerHa:string;costGhsPerHa:string;priceIndex:string};
const kg=(unit:string)=>/^(kg|ghs\/kg|perkg|1kg|kilogram)$/.test(unit.toLowerCase().replace(/\s+/g,''));
const pretty=(n:number)=>`GH₵${n.toLocaleString('en-GH',{maximumFractionDigits:0})}`;

export function RotationFinance({report,sessionId}:{report:RotationReport;sessionId:string}){
 const cropRows=Array.from(new Map(report.options.flatMap(o=>o.seasons).filter(s=>s.crop).map(s=>[s.crop,{id:s.crop,name:s.cropName}])).values());
 const hasRest=report.options.some(o=>o.seasons.some(s=>!s.crop));
 const [prices,setPrices]=useState<Record<string,Price[]>>({});
 const [inputs,setInputs]=useState<Record<string,FarmerInput>>({});
 const [area,setArea]=useState(''),[restCost,setRestCost]=useState('');
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[result,setResult]=useState<CompareResponse|null>(null);
 useEffect(()=>{let canceled=false;async function load(){const datasets=await Promise.all(cropRows.map(async c=>{
   try{const r=await api<MarketResponse>(`/api/markets?crop=${query(c.name)}&limit=150`);return [c.id,r.records.filter(p=>kg(p.unit))] as const;}
   catch{return [c.id,[] as Price[]] as const;}}));if(!canceled)setPrices(Object.fromEntries(datasets));}
   void load();return()=>{canceled=true}},[sessionId,report.options]);
 function edit(id:string,patch:Partial<FarmerInput>){setResult(null);setInputs(all=>({...all,[id]:{yieldKgPerHa:'',costGhsPerHa:'',priceIndex:'',...(all[id]||{}),...patch}}))}
 async function calculate(){setError('');setResult(null);const areaN=Number(area);if(!Number.isFinite(areaN)||areaN<=0){setError('Enter the size of the land in hectares to compare income scenarios.');return;}
  const assumptions:Record<string,unknown>={};
  for(const crop of cropRows){const i=inputs[crop.id];if(!i?.yieldKgPerHa||!i?.costGhsPerHa||i.priceIndex==='')continue;
   const option=prices[crop.id]?.[Number(i.priceIndex)];if(!option)continue;
   assumptions[crop.id]={cropLabel:option.crop,market:option.market,observedAt:option.observedAt,priceType:option.priceType,
     yieldKgPerHa:Number(i.yieldKgPerHa),variableCostGHSPerHa:Number(i.costGhsPerHa)};}
  const rest=restCost.trim()?Number(restCost):null;setBusy(true);
  try{setResult(await post<CompareResponse>('/api/rotation/finance',{sessionId,areaHectares:areaN,restCostGHSPerHa:rest,assumptions}));}
  catch(e){setError(e instanceof Error?e.message:String(e))}finally{setBusy(false)}
 }
 return <section className="home-card" aria-labelledby="rotation-finance-heading"><details className="expand-details"><summary><span><Coins size={20}/> Compare possible income (optional)</span><ChevronDown size={18}/></summary><div className="finance-compare">
  <h2 id="rotation-finance-heading">What might each plan earn?</h2>
  <p>We only calculate a scenario if you provide expected crop yields and costs and choose a <strong>verified historical market price</strong>. We do not predict future market prices or future yields.</p>
  <label className="finance-field">Area used for these plans (hectares)<input type="number" min="0.01" step="any" value={area} onChange={e=>{setArea(e.target.value);setResult(null)}} placeholder="Your plot size"/></label>
  {cropRows.map(c=><div key={c.id} className="finance-crop"><h3>{c.name}</h3><div className="scenario-fields">
   <label>Your expected yield (kg/hectare)<input type="number" min="1" step="any" value={inputs[c.id]?.yieldKgPerHa||''} onChange={e=>edit(c.id,{yieldKgPerHa:e.target.value})} placeholder="Farmer estimate"/></label>
   <label>Variable costs (GHS/hectare)<input type="number" min="0" step="any" value={inputs[c.id]?.costGhsPerHa||''} onChange={e=>edit(c.id,{costGhsPerHa:e.target.value})} placeholder="Seeds, labour, inputs..."/></label>
   <label>Verified market record<select value={inputs[c.id]?.priceIndex??''} onChange={e=>edit(c.id,{priceIndex:e.target.value})}><option value="">{prices[c.id]?.length?'Choose price':'No verified record yet'}</option>{(prices[c.id]||[]).map((p,k)=><option key={k} value={k}>{p.market} · {p.observedAt} · {pretty(p.price)}/kg · {p.priceType}</option>)}</select></label>
  </div></div>)}
  {hasRest&&<label className="finance-field">Fallow / cover-crop cost (GHS/hectare)<input type="number" min="0" step="any" value={restCost} onChange={e=>{setRestCost(e.target.value);setResult(null)}} placeholder="Enter 0 only if genuinely zero"/></label>}
  <button className="cw-btn cw-primary" type="button" onClick={()=>void calculate()} disabled={busy}>{busy?'Checking market records…':'Compare income scenarios'}</button>
  {error&&<Status type="error">{error}</Status>}{result&&<><div className="finance-results">{result.plans.map(p=><div className="finance-tile" key={p.optionId}><h3>{p.name}</h3>{p.complete&&p.estimatedGrossMarginGHS!==null?<><strong>{pretty(p.estimatedGrossMarginGHS)}</strong><small>Estimated gross margin over all planned seasons (scenario only)</small><p>Estimated revenue: {pretty(p.estimatedRevenueGHS||0)}</p></>:<><strong>Cannot estimate yet</strong><small>{p.missing.slice(0,4).join(' · ')}</small></>}</div>)}</div><p className="finance-caution">{result.notice}</p></>}
  <p className="finance-caution">⚠️ Prices can be over a year old, can refer to retail rather than farmgate sales, and may not exist for some crops. Missing data is never silently estimated as zero. For reliable budgeting, confirm prices with nearby traders.</p>
 </div></details></section>
}
