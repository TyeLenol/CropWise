import {ArrowRight,ChevronRight,Compass,Layers,MapPin,Plus,Trash2} from 'lucide-react';
import {Button,Status} from '../components/UI';
import {acresText} from '../farmerWords';
import type {MappedFarm} from '../farms';
import {useFarmDeletion} from '../hooks/useFarmDeletion';
import {useT} from '../i18n';

export function FarmListPage({farms,error,onRetry,activeFarmId,onSelectFarm,onAddFarm,onOpenMap,onDeleteFarm}:{
  farms:MappedFarm[];error:string;onRetry:()=>void;activeFarmId:string|null;onSelectFarm:(f:MappedFarm)=>void;
  onAddFarm:()=>void;onOpenMap:()=>void;onDeleteFarm:(id:string)=>Promise<void>;
}){
  const t=useT();
  const deletion=useFarmDeletion(onDeleteFarm);
  return (
    <div className="farm-list-page">
      <div className="page-title farm-list-header">
        <div>
          <h1>{t('myFarms')}</h1>
          <p>{t('Open a farm to see its weather, its answers and its planting plan.')}</p>
        </div>
        <Button onClick={onAddFarm}><Plus size={18} aria-hidden="true"/> {t('addNewFarm')}</Button>
      </div>

      {error&&(
        <Status type="warn" onRetry={onRetry}>
          {t(farms.length?'We could not reach the server. These are the farms saved on this device.':'We could not load your farms. Check your connection and try again.')}
        </Status>
      )}

      {farms.length>0?(
        <ul className="farm-cards-stack">
          {farms.map(f=>{
            const open=f.id===activeFarmId;
            return (
              <li key={f.id} className={`farm-summary-card-tile ${open?'active':''}`}>
                <button type="button" className="farm-tile-open" onClick={()=>onSelectFarm(f)} aria-current={open?'true':undefined}>
                  <span className="farm-tile-icon-box"><MapPin size={22} className={open?'icon-active':''} aria-hidden="true"/></span>
                  <span className="farm-tile-info">
                    <span className="farm-tile-title-row">
                      <strong>{f.name}</strong>
                      {open&&<span className="active-farm-badge">{t('activeBadge')}</span>}
                    </span>
                    <span className="farm-tile-coords">
                      {f.hasBoundary?t('acresWithBoundary',{area:acresText(f.areaHectares)}):t('locationPinSaved')}
                    </span>
                  </span>
                  <span className="farm-tile-arrow" aria-hidden="true"><ChevronRight size={20}/></span>
                </button>
                <button type="button" className="farm-delete-btn" aria-label={`${t('delete')} ${f.name}`} aria-haspopup="dialog" onClick={()=>deletion.ask(f)}>
                  <Trash2 size={18}/>
                </button>
              </li>
            );
          })}
          <li>
            <button type="button" className="farm-add-tile" onClick={onOpenMap}>
              <Layers size={20} aria-hidden="true"/>
              <span><strong>{t('Farm boundary map')}</strong><small>{t('See your fields and measure them')}</small></span>
            </button>
          </li>
        </ul>
      ):!error&&(
        <section className="home-card farm-empty-state">
          <div className="eco-icon"><Compass size={28} aria-hidden="true"/></div>
          <h2>{t('noFarms')}</h2>
          <p>{t('Tell us where your farm is, and we will help you plan what to plant.')}</p>
          <div className="button-row">
            <Button onClick={onAddFarm}><MapPin size={18} aria-hidden="true"/> {t('Set up my farm')} <ArrowRight size={16} aria-hidden="true"/></Button>
            <Button kind="outline" onClick={onOpenMap}><Layers size={16} aria-hidden="true"/> {t('Draw it on the map')}</Button>
          </div>
        </section>
      )}
      {deletion.dialog}
    </div>
  );
}
