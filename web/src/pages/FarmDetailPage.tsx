import {useEffect,useState} from 'react';
import {ArrowLeft,ArrowRight,CloudRain,CloudSun,Layers,MapPin,NotebookPen,Sprout,SwitchCamera,Trash2} from 'lucide-react';
import {api,query} from '../api';
import {Button,Loading,Status} from '../components/UI';
import {acresText,dayRainWord,waterWord} from '../farmerWords';
import {farmAuth,type MappedFarm} from '../farms';
import {useFarmDeletion} from '../hooks/useFarmDeletion';
import {useCropName,useT} from '../i18n';
import type {CatalogCrop} from '../types';

type Summary={
  farm:MappedFarm;
  profile:null|{completed:boolean;updatedAt:string;selectedCrops:string[];lastCropName:string|null;currentCropName:string|null;currentState:string|null;soilType:string|null;water:string|null};
  plan:null|{name:string;seasonCount:number};
};
type Weather={
  current:{temperatureC:number|null;humidity:number|null};
  days?:{date:string;rainMm:number|null;rainProbability:number|null}[];
  advisory:{title:string;message:string};
};

export function FarmDetailPage({farm,catalog,onBack,onSwitch,onEdit,onBoundary,onDelete}:{
  farm:MappedFarm;catalog:CatalogCrop[];onBack:()=>void;onSwitch:()=>void;onEdit:()=>void;onBoundary:()=>void;onDelete:()=>Promise<void>;
}){
  const t=useT();
  const cn=useCropName();
  const [summary,setSummary]=useState<Summary|null>(null);
  const [weather,setWeather]=useState<Weather|null>(null);
  const [noWeather,setNoWeather]=useState(false);
  const [error,setError]=useState('');
  const deletion=useFarmDeletion(onDelete);

  async function load(){
    setError('');setNoWeather(false);
    // Weather and the farm's answers do not depend on each other.
    api<Weather>(`/api/weather?lat=${query(farm.latitude)}&lon=${query(farm.longitude)}`).then(setWeather,()=>setNoWeather(true));
    try{setSummary(await api<Summary>(`/api/mapped-farms/${query(farm.id)}/summary`,{headers:farmAuth()}));}
    catch(e){setError(e instanceof Error?e.message:String(e));}
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- load belongs to farm.id
  useEffect(()=>{void load();},[farm.id]);

  const today=weather?.days?.[0];
  const profile=summary?.profile,plan=summary?.plan;
  const weatherNote=noWeather?t('weatherUnavailable'):t('weatherLoading');
  const cropNames=profile?.selectedCrops.map(id=>cn(id,catalog.find(c=>c.id===id)?.name||id.replaceAll('-',' '))).join(', ');

  return (
    <div className="farm-detail">
      <button type="button" className="detail-back" onClick={onBack}><ArrowLeft size={18} aria-hidden="true"/> {t('myFarms')}</button>

      <section className="farm-detail-hero">
        <h1>{farm.name}</h1>
        <p><MapPin size={16} aria-hidden="true"/>{farm.hasBoundary?t('acresWithBoundary',{area:acresText(farm.areaHectares)}):t('pinnedLocation')}</p>
        <div className="button-row">
          <Button onClick={onSwitch}><SwitchCamera size={17} aria-hidden="true"/> {t('openFarm')}</Button>
          <Button kind="outline" className="on-photo" onClick={onBoundary}><Layers size={17} aria-hidden="true"/> {t(farm.hasBoundary?'adjustBoundary':'drawBoundary')}</Button>
        </div>
      </section>

      {error&&<Status type="error" onRetry={()=>void load()}>{error}</Status>}
      {!summary&&!error&&<Loading label={`${t('loading')} ${farm.name}`}/>}

      {summary&&!profile?.completed&&(
        <section className="farm-detail-pending-banner">
          <div>
            <h2>{t('questionnairePending')}</h2>
            <p>{t('questionnairePendingDesc',{name:farm.name})}</p>
          </div>
          <Button onClick={onEdit}><NotebookPen size={18} aria-hidden="true"/> {t('completeQuestionnaire')} <ArrowRight size={16} aria-hidden="true"/></Button>
        </section>
      )}

      <section className="detail-grid" aria-label={t('today')}>
        <article>
          <CloudSun size={24} aria-hidden="true"/>
          <div>
            <span>{t('localWeather')}</span>
            <strong>{typeof weather?.current.temperatureC==='number'?`${Math.round(weather.current.temperatureC)}°C`:'—'}</strong>
            <small>{weather?.advisory.title||weatherNote}</small>
          </div>
        </article>
        <article>
          <CloudRain size={24} aria-hidden="true"/>
          <div>
            <span>{t('rainChance')}</span>
            <strong>{typeof today?.rainProbability==='number'?`${Math.round(today.rainProbability)}%`:'—'}</strong>
            <small>{today?t(dayRainWord(today.rainMm)):weatherNote}</small>
          </div>
        </article>
        {summary&&(
          <article>
            <Sprout size={24} aria-hidden="true"/>
            <div>
              <span>{t('currentField')}</span>
              <strong>{profile?.currentCropName||(profile?.currentState==='empty'?t('fieldReady'):t('notSet'))}</strong>
              <small>{t('soilType')}: {profile?.soilType?t(profile.soilType):t('notSet')}</small>
            </div>
          </article>
        )}
      </section>

      {summary&&<>
        <section className="home-card">
          <div className="section-head-simple">
            <h2><NotebookPen size={20} aria-hidden="true"/> {t('profileTitle')}</h2>
            <button type="button" className="quiet-action" onClick={onEdit}>{t(profile?'editFarm':'startQuestionnaire')}</button>
          </div>
          {profile?(
            <dl className="detail-list">
              <div><dt>{t('Crops')}</dt><dd>{cropNames}</dd></div>
              <div><dt>{t('Previous crop')}</dt><dd>{profile.lastCropName||t('notSet')}</dd></div>
              <div><dt>{t('waterAccess')}</dt><dd>{t(waterWord(profile.water))}</dd></div>
            </dl>
          ):<p>{t('This farm has no answers yet. Answer a few questions to get a planting plan.')}</p>}
        </section>

        <section className="home-card">
          <h2>{t('cropPlantingPlan')}</h2>
          <p>{plan?<><strong>{plan.name}</strong> · {t('planPeriods',{count:plan.seasonCount})}</>:t('This farm has no planting plan yet.')}</p>
        </section>
      </>}

      <section className="home-card delete-farm-card">
        <div>
          <h2>{t('deleteFarm')}</h2>
          <p>{t('Removes this farm, its answers and its planting plans.')}</p>
        </div>
        <Button kind="danger" onClick={()=>deletion.ask(farm)}><Trash2 size={16} aria-hidden="true"/> {t('deleteFarm')}</Button>
      </section>
      {deletion.dialog}
    </div>
  );
}
