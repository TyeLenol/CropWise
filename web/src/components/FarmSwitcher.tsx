import {Check,ChevronRight,MapPin,Plus,X} from 'lucide-react';
import {acresText} from '../farmerWords';
import type {MappedFarm} from '../farms';
import {useT} from '../i18n';
import {Dialog} from './Dialog';

export function FarmSwitcher({farms,activeFarmId,onPick,onAdd,onClose}:{
  farms:MappedFarm[];activeFarmId:string|null;onPick:(f:MappedFarm)=>void;onAdd:()=>void;onClose:()=>void;
}){
  const t=useT();
  return (
    <Dialog className="farm-switcher-scrim" labelledBy="switcher-title" onClose={onClose}>
      <div className="farm-switcher-sheet">
        <div className="farm-switcher-header">
          <div className="farm-switcher-title">
            <MapPin size={22} aria-hidden="true"/>
            <h2 id="switcher-title">{t('myFarms')}</h2>
          </div>
          <button type="button" className="farm-switcher-close" onClick={onClose} aria-label={t('close')}><X size={18}/></button>
        </div>
        <ul className="farm-list-group">
          {farms.map(f=>{
            const open=f.id===activeFarmId;
            return (
              <li key={f.id}>
                <button type="button" className={`farm-item-card ${open?'active':''}`} aria-current={open?'true':undefined} onClick={()=>onPick(f)}>
                  <span className="farm-item-left">
                    <strong>{f.name}</strong>
                    <small>
                      {f.hasBoundary&&f.areaHectares?t('acresWithBoundary',{area:acresText(f.areaHectares)}):t('locationPinSaved')}
                      {f.lastCropName?` · ${t('Last crop')}: ${f.lastCropName}`:''}
                    </small>
                  </span>
                  {open?<span className="farm-item-badge"><Check size={14} aria-hidden="true"/> {t('activeBadge')}</span>:<ChevronRight size={18} aria-hidden="true"/>}
                </button>
              </li>
            );
          })}
        </ul>
        <button type="button" className="farm-switcher-add-btn" onClick={onAdd}><Plus size={18} aria-hidden="true"/><span>{t('addNewFarm')}</span></button>
      </div>
    </Dialog>
  );
}
