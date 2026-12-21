import {useCropName,useT} from '../i18n';
import {useMemo,useState} from 'react';
import {Search,Leaf,Check,ArrowRight,Info,SlidersHorizontal,ShoppingBasket,Sprout,Sparkles} from 'lucide-react';
import type {CropReport,Crop} from '../types';
import {Panel,Eyebrow,Button,Loading,Status,Field} from '../components/UI';
import {CropPhoto} from '../components/CropPhoto';
import {PhotoCredits} from '../components/PhotoCredits';

const LABELS:Record<string,string>={
  Excellent:'Top Match',
  Good:'Good Match',
  Marginal:'Moderate',
  Poor:'Low Match'
};

// Use the botanical family first. The old substring check matched "pea" inside "pearl millet".
const LEGUME_IDS=['cowpea','groundnut','soybean','peanut','bambara','pigeon-pea','pigeon_pea','common-bean','chickpea','lentil','mung-bean','field-pea','green-beans'];
const isLegumeCrop=(c:Crop):boolean=>{
  const family=`${c.family||''}`.toLowerCase();
  const category=`${c.category||''}`.toLowerCase();
  if(family)return family.includes('fabaceae')||family.includes('leguminosae');
  if(category.includes('legume'))return true;
  return LEGUME_IDS.includes(c.id);
};

export function CropsPage({
  report,
  loading,
  error,
  selected,
  onToggle,
  onBack,
  onNext,
  onRetry,
  soil,
  setSoil,
  irrigation,
  setIrrigation,
  onRecalculate
}: {
  report:CropReport|null;
  loading:boolean;
  error:string;
  selected:string[];
  onToggle:(id:string)=>void;
  onBack:()=>void;
  onNext:()=>void;
  onRetry:()=>void;
  soil:string;
  setSoil:(v:string)=>void;
  irrigation:boolean;
  setIrrigation:(b:boolean)=>void;
  onRecalculate:()=>void;
}){
  const [seasonId,setSeasonId]=useState('');
  const [catFilter,setCatFilter]=useState<'all'|'legume'|'cereal'|'tuber'|'vegetable'>('all');
  const [search,setSearch]=useState('');
  const t=useT();
  const cn=useCropName();

  const season=report?.seasons.find(s=>String(s.id)===seasonId)||report?.seasons[0];

  // 1. Cap to Top 30 crops sorted by NASA climate suitability score
  const top30Crops=useMemo(()=>{
    if(!season?.crops)return [];
    return [...season.crops]
      .sort((a,b)=>(b.score??0)-(a.score??0))
      .slice(0,30);
  },[season]);

  // 2. Filter top 30 crops by farmer-friendly category & search
  const matches=useMemo(()=>{
    return top30Crops.filter(c=>{
      if(search && !`${c.name} ${cn(c.id,c.name)} ${c.family} ${c.category}`.toLowerCase().includes(search.toLowerCase())){
        return false;
      }
      if(catFilter==='all')return true;
      if(catFilter==='legume')return isLegumeCrop(c);
      if(catFilter==='cereal'){
        const s=`${c.name} ${c.category} ${c.id}`.toLowerCase();
        return s.includes('cereal') || s.includes('grain') || ['maize','rice','sorghum','millet'].some(k=>s.includes(k));
      }
      if(catFilter==='tuber'){
        const s=`${c.name} ${c.category} ${c.id}`.toLowerCase();
        return s.includes('tuber') || s.includes('root') || ['cassava','yam','potato'].some(k=>s.includes(k));
      }
      if(catFilter==='vegetable'){
        const s=`${c.name} ${c.category} ${c.id}`.toLowerCase();
        return s.includes('vegetable') || ['tomato','okra','pepper','onion','cabbage','carrot'].some(k=>s.includes(k));
      }
      return true;
    });
  },[top30Crops,catFilter,search,cn]);

  // Badges only earn their place when they differ between crops.
  const scoresVary=useMemo(()=>new Set(top30Crops.map(c=>c.score)).size>1,[top30Crops]);
  const labelsVary=useMemo(()=>new Set(top30Crops.map(c=>c.suitability)).size>1,[top30Crops]);
  const [showAll,setShowAll]=useState(false);
  const capped=!showAll&&!search&&catFilter==='all'&&matches.length>12;
  const visible=capped?matches.slice(0,12):matches;

  // Check Legume Requirement for Crop Rotation
  const hasLegume=useMemo(()=>{
    if(!report?.seasons[0]?.crops)return false;
    return selected.some(id=>{
      const c=report.seasons[0].crops.find(item=>item.id===id);
      return c ? isLegumeCrop(c) : ['cowpea','groundnut','soybean','peanut','bambara'].some(k=>id.includes(k));
    });
  },[selected,report]);

  const canContinue=selected.length>=2 && hasLegume;

  return (
    <>
      <div className="page-title">
        <Eyebrow>STEP 03 · CHOOSE CROPS</Eyebrow>
        <h1>{t('cropsTitle')}</h1>
        <p>Select crops to rotate on your field. Top 30 recommended based on your local rainy seasons.</p>
      </div>

      <details className="farmer-optional">
        <summary><SlidersHorizontal size={18}/> {t('improveMatches')}</summary>
        <div className="farmer-conditional">
          <h2>What do you know about your farm?</h2>
          <div className="grid-two">
            <Field label={t('soilType')}>
              <select value={soil} onChange={e=>setSoil(e.target.value)}>
                <option value="unknown">{t('unknown')}</option>
                <option value="sandy">{t('sandy')}</option>
                <option value="loam">{t('loam')}</option>
                <option value="clay">{t('clay')}</option>
              </select>
            </Field>
            <Field label="Irrigation">
              <select value={irrigation?'yes':'no'} onChange={e=>setIrrigation(e.target.value==='yes')}>
                <option value="no">{t('rainOnly')}</option>
                <option value="yes">{t('irrigation')}</option>
              </select>
            </Field>
          </div>
          <Button kind="secondary" onClick={onRecalculate} disabled={loading}>{t('updateMatches')}</Button>
        </div>
      </details>

      {loading && <Loading label="Finding crops suited for your rainfall and soil…"/>}
      {error && <Status type="error" onRetry={onRetry}>{error}</Status>}

      {report && !loading && (
        <>
          <div className="crop-picker-layout">
          <Panel className="crop-browser-panel">
            <div className="section-header">
              <div className="section-icon"><Leaf/></div>
              <div>
                <h2>{t('exploreMatches')}</h2>
                <p>Choose the crops you want in your rotation.</p>
              </div>
            </div>

            {/* Farmer-Friendly Category Filter Tabs */}
            <div className="crop-category-tabs" role="tablist" aria-label="Crop Categories">
              <button
                type="button"
                role="tab"
                aria-selected={catFilter==='all'}
                className={`crop-cat-tab ${catFilter==='all'?'active':''}`}
                onClick={()=>setCatFilter('all')}
              >
                All (Top 30)
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={catFilter==='legume'}
                className={`crop-cat-tab ${catFilter==='legume'?'active':''}`}
                onClick={()=>setCatFilter('legume')}
              >
                Legumes (restore soil)
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={catFilter==='cereal'}
                className={`crop-cat-tab ${catFilter==='cereal'?'active':''}`}
                onClick={()=>setCatFilter('cereal')}
              >
                Grains
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={catFilter==='tuber'}
                className={`crop-cat-tab ${catFilter==='tuber'?'active':''}`}
                onClick={()=>setCatFilter('tuber')}
              >
                Roots and tubers
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={catFilter==='vegetable'}
                className={`crop-cat-tab ${catFilter==='vegetable'?'active':''}`}
                onClick={()=>setCatFilter('vegetable')}
              >
                Vegetables
              </button>
            </div>

            {/* Compact Search and Season Bar */}
            <div className="search-row" style={{margin:'8px 0 12px'}}>
              <input
                value={search}
                onChange={e=>setSearch(e.target.value)}
                placeholder="Search crops (e.g. Maize, Cowpea, Cassava)..."
                aria-label="Search crops"
              />
            </div>

            <div className="result-caption">
              <span>Showing {visible.length} of {matches.length} recommended crops</span>
              <span>{t('selectedCrops',{count:selected.length})}</span>
            </div>

            {/* Constrained Scroll Container with Length Cap so user never scrolls endlessly */}
            <div className="crop-grid-scroll" role="region" aria-label="Crop recommendations">
              {matches.length ? (
                visible.map(c=>(
                  <CropTile
                    key={c.id}
                    crop={c}
                    showScore={scoresVary}
                    showLabel={labelsVary}
                    chosen={selected.includes(c.id)}
                    seasonLength={season?.length_days||0}
                    onToggle={()=>onToggle(c.id)}
                  />
                ))
              ) : (
                <Status type="warn">No crops found matching this filter. Choose "All" to see every option.</Status>
              )}
            </div>
            {capped&&(
              <button type="button" className="cw-btn cw-outline show-all-crops" onClick={()=>setShowAll(true)}>
                Show all {matches.length} crops
              </button>
            )}

            <p className="crop-method-note">
              <Info size={16}/> Weather match compares each crop's rainfall and temperature range with this area's typical seasons.
            </p>
            <p className="data-source">Source: NASA POWER monthly averages, {report.period}, and Agronex crop thresholds (curated, not field trials).</p>
            <PhotoCredits/>
          </Panel>

          {/* Shortlist & Legume Requirement Guidance */}
          <Panel className="shortlist-panel">
            <div className="section-header">
              <div className="section-icon"><ShoppingBasket/></div>
              <div>
                <h2>{t('cropChosen')}</h2>
                <p>Crops selected for your rotation plan.</p>
              </div>
            </div>

            {selected.length ? (
              <div className="chips">
                {selected.map(id=>{
                  const cropObj=report.seasons[0]?.crops.find(c=>c.id===id);
                  const legume=cropObj ? isLegumeCrop(cropObj) : false;
                  return (
                    <button key={id} className={`chip ${legume?'legume-tag':''}`} onClick={()=>onToggle(id)}>
                      {cropObj?cn(id,cropObj.name):id} {legume?'(Legume)':''} ×
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="muted">Your selected crops will appear here.</p>
            )}

            {/* Agronomic Legume Requirement Validation Message */}
            {selected.length < 2 ? (
              <Status type="warn">
                Please select at least {2-selected.length} more crop{selected.length===1?'':'s'} to continue.
              </Status>
            ) : !hasLegume ? (
              <Status type="warn">
                <strong>Add a legume.</strong> Choose at least one legume (e.g. Cowpea, Groundnut, or Soybean) to replenish nitrogen in your soil.
              </Status>
            ) : (
              <Status type="success">
                <strong>Good rotation mix.</strong> You have chosen {selected.length} crops including soil-restoring legumes.
              </Status>
            )}
          </Panel>
          </div>

          {/* Bottom Actions Bar */}
          <div className="form-actions">
            <Button kind="outline" onClick={onBack}>← {t('back')}</Button>
            <Button disabled={!canContinue} onClick={onNext}>
              {t('continue')}<ArrowRight size={17}/>
            </Button>
          </div>
        </>
      )}
    </>
  );
}

function CropTile({
  crop,
  chosen,
  onToggle,
  seasonLength,
  showScore=true,
  showLabel=true
}: {
  crop:Crop;
  chosen:boolean;
  onToggle:()=>void;
  seasonLength:number;
  showScore?:boolean;
  showLabel?:boolean;
}){
  const t=useT();
  const cn=useCropName();
  const local=cn(crop.id,crop.name);
  const requiresMultiSeason=crop.screening_status==='multi_season_not_ranked'||crop.cycle_days>seasonLength;
  const legume=isLegumeCrop(crop);

  return (
    <button
      type="button"
      className={`crop-tile ${chosen?'chosen':''}`}
      onClick={onToggle}
      aria-pressed={chosen}
    >
      <CropPhoto id={crop.id} legume={legume} className="crop-art"/>

      <span className="crop-list-content">
        <span className="crop-list-heading">
          <strong>{local}</strong>
          {local!==crop.name&&<small lang="en">{crop.name}</small>}
          <small>{crop.category} · {crop.cycle_days} days</small>
        </span>

        <span style={{display:'flex',gap:6,alignItems:'center',flexWrap:'wrap'}}>
          {(showLabel||requiresMultiSeason)&&(
          <span className={`suitability ${requiresMultiSeason?'s-extended':`s-${crop.suitability.toLowerCase()}`}`}>
            {requiresMultiSeason?'Longer cycle':LABELS[crop.suitability as keyof typeof LABELS]||'Recommended'}
          </span>
          )}
          {showScore && crop.score !== null && (
            <span className="suitability" style={{background:'#eef6e8',color:'#22543d'}}>
              {crop.score}% weather match
            </span>
          )}
          {legume && (
            <span className="legume-badge">
              <Sprout size={12}/> Restores soil
            </span>
          )}
        </span>
      </span>

      <span className={`crop-tap-state ${chosen?'selected':''}`}>
        {chosen ? <Check size={20} strokeWidth={2.5}/> : <Leaf size={20}/>}
        <small>{chosen ? 'Added' : 'Select'}</small>
      </span>
    </button>
  );
}
