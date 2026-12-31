import {useMemo,useState} from 'react';
import {ArrowRight,Check,Clock,Info,Leaf,Plus,ShoppingBasket,SlidersHorizontal,Sprout,X} from 'lucide-react';
import {CropPhoto} from '../components/CropPhoto';
import {PhotoCredits} from '../components/PhotoCredits';
import {Button,Field,Loading,Panel,Status} from '../components/UI';
import {aboutTime} from '../farmerWords';
import {goToFirstProblem} from '../validation';
import {useCropName,useT} from '../i18n';
import type {Crop,CropReport} from '../types';

const FIT:Record<string,string>={
  Excellent:'Grows very well here',
  Good:'Grows well here',
  Marginal:'May struggle here',
  Poor:'Not suited to this area'
};
const GROUPS=[
  ['all','All crops'],
  ['legumes','Legumes (restore soil)'],
  ['cereals','Grains'],
  ['roots and tubers','Roots and tubers'],
  ['vegetables','Vegetables'],
  ['cash and spices','Cash crops and spices'],
] as const;
const FIRST=12;
const isLegume=(c:Crop)=>c.family==='Fabaceae';
/** Cassava, yam, cocoa and others grow through more than one season, so they cannot be part of this plan. */
const isLong=(c:Crop)=>c.score===null;

/** One entry for each crop, from the season it fits best. The server's order is kept: best fit first, then crops common in Ghana. */
function bestOfAll(report:CropReport):Crop[]{
  const best=new Map<string,Crop>();
  for(const season of report.seasons)for(const c of season.crops){
    const old=best.get(c.id);
    if(!old||(c.score??-1)>(old.score??-1))best.set(c.id,c);
  }
  const place=(c:Crop)=>Math.min(...report.seasons.map(s=>s.crops.findIndex(x=>x.id===c.id&&(x.score===null)===(c.score===null))).filter(i=>i>=0));
  return [...best.values()].map(c=>[c,place(c)] as const).sort((a,b)=>Number(isLong(a[0]))-Number(isLong(b[0]))||a[1]-b[1]).map(x=>x[0]);
}

export function CropsPage({report,loading,error,busy,selected,onToggle,onBack,onNext,soil,setSoil,irrigation,setIrrigation,onRecalculate}:{
  report:CropReport|null;loading:boolean;error:string;busy:boolean;selected:string[];onToggle:(id:string)=>void;onBack:()=>void;onNext:()=>void;
  soil:string;setSoil:(v:string)=>void;irrigation:boolean;setIrrigation:(b:boolean)=>void;onRecalculate:()=>void;
}){
  const t=useT();
  const cn=useCropName();
  const [group,setGroup]=useState('all'),[search,setSearch]=useState(''),[showAll,setShowAll]=useState(false);

  const crops=useMemo(()=>report?bestOfAll(report):[],[report]);
  const wanted=search.trim().toLowerCase();
  const matches=crops.filter(c=>
    (group==='all'||c.category===group||(group==='legumes'&&isLegume(c)))&&
    (!wanted||`${c.name} ${cn(c.id,c.name)} ${c.category}`.toLowerCase().includes(wanted)));
  const shown=!showAll&&!wanted&&group==='all'?matches.slice(0,FIRST):matches;

  const chosen=selected.map(id=>crops.find(c=>c.id===id)).filter((c):c is Crop=>!!c);
  const tooLong=chosen.filter(isLong);
  const hasLegume=chosen.some(isLegume);
  const ready=chosen.length>=2&&!tooLong.length;
  const [tried,setTried]=useState(false);
  const next=()=>{if(ready)return onNext();setTried(true);goToFirstProblem();};

  return (
    <>
      <div className="page-title">
        <h1>{t('cropsTitle')}</h1>
        <p>{t('Choose at least two crops. A legume such as cowpea helps your soil. You can change them later.')}</p>
      </div>

      <details className="farmer-optional">
        <summary><SlidersHorizontal size={18} aria-hidden="true"/> {t('improveMatches')}</summary>
        <div className="farmer-conditional">
          <div className="grid-two">
            <Field label={t('soilType')}>
              <select value={soil} onChange={e=>setSoil(e.target.value)}>
                {['unknown','sandy','loam','clay'].map(s=><option key={s} value={s}>{t(s)}</option>)}
              </select>
            </Field>
            <Field label={t('waterAccess')}>
              <select value={irrigation?'yes':'no'} onChange={e=>setIrrigation(e.target.value==='yes')}>
                <option value="no">{t('rainOnly')}</option>
                <option value="yes">{t('irrigation')}</option>
              </select>
            </Field>
          </div>
          <Button kind="secondary" onClick={onRecalculate} disabled={loading}>{t('updateMatches')}</Button>
        </div>
      </details>

      {loading&&<Loading label={t('Finding crops that suit your rain and soil')}/>}
      {error&&<Status type="error" onRetry={report?undefined:onRecalculate}>{error}</Status>}

      {report&&!loading&&(
        <>
          <div className="crop-picker-layout">
            <Panel className="crop-browser-panel">
              <div className="section-header">
                <div className="section-icon"><Leaf aria-hidden="true"/></div>
                <h2>{t('exploreMatches')}</h2>
              </div>
              <div className="crop-category-tabs" role="group" aria-label={t('cropType')}>
                {GROUPS.map(([id,label])=>(
                  <button key={id} type="button" aria-pressed={group===id} className={`crop-cat-tab ${group===id?'active':''}`} onClick={()=>setGroup(id)}>{t(label)}</button>
                ))}
              </div>
              <Field label={t('searchCrops')}>
                <input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="e.g. Maize, Cowpea, Cassava"/>
              </Field>
              <div className="result-caption" role="status">
                <span>{t('Showing {{shown}} of {{all}} crops',{shown:shown.length,all:matches.length})}</span>
                <span>{t('selectedCrops',{count:chosen.length})}</span>
              </div>

              {matches.length?(
                <div className="crop-grid-scroll" role="region" aria-label={t('exploreMatches')} tabIndex={0}>
                  {shown.map(c=><CropTile key={c.id} crop={c} chosen={selected.includes(c.id)} onToggle={()=>onToggle(c.id)}/>)}
                </div>
              ):(
                <Status type="warn">{wanted?t('We have no crop called "{{name}}". Check the spelling, or try the English name.',{name:search.trim()}):t('No crops in this group.')}</Status>
              )}
              {shown.length<matches.length&&(
                <Button kind="outline" className="show-all-crops" onClick={()=>setShowAll(true)}>{t('showAllCrops',{count:matches.length})}</Button>
              )}
              <p className="crop-method-note">
                <Info size={16} aria-hidden="true"/> {t('We compare each crop with the rain and warmth your area usually gets. Crops that fit equally well are listed with common Ghanaian crops first. An agronomist has not checked these results yet.')}
              </p>
              <PhotoCredits/>
            </Panel>

            <Panel className="shortlist-panel">
              <div className="section-header">
                <div className="section-icon"><ShoppingBasket aria-hidden="true"/></div>
                <h2>{t('cropChosen')}</h2>
              </div>
              {chosen.length?(
                <div className="chips">
                  {chosen.map(c=>(
                    <button key={c.id} type="button" className={`chip ${isLegume(c)?'legume-tag':''}`} onClick={()=>onToggle(c.id)} aria-label={`${cn(c.id,c.name)}, ${t('removeCrop')}`}>
                      {cn(c.id,c.name)} {isLegume(c)&&<Sprout size={14} aria-hidden="true"/>}<X size={14} aria-hidden="true"/>
                    </button>
                  ))}
                </div>
              ):<p className="muted">{t('Crops you choose will show here.')}</p>}
              <div data-problem={tried&&!ready?'':undefined} tabIndex={-1}>
              {tooLong.length?(
                <Status type={tried?'error':'warn'}>{t('Remove {{names}}. They grow for longer than one rainy season, so this plan cannot place them.',{names:tooLong.map(c=>cn(c.id,c.name)).join(', ')})}</Status>
              ):chosen.length<2?(
                <Status type={tried?'error':'warn'}>{t('chooseTwo')}</Status>
              ):!hasLegume?(
                <Status type="info">{t('Cowpea, groundnut or soybean puts food back into your soil. If your plan needs one, we will add it and tell you.')}</Status>
              ):(
                <Status type="success">{t('Good mix. You chose {{count}} crops, and a legume that helps your soil.',{count:chosen.length})}</Status>
              )}
              </div>
            </Panel>
          </div>
          <div className="form-actions">
            <Button kind="outline" onClick={onBack}>{t('back')}</Button>
            <Button disabled={busy} onClick={next}>{t(busy?'Saving…':'continue')} <ArrowRight size={17} aria-hidden="true"/></Button>
          </div>
        </>
      )}
    </>
  );
}

function CropTile({crop,chosen,onToggle}:{crop:Crop;chosen:boolean;onToggle:()=>void}){
  const t=useT();
  const cn=useCropName();
  const local=cn(crop.id,crop.name),long=isLong(crop);
  return (
    <button
      type="button"
      className={`crop-tile ${chosen?'chosen':''} ${long?'is-long':''}`}
      aria-pressed={chosen}
      aria-disabled={long&&!chosen||undefined}
      onClick={()=>{if(!long||chosen)onToggle();}}
    >
      <CropPhoto id={crop.id} legume={isLegume(crop)} className="crop-art"/>
      <span className="crop-list-content">
        <span className="crop-list-heading">
          <strong>{local}</strong>
          {local!==crop.name&&<small lang="en">{crop.name}</small>}
          <small>{t('Ready in {{time}}',{time:aboutTime(crop.cycle_days)})}</small>
        </span>
        <span className="crop-badges">
          {long
            ?<span className="suitability s-extended">{t('Grows for longer than one rainy season, so it cannot be in this plan')}</span>
            :<span className={`suitability s-${crop.suitability.toLowerCase()}`}>{t(FIT[crop.suitability]||'Not ranked')}</span>}
          {isLegume(crop)&&<span className="legume-badge"><Sprout size={12} aria-hidden="true"/> {t('Restores soil')}</span>}
        </span>
      </span>
      <span className={`crop-tap-state ${chosen?'selected':''}`}>
        {chosen?<Check size={20} aria-hidden="true"/>:long?<Clock size={20} aria-hidden="true"/>:<Plus size={20} aria-hidden="true"/>}
        <small>{chosen?t('selected'):long?t('Not now'):t('Select')}</small>
      </span>
    </button>
  );
}
